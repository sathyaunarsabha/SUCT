import express from 'express';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Engine } from 'bpmn-engine';

import * as store from './db.js';
import { introspectBpmn } from '../shared/bpmn-introspect.js';
import {
  bus,
  completeTask,
  HttpError,
  recoverInstances,
  startInstance,
  stopInstance,
  toPublic,
} from './process-manager.js';
import { services } from './services.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const samplePath = path.resolve(here, '..', 'shared', 'sample-process.bpmn');
const thulirPath = path.resolve(here, '..', 'shared', 'thulir-application-recruitment-fixed.bpmn');
const distDir = path.resolve(here, '..', 'dist');
const port = Number(process.env.PORT || 3001);

const sampleXml = readFileSync(samplePath, 'utf8');
const thulirXml = readFileSync(thulirPath, 'utf8');

if (store.countDefinitions() === 0) {
  store.createDefinition({
    id: randomUUID(),
    name: 'Member Enrolment Approval',
    xml: sampleXml,
    createdAt: new Date().toISOString(),
  });
  console.log('[seed] created "Member Enrolment Approval" workflow');
}

const existingThulir = store
  .listDefinitions()
  .find((definition) => definition.name === 'Thulir Application Recruitment');

if (!existingThulir) {
  store.createDefinition({
    id: randomUUID(),
    name: 'Thulir Application Recruitment',
    xml: thulirXml,
    createdAt: new Date().toISOString(),
  });
  console.log('[seed] created "Thulir Application Recruitment" workflow');
} else if (existingThulir.xml !== thulirXml) {
  store.updateDefinitionXml(existingThulir.id, thulirXml);
  console.log('[seed] updated "Thulir Application Recruitment" workflow XML');
}

// Auto-seed any additional .bpmn files placed in shared/ (e.g. fee disbursement, student lifecycle).
const sharedDir = path.resolve(here, '..', 'shared');
const reservedFiles = new Set([
  'sample-process.bpmn',
  'thulir-application-recruitment-fixed.bpmn',
  'thulir-application-recruitment.bpmn',
]);
for (const file of readdirSync(sharedDir)) {
  if (!file.endsWith('.bpmn') || file.endsWith('_old.bpmn') || reservedFiles.has(file)) continue;
  const xml = readFileSync(path.join(sharedDir, file), 'utf8');
  const meta = introspectBpmn(xml);
  const name = meta.processName || file.replace(/\.bpmn$/i, '');
  const existing = store.listDefinitions().find((d) => d.name === name);
  if (!existing) {
    store.createDefinition({
      id: randomUUID(),
      name,
      xml,
      createdAt: new Date().toISOString(),
    });
    console.log(`[seed] created "${name}" workflow from ${file}`);
  } else if (existing.xml !== xml) {
    store.updateDefinitionXml(existing.id, xml);
    console.log(`[seed] updated "${name}" workflow XML from ${file}`);
  }
}

const app = express();
app.use(express.json({ limit: '8mb' }));

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'suct-workflow',
    time: new Date().toISOString(),
  });
});

app.get('/api/sample', (req, res) => {
  res.type('application/xml').send(sampleXml);
});

app.get('/api/services', (req, res) => {
  res.json({ services: Object.keys(services) });
});

app.get('/api/definitions', (req, res) => {
  res.json(store.listDefinitions());
});

app.get('/api/definitions/:id', (req, res) => {
  const definition = store.getDefinition(req.params.id);
  if (!definition) throw new HttpError(404, 'Definition not found.');
  res.json(definition);
});

app.post('/api/definitions', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const xml = typeof req.body?.xml === 'string' ? req.body.xml : '';

  if (!name) throw new HttpError(400, 'A workflow name is required.');
  if (!xml.trim()) throw new HttpError(400, 'The BPMN XML is empty.');
  if (!xml.includes('process')) throw new HttpError(400, 'The XML does not look like a BPMN process.');

  try {
    const parser = new Engine({ source: xml });
    const definitions = await parser.getDefinitions();
    if (!definitions.length) throw new Error('No BPMN definition found.');
  } catch (error) {
    throw new HttpError(400, `Invalid BPMN: ${error.message}`);
  }

  const definition = store.createDefinition({
    id: randomUUID(),
    name: name.slice(0, 120),
    xml,
    createdAt: new Date().toISOString(),
  });

  res.status(201).json(definition);
});

app.get('/api/instances', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  res.json(store.listInstances(limit).map((record) => toPublic(record)));
});

app.delete('/api/instances', (req, res) => {
  const deleted = store.purgeFinishedInstances();
  res.json({ deleted });
});

app.get('/api/instances/:id', (req, res) => {
  const record = store.getInstance(req.params.id);
  if (!record) throw new HttpError(404, 'Run not found.');
  res.json(toPublic(record, true));
});

app.post('/api/instances', async (req, res) => {
  const definitionId = String(req.body?.definitionId || '');
  const variables = req.body?.variables ?? {};
  const simulateTimers = Boolean(req.body?.simulateTimers);

  if (!definitionId) throw new HttpError(400, 'definitionId is required.');
  if (typeof variables !== 'object' || Array.isArray(variables) || variables === null) {
    throw new HttpError(400, 'variables must be a JSON object.');
  }

  const instance = await startInstance({ definitionId, variables, simulateTimers });
  res.status(201).json(instance);
});

app.post('/api/instances/:id/tasks/:activityId/complete', async (req, res) => {
  const variables = req.body?.variables ?? {};
  if (typeof variables !== 'object' || Array.isArray(variables) || variables === null) {
    throw new HttpError(400, 'variables must be a JSON object.');
  }

  const instance = await completeTask(req.params.id, req.params.activityId, variables);
  res.json(instance);
});

app.post('/api/instances/:id/stop', (req, res) => {
  const instance = stopInstance(req.params.id);
  res.json(instance);
});

app.get('/api/tasks', (req, res) => {
  const tasks = store
    .listInstances(200)
    .filter((record) => record.status === 'running')
    .flatMap((record) =>
      record.tasks.map((task) => ({
        ...task,
        instanceId: record.id,
        definitionName: record.definitionName,
        variables: record.variables,
      }))
    );

  res.json(tasks);
});

app.get('/api/services', (req, res) => {
  res.json({ services: Object.keys(services) });
});

app.get('/api/events', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write('retry: 3000\n\n');

  const onInstance = (instance) => {
    res.write(`data: ${JSON.stringify({ kind: 'instance', instance })}\n\n`);
  };

  bus.on('instance', onInstance);

  const heartbeat = setInterval(() => {
    res.write(': ping\n\n');
  }, 25000);
  heartbeat.unref?.();

  req.on('close', () => {
    clearInterval(heartbeat);
    bus.off('instance', onInstance);
  });
});

if (existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use((error, req, res, next) => {
  const status = error.status || (error.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500) console.error(error);
  res.status(status).json({
    error: error.message || 'Internal server error.',
  });
});

await recoverInstances();

app.listen(port, () => {
  console.log(`[api] SUCT workflow engine listening on http://localhost:${port}`);
});
