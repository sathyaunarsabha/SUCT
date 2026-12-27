import { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import {
  Copy,
  Check,
  Download,
  FileCode2,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Wand2,
  PanelLeftClose,
  PanelLeftOpen,
  Upload,
  ArrowLeft,
} from 'lucide-react';

mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
  securityLevel: 'strict',
  flowchart: {
    htmlLabels: false,
    useMaxWidth: true,
    padding: 16,
  },
  themeVariables: {
    primaryColor: '#162032',
    primaryTextColor: '#f8fafc',
    primaryBorderColor: '#60a5fa',
    lineColor: '#60a5fa',
    secondaryColor: '#0f172a',
    tertiaryColor: '#1e293b',
    background: '#0b1120',
    mainBkg: '#162032',
    nodeBorder: '#60a5fa',
    clusterBkg: '#0f172a',
    clusterBorder: '#334155',
    actorBkg: '#162032',
    actorBorder: '#60a5fa',
    actorTextColor: '#f8fafc',
    signalColor: '#93c5fd',
    signalTextColor: '#f8fafc',
  },
});

import { MERMAID_EXAMPLES } from '../examples/mermaidExamples';

const STORAGE_KEY = 'suct-mermaid-studio-v2';
const MERMAID_RECENT_KEY = 'suct-mermaid-recent-v2';
const CANVAS_STORAGE_KEY = 'suct-diagram-manager-v2';

const MERMAID_SEED_VERSION = 'suct-mermaid-reconciled-v59';
const LEGACY_MERMAID_IDS = new Set([
  'tpl-blackbox',
  'tpl-thulir-seq',
  'tpl-donation-seq',
  'tpl-er',
  'tpl-state',
  'tpl-ba-approvals',
]);
const SPEC_STORAGE_KEY = 'suct-specs-sdd-v1';

function readMappedSpecsMap() {
  try {
    const raw = localStorage.getItem(SPEC_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.specs)) {
        const map = new Map();
        for (const s of parsed.specs) {
          if (!s?.linkedMermaid) continue;
          if (!map.has(s.linkedMermaid)) map.set(s.linkedMermaid, []);
          map.get(s.linkedMermaid).push({
            id: s.id,
            title: s.title,
            level: s.level || 'L1',
            area: s.area || '',
          });
        }
        return map;
      }
    }
  } catch {
    // ignore
  }
  return new Map();
}

function loadSavedDiagrams() {
  const essentialsFlagKey = 'suct-mermaid-essentials-only-v1';
  const authSeedFlagKey = MERMAID_SEED_VERSION;
  const authTemplates = MERMAID_EXAMPLES.filter((t) => !LEGACY_MERMAID_IDS.has(t.id));
  let cleaned = false;
  let authSeeded = false;
  try {
    cleaned = localStorage.getItem(essentialsFlagKey) === 'true';
    authSeeded = localStorage.getItem(authSeedFlagKey) === 'true';
  } catch {
    // ignore
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.items) && parsed.items.length > 0) {
        let items = parsed.items;
        if (!cleaned) {
          const exampleIds = new Set(MERMAID_EXAMPLES.map((t) => t.id));
          items = items.filter((i) => !exampleIds.has(i.id));
          try {
            localStorage.setItem(essentialsFlagKey, 'true');
          } catch {
            // ignore
          }
        }
        if (!authSeeded) {
          const authIds = new Set(authTemplates.map((t) => t.id));
          items = [
            ...authTemplates,
            ...items.filter((i) => !authIds.has(i.id) && !LEGACY_MERMAID_IDS.has(i.id)),
          ];
          try {
            localStorage.setItem(authSeedFlagKey, 'true');
          } catch {
            // ignore
          }
        }
        if (items.length > 0) {
          return {
            ...parsed,
            items,
            activeId: items.some((i) => i.id === parsed.activeId)
              ? parsed.activeId
              : items[0].id,
          };
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  try {
    localStorage.setItem(essentialsFlagKey, 'true');
    localStorage.setItem(authSeedFlagKey, 'true');
  } catch {
    // ignore
  }
  return {
    items: authTemplates.length > 0 ? authTemplates : [
      {
        id: 'mmd-main',
        name: 'Untitled Mermaid',
        code: 'flowchart TD\n  A[Start] --> B[Next]',
      },
    ],
    activeId: authTemplates[0]?.id || 'mmd-main',
  };
}

export function ensureLatestMermaidSeeded() {
  try {
    if (localStorage.getItem(MERMAID_SEED_VERSION) !== 'true') {
      const fresh = loadSavedDiagrams();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      window.dispatchEvent(new Event('suct-storage-updated'));
    }
  } catch {
    // ignore storage errors
  }
}

function replaceMermaidLabel(code, original, replacement) {
  const escaped = original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Prefer replacing inside label delimiters or after ':' in sequence/state diagrams
  const delimitedPatterns = [
    new RegExp(`(\\[["'(]*)${escaped}(["')]*\\])`),
    new RegExp(`(\\(["'[]*)${escaped}(["'\\]]*\\))`),
    new RegExp(`(\\{["']*)${escaped}(["']*\\})`),
    new RegExp(`(\\|["']*)${escaped}(["']*\\|)`),
    new RegExp(`(:\\s*)${escaped}(\\s*$)`, 'm'),
    new RegExp(`(")${escaped}(")`),
  ];
  for (const re of delimitedPatterns) {
    if (re.test(code)) {
      return code.replace(re, `$1${replacement}$2`);
    }
  }
  return code.replace(original, replacement);
}

export default function MermaidStudio() {
  const [store] = useState(() => loadSavedDiagrams());
  const [items, setItems] = useState(store.items);
  const [activeId, setActiveId] = useState(store.activeId);
  const [recentIds, setRecentIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(MERMAID_RECENT_KEY) || '[]');
      if (Array.isArray(saved) && saved.length > 0) {
        return [store.activeId, ...saved.filter((id) => id !== store.activeId)].slice(0, 6);
      }
    } catch {
      // ignore
    }
    return [store.activeId];
  });
  const [svgOutput, setSvgOutput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [fitMode, setFitMode] = useState(true);
  const [editorPct, setEditorPct] = useState(38);
  const [hideEditor, setHideEditor] = useState(false);
  const [inlineEdit, setInlineEdit] = useState(null); // { original: string, value: string }
  const [storageWarning, setStorageWarning] = useState('');
  const [mappedSpecsByDiagram, setMappedSpecsByDiagram] = useState(() => readMappedSpecsMap());
  const isResizingRef = useRef(false);
  const shellRef = useRef(null);
  const mmdFileRef = useRef(null);
  const stageRef = useRef(null);
  const svgWrapRef = useRef(null);

  const renderSeq = useRef(0);
  const activeItem = items.find((i) => i.id === activeId) || items[0];

  useEffect(() => {
    const onMouseMove = (e) => {
      if (!isResizingRef.current || !shellRef.current) return;
      const rect = shellRef.current.getBoundingClientRect();
      const available = rect.width;
      if (available <= 200) return;
      const xInSplit = e.clientX - rect.left;
      const pct = Math.min(65, Math.max(18, (xInSplit / available) * 100));
      setEditorPct(Math.round(pct));
    };
    const onMouseUp = () => {
      if (isResizingRef.current) {
        isResizingRef.current = false;
        document.body.style.cursor = '';
      }
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  useEffect(() => {
    const syncSpecs = () => setMappedSpecsByDiagram(readMappedSpecsMap());
    window.addEventListener('suct-storage-updated', syncSpecs);
    window.addEventListener('storage', syncSpecs);
    return () => {
      window.removeEventListener('suct-storage-updated', syncSpecs);
      window.removeEventListener('storage', syncSpecs);
    };
  }, []);

  useEffect(() => {
    try {
      if (localStorage.getItem(MERMAID_SEED_VERSION) !== 'true') {
        const fresh = loadSavedDiagrams();
        setItems(fresh.items);
        setActiveId(fresh.activeId);
      }
    } catch {
      // ignore
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ items, activeId }));
      window.dispatchEvent(new Event('suct-storage-updated'));
      queueMicrotask(() => setStorageWarning(''));
    } catch {
      queueMicrotask(() =>
        setStorageWarning('Could not save Mermaid diagrams to localStorage (storage quota may be full).')
      );
    }
  }, [items, activeId]);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if (Array.isArray(parsed.items) && parsed.items.length > 0) {
          setItems(parsed.items);
          if (parsed.activeId) setActiveId(parsed.activeId);
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (!storageWarning) return;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [storageWarning]);

  useEffect(() => {
    let cancelled = false;
    const seq = ++renderSeq.current;
    const renderDiagram = async () => {
      try {
        const id = `suct-mmd-${seq}`;
        const { svg } = await mermaid.render(id, activeItem.code);
        if (!cancelled) {
          setSvgOutput(svg);
          setErrorMsg('');
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err?.message || 'Syntax error in Mermaid diagram.');
        }
      }
    };
    const timer = setTimeout(renderDiagram, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeItem.code]);

  // Auto-fit rendered SVG to preview width when Fit mode is active, and apply vector width
  useEffect(() => {
    if (!svgOutput) return;
    const applySize = () => {
      const stage = stageRef.current;
      const svg = svgWrapRef.current?.querySelector('svg');
      if (!stage || !svg) return;

      const vbW = svg.viewBox?.baseVal?.width || 0;
      const maxWStyle = parseFloat(svg.style.maxWidth || '0') || 0;
      const attrWStr = svg.getAttribute('width') || '';
      const attrW = attrWStr.endsWith('%') ? 0 : parseFloat(attrWStr) || 0;
      const naturalW = vbW || maxWStyle || attrW || svg.getBoundingClientRect().width || 600;

      let activeZoom = zoom;
      if (fitMode) {
        const availW = Math.max(200, stage.clientWidth - 48);
        activeZoom = Math.min(4, Math.max(0.2, +(availW / naturalW).toFixed(2)));
        if (activeZoom !== zoom) {
          setZoom(activeZoom);
        }
      }

      svg.style.maxWidth = 'none';
      svg.style.width = `${Math.round(naturalW * activeZoom)}px`;
      svg.style.height = 'auto';
      svg.style.display = 'block';
    };

    const t = setTimeout(applySize, 25);
    window.addEventListener('resize', applySize);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', applySize);
    };
  }, [fitMode, zoom, svgOutput, editorPct, hideEditor]);

  const updateActive = (patch) => {
    setItems((prev) => prev.map((i) => (i.id === activeId ? { ...i, ...patch } : i)));
  };

  const selectItem = (id) => {
    setActiveId(id);
    setRecentIds((prev) => {
      const next = [id, ...prev.filter((r) => r !== id)].slice(0, 6);
      try {
        localStorage.setItem(MERMAID_RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleImportTextFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target?.result || '').trim();
      if (!content) return;
      const id = `mmd-${Date.now()}`;
      const name = file.name.replace(/\.(mmd|mermaid|puml|wsd|txt)$/i, '');
      setItems((prev) => [...prev, { id, name, code: content }]);
      selectItem(id);
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const createNew = () => {
    const id = `mmd-${Date.now()}`;
    const newItem = {
      id,
      name: `Diagram ${items.length + 1}`,
      code: `flowchart LR\n  A[Start] --> B{Check}\n  B -->|Yes| C[Proceed]\n  B -->|No| D[End]`,
    };
    setItems((prev) => [...prev, newItem]);
    selectItem(id);
  };

  const deleteActive = () => {
    if (items.length <= 1) return;
    if (!window.confirm(`Delete "${activeItem.name}"?`)) return;
    const deletedId = activeId;
    const remaining = items.filter((i) => i.id !== deletedId);
    setItems(remaining);
    setActiveId(remaining[0].id);

    // Clean up dangling mermaidIds on Editable Canvas nodes
    try {
      const raw = localStorage.getItem(CANVAS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.diagrams)) {
          parsed.diagrams = parsed.diagrams.map((d) => ({
            ...d,
            nodes: (d.nodes || []).map((n) => {
              const hasArr = Array.isArray(n.data?.mermaidIds);
              const hasSingle = n.data?.mermaidId === deletedId;
              if (!hasArr && !hasSingle) return n;
              return {
                ...n,
                data: {
                  ...n.data,
                  mermaidId: hasSingle ? '' : n.data?.mermaidId,
                  mermaidIds: hasArr
                    ? n.data.mermaidIds.filter((id) => id !== deletedId)
                    : n.data?.mermaidIds,
                },
              };
            }),
          }));
          localStorage.setItem(CANVAS_STORAGE_KEY, JSON.stringify(parsed));
          window.dispatchEvent(new Event('suct-storage-updated'));
        }
      }
    } catch {
      // ignore
    }
  };

  const importFromCanvas = () => {
    try {
      const raw = localStorage.getItem(CANVAS_STORAGE_KEY);
      if (!raw) {
        window.alert('No Editable Canvas diagram found yet.');
        return;
      }
      const parsed = JSON.parse(raw);
      const activeDiag =
        parsed.diagrams?.find((d) => d.id === parsed.activeId) || parsed.diagrams?.[0];
      if (!activeDiag || !Array.isArray(activeDiag.nodes)) return;

      const lines = ['flowchart LR'];
      const safeId = (id) => id.replace(/[^a-zA-Z0-9_]/g, '_');
      const skippedIds = new Set();

      const containerNodes = activeDiag.nodes.filter(
        (n) => n.data?.shape === 'group' || n.data?.shape === 'swimlane'
      );
      const regularNodes = activeDiag.nodes.filter(
        (n) => n.data?.shape !== 'group' && n.data?.shape !== 'swimlane'
      );

      const boxOf = (n) => ({
        x: n.position?.x || 0,
        y: n.position?.y || 0,
        w: n.measured?.width || n.style?.width || 220,
        h: n.measured?.height || n.style?.height || 90,
      });

      const emitNode = (n, indent = '  ') => {
        const shape = n.data?.shape || 'process';
        if (shape === 'image') {
          skippedIds.add(n.id);
          return;
        }
        const sid = safeId(n.id);
        const label = (n.data?.title || 'Node').replace(/"/g, "'");
        if (shape === 'terminator') lines.push(`${indent}${sid}(["${label}"])`);
        else if (shape === 'decision') lines.push(`${indent}${sid}{"${label}"}`);
        else if (shape === 'database' || shape === 'entity') lines.push(`${indent}${sid}[("${label}")]`);
        else lines.push(`${indent}${sid}["${label}"]`);
      };

      const groupedNodeIds = new Set();
      containerNodes.forEach((grp) => {
        const gb = boxOf(grp);
        const inside = regularNodes.filter((n) => {
          if (groupedNodeIds.has(n.id)) return false;
          const nb = boxOf(n);
          const cx = nb.x + nb.w / 2;
          const cy = nb.y + nb.h / 2;
          return cx >= gb.x && cx <= gb.x + gb.w && cy >= gb.y && cy <= gb.y + gb.h;
        });
        if (inside.length > 0) {
          const gTitle = (grp.data?.title || 'Group').replace(/"/g, "'");
          lines.push(`  subgraph ${safeId(grp.id)} ["${gTitle}"]`);
          inside.forEach((n) => {
            groupedNodeIds.add(n.id);
            emitNode(n, '    ');
          });
          lines.push('  end');
        }
        skippedIds.add(grp.id);
      });

      regularNodes
        .filter((n) => !groupedNodeIds.has(n.id))
        .forEach((n) => emitNode(n, '  '));

      (activeDiag.edges || []).forEach((e) => {
        if (skippedIds.has(e.source) || skippedIds.has(e.target)) return;
        const s = safeId(e.source);
        const t = safeId(e.target);
        const lbl = e.label ? `|"${String(e.label).replace(/"/g, "'")}"|` : '';
        lines.push(`  ${s} -->${lbl} ${t}`);
      });

      const id = `mmd-${Date.now()}`;
      setItems((prev) => [
        ...prev,
        { id, name: `${activeDiag.name} (Mermaid)`, code: lines.join('\n') },
      ]);
      setActiveId(id);
    } catch {
      window.alert('Could not convert Editable Canvas diagram.');
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeItem.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const downloadFile = (content, filename, mime) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePreviewClick = (e) => {
    const target = e.target;
    if (!target) return;
    // Find nearest SVG text/span label inside Mermaid's rendered SVG
    const textEl = target.closest('text, tspan, foreignObject, .nodeLabel, .edgeLabel, .messageText, .actor');
    if (!textEl) return;
    const rawText = (textEl.textContent || '').trim();
    if (!rawText || rawText.length > 120) return;
    setInlineEdit({ original: rawText, value: rawText });
  };

  const applyInlineEdit = () => {
    if (!inlineEdit) return;
    const { original, value } = inlineEdit;
    const trimmed = value.trim();
    if (trimmed && trimmed !== original && activeItem.code.includes(original)) {
      updateActive({ code: replaceMermaidLabel(activeItem.code, original, trimmed) });
    }
    setInlineEdit(null);
  };

  const slug = activeItem.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const mappedSpecs = mappedSpecsByDiagram.get(activeItem.name) || [];

  const openMappedSpec = (reqId) => {
    try {
      const raw = localStorage.getItem(SPEC_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.specs) && parsed.specs.some((s) => s.id === reqId)) {
          parsed.activeId = reqId;
          localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(parsed));
        }
      }
    } catch {
      // ignore
    }
    window.location.hash = `#specs/${reqId}`;
  };

  return (
    <div className="mmd-shell" ref={shellRef}>
      <input
        ref={mmdFileRef}
        type="file"
        accept=".mmd,.mermaid,.txt"
        style={{ display: 'none' }}
        onChange={handleImportTextFile}
      />
      {/* Center Code Editor (Collapsible & Resizable) */}
      {!hideEditor && (
        <>
          <section
            className="mmd-editor-pane"
            style={{ width: `${editorPct}%` }}
          >
            <div className="mmd-pane-head">
              <span>
                <FileCode2 size={14} /> Mermaid Code
              </span>
              <div className="mmd-pane-actions">
                <button type="button" className="exp-mini-btn" onClick={copyCode}>
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  className="exp-mini-btn"
                  onClick={() => downloadFile(activeItem.code, `${slug}.mmd`, 'text/plain')}
                >
                  <Download size={12} /> .mmd
                </button>
              </div>
            </div>
            <textarea
              className="mmd-textarea"
              spellCheck={false}
              value={activeItem.code}
              onChange={(e) => updateActive({ code: e.target.value })}
            />
            <div className="mmd-quick-bar">
              <span className="mmd-quick-label">Quick Insert:</span>
              <button
                type="button"
                className="exp-mini-btn"
                onClick={() =>
                  updateActive({
                    code: `${activeItem.code.trim()}\n  X[New Step] --> Y[Next Step]`,
                  })
                }
              >
                + Flow Step
              </button>
              <button
                type="button"
                className="exp-mini-btn"
                onClick={() =>
                  updateActive({
                    code: `${activeItem.code.trim()}\n  User->>System: Request Action\n  System-->>User: Confirmation`,
                  })
                }
              >
                + Sequence Msg
              </button>
              <button
                type="button"
                className="exp-mini-btn"
                onClick={() =>
                  updateActive({
                    code: `sequenceDiagram\n  autonumber\n  actor User\n  participant System\n  User->>System: Start Request\n  System-->>User: Done`,
                  })
                }
              >
                Blank Sequence
              </button>
              <button
                type="button"
                className="exp-mini-btn"
                onClick={() =>
                  updateActive({
                    code: `flowchart LR\n  A([Start]) --> B[Step 1]\n  B --> C{Approved?}\n  C -->|Yes| D[Save]\n  C -->|No| E([End])`,
                  })
                }
              >
                Blank Flowchart
              </button>
            </div>
            {(errorMsg || storageWarning) && (
              <div className="mmd-error">{storageWarning || errorMsg}</div>
            )}
          </section>

          <div
            className="mmd-resizer"
            role="separator"
            aria-orientation="vertical"
            title="Drag left or right to resize preview area"
            onMouseDown={() => {
              isResizingRef.current = true;
              document.body.style.cursor = 'col-resize';
            }}
          />
        </>
      )}

      {/* Right Live Preview */}
      <section className="mmd-preview-pane">
        <div className="mmd-pane-head">
          <div className="dm-head-actions">
            <button
              type="button"
              className="exp-mini-btn"
              onClick={() => setHideEditor((v) => !v)}
              title={hideEditor ? 'Show code editor' : 'Expand preview full width'}
            >
              {hideEditor ? <PanelLeftOpen size={12} /> : <PanelLeftClose size={12} />}
              {hideEditor ? 'Show Code' : 'Full Preview'}
            </button>
            {recentIds[1] && items.some((i) => i.id === recentIds[1]) && (
              <button
                type="button"
                className="exp-mini-btn"
                onClick={() => selectItem(recentIds[1])}
                title={`Switch back to ${items.find((i) => i.id === recentIds[1])?.name}`}
              >
                <ArrowLeft size={12} /> Previous
              </button>
            )}
            <input
              type="text"
              className="dm-inline-rename"
              value={activeItem.name}
              onChange={(e) => updateActive({ name: e.target.value })}
              title="Rename active Mermaid diagram"
              aria-label="Diagram name"
            />
            <button type="button" className="exp-mini-btn" onClick={createNew} title="New diagram">
              <Plus size={12} /> New
            </button>
            <button
              type="button"
              className="exp-mini-btn"
              onClick={importFromCanvas}
              title="Generate from active Editable Canvas"
            >
              <Wand2 size={12} /> From Canvas
            </button>
            <button
              type="button"
              className="exp-mini-btn"
              onClick={() => mmdFileRef.current?.click()}
              title="Load .mmd or .mermaid file"
            >
              <Upload size={12} /> Load
            </button>
            {items.length > 1 && (
              <button
                type="button"
                className="exp-mini-btn ce-panel-del"
                onClick={deleteActive}
                title="Delete this diagram"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
          <div className="mmd-pane-actions">
            <button
              type="button"
              className="exp-mini-btn"
              onClick={() => {
                setFitMode(false);
                setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)));
              }}
              title="Zoom out"
            >
              <ZoomOut size={12} />
            </button>
            <button
              type="button"
              className={`exp-mini-btn ${fitMode ? 'is-fit-active' : ''}`}
              onClick={() => setFitMode(true)}
              title="Fit diagram to preview width"
            >
              Fit ({Math.round(zoom * 100)}%)
            </button>
            <button
              type="button"
              className="exp-mini-btn"
              onClick={() => {
                setFitMode(false);
                setZoom(1);
              }}
              title="Reset to 100%"
            >
              <RotateCcw size={12} /> 100%
            </button>
            <button
              type="button"
              className="exp-mini-btn"
              onClick={() => {
                setFitMode(false);
                setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)));
              }}
              title="Zoom in"
            >
              <ZoomIn size={12} />
            </button>
            <button
              type="button"
              className="exp-mini-btn"
              disabled={!svgOutput}
              onClick={() => downloadFile(svgOutput, `${slug}.svg`, 'image/svg+xml')}
            >
              <Download size={12} /> SVG
            </button>
          </div>
        </div>
        {mappedSpecs.length > 0 && (
          <div className="mmd-mapped-bar" aria-label="Mapped Requirements">
            <span className="mmd-mapped-label">Mapped Requirements ({mappedSpecs.length}):</span>
            <div className="mmd-mapped-pills">
              {mappedSpecs.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  className="mmd-mapped-pill"
                  title={`${sp.id}: ${sp.title}${sp.area ? ` (${sp.area})` : ''}`}
                  onClick={() => openMappedSpec(sp.id)}
                >
                  <span>{sp.id}</span>
                  <small>{sp.level}</small>
                </button>
              ))}
            </div>
          </div>
        )}
        {inlineEdit && (
          <div className="mmd-inline-bar">
            <span>Edit Label:</span>
            <input
              type="text"
              autoFocus
              value={inlineEdit.value}
              onChange={(e) =>
                setInlineEdit((prev) => (prev ? { ...prev, value: e.target.value } : null))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyInlineEdit();
                if (e.key === 'Escape') setInlineEdit(null);
              }}
            />
            <button type="button" className="dm-new-btn" onClick={applyInlineEdit}>
              Apply
            </button>
            <button
              type="button"
              className="exp-mini-btn"
              onClick={() => setInlineEdit(null)}
            >
              Cancel
            </button>
          </div>
        )}
        <div className="mmd-svg-stage" ref={stageRef} onClick={handlePreviewClick}>
          <div
            ref={svgWrapRef}
            className="mmd-svg-inner"
            dangerouslySetInnerHTML={{ __html: svgOutput }}
          />
        </div>
      </section>
    </div>
  );
}
