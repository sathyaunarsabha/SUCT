import { useEffect, useRef, useState } from 'react';
import BpmnModeler from 'bpmn-js/lib/Modeler';

import { api, downloadText } from '../api.js';

export default function Designer({ definitions = [], definition, onSaved, onOpenRun }) {
  const hostRef = useRef(null);
  const modelerRef = useRef(null);
  const fileRef = useRef(null);

  const [selectedDefId, setSelectedDefId] = useState(definition?.id || '');
  const [name, setName] = useState(definition?.name || 'New workflow');
  const [status, setStatus] = useState({ tone: 'info', text: 'Loading modeler…' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let disposed = false;
    const modeler = new BpmnModeler({ container: hostRef.current });
    modelerRef.current = modeler;

    (async () => {
      try {
        if (definition?.xml) {
          await modeler.importXML(definition.xml);
        } else {
          await modeler.createDiagram();
        }
        if (disposed) return;
        modeler.get('canvas').zoom('fit-viewport');
        setStatus({
          tone: 'ok',
          text: `Editing “${definition?.name || 'new workflow'}”. Drag elements from the palette, then save a version.`,
        });
      } catch (error) {
        if (!disposed) {
          setStatus({ tone: 'error', text: `Could not load the diagram: ${error.message}` });
        }
      }
    })();

    return () => {
      disposed = true;
      modelerRef.current = null;
      modeler.destroy();
    };
    // The modeler is intentionally created once; later props must not reset the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function fitViewport() {
    try {
      modelerRef.current?.get('canvas').zoom('fit-viewport');
    } catch {
      /* noop */
    }
  }

  async function readXml() {
    if (!modelerRef.current) throw new Error('The modeler is still loading.');
    const { xml } = await modelerRef.current.saveXML({ format: true });
    return xml;
  }

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      setStatus({ tone: 'error', text: 'Give the workflow a name before saving.' });
      return null;
    }

    setBusy(true);
    setStatus({ tone: 'info', text: 'Saving version…' });
    try {
      const xml = await readXml();
      const saved = await api.createDefinition(trimmed, xml);
      setSelectedDefId(saved.id);
      setName(saved.name);
      onSaved?.(saved);
      setStatus({
        tone: 'ok',
        text: `Saved “${saved.name}” at ${new Date(saved.createdAt).toLocaleTimeString()}.`,
      });
      return saved;
    } catch (error) {
      setStatus({ tone: 'error', text: error.message });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function saveAndRun() {
    const saved = await save();
    if (saved) onOpenRun?.(saved);
  }

  async function importFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBusy(true);
    try {
      const text = await file.text();
      await modelerRef.current.importXML(text);
      fitViewport();
      if (!name.trim() || name === 'New workflow') {
        setName(file.name.replace(/\.(bpmn|xml)$/i, ''));
      }
      setStatus({ tone: 'ok', text: `Imported ${file.name}. Save a version to deploy it.` });
    } catch (error) {
      setStatus({ tone: 'error', text: `Import failed: ${error.message}` });
    } finally {
      setBusy(false);
    }
  }

  async function loadSample() {
    setBusy(true);
    try {
      const xml = await api.sampleXml();
      await modelerRef.current.importXML(xml);
      fitViewport();
      setName('Member Enrolment Approval');
      setStatus({ tone: 'ok', text: 'Loaded the sample approval process. Save a version to deploy it.' });
    } catch (error) {
      setStatus({ tone: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    try {
      const xml = await readXml();
      const safeName = (name.trim() || 'workflow').replace(/[^\w.-]+/g, '-');
      downloadText(`${safeName}.bpmn`, xml);
    } catch (error) {
      setStatus({ tone: 'error', text: error.message });
    }
  }

  async function switchWorkflow(id) {
    setSelectedDefId(id);
    const chosen = definitions.find((d) => d.id === id);
    if (!chosen || !modelerRef.current) return;
    setBusy(true);
    try {
      await modelerRef.current.importXML(chosen.xml);
      fitViewport();
      setName(chosen.name);
      setStatus({ tone: 'ok', text: `Loaded “${chosen.name}”.` });
    } catch (error) {
      setStatus({ tone: 'error', text: `Could not load workflow: ${error.message}` });
    } finally {
      setBusy(false);
    }
  }

  async function createNewDiagram() {
    if (!modelerRef.current) return;
    setBusy(true);
    try {
      await modelerRef.current.createDiagram();
      fitViewport();
      setSelectedDefId('');
      setName('New workflow');
      setStatus({ tone: 'info', text: 'Started a blank BPMN diagram.' });
    } catch (error) {
      setStatus({ tone: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="designer">
      <div className="designer-toolbar">
        {definitions.length > 0 && (
          <div className="tool-group">
            <label className="toolbar-label" htmlFor="workflow-select">
              Workflow
            </label>
            <select
              id="workflow-select"
              className="input designer-select"
              value={selectedDefId}
              onChange={(e) => switchWorkflow(e.target.value)}
              disabled={busy}
            >
              {definitions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({new Date(d.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="tool-group grow">
          <label className="toolbar-label" htmlFor="workflow-name">
            Name
          </label>
          <input
            id="workflow-name"
            className="input name-input"
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Member Enrolment Approval"
          />
        </div>

        <div className="tool-group">
          <button type="button" className="btn primary" onClick={save} disabled={busy}>
            Save version
          </button>
          <button type="button" className="btn" onClick={saveAndRun} disabled={busy}>
            Save &amp; run
          </button>
          <button type="button" className="btn ghost" onClick={createNewDiagram} disabled={busy}>
            New
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
          >
            Import
          </button>
          <button type="button" className="btn ghost" onClick={loadSample} disabled={busy}>
            Load sample
          </button>
          <button type="button" className="btn ghost" onClick={download}>
            Download
          </button>
          <button type="button" className="btn ghost" onClick={fitViewport} title="Fit diagram">
            Fit
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".bpmn,.xml"
            hidden
            onChange={importFile}
          />
        </div>
      </div>

      <div className="designer-canvas">
        <div className="canvas-host" ref={hostRef} />
      </div>

      <div className={`designer-status tone-${status.tone}`}>
        <span className="status-dot" />
        <span className="status-text">{status.text}</span>
        <span className="spacer" />
        <span className="hint">Saving creates a new immutable version. Runs keep their own copy.</span>
      </div>
    </div>
  );
}
