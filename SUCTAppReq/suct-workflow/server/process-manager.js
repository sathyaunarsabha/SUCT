import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';

import { Engine } from 'bpmn-engine';

import * as store from './db.js';
import { services } from './services.js';
import { validateTaskCompletion } from './validation.js';
import { introspectBpmn } from '../shared/bpmn-introspect.js';

export const bus = new EventEmitter();
bus.setMaxListeners(200);

const runtimes = new Map();
const MAX_LOG = 250;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const now = () => new Date().toISOString();

function buildServicesForXml(xml, record) {
  const meta = introspectBpmn(xml);
  const resolved = { ...services };

  for (const serviceName of meta.services) {
    if (typeof resolved[serviceName] === 'function') continue;
    resolved[serviceName] = (scope, callback) => {
      console.log(`[simulate] ${serviceName} executed`);
      pushLog(record, 'simulate-service', { id: serviceName, name: `${serviceName} (simulated)` });
      callback(null, {
        simulated: true,
        service: serviceName,
        at: now(),
      });
    };
  }

  return resolved;
}

function resolveReachedEndEvent(record) {
  if (!record.completedIds?.length || !record.xml) return null;
  const { endEvents } = introspectBpmn(record.xml);
  for (let i = record.completedIds.length - 1; i >= 0; i -= 1) {
    const id = record.completedIds[i];
    if (endEvents[id]) return endEvents[id];
  }
  return null;
}

function toPublic(record, withXml = false) {
  const result = {
    id: record.id,
    definitionId: record.definitionId,
    definitionName: record.definitionName,
    status: record.status,
    mode: record.mode || 'simulate',
    endEvent: resolveReachedEndEvent(record),
    startedAt: record.startedAt,
    endedAt: record.endedAt,
    variables: record.variables,
    activeIds: record.activeIds,
    completedIds: record.completedIds,
    takenFlows: record.takenFlows,
    tasks: record.tasks,
    log: record.log.slice(-80),
    error: record.error || null,
  };
  if (withXml) result.xml = record.xml;
  return result;
}

function pushLog(record, type, api, extra) {
  record.log.push({
    at: now(),
    type,
    id: api?.id ?? null,
    name: api?.name ?? null,
    ...(extra || {}),
  });
  if (record.log.length > MAX_LOG) {
    record.log.splice(0, record.log.length - MAX_LOG);
  }
}

function commit(record) {
  store.saveInstance(record);
  bus.emit('instance', toPublic(record));
}

function addUnique(list, value) {
  if (value && !list.includes(value)) list.push(value);
}

function finish(runtime, status, error) {
  const record = runtime.record;
  if (record.status !== 'running') return;

  if (runtime.execution?.environment?.variables) {
    record.variables = { ...record.variables, ...runtime.execution.environment.variables };
  }

  record.status = status;
  record.endedAt = now();
  record.activeIds = [];
  record.tasks = [];
  runtime.waiting.clear();

  if (error) {
    record.error = error.message;
    pushLog(record, 'error', null, { message: error.message });
  }

  commit(record);
  runtimes.delete(record.id);
  runtime.onSettled?.();
}

async function captureState(runtime) {
  if (!runtime.engine) return;
  try {
    runtime.record.engineState = await runtime.engine.getState();
  } catch (error) {
    pushLog(runtime.record, 'state', null, { message: error.message });
  }
  if (runtime.record.status === 'running') commit(runtime.record);
}

function buildListener(runtime) {
  const record = runtime.record;
  const listener = new EventEmitter();

  listener.on('activity.enter', (api) => {
    addUnique(record.activeIds, api.id);
    pushLog(record, 'enter', api);
    commit(record);
  });

  listener.on('activity.start', (api) => {
    addUnique(record.activeIds, api.id);
    pushLog(record, 'start', api);
    commit(record);
  });

  listener.on('activity.end', (api) => {
    record.activeIds = record.activeIds.filter((id) => id !== api.id);
    addUnique(record.completedIds, api.id);
    record.tasks = record.tasks.filter((task) => task.activityId !== api.id);
    runtime.waiting.delete(api.id);
    pushLog(record, 'end', api);
    commit(record);
  });

  listener.on('activity.wait', (api, execution) => {
    if (execution) runtime.execution = execution;
    runtime.waiting.set(api.id, api);
    addUnique(record.activeIds, api.id);

    const outputs = (api.content?.ioSpecification?.dataOutputs || []).map((output) => ({
      id: output.id,
      name: output.name || output.id,
    }));

    const existingTask = record.tasks.find((task) => task.activityId === api.id);
    if (!existingTask) {
      record.tasks.push({
        activityId: api.id,
        name: api.name || api.id,
        type: api.type || 'bpmn:UserTask',
        createdAt: now(),
        outputs,
      });
    } else if (!existingTask.outputs?.length) {
      existingTask.outputs = outputs;
    }

    pushLog(record, 'wait', api);
    commit(record);
    captureState(runtime);
    runtime.onSettled?.();
  });

  listener.on('activity.signal', (api) => {
    pushLog(record, 'signal', api);
  });

  listener.on('flow.take', (flow) => {
    addUnique(record.takenFlows, flow.id);
    pushLog(record, 'flow', flow);
    commit(record);
  });

  listener.on('activity.error', (api, execution, error) => {
    pushLog(record, 'activity-error', api, { message: error?.message || 'Activity failed' });
    commit(record);
  });

  return listener;
}

function waitForSettled(runtime, timeout = 2500) {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    runtime.onSettled = done;
    if (runtime.record.tasks.length > 0 || runtime.record.status !== 'running') {
      done();
      return;
    }
    const timer = setTimeout(done, timeout);
    timer.unref?.();
  });
}

function launch(runtime) {
  const record = runtime.record;
  const engine = new Engine({ name: record.definitionName, source: record.xml });
  runtime.engine = engine;

  engine.once('end', (execution) => {
    runtime.execution = execution;
    finish(runtime, 'completed');
  });
  engine.once('error', (error) => finish(runtime, 'failed', error));
  engine.once('stop', () => finish(runtime, 'stopped'));

  const listener = buildListener(runtime);
  const runServices = buildServicesForXml(record.xml, record);

  engine
    .execute({ listener, variables: record.variables, services: runServices })
    .catch((error) => finish(runtime, 'failed', error));
}

export async function startInstance({ definitionId, variables = {}, simulateTimers = false }) {
  const definition = store.getDefinition(definitionId);
  if (!definition) throw new HttpError(404, 'Workflow definition not found.');

  const meta = introspectBpmn(definition.xml);
  const defaultDuration = simulateTimers ? 'PT2S' : 'P7D';
  const autoTimers = Object.fromEntries(
    meta.timerVariables.map((timerVar) => [timerVar, defaultDuration])
  );

  const instanceVariables = {
    // Timers must always receive an ISO 8601 duration; an undefined timer
    // expression would otherwise fire immediately in bpmn-engine.
    screenSlaWindow: defaultDuration,
    fieldVisitSlaWindow: defaultDuration,
    approveSlaWindow: defaultDuration,
    offerWindow: defaultDuration,
    holdFollowUpWindow: defaultDuration,
    ...autoTimers,
    ...variables,
  };

  const record = {
    id: randomUUID(),
    definitionId: definition.id,
    definitionName: definition.name,
    status: 'running',
    mode: simulateTimers ? 'simulate-fast' : 'simulate',
    startedAt: now(),
    endedAt: null,
    variables: { ...instanceVariables },
    activeIds: [],
    completedIds: [],
    takenFlows: [],
    tasks: [],
    log: [],
    engineState: null,
    error: null,
    xml: definition.xml,
  };

  const runtime = {
    record,
    engine: null,
    execution: null,
    waiting: new Map(),
    onSettled: null,
  };

  runtimes.set(record.id, runtime);
  pushLog(record, 'start-process', null, { name: definition.name });
  commit(record);

  const settled = waitForSettled(runtime);
  launch(runtime);
  await settled;

  return toPublic(record, true);
}

export async function completeTask(instanceId, activityId, variables = {}) {
  const runtime = runtimes.get(instanceId);
  if (!runtime || runtime.record.status !== 'running') {
    throw new HttpError(409, 'This run is not active. It may have completed or been interrupted.');
  }

  const record = runtime.record;
  const task = record.tasks.find((candidate) => candidate.activityId === activityId);
  if (!task) throw new HttpError(404, 'That task is no longer open.');

  const { processId } = introspectBpmn(record.xml);
  if (processId === 'Process_ThulirApplicationRecruitment') {
    validateTaskCompletion(activityId, variables, record.variables);
  }

  Object.assign(record.variables, variables);
  if (runtime.execution?.environment?.variables) {
    Object.assign(runtime.execution.environment.variables, variables);
  }

  record.tasks = record.tasks.filter((candidate) => candidate.activityId !== activityId);
  const api = runtime.waiting.get(activityId);
  runtime.waiting.delete(activityId);
  pushLog(record, 'complete-task', { id: activityId, name: task.name }, { variables });
  commit(record);

  const dataOutputs = (task.outputs || [])
    .map((output) => {
      if (Object.prototype.hasOwnProperty.call(variables, output.name)) {
        return { id: output.id, value: variables[output.name] };
      }
      if (Object.prototype.hasOwnProperty.call(variables, output.id)) {
        return { id: output.id, value: variables[output.id] };
      }
      return null;
    })
    .filter(Boolean);

  const payload = dataOutputs.length > 0 ? { ioSpecification: { dataOutputs } } : { ...variables };

  if (api) {
    api.signal(payload);
  } else {
    const execution = runtime.engine?.execution;
    if (!execution) throw new HttpError(409, 'The execution engine is not ready for this task.');
    execution.signal({ id: activityId, ...payload });
  }

  await new Promise((resolve) => setTimeout(resolve, 120));
  return toPublic(record, true);
}

export function stopInstance(instanceId) {
  const runtime = runtimes.get(instanceId);
  if (!runtime || runtime.record.status !== 'running') {
    throw new HttpError(409, 'This run is not active.');
  }

  pushLog(runtime.record, 'stop-requested', null);
  runtime.engine?.stop();
  finish(runtime, 'stopped');
  return toPublic(runtime.record, true);
}

/**
 * Best-effort recovery of runs that were waiting when the API restarted.
 * bpmn-engine can rebuild from its serialized state; handler services are
 * supplied again because functions are not serializable.
 */
export async function recoverInstances() {
  const records = store.listRunningInstances();

  for (const record of records) {
    if (!record.engineState) {
      record.status = 'interrupted';
      record.endedAt = now();
      record.tasks = [];
      record.activeIds = [];
      pushLog(record, 'interrupted', null, {
        message: 'Server restarted before a recoverable state was captured.',
      });
      commit(record);
      continue;
    }

    const runtime = {
      record,
      engine: null,
      execution: null,
      waiting: new Map(),
      onSettled: null,
    };
    runtimes.set(record.id, runtime);

    try {
      const engine = new Engine().recover(record.engineState);
      runtime.engine = engine;

      const runServices = buildServicesForXml(record.xml, record);

      // Functions are not serializable, so re-supply them to the recovered environment.
      for (const [serviceName, serviceFn] of Object.entries(runServices)) {
        engine.environment.addService(serviceName, serviceFn);
      }

      engine.once('end', (execution) => {
        runtime.execution = execution;
        finish(runtime, 'completed');
      });
      engine.once('error', (error) => finish(runtime, 'failed', error));

      const listener = buildListener(runtime);

      await new Promise((resolve, reject) => {
        let done = false;
        const settle = (error) => {
          if (done) return;
          done = true;
          if (error) reject(error);
          else resolve();
        };
        engine.resume({ listener, services: runServices, variables: record.variables }, settle);
        setTimeout(() => settle(), 2500);
      });

      pushLog(record, 'recovered', null, { message: 'Run resumed after server restart.' });
      commit(record);
    } catch (error) {
      runtimes.delete(record.id);
      record.status = 'interrupted';
      record.endedAt = now();
      record.tasks = [];
      record.activeIds = [];
      pushLog(record, 'interrupted', null, { message: `Recovery failed: ${error.message}` });
      commit(record);
    }
  }
}

export { toPublic };
