import { useEffect, useRef, useState } from 'react';

import { api } from './api.js';
import Designer from './components/Designer.jsx';
import Monitor from './components/Monitor.jsx';

export default function App() {
  const [tab, setTab] = useState('design');
  const [definitions, setDefinitions] = useState([]);
  const [instances, setInstances] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [preferredDefinitionId, setPreferredDefinitionId] = useState(null);
  const [connection, setConnection] = useState('connecting');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;

  // Initial data.
  useEffect(() => {
    let cancelled = false;

    Promise.all([api.definitions(), api.instances()])
      .then(([defs, runs]) => {
        if (cancelled) return;
        setDefinitions(defs);
        setInstances(runs);
        if (runs.length > 0) setSelectedId(runs[0].id);
        if (defs.length > 0) setPreferredDefinitionId(defs[0].id);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Live execution feed (in-browser engine).
  useEffect(() => {
    setConnection('live');
    return api.subscribe((instance) => {
      setInstances((previous) => {
        const index = previous.findIndex((item) => item.id === instance.id);
        if (index === -1) return [instance, ...previous];
        const next = previous.slice();
        next[index] = { ...previous[index], ...instance };
        return next;
      });

      if (instance.id === selectedRef.current) {
        setDetail((previous) =>
          previous && previous.id === instance.id ? { ...previous, ...instance } : previous
        );
      }
    });
  }, []);

  // Full record (with BPMN XML) for the selected run.
  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return undefined;
    }

    let cancelled = false;
    api
      .instance(selectedId)
      .then((record) => {
        if (cancelled) return;
        setDetail((previous) =>
          previous && previous.id === record.id ? { ...record, ...previous } : record
        );
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const openTasks = instances.reduce((total, run) => total + (run.tasks?.length || 0), 0);

  function handleSaved(definition) {
    setDefinitions((previous) => [definition, ...previous.filter((item) => item.id !== definition.id)]);
    setPreferredDefinitionId(definition.id);
    setNotice(`Saved “${definition.name}” as a new version.`);
  }

  function handleOpenRun(definition) {
    setPreferredDefinitionId(definition.id);
    setTab('run');
  }

  function handleStarted(instance) {
    setInstances((previous) => [instance, ...previous.filter((item) => item.id !== instance.id)]);
    setDetail((previous) =>
      previous && previous.id === instance.id ? { ...previous, ...instance } : instance
    );
    setSelectedId(instance.id);
    setTab('run');
    setNotice(`Started “${instance.definitionName}”.`);
  }

  function handleInstanceUpdated(instance) {
    setInstances((previous) => {
      const found = previous.some((item) => item.id === instance.id);
      if (!found) return [instance, ...previous];
      return previous.map((item) => (item.id === instance.id ? { ...item, ...instance } : item));
    });
    setDetail((previous) =>
      previous && previous.id === instance.id ? { ...previous, ...instance } : previous
    );
  }

  async function refreshInstances() {
    try {
      const runs = await api.instances();
      setInstances(runs);
      if (!selectedRef.current && runs.length > 0) setSelectedId(runs[0].id);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <div className="brand-mark">S</div>
          <div>
            <h1>SUCT Workflow Studio</h1>
            <p>BPMN designer · In-browser simulation engine</p>
          </div>
        </div>

        <nav className="tabs" aria-label="Main">
          <button
            type="button"
            className={`tab ${tab === 'design' ? 'active' : ''}`}
            onClick={() => setTab('design')}
          >
            Design
          </button>
          <button
            type="button"
            className={`tab ${tab === 'run' ? 'active' : ''}`}
            onClick={() => setTab('run')}
          >
            Run &amp; monitor
            {openTasks > 0 && <span className="tab-count">{openTasks}</span>}
          </button>
        </nav>

        <div className="header-right">
          <span className={`conn-dot ${connection}`} />
          <span>{connection === 'live' ? 'In-browser engine ready' : 'Connecting…'}</span>
        </div>
      </header>

      {error && (
        <div className="banner error-banner">
          <span>{error}</span>
          <button type="button" className="banner-close" onClick={() => setError('')}>
            Dismiss
          </button>
        </div>
      )}

      <main className="app-main">
        {tab === 'design' ? (
          loading ? (
            <div className="empty-state">Loading workflows…</div>
          ) : definitions.length === 0 ? (
            <div className="empty-state">No workflow definitions found.</div>
          ) : (
            <Designer
              definitions={definitions}
              definition={definitions.find((d) => d.id === preferredDefinitionId) || definitions[0]}
              onSaved={handleSaved}
              onOpenRun={handleOpenRun}
            />
          )
        ) : (
          <Monitor
            definitions={definitions}
            instances={instances}
            selectedId={selectedId}
            detail={detail}
            preferredDefinitionId={preferredDefinitionId}
            onSelect={setSelectedId}
            onStarted={handleStarted}
            onInstanceUpdated={handleInstanceUpdated}
            onRefresh={refreshInstances}
            setNotice={setNotice}
            setError={setError}
          />
        )}
      </main>

      {notice && <div className="toast">{notice}</div>}
    </div>
  );
}
