import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  PenTool,
  FileCode2,
  X,
} from 'lucide-react';

const CANVAS_STORAGE_KEY = 'suct-diagram-manager-v2';
const MERMAID_STORAGE_KEY = 'suct-mermaid-studio-v2';

function readCanvasStore() {
  try {
    const raw = localStorage.getItem(CANVAS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Array.isArray(parsed.diagrams)) {
      return { diagrams: parsed.diagrams, activeId: parsed.activeId || '' };
    }
  } catch {
    // ignore
  }
  return { diagrams: [], activeId: '' };
}

function readMermaidStore() {
  try {
    const raw = localStorage.getItem(MERMAID_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Array.isArray(parsed.items)) {
      return { items: parsed.items, activeId: parsed.activeId || '' };
    }
  } catch {
    // ignore
  }
  return { items: [], activeId: '' };
}

export default function ProjectExplorer({
  appMode,
  onSelectCanvas,
  onSelectMermaid,
  onClose,
  width,
}) {
  const [filter, setFilter] = useState('');
  const [openGroups, setOpenGroups] = useState({
    canvas: true,
    mermaid: true,
  });
  const [canvasStore, setCanvasStore] = useState(() => readCanvasStore());
  const [mermaidStore, setMermaidStore] = useState(() => readMermaidStore());

  useEffect(() => {
    const refresh = () => {
      setCanvasStore(readCanvasStore());
      setMermaidStore(readMermaidStore());
    };
    refresh();
    window.addEventListener('suct-storage-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('suct-storage-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [appMode]);

  const toggleGroup = (key) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const q = filter.trim().toLowerCase();

  // Build hierarchical canvas tree
  const canvasTree = [];
  const visited = new Set();
  const walk = (parentId, depth) => {
    canvasStore.diagrams
      .filter((d) => (d.parentId || null) === parentId)
      .forEach((d) => {
        if (visited.has(d.id)) return;
        visited.add(d.id);
        canvasTree.push({ diag: d, depth });
        walk(d.id, depth + 1);
      });
  };
  walk(null, 0);
  canvasStore.diagrams.forEach((d) => {
    if (!visited.has(d.id)) canvasTree.push({ diag: d, depth: 0 });
  });

  const filteredCanvas = canvasTree.filter(({ diag }) =>
    !q ? true : diag.name.toLowerCase().includes(q)
  );

  // Build hierarchical mermaid tree (L1 -> L2 / BA)
  const mermaidTree = [];
  const mVisited = new Set();
  const walkMermaid = (parentId, depth) => {
    mermaidStore.items
      .filter((m) => (m.parentId || null) === parentId)
      .forEach((m) => {
        if (mVisited.has(m.id)) return;
        mVisited.add(m.id);
        mermaidTree.push({ item: m, depth });
        walkMermaid(m.id, depth + 1);
      });
  };
  walkMermaid(null, 0);
  mermaidStore.items.forEach((m) => {
    if (!mVisited.has(m.id)) mermaidTree.push({ item: m, depth: 0 });
  });

  const filteredMermaid = mermaidTree.filter(({ item }) =>
    !q ? true : item.name.toLowerCase().includes(q)
  );

  const matchingNodes = [];
  if (q) {
    canvasStore.diagrams.forEach((diag) => {
      (diag.nodes || []).forEach((n) => {
        const d = n.data || {};
        const m = d.meta || {};
        const cols = Array.isArray(d.columns)
          ? d.columns.map((c) => `${c.name} ${c.type}`).join(' ')
          : '';
        const haystack = `${d.title || ''} ${d.subtitle || ''} ${m.whoRuns || ''} ${m.openQuestion || ''} ${cols}`.toLowerCase();
        if (haystack.includes(q)) {
          matchingNodes.push({
            diagId: diag.id,
            diagName: diag.name,
            nodeId: n.id,
            title: d.title || 'Untitled Node',
          });
        }
      });
    });
  }

  return (
    <aside
      className="pe-sidebar"
      aria-label="Project Explorer"
      style={width ? { width: `${width}px` } : undefined}
    >
      <div className="pe-head">
        <span className="pe-title">EXPLORER</span>
        <button
          type="button"
          className="pe-close-btn"
          onClick={onClose}
          title="Hide Project Explorer (View → Project Hierarchy)"
        >
          <X size={13} />
        </button>
      </div>

      <div className="pe-filter-wrap">
        <input
          type="text"
          className="dm-filter-input"
          placeholder="Filter project hierarchy..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      <div className="pe-tree">
        <div className="pe-root-label">SUCT_SYSTEM_STUDIO</div>

        {/* Folder 1: Editable Canvas Hierarchy */}
        <button
          type="button"
          className="pe-folder-row"
          onClick={() => toggleGroup('canvas')}
        >
          {openGroups.canvas ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          {openGroups.canvas ? (
            <FolderOpen size={13} className="pe-folder-icon" />
          ) : (
            <Folder size={13} className="pe-folder-icon" />
          )}
          <span>Canvas Diagrams ({filteredCanvas.length})</span>
        </button>
        {openGroups.canvas && (
          <div className="pe-children">
            {filteredCanvas.map(({ diag, depth }) => (
              <button
                key={diag.id}
                type="button"
                className={`pe-file-row ${
                  appMode === 'canvas' && canvasStore.activeId === diag.id ? 'is-active' : ''
                }`}
                style={{ paddingLeft: `${12 + depth * 12}px` }}
                onClick={() => onSelectCanvas(diag.id)}
                title={diag.name}
              >
                <PenTool size={12} className="pe-icon-canvas" />
                <span>{diag.name}</span>
                <small>{diag.nodes?.length || 0}</small>
              </button>
            ))}
          </div>
        )}

        {/* Folder 2: Mermaid & Sequence */}
        <button
          type="button"
          className="pe-folder-row"
          onClick={() => toggleGroup('mermaid')}
        >
          {openGroups.mermaid ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          {openGroups.mermaid ? (
            <FolderOpen size={13} className="pe-folder-icon" />
          ) : (
            <Folder size={13} className="pe-folder-icon" />
          )}
          <span>Mermaid / Sequence ({filteredMermaid.length})</span>
        </button>
        {openGroups.mermaid && (
          <div className="pe-children">
            {filteredMermaid.map(({ item: m, depth }) => (
              <button
                key={m.id}
                type="button"
                className={`pe-file-row ${
                  appMode === 'mermaid' && mermaidStore.activeId === m.id ? 'is-active' : ''
                }`}
                style={{ paddingLeft: `${12 + depth * 12}px` }}
                onClick={() => onSelectMermaid(m.id)}
                title={m.name}
              >
                <FileCode2 size={12} className="pe-icon-mmd" />
                <span>{m.name}</span>
                {m.level && <small>{m.level}</small>}
              </button>
            ))}
          </div>
        )}
        {q && matchingNodes.length > 0 && (
          <>
            <div className="pe-root-label" style={{ marginTop: 8 }}>
              MATCHING NODES ({matchingNodes.length})
            </div>
            <div className="pe-children">
              {matchingNodes.slice(0, 25).map((hit) => (
                <button
                  key={`${hit.diagId}-${hit.nodeId}`}
                  type="button"
                  className="pe-file-row"
                  onClick={() => {
                    try {
                      sessionStorage.setItem('suct-focus-node', hit.nodeId);
                    } catch {
                      // ignore
                    }
                    onSelectCanvas(hit.diagId);
                  }}
                  title={`${hit.title} — in ${hit.diagName}`}
                >
                  <PenTool size={12} className="pe-icon-canvas" />
                  <span>{hit.title}</span>
                  <small>{hit.diagName}</small>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
