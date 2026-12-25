import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.SUCT_DATA_DIR || path.join(here, 'data');
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, 'suct-workflow.db'));

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS definitions (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    xml        TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS instances (
    id              TEXT PRIMARY KEY,
    definition_id   TEXT NOT NULL,
    definition_name TEXT NOT NULL,
    status          TEXT NOT NULL,
    started_at      TEXT NOT NULL,
    ended_at        TEXT,
    data            TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_instances_started
    ON instances (started_at DESC);

  CREATE INDEX IF NOT EXISTS idx_instances_status
    ON instances (status);
`);

const listDefinitionsStmt = db.prepare(
  'SELECT id, name, xml, created_at FROM definitions ORDER BY created_at DESC, rowid DESC'
);
const getDefinitionStmt = db.prepare(
  'SELECT id, name, xml, created_at FROM definitions WHERE id = ?'
);
const insertDefinitionStmt = db.prepare(
  'INSERT INTO definitions (id, name, xml, created_at) VALUES (?, ?, ?, ?)'
);
const updateDefinitionXmlStmt = db.prepare(
  'UPDATE definitions SET xml = ? WHERE id = ?'
);
const countDefinitionsStmt = db.prepare('SELECT COUNT(*) AS count FROM definitions');

const listInstancesStmt = db.prepare(
  'SELECT id, definition_id, definition_name, status, started_at, ended_at, data FROM instances ORDER BY started_at DESC'
);
const getInstanceStmt = db.prepare(
  'SELECT id, definition_id, definition_name, status, started_at, ended_at, data FROM instances WHERE id = ?'
);
const runningInstancesStmt = db.prepare(
  "SELECT id, definition_id, definition_name, status, started_at, ended_at, data FROM instances WHERE status = 'running' ORDER BY started_at"
);
const saveInstanceStmt = db.prepare(`
  INSERT INTO instances (id, definition_id, definition_name, status, started_at, ended_at, data)
  VALUES (?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    status     = excluded.status,
    ended_at   = excluded.ended_at,
    data       = excluded.data
`);

function definitionRow(row) {
  return {
    id: row.id,
    name: row.name,
    xml: row.xml,
    createdAt: row.created_at,
  };
}

function instanceRow(row) {
  const data = JSON.parse(row.data);
  return {
    id: row.id,
    definitionId: row.definition_id,
    definitionName: row.definition_name,
    status: row.status,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    ...data,
  };
}

export function listDefinitions() {
  return listDefinitionsStmt.all().map(definitionRow);
}

export function getDefinition(id) {
  const row = getDefinitionStmt.get(id);
  return row ? definitionRow(row) : null;
}

export function createDefinition(record) {
  insertDefinitionStmt.run(record.id, record.name, record.xml, record.createdAt);
  return getDefinition(record.id);
}

export function updateDefinitionXml(id, xml) {
  updateDefinitionXmlStmt.run(xml, id);
  return getDefinition(id);
}

export function countDefinitions() {
  return countDefinitionsStmt.get().count;
}

export function listInstances(limit = 50) {
  return listInstancesStmt.all().slice(0, limit).map(instanceRow);
}

export function getInstance(id) {
  const row = getInstanceStmt.get(id);
  return row ? instanceRow(row) : null;
}

export function listRunningInstances() {
  return runningInstancesStmt.all().map(instanceRow);
}

export function purgeFinishedInstances() {
  const info = db.prepare("DELETE FROM instances WHERE status != 'running'").run();
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  return info.changes || 0;
}

export function saveInstance(record) {
  const data = JSON.stringify({
    xml: record.xml,
    variables: record.variables || {},
    activeIds: record.activeIds || [],
    completedIds: record.completedIds || [],
    takenFlows: record.takenFlows || [],
    tasks: record.tasks || [],
    log: record.log || [],
    engineState: record.engineState || null,
    error: record.error || null,
  });

  saveInstanceStmt.run(
    record.id,
    record.definitionId,
    record.definitionName,
    record.status,
    record.startedAt,
    record.endedAt ?? null,
    data
  );
}
