import { useCallback, useEffect, useRef, useState } from 'react';
import NavigatedViewer from 'bpmn-js/lib/NavigatedViewer';

function buildDesired(markers = {}) {
  const desired = new Map();
  for (const id of markers.taken || []) desired.set(id, 'wf-taken');
  for (const id of markers.completed || []) {
    if (!desired.has(id)) desired.set(id, 'wf-completed');
  }
  for (const id of markers.active || []) desired.set(id, 'wf-active');
  for (const id of markers.waiting || []) desired.set(id, 'wf-waiting');
  return desired;
}

function getFocusTarget(markers) {
  return (
    markers?.waiting?.[0] ||
    markers?.active?.[0] ||
    markers?.completed?.[markers.completed.length - 1] ||
    null
  );
}

export default function BpmnViewer({ xml, markers }) {
  const hostRef = useRef(null);
  const viewerRef = useRef(null);
  const readyRef = useRef(false);
  const appliedRef = useRef(new Map());
  const markersRef = useRef(markers);
  const lastFocusedIdRef = useRef(null);
  const autoFocusRef = useRef(true);
  const [autoFocus, setAutoFocus] = useState(true);
  const [error, setError] = useState('');

  markersRef.current = markers;
  autoFocusRef.current = autoFocus;

  const focusNode = useCallback((targetId) => {
    const viewer = viewerRef.current;
    if (!viewer || !readyRef.current || !targetId) return;

    try {
      const element = viewer.get('elementRegistry').get(targetId);
      if (!element || typeof element.x !== 'number' || typeof element.y !== 'number') return;
      const canvas = viewer.get('canvas');
      const viewbox = canvas.viewbox();
      const scale = 0.9;
      const width = viewbox.outer.width / scale;
      const height = viewbox.outer.height / scale;
      const cx = element.x + (element.width || 0) / 2;
      const cy = element.y + (element.height || 0) / 2;
      canvas.viewbox({
        x: cx - width / 2,
        y: cy - height / 2,
        width,
        height,
      });
      lastFocusedIdRef.current = targetId;
    } catch {
      /* noop */
    }
  }, []);

  const applyMarkers = useCallback((nextMarkers) => {
    const viewer = viewerRef.current;
    if (!viewer || !readyRef.current) return;

    const canvas = viewer.get('canvas');
    const desired = buildDesired(nextMarkers);
    const applied = appliedRef.current;

    for (const [id, className] of [...applied.entries()]) {
      if (desired.get(id) !== className) {
        try {
          canvas.removeMarker(id, className);
        } catch {
          /* element may no longer exist */
        }
        applied.delete(id);
      }
    }

    for (const [id, className] of desired.entries()) {
      if (!applied.has(id)) {
        try {
          canvas.addMarker(id, className);
          applied.set(id, className);
        } catch {
          /* element may no longer exist */
        }
      }
    }

    if (autoFocusRef.current) {
      const targetId = getFocusTarget(nextMarkers);
      if (targetId && targetId !== lastFocusedIdRef.current) {
        focusNode(targetId);
      }
    }
  }, [focusNode]);

  useEffect(() => {
    let disposed = false;
    setError('');
    readyRef.current = false;
    appliedRef.current = new Map();
    lastFocusedIdRef.current = null;

    const viewer = new NavigatedViewer({ container: hostRef.current });
    viewerRef.current = viewer;

    viewer
      .importXML(xml)
      .then(() => {
        if (disposed) return;
        readyRef.current = true;
        try {
          viewer.get('canvas').zoom('fit-viewport');
        } catch {
          /* noop */
        }
        applyMarkers(markersRef.current);
      })
      .catch((importError) => {
        if (!disposed) setError(importError.message);
      });

    return () => {
      disposed = true;
      readyRef.current = false;
      viewerRef.current = null;
      // Remove any marker classes left on the detached DOM.
      appliedRef.current.forEach((className, id) => {
        try {
          viewer.get('canvas').removeMarker(id, className);
        } catch {
          /* noop */
        }
      });
      appliedRef.current.clear();
      viewer.destroy();
    };
  }, [xml, applyMarkers]);

  useEffect(() => {
    applyMarkers(markers);
  }, [markers, applyMarkers]);

  const zoomBy = useCallback((factor) => {
    const viewer = viewerRef.current;
    if (!viewer || !readyRef.current) return;
    try {
      const canvas = viewer.get('canvas');
      canvas.zoom(Math.max(0.2, Math.min(2.5, canvas.zoom() * factor)));
    } catch {
      /* noop */
    }
  }, []);

  const fitView = useCallback(() => {
    const viewer = viewerRef.current;
    if (!viewer || !readyRef.current) return;
    try {
      viewer.get('canvas').zoom('fit-viewport');
    } catch {
      /* noop */
    }
  }, []);

  const focusCurrentStep = useCallback(() => {
    const targetId = getFocusTarget(markersRef.current);
    if (targetId) focusNode(targetId);
  }, [focusNode]);

  const hasFocusTarget = Boolean(getFocusTarget(markers));

  return (
    <div className="viewer-wrap">
      {error && <div className="viewer-error">Could not render diagram: {error}</div>}
      <div className="canvas-host" ref={hostRef} />
      <div className="viewer-controls">
        <button
          type="button"
          className={`viewer-ctrl-btn ${autoFocus ? 'accent' : ''}`}
          onClick={() => {
            const next = !autoFocus;
            setAutoFocus(next);
            if (next) {
              const targetId = getFocusTarget(markersRef.current);
              if (targetId) focusNode(targetId);
            }
          }}
          title="Automatically follow the active step as the flow progresses"
        >
          {autoFocus ? 'Auto-focus: On' : 'Auto-focus: Off'}
        </button>
        {hasFocusTarget && (
          <button type="button" className="viewer-ctrl-btn" onClick={focusCurrentStep}>
            Focus step
          </button>
        )}
        <button type="button" className="viewer-ctrl-btn" onClick={() => zoomBy(1.25)} title="Zoom in">
          +
        </button>
        <button type="button" className="viewer-ctrl-btn" onClick={() => zoomBy(0.8)} title="Zoom out">
          −
        </button>
        <button type="button" className="viewer-ctrl-btn" onClick={fitView} title="Fit diagram">
          Fit
        </button>
      </div>
      <div className="viewer-hint">Scroll to zoom · drag to pan</div>
    </div>
  );
}
