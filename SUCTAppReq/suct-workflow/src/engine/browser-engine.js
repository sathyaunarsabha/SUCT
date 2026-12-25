import { Engine } from 'bpmn-engine';
import { EventEmitter } from '../shims/node-builtins.js';
import { introspectBpmn } from '../../shared/bpmn-introspect.js';
import { validateTaskCompletion } from '../../server/validation.js';

import sampleXml from '../../shared/sample-process.bpmn?raw';
import thulirRecruitmentXml from '../../shared/thulir-application-recruitment-fixed.bpmn?raw';
import thulirFeeXml from '../../shared/thulir-fee-disbursement.bpmn?raw';
import thulirDevXml from '../../shared/thulir-student-development.bpmn?raw';
import thulirLifecycleXml from '../../shared/thulir-student-lifecycle.bpmn?raw';

const DEFS_KEY = 'suct_wf_defs_v1';
const RUNS_KEY = 'suct_wf_runs_v1';
const MAX_LOG = 250;

const runtimes = new Map();
const subscribers = new Set();

const now = () => new Date().toISOString();
const uuid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const SEEDED_FILES = [
  { id: 'seed-member-enrolment', name: 'Member Enrolment Approval', xml: sampleXml },
  { id: 'seed-thulir-recruitment', name: 'Thulir Application Recruitment', xml: thulirRecruitmentXml },
  {
    id: 'seed-thulir-fee',
    name: introspectBpmn(thulirFeeXml).processName || 'Thulir Fee Disbursement',
    xml: thulirFeeXml,
  },
  {
    id: 'seed-thulir-dev',
    name: introspectBpmn(thulirDevXml).processName || 'Thulir Student Development',
    xml: thulirDevXml,
  },
  {
    id: 'seed-thulir-lifecycle',
    name: introspectBpmn(thulirLifecycleXml).processName || 'Thulir Student Lifecycle',
    xml: thulirLifecycleXml,
  },
];

const baseServices = {
  notifyApplicant(scope, callback) {
    const vars = scope.environment?.variables ?? {};
    callback(null, {
      sent: true,
      channel: 'email',
      to: vars.memberName || 'member',
      programme: vars.programme || 'the programme',
      at: now(),
    });
  },
  decisionIs(actual, expected) {
    return actual === expected;
  },
  provisionThulirStudent(scope, callback) {
    const vars = scope.environment?.variables ?? {};
    const memberId = vars.memberId || uuid();
    const thulirId = vars.thulirId || `TLR-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    vars.memberId = memberId;
    vars.thulirId = thulirId;
    vars.enrolmentProvisionedAt = now();
    callback(null, { memberId, thulirId, role: 'THULIR_STUDENT' });
  },
  notifyThulirApplicant(scope, callback) {
    const vars = scope.environment?.variables ?? {};
    callback(null, { sent: true, applicationNo: vars.applicationNo || 'unknown', at: now() });
  },
  flagThulirDecisionException(scope, callback) {
    const vars = scope.environment?.variables ?? {};
    callback(null, { flagged: true, applicationNo: vars.applicationNo || 'unknown', at: now() });
  },
  remindThulirHold(scope, callback) {
    const vars = scope.environment?.variables ?? {};
    callback(null, {
      sent: true,
      applicationNo: vars.applicationNo || 'unknown',
      followUpDate: vars.holdFollowUpDate || null,
      at: now(),
    });
  },
  notifyThulirSubmitted(scope, callback) {
    callback(null, { sent: true, stage: 'Submitted', at: now() });
  },
  notifyThulirCorrectionRequested(scope, callback) {
    callback(null, { sent: true, stage: 'CorrectionRequested', at: now() });
  },
  dispatchFieldVisitLinks(scope, callback) {
    callback(null, { dispatched: true, at: now() });
  },
  notifyThulirInterviewScheduled(scope, callback) {
    callback(null, { sent: true, stage: 'InterviewScheduled', at: now() });
  },
  notifyTrusteeRecommendationPending(scope, callback) {
    callback(null, { sent: true, stage: 'Recommended', at: now() });
  },
  notifyThulirOfferSent(scope, callback) {
    callback(null, { sent: true, stage: 'OfferSent', at: now() });
  },
  sendThulirSlaReminder(scope, callback) {
    callback(null, { sent: true, type: 'SLA', at: now() });
  },
};

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota errors */
  }
}

function loadCustomDefinitions() {
  return readStorage(DEFS_KEY, []);
}

function getAllDefinitions() {
  const custom = loadCustomDefinitions();
  const seeded = SEEDED_FILES.map((item) => ({
    ...item,
    createdAt: '2026-12-16T00:00:00.000Z',
  }));
  return [...custom, ...seeded];
}

function loadInstances() {
  const runs = readStorage(RUNS_KEY, []);
  return runs.map((r) =>
    r.status === 'running' && !runtimes.has(r.id) ? { ...r, status: 'interrupted', tasks: [] } : r
  );
}

function saveInstanceRecord(record) {
  const runs = loadInstances().filter((r) => r.id !== record.id);
  // Keep up to 40 recent runs in localStorage
  writeStorage(RUNS_KEY, [record, ...runs].slice(0, 40));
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
    log: (record.log || []).slice(-80),
    error: record.error || null,
  };
  if (withXml) result.xml = record.xml;
  return result;
}

function emitUpdate(record) {
  const pub = toPublic(record, true);
  for (const fn of subscribers) {
    try {
      fn(pub);
    } catch {
      /* noop */
    }
  }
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

function addUnique(list, value) {
  if (value && !list.includes(value)) list.push(value);
}

function commit(record) {
  saveInstanceRecord(record);
  emitUpdate(record);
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

function buildServicesForXml(xml, record) {
  const meta = introspectBpmn(xml);
  const resolved = { ...baseServices };
  for (const serviceName of meta.services) {
    if (typeof resolved[serviceName] === 'function') continue;
    resolved[serviceName] = (scope, callback) => {
      pushLog(record, 'simulate-service', { id: serviceName, name: `${serviceName} (simulated)` });
      callback(null, { simulated: true, service: serviceName, at: now() });
    };
  }
  return resolved;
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
    setTimeout(done, timeout);
  });
}

export const browserEngineApi = {
  subscribe(fn) {
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  },

  async definitions() {
    return getAllDefinitions();
  },

  async definition(id) {
    const def = getAllDefinitions().find((d) => d.id === id);
    if (!def) throw new Error('Definition not found.');
    return def;
  },

  async services() {
    return { services: Object.keys(baseServices) };
  },

  async createDefinition(name, xml) {
    const trimmed = String(name || '').trim();
    if (!trimmed) throw new Error('A workflow name is required.');
    if (!xml?.trim()) throw new Error('The BPMN XML is empty.');
    const parser = new Engine({ source: xml });
    const defs = await parser.getDefinitions();
    if (!defs.length) throw new Error('Invalid BPMN: no process definition found.');

    const record = {
      id: uuid(),
      name: trimmed.slice(0, 120),
      xml,
      createdAt: now(),
    };
    const custom = loadCustomDefinitions();
    writeStorage(DEFS_KEY, [record, ...custom]);
    return record;
  },

  async instances() {
    return loadInstances().map((r) => toPublic(r));
  },

  async instance(id) {
    const runtime = runtimes.get(id);
    if (runtime) return toPublic(runtime.record, true);
    const found = loadInstances().find((r) => r.id === id);
    if (!found) throw new Error('Run not found.');
    return toPublic(found, true);
  },

  async purgeInstances() {
    const runs = loadInstances();
    const kept = runs.filter((r) => r.status === 'running');
    writeStorage(RUNS_KEY, kept);
    return { deleted: runs.length - kept.length };
  },

  async startInstance(definitionId, variables = {}, options = {}) {
    const def = getAllDefinitions().find((d) => d.id === definitionId);
    if (!def) throw new Error('Workflow definition not found.');

    const simulateTimers = Boolean(options.simulateTimers);
    const defaultDuration = simulateTimers ? 'PT2S' : 'P7D';
    const meta = introspectBpmn(def.xml);
    const autoTimers = Object.fromEntries(meta.timerVariables.map((t) => [t, defaultDuration]));

    const instanceVariables = {
      screenSlaWindow: defaultDuration,
      fieldVisitSlaWindow: defaultDuration,
      approveSlaWindow: defaultDuration,
      offerWindow: defaultDuration,
      holdFollowUpWindow: defaultDuration,
      ...autoTimers,
      ...variables,
    };

    const record = {
      id: uuid(),
      definitionId: def.id,
      definitionName: def.name,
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
      error: null,
      xml: def.xml,
    };

    const runtime = {
      record,
      engine: null,
      execution: null,
      waiting: new Map(),
      onSettled: null,
    };

    runtimes.set(record.id, runtime);
    pushLog(record, 'start-process', null, { name: def.name });
    commit(record);

    const engine = new Engine({ name: record.definitionName, source: record.xml });
    runtime.engine = engine;
    engine.once('end', (execution) => {
      runtime.execution = execution;
      finish(runtime, 'completed');
    });
    engine.once('error', (err) => finish(runtime, 'failed', err));
    engine.once('stop', () => finish(runtime, 'stopped'));

    const listener = buildListener(runtime);
    const runServices = buildServicesForXml(record.xml, record);

    const settled = waitForSettled(runtime);
    engine
      .execute({ listener, variables: record.variables, services: runServices })
      .catch((err) => finish(runtime, 'failed', err));
    await settled;

    return toPublic(record, true);
  },

  async completeTask(instanceId, activityId, variables = {}) {
    const runtime = runtimes.get(instanceId);
    if (!runtime || runtime.record.status !== 'running') {
      throw new Error('This run is not active. It may have completed or been interrupted.');
    }

    const record = runtime.record;
    const task = record.tasks.find((t) => t.activityId === activityId);
    if (!task) throw new Error('That task is no longer open.');

    const { processId } = introspectBpmn(record.xml);
    if (processId === 'Process_ThulirApplicationRecruitment') {
      validateTaskCompletion(activityId, variables, record.variables);
    }

    Object.assign(record.variables, variables);
    if (runtime.execution?.environment?.variables) {
      Object.assign(runtime.execution.environment.variables, variables);
    }

    record.tasks = record.tasks.filter((t) => t.activityId !== activityId);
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
    } else if (runtime.engine?.execution) {
      runtime.engine.execution.signal({ id: activityId, ...payload });
    } else {
      throw new Error('The execution engine is not ready for this task.');
    }

    await new Promise((r) => setTimeout(r, 120));
    return toPublic(record, true);
  },

  async stopInstance(instanceId) {
    const runtime = runtimes.get(instanceId);
    if (!runtime || runtime.record.status !== 'running') {
      throw new Error('This run is not active.');
    }
    pushLog(runtime.record, 'stop-requested', null);
    runtime.engine?.stop();
    finish(runtime, 'stopped');
    return toPublic(runtime.record, true);
  },

  async sampleXml() {
    return sampleXml;
  },
};
