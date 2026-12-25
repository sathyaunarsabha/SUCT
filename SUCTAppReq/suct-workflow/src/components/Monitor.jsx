import { useEffect, useMemo, useState } from 'react';

import { api, downloadText } from '../api.js';
import { introspectBpmn } from '../../shared/bpmn-introspect.js';
import BpmnViewer from './BpmnViewer.jsx';

const DEMO_VARIABLES = {
  UserTask_Verify: { verified: true },
  UserTask_Review: { approved: true },

  // Thulir application recruitment. `resumeStage` records the stage a task is
  // leaving, so Application On Hold can resume at the same point.
  UserTask_Screen: { screenOutcome: 'shortlist', decisionReason: '', resumeStage: 'Submitted' },
  UserTask_ScheduleFieldVisit: {
    fieldVisitScheduleOutcome: 'scheduled',
    decisionReason: '',
    resumeStage: 'ShortListed',
  },
  // Field visitor submits evaluations; the Coordinator reviews them next.
  UserTask_RecordFieldVisit: {
    fieldVisitRecordOutcome: 'evaluated',
    decisionReason: '',
    resumeStage: 'FieldVisitScheduled',
  },
  UserTask_ReviewFieldVisit: {
    fieldVisitOutcome: 'passed',
    decisionReason: '',
    resumeStage: 'FieldVisitEvaluated',
  },
  UserTask_ScheduleInterview: {
    interviewScheduleOutcome: 'scheduled',
    decisionReason: '',
    resumeStage: 'FieldVisited',
  },
  // Complete the interview first, then record the Lead decision separately.
  UserTask_RecordInterview: {
    interviewRecordOutcome: 'completed',
    interviewNotes: 'Structured interview notes recorded.',
    decisionReason: '',
    resumeStage: 'InterviewScheduled',
  },
  UserTask_LeadDecision: {
    interviewOutcome: 'recommend',
    decisionReason: '',
    resumeStage: 'Interviewed',
  },
  UserTask_WaitlistReview: {
    waitlistOutcome: 'recommend',
    waitlistRank: '1',
    decisionReason: '',
    resumeStage: 'Waitlisted',
  },
  UserTask_RejectChecker: {
    rejectCheckerOutcome: 'confirm_reject',
    decisionReason: '',
    resumeStage: 'Interviewed',
  },
  UserTask_Approve: { approvalOutcome: 'approve', decisionReason: '', resumeStage: 'Recommended' },
  UserTask_OfferAcceptance: { offerOutcome: 'accept', offerTermsVersion: '2026-1' },
  UserTask_ApplicationOnHold: {
    holdAction: 'resume',
    holdReason: 'Follow-up completed',
    holdFollowUpDate: '',
  },
  UserTask_ResolveResumeStage: { resumeStage: 'Submitted', decisionReason: 'Corrected resume stage' },
};

const STATUS_LABELS = {
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
  stopped: 'Stopped',
  interrupted: 'Interrupted',
};

function formatRelative(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(iso).toLocaleString();
}

function shortId(id) {
  return String(id).slice(0, 8);
}

export default function Monitor({
  definitions,
  instances,
  selectedId,
  detail,
  preferredDefinitionId,
  onSelect,
  onStarted,
  onInstanceUpdated,
  onRefresh,
  setNotice,
  setError,
}) {
  const [stopping, setStopping] = useState(false);

  const detailMeta = useMemo(() => (detail?.xml ? introspectBpmn(detail.xml) : null), [detail?.xml]);

  const markers = useMemo(() => {
    if (!detail) return null;
    return {
      waiting: (detail.tasks || []).map((task) => task.activityId),
      active: detail.activeIds || [],
      completed: detail.completedIds || [],
      taken: detail.takenFlows || [],
    };
  }, [detail]);

  async function stopRun() {
    if (!detail) return;
    setStopping(true);
    try {
      const updated = await api.stopInstance(detail.id);
      onInstanceUpdated(updated);
      setNotice('Run stopped.');
    } catch (error) {
      setError(error.message);
    } finally {
      setStopping(false);
    }
  }

  async function completeTask(task, variables) {
    const updated = await api.completeTask(detail.id, task.activityId, variables);
    onInstanceUpdated(updated);
    setNotice(`Completed “${task.name}”.`);
  }

  function downloadBpmn() {
    if (!detail) return;
    const safeName = detail.definitionName.replace(/[^\w.-]+/g, '-');
    downloadText(`${safeName}-${shortId(detail.id)}.bpmn`, detail.xml);
  }

  async function purgeRuns() {
    try {
      const { deleted } = await api.purgeInstances();
      await onRefresh();
      setNotice(deleted ? `Cleared ${deleted} finished run${deleted === 1 ? '' : 's'}.` : 'No finished runs to clear.');
    } catch (error) {
      setError(error.message);
    }
  }

  return (
    <div className="monitor">
      <aside className="runs-pane">
        <div className="pane-head">
          <h2>Runs</h2>
          <div className="pane-head-actions">
            <span className="muted">{instances.length}</span>
            <button type="button" className="btn ghost small" onClick={onRefresh}>
              Refresh
            </button>
            {instances.some((r) => r.status !== 'running') && (
              <button type="button" className="btn ghost small" onClick={purgeRuns} title="Remove completed, failed, and stopped runs">
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="pane-scroll">
          {instances.length === 0 && (
            <p className="muted pad">
              No runs yet. Start one from the panel on the right.
            </p>
          )}

          {instances.map((run) => {
            const open = run.tasks?.length || 0;
            return (
              <button
                type="button"
                key={run.id}
                className={`run-item ${run.id === selectedId ? 'selected' : ''}`}
                onClick={() => onSelect(run.id)}
              >
                <div className="run-item-top">
                  <span className={`badge ${run.status}`}>{STATUS_LABELS[run.status] || run.status}</span>
                  <span className="run-time">{formatRelative(run.startedAt)}</span>
                </div>
                <div className="run-name">{run.definitionName}</div>
                <div className="run-meta">
                  <span className="mono">{shortId(run.id)}</span>
                  {open > 0 && <span className="task-pill">{open} task{open > 1 ? 's' : ''}</span>}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      <section className="viewer-pane">
        {!detail ? (
          <div className="empty-state">
            {selectedId ? 'Loading run…' : 'Select a run to see its live diagram.'}
          </div>
        ) : (
          <>
            <div className="viewer-head">
              <div className="viewer-title">
                <span className={`badge ${detail.status}`}>
                  {STATUS_LABELS[detail.status] || detail.status}
                </span>
                <div>
                  <h2>{detail.definitionName}</h2>
                  <p>
                    Run <code>{shortId(detail.id)}</code> · started {formatRelative(detail.startedAt)}
                    {detail.endedAt ? ` · ended ${formatRelative(detail.endedAt)}` : ''}
                  </p>
                </div>
              </div>
              <div className="viewer-actions">
                <button type="button" className="btn ghost small" onClick={downloadBpmn}>
                  Download BPMN
                </button>
                {detail.status === 'running' && (
                  <button
                    type="button"
                    className="btn danger small"
                    onClick={stopRun}
                    disabled={stopping}
                  >
                    {stopping ? 'Stopping…' : 'Stop run'}
                  </button>
                )}
              </div>
            </div>

            <div className="viewer-canvas">
              {detail.xml && <BpmnViewer xml={detail.xml} markers={markers} />}
            </div>

            <div className="viewer-legend">
              <span><i className="legend-dot active" /> Active step</span>
              <span><i className="legend-dot waiting" /> Waiting for user</span>
              <span><i className="legend-dot completed" /> Completed</span>
              <span><i className="legend-line" /> Path taken</span>
            </div>
          </>
        )}
      </section>

      <aside className="side-pane">
        <StartRunForm
          definitions={definitions}
          preferredDefinitionId={preferredDefinitionId}
          onStarted={onStarted}
        />

        {detail && (
          <section className={`panel outcome-card ${detail.status}`}>
            <div className="panel-head">
              <h3>{detail.status === 'completed' ? 'Final status' : 'Current status'}</h3>
              <span className={`badge ${detail.status}`}>
                {STATUS_LABELS[detail.status] || detail.status}
              </span>
            </div>
            {detail.status === 'completed' && (
              <p className="outcome-title">
                {detail.endEvent?.name || 'Process completed'}
                {detail.endEvent?.id && <code className="outcome-id">{detail.endEvent.id}</code>}
              </p>
            )}
            {detail.status === 'running' && (
              <p className="outcome-title">
                {detail.tasks?.length
                  ? `Waiting on ${detail.tasks
                      .map((t) => detailMeta?.userTasks?.[t.activityId]?.lane || t.name)
                      .join(', ')}`
                  : 'Engine executing automatic step…'}
              </p>
            )}
            {detail.status === 'failed' && (
              <p className="inline-error">{detail.error || 'Execution failed.'}</p>
            )}
            {detail.variables?.thulirId && (
              <p className="outcome-meta">
                Thulir ID: <code>{detail.variables.thulirId}</code>
              </p>
            )}
          </section>
        )}

        <section className="panel">
          <div className="panel-head">
            <h3>Open tasks</h3>
            <span className="muted">{detail?.tasks?.length || 0}</span>
          </div>

          {!detail || detail.tasks?.length === 0 ? (
            <p className="muted">
              {detail?.status === 'running'
                ? 'No open tasks. The engine may be running an automatic step.'
                : 'No open tasks for this run.'}
            </p>
          ) : (
            detail.tasks.map((task) => (
              <TaskCard
                key={`${detail.id}-${task.activityId}`}
                task={task}
                taskMeta={detailMeta?.userTasks?.[task.activityId] || null}
                disabled={detail.status !== 'running'}
                onComplete={completeTask}
              />
            ))
          )}
        </section>

        {detail && (
          <JourneyPanel detail={detail} detailMeta={detailMeta} />
        )}

        <section className="panel">
          <div className="panel-head">
            <h3>Variables</h3>
          </div>
          <pre className="code-block">
            {detail ? JSON.stringify(detail.variables ?? {}, null, 2) : '{}'}
          </pre>
        </section>

        {detail && (
          <details className="panel log-panel">
            <summary>Event log ({detail.log?.length || 0})</summary>
            <div className="log-list">
              {[...(detail.log || [])].reverse().slice(0, 40).map((entry, index) => (
                <div className="log-row" key={`${entry.at}-${entry.type}-${index}`}>
                  <span className="log-time">
                    {new Date(entry.at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                  <span className={`log-type ${entry.type}`}>{entry.type}</span>
                  <span className="log-name">{entry.name || entry.id || ''}</span>
                </div>
              ))}
            </div>
          </details>
        )}
      </aside>
    </div>
  );
}

function JourneyPanel({ detail, detailMeta }) {
  const steps = useMemo(() => {
    const items = [];
    for (const entry of detail?.log || []) {
      if (entry.type === 'complete-task') {
        const lane = detailMeta?.userTasks?.[entry.id]?.lane || null;
        const vars = entry.variables || {};
        const summary = Object.entries(vars)
          .filter(([, v]) => v !== '' && v !== null && v !== undefined)
          .map(([k, v]) => `${humanizeLabel(k)}: ${v}`)
          .join(' · ');
        items.push({
          key: `${entry.at}-${entry.id}`,
          kind: 'user',
          lane,
          title: entry.name || entry.id,
          summary: summary || 'Completed',
          at: entry.at,
        });
      } else if (entry.type === 'simulate-service') {
        items.push({
          key: `${entry.at}-${entry.id}`,
          kind: 'service',
          lane: 'Engine (Simulated)',
          title: entry.name || entry.id,
          summary: 'Auto-simulated service step',
          at: entry.at,
        });
      } else if (entry.type === 'end' && detailMeta?.endEvents?.[entry.id]) {
        const endEv = detailMeta.endEvents[entry.id];
        items.push({
          key: `${entry.at}-${entry.id}`,
          kind: 'end',
          lane: endEv.lane || 'Outcome',
          title: endEv.name || endEv.id,
          summary: 'Final outcome reached',
          at: entry.at,
        });
      }
    }
    return items;
  }, [detail?.log, detailMeta]);

  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Journey</h3>
        <span className="muted">{steps.length} step{steps.length === 1 ? '' : 's'}</span>
      </div>
      {steps.length === 0 ? (
        <p className="muted">No completed steps yet. Complete an open task above to trace the journey.</p>
      ) : (
        <ol className="journey-list">
          {steps.map((step, index) => (
            <li key={step.key} className={`journey-item ${step.kind}`}>
              <span className="journey-num">{index + 1}</span>
              <div className="journey-body">
                <div className="journey-top">
                  <strong>{step.title}</strong>
                  {step.lane && <span className="badge lane">{step.lane}</span>}
                </div>
                <p className="journey-sub">{step.summary}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function humanizeLabel(key = '') {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
}

function StartRunForm({ definitions, preferredDefinitionId, onStarted }) {
  const [showAllVersions, setShowAllVersions] = useState(false);

  const visibleDefinitions = useMemo(() => {
    if (showAllVersions) return definitions;
    const seen = new Set();
    return definitions.filter((d) => {
      if (seen.has(d.name)) return false;
      seen.add(d.name);
      return true;
    });
  }, [definitions, showAllVersions]);

  const [definitionId, setDefinitionId] = useState(
    preferredDefinitionId || visibleDefinitions[0]?.id || ''
  );
  const [mode, setMode] = useState('form');
  const [simulateTimers, setSimulateTimers] = useState(false);
  const [formValues, setFormValues] = useState({
    memberName: 'Asha',
    programme: 'Thulir',
    applicationNo: 'TLR-APP-2026-0001',
  });
  const [variablesText, setVariablesText] = useState(
    '{\n  "memberName": "Asha",\n  "programme": "Thulir",\n  "applicationNo": "TLR-APP-2026-0001"\n}'
  );
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (preferredDefinitionId) setDefinitionId(preferredDefinitionId);
  }, [preferredDefinitionId]);

  useEffect(() => {
    if (!definitions.some((definition) => definition.id === definitionId)) {
      setDefinitionId(definitions[0]?.id || '');
    }
  }, [definitions, definitionId]);

  const selectedDef = useMemo(
    () => definitions.find((d) => d.id === definitionId) || null,
    [definitions, definitionId]
  );

  const defMeta = useMemo(() => (selectedDef?.xml ? introspectBpmn(selectedDef.xml) : null), [selectedDef?.xml]);

  async function start(event) {
    event.preventDefault();
    setFormError('');

    if (!definitionId) {
      setFormError('Save a workflow definition first.');
      return;
    }

    let variables;
    if (mode === 'json') {
      try {
        variables = JSON.parse(variablesText || '{}');
      } catch {
        setFormError('Variables must be valid JSON.');
        return;
      }
      if (typeof variables !== 'object' || Array.isArray(variables) || variables === null) {
        setFormError('Variables must be a JSON object.');
        return;
      }
    } else {
      variables = { ...formValues };
      if (defMeta?.processName && !variables.programme) {
        variables.programme = defMeta.processName;
      }
    }

    setBusy(true);
    try {
      const instance = await api.startInstance(definitionId, variables, { simulateTimers });
      onStarted(instance);
    } catch (startError) {
      setFormError(startError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel start-panel" onSubmit={start}>
      <div className="panel-head">
        <h3>Start a run</h3>
        <div className="mode-toggle">
          <button
            type="button"
            className={`mode-btn ${mode === 'form' ? 'active' : ''}`}
            onClick={() => setMode('form')}
          >
            Form
          </button>
          <button
            type="button"
            className={`mode-btn ${mode === 'json' ? 'active' : ''}`}
            onClick={() => {
              setVariablesText(JSON.stringify(formValues, null, 2));
              setMode('json');
            }}
          >
            JSON
          </button>
        </div>
      </div>

      <label className="field">
        <div className="field-row">
          <span>Workflow definition</span>
          {definitions.length > visibleDefinitions.length && (
            <button
              type="button"
              className="link-btn"
              onClick={() => setShowAllVersions((v) => !v)}
            >
              {showAllVersions ? 'Latest only' : `Show all (${definitions.length})`}
            </button>
          )}
        </div>
        <select
          className="input"
          value={definitionId}
          onChange={(event) => setDefinitionId(event.target.value)}
        >
          {(showAllVersions ? definitions : visibleDefinitions).map((definition) => (
            <option key={definition.id} value={definition.id}>
              {definition.name}
              {showAllVersions ? ` — ${new Date(definition.createdAt).toLocaleString()}` : ''}
            </option>
          ))}
        </select>
      </label>

      {defMeta && (
        <>
          <div className="meta-pills">
            <span className="meta-pill">{defMeta.lanes.length || 1} role{defMeta.lanes.length === 1 ? '' : 's'}</span>
            <span className="meta-pill">{Object.keys(defMeta.userTasks).length} user tasks</span>
            <span className="meta-pill">{defMeta.services.length} services</span>
            {defMeta.timerVariables.length > 0 && (
              <span className="meta-pill">{defMeta.timerVariables.length} timers</span>
            )}
          </div>

          <details className="overview-box">
            <summary>Workflow overview (roles &amp; outcomes)</summary>
            <div className="overview-content">
              {defMeta.lanes.length > 0 && (
                <div>
                  <strong>Roles:</strong>{' '}
                  {defMeta.lanes.map((l) => l.name).join(' · ')}
                </div>
              )}
              {Object.keys(defMeta.endEvents).length > 0 && (
                <div>
                  <strong>Possible outcomes:</strong>{' '}
                  {Object.values(defMeta.endEvents).map((e) => e.name).join(' · ')}
                </div>
              )}
            </div>
          </details>
        </>
      )}

      {mode === 'form' ? (
        <>
          <div className="sim-grid">
            <label className="field">
              <span>Member / Applicant</span>
              <input
                className="input"
                value={formValues.memberName || ''}
                onChange={(e) => setFormValues((v) => ({ ...v, memberName: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Reference / App No</span>
              <input
                className="input"
                value={formValues.applicationNo || ''}
                onChange={(e) => setFormValues((v) => ({ ...v, applicationNo: e.target.value }))}
              />
            </label>
            {(defMeta?.dataVariables || [])
              .filter((k) => !['data', 'memberName', 'applicationNo', 'programme'].includes(k))
              .map((varName) => (
                <label className="field" key={varName}>
                  <span>{humanizeLabel(varName)}</span>
                  <input
                    className="input"
                    value={formValues[varName] ?? ''}
                    onChange={(e) => setFormValues((v) => ({ ...v, [varName]: e.target.value }))}
                  />
                </label>
              ))}
          </div>

          {defMeta?.timerVariables?.length > 0 && (
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={simulateTimers}
                onChange={(e) => setSimulateTimers(e.target.checked)}
              />
              <span>Fast-forward timers (2s instead of 7 days for BA demo)</span>
            </label>
          )}
        </>
      ) : (
        <label className="field">
          <span>Start variables (JSON)</span>
          <textarea
            className="input"
            rows={4}
            spellCheck={false}
            value={variablesText}
            onChange={(event) => setVariablesText(event.target.value)}
          />
        </label>
      )}

      {formError && <p className="inline-error">{formError}</p>}

      <button type="submit" className="btn primary full" disabled={busy}>
        {busy ? 'Starting…' : 'Start simulation'}
      </button>
    </form>
  );
}

function TaskCard({ task, taskMeta, disabled, onComplete }) {
  const defaults = useMemo(() => DEMO_VARIABLES[task.activityId] || {}, [task.activityId]);
  const choices = taskMeta?.choices || [];
  const hasVisualControls = choices.length > 0 || (task.outputs?.length || 0) > 0;

  const [mode, setMode] = useState(hasVisualControls ? 'form' : 'json');
  const [formState, setFormState] = useState(() => {
    const initial = { ...defaults };
    for (const choice of choices) {
      if (initial[choice.field] === undefined && choice.values.length > 0) {
        initial[choice.field] = choice.values[0];
      }
    }
    return initial;
  });
  const [text, setText] = useState(JSON.stringify(defaults, null, 2));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const choiceFields = new Set(choices.map((c) => c.field));
  const extraOutputs = (task.outputs || []).filter((o) => !choiceFields.has(o.name));

  async function submit(event) {
    event.preventDefault();
    setError('');

    let variables;
    if (mode === 'json') {
      try {
        variables = JSON.parse(text || '{}');
      } catch {
        setError('Enter valid JSON.');
        return;
      }
      if (typeof variables !== 'object' || Array.isArray(variables) || variables === null) {
        setError('Use a JSON object, e.g. { "approved": true }.');
        return;
      }
    } else {
      variables = { ...formState };
    }

    setBusy(true);
    try {
      await onComplete(task, variables);
    } catch (completionError) {
      setError(completionError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="task-card" onSubmit={submit}>
      <div className="task-card-head">
        <div>
          <h4>{task.name}</h4>
          <p>
            <code>{task.activityId}</code> · waiting since {formatRelative(task.createdAt)}
          </p>
        </div>
        <div className="task-badges">
          {taskMeta?.lane && <span className="badge lane">{taskMeta.lane}</span>}
          <button
            type="button"
            className="mode-btn small"
            onClick={() => {
              if (mode === 'form') setText(JSON.stringify(formState, null, 2));
              setMode(mode === 'form' ? 'json' : 'form');
            }}
          >
            {mode === 'form' ? 'JSON' : 'Form'}
          </button>
        </div>
      </div>

      {mode === 'form' && hasVisualControls ? (
        <div className="task-form-fields">
          {choices.map((choice) => (
            <div className="field" key={choice.field}>
              <span>{humanizeLabel(choice.field)}</span>
              {choice.values.length <= 6 ? (
                <div className="choice-pills">
                  {choice.values.map((val) => (
                    <button
                      type="button"
                      key={val}
                      className={`choice-pill ${formState[choice.field] === val ? 'selected' : ''}`}
                      onClick={() => setFormState((s) => ({ ...s, [choice.field]: val }))}
                    >
                      {val.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              ) : (
                <select
                  className="input"
                  value={formState[choice.field] || ''}
                  onChange={(e) => setFormState((s) => ({ ...s, [choice.field]: e.target.value }))}
                >
                  {choice.values.map((val) => (
                    <option key={val} value={val}>
                      {val}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}

          {extraOutputs.map((out) => (
            <label className="field" key={out.id}>
              <span>{humanizeLabel(out.name)}</span>
              <input
                className="input"
                placeholder={`Optional ${humanizeLabel(out.name).toLowerCase()}`}
                value={formState[out.name] ?? ''}
                onChange={(e) => setFormState((s) => ({ ...s, [out.name]: e.target.value }))}
              />
            </label>
          ))}
        </div>
      ) : (
        <label className="field">
          <span>Variables returned to the process (JSON)</span>
          <textarea
            className="input"
            rows={4}
            spellCheck={false}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
      )}
      {error && <p className="inline-error">{error}</p>}

      <button type="submit" className="btn primary" disabled={busy || disabled}>
        {busy ? 'Completing…' : 'Complete task'}
      </button>
    </form>
  );
}
