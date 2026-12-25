import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Panel,
  Handle,
  Position,
  MarkerType,
  ConnectionMode,
  ConnectionLineType,
  NodeResizer,
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  getBezierPath,
  getStraightPath,
  getNodesBounds,
  addEdge,
  reconnectEdge,
  useNodesState,
  useEdgesState,
  useEdges,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { toPng, toJpeg, toSvg } from 'html-to-image';
import {
  buildSuct14AreaBlockDiagram,
  buildSuctCanvasHierarchy,
  buildSuctCoreVsSharedDiagram,
} from '../examples/seedSuctCanvas';
import {
  Plus,
  Trash2,
  Maximize2,
  Download,
  Upload,
  Copy,
  Eraser,
  Square,
  CircleDot,
  Diamond,
  Database,
  FileText,
  Box,
  StickyNote,
  FolderPlus,
  Undo2,
  Redo2,
  LayoutTemplate,
  Wand2,
  CornerDownRight,
  ChevronRight,
  ArrowLeft,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
  PanelLeftClose,
  PanelLeftOpen,
  Map as MapIcon,
  Table2,
  Columns3,
  FileCode2,
  X,
} from 'lucide-react';

const STORAGE_KEY = 'suct-diagram-manager-v2';
const CANVAS_RECENT_KEY = 'suct-canvas-recent-v2';
const MERMAID_STORAGE_KEY = 'suct-mermaid-studio-v2';

const COLOR_SWATCHES = [
  { id: 'blue', label: 'Blue', border: '#60a5fa', bg: '#131d31', text: '#93c5fd' },
  { id: 'green', label: 'Green', border: '#34d399', bg: '#0f2922', text: '#6ee7b7' },
  { id: 'amber', label: 'Amber', border: '#fbbf24', bg: '#261f0f', text: '#fde68a' },
  { id: 'purple', label: 'Purple', border: '#a78bfa', bg: '#1f1833', text: '#c4b5fd' },
  { id: 'slate', label: 'Slate', border: '#64748b', bg: '#162032', text: '#cbd5e1' },
  { id: 'red', label: 'Red', border: '#f87171', bg: '#2a1418', text: '#fca5a5' },
];

const SHAPE_TEMPLATES = [
  {
    shape: 'terminator',
    color: 'green',
    label: 'Start / End',
    title: 'Start',
    subtitle: 'Entry or exit point',
    icon: CircleDot,
  },
  {
    shape: 'process',
    color: 'blue',
    label: 'Process / Step',
    title: 'Process Step',
    subtitle: 'Action or operation',
    icon: Square,
  },
  {
    shape: 'decision',
    color: 'amber',
    label: 'Decision (Yes / No)',
    title: 'Condition?',
    subtitle: 'Branching check',
    icon: Diamond,
  },
  {
    shape: 'system',
    color: 'blue',
    label: 'System / Module',
    title: 'System Module',
    subtitle: 'Component or service',
    icon: Box,
  },
  {
    shape: 'database',
    color: 'purple',
    label: 'Database / Store',
    title: 'Central Database',
    subtitle: 'Records & storage',
    icon: Database,
  },
  {
    shape: 'document',
    color: 'slate',
    label: 'Document / Output',
    title: 'Document / PDF',
    subtitle: 'Form, receipt or report',
    icon: FileText,
  },
  {
    shape: 'note',
    color: 'amber',
    label: 'Note / External',
    title: 'Note',
    subtitle: 'Comment or external tool',
    icon: StickyNote,
  },
  {
    shape: 'group',
    color: 'slate',
    label: 'Group / Container',
    title: 'Group Boundary',
    subtitle: 'Drag corners to resize',
    icon: LayoutTemplate,
  },
  {
    shape: 'image',
    color: 'blue',
    label: 'Image / Screenshot',
    title: 'Screenshot / Sketch',
    subtitle: 'Upload or paste (Ctrl+V)',
    icon: ImageIcon,
  },
  {
    shape: 'entity',
    color: 'purple',
    label: 'DB Entity / Table',
    title: 'TABLE_NAME',
    subtitle: 'Database entity',
    columns: [
      { name: 'id', type: 'uuid', key: 'PK' },
      { name: 'name', type: 'text', key: '' },
    ],
    icon: Table2,
  },
  {
    shape: 'swimlane',
    color: 'slate',
    label: 'Swimlane / Role',
    title: 'Role / Actor Lane',
    subtitle: 'Drag steps inside',
    icon: Columns3,
  },
];

const BASE_EDGE_STYLE = {
  type: 'smoothstep',
  animated: false,
  style: { stroke: '#60a5fa', strokeWidth: 2 },
  labelStyle: { fill: '#f1f5f9', fontWeight: 600, fontSize: 11 },
  labelBgStyle: { fill: '#0f172a', fillOpacity: 0.95, stroke: '#334155', strokeWidth: 1 },
  labelBgPadding: [6, 3],
  labelBgBorderRadius: 5,
  markerEnd: { type: MarkerType.ArrowClosed, color: '#60a5fa' },
};

function ShapeNode({ data, selected }) {
  const palette = COLOR_SWATCHES.find((c) => c.id === data.color) || COLOR_SWATCHES[0];
  const shape = data.shape || 'process';
  const isGroup = shape === 'group' || shape === 'swimlane';
  const isEntity = shape === 'entity';
  const columns = Array.isArray(data.columns) ? data.columns : [];
  const mermaidIds = Array.isArray(data.mermaidIds)
    ? data.mermaidIds
    : data.mermaidId
      ? [data.mermaidId]
      : [];

  return (
    <div
      className={`dm-node dm-shape-${shape} ${selected ? 'is-selected' : ''}`}
      style={{
        borderColor: palette.border,
        backgroundColor:
          shape === 'swimlane'
            ? 'rgba(15, 23, 42, 0.34)'
            : isGroup
              ? 'rgba(15, 23, 42, 0.44)'
              : palette.bg,
      }}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={isGroup ? 240 : 150}
        minHeight={isGroup ? 160 : 60}
        lineStyle={{ borderColor: '#60a5fa' }}
        handleStyle={{ backgroundColor: '#60a5fa', width: 8, height: 8, borderRadius: 2 }}
      />
      <Handle type="source" position={Position.Top} id="top" className="ce-handle" />
      <Handle type="source" position={Position.Right} id="right" className="ce-handle" />
      <Handle type="source" position={Position.Bottom} id="bottom" className="ce-handle" />
      <Handle type="source" position={Position.Left} id="left" className="ce-handle" />

      {shape === 'database' && (
        <div className="dm-db-cap" style={{ borderColor: palette.border }} />
      )}
      {data.imageUrl && (
        <img
          src={data.imageUrl}
          alt={data.title || 'Diagram image'}
          className="dm-node-img"
          draggable={false}
        />
      )}
      {shape === 'swimlane' ? (
        <div
          className="dm-swimlane-header"
          style={{
            backgroundColor: `${palette.border}18`,
            borderBottomColor: `${palette.border}40`,
          }}
        >
          <div className="dm-node-title" style={{ color: '#f8fafc' }}>
            {data.title}
          </div>
          {data.subtitle && <div className="dm-node-sub">{data.subtitle}</div>}
        </div>
      ) : (
        <>
          <div className="dm-node-title" style={{ color: '#f8fafc' }}>
            {data.title}
          </div>
          {data.subtitle && !isEntity && <div className="dm-node-sub">{data.subtitle}</div>}
        </>
      )}
      {isEntity && (
        <div className="dm-entity-cols">
          {columns.map((col, idx) => (
            <div key={idx} className="dm-entity-row">
              <span className={`dm-entity-key ${col.key ? `is-${col.key.toLowerCase()}` : ''}`}>
                {col.key || '·'}
              </span>
              <span className="dm-entity-name">{col.name}</span>
              <span className="dm-entity-type">{col.type}</span>
            </div>
          ))}
        </div>
      )}
      {(data.meta?.status && data.meta.status !== 'Confirmed') || data.meta?.openQuestion ? (
        <div className="dm-node-badges">
          {data.meta?.status && data.meta.status !== 'Confirmed' && (
            <span className="dm-meta-badge">{data.meta.status}</span>
          )}
          {data.meta?.openQuestion && (
            <span className="dm-meta-badge is-warn" title={data.meta.openQuestion}>
              Open Question
            </span>
          )}
        </div>
      ) : null}
      {data.subDiagramId && (
        <button
          type="button"
          className="dm-subflow-btn nodrag nopan"
          onClick={(e) => {
            e.stopPropagation();
            data.onOpenSub?.(data.subDiagramId);
          }}
          title="Click to enter this sub-module"
        >
          <CornerDownRight size={11} />
          <span>Open Sub-Module →</span>
        </button>
      )}
      {mermaidIds.length > 0 && (
        <div className="dm-mermaid-links">
          {mermaidIds.map((mId) => (
            <button
              key={mId}
              type="button"
              className="dm-subflow-btn dm-mermaid-btn nodrag nopan"
              onClick={(e) => {
                e.stopPropagation();
                data.onOpenMermaid?.(mId);
              }}
              title="Open linked Mermaid / PUML diagram"
            >
              <CornerDownRight size={11} />
              <span>{data.mermaidNames?.[mId] || 'Mermaid / PUML'} →</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const nodeTypes = {
  shapeNode: ShapeNode,
};

function NearLineEdge({
  id,
  type,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  markerStart,
  label,
  pathOptions,
  selected,
}) {
  const allEdges = useEdges();
  const params = {
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    offset: pathOptions?.offset ?? 20,
  };
  const [edgePath, labelX, labelY] =
    type === 'straight'
      ? getStraightPath(params)
      : type === 'default'
        ? getBezierPath(params)
        : getSmoothStepPath(params);

  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const isLR = sourcePosition === Position.Left || sourcePosition === Position.Right;

  // Pick the less-crowded (distinct) endpoint so fan-in/fan-out labels never stack
  const sourceId = allEdges.find((e) => e.id === id)?.source;
  const targetId = allEdges.find((e) => e.id === id)?.target;
  const sourceDeg = sourceId ? allEdges.filter((e) => e.source === sourceId).length : 1;
  const targetDeg = targetId ? allEdges.filter((e) => e.target === targetId).length : 1;
  const useSourceEnd = sourceDeg <= targetDeg;
  const endX = useSourceEnd ? sourceX : targetX;
  const endY = useSourceEnd ? sourceY : targetY;

  let labelStyle;
  if (type === 'smoothstep' || !type) {
    if (isLR) {
      // Horizontal flow: place uniformly 8px above the distinct horizontal segment
      const lx = Math.round((endX + labelX) / 2);
      labelStyle = {
        transform: `translate(-50%, -100%) translate(${lx}px, ${endY - 8}px)`,
      };
    } else {
      // Vertical flow: place uniformly 10px right of the distinct vertical segment
      const ly = Math.round((endY + labelY) / 2);
      labelStyle = {
        transform: `translate(0%, -50%) translate(${endX + 10}px, ${ly}px)`,
      };
    }
  } else {
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    labelStyle = {
      transform: `translate(-50%, -50%) translate(${Math.round(labelX + nx * 18)}px, ${Math.round(labelY + ny * 18)}px)`,
    };
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        markerStart={markerStart}
        style={{
          ...style,
          strokeWidth: selected ? 3 : style?.strokeWidth || 2,
        }}
      />
      {label && (
        <EdgeLabelRenderer>
          <div
            className={`ce-near-edge-label nodrag nopan ${selected ? 'is-selected' : ''}`}
            style={labelStyle}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const edgeTypes = {
  smoothstep: NearLineEdge,
  default: NearLineEdge,
  straight: NearLineEdge,
};

function loadDiagrams() {
  const coreVsShared = buildSuctCoreVsSharedDiagram(null);
  const quadrantMap = buildSuct14AreaBlockDiagram(null);
  const essentialsFlagKey = 'suct-canvas-essentials-only-v1';
  let cleaned = false;
  try {
    cleaned = localStorage.getItem(essentialsFlagKey) === 'true';
  } catch {
    // ignore
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.diagrams) && parsed.diagrams.length > 0) {
        let nextDiagrams = parsed.diagrams;
        if (!cleaned) {
          const exampleIds = new Set(buildSuctCanvasHierarchy().map((d) => d.id));
          exampleIds.delete(coreVsShared.id);
          exampleIds.delete(quadrantMap.id);
          nextDiagrams = nextDiagrams
            .filter((d) => !exampleIds.has(d.id))
            .map((d) => {
              if (d.id === coreVsShared.id) return coreVsShared;
              if (d.id === quadrantMap.id) return quadrantMap;
              return d;
            });
          if (!nextDiagrams.some((d) => d.id === coreVsShared.id)) {
            nextDiagrams = [coreVsShared, ...nextDiagrams];
          }
          if (!nextDiagrams.some((d) => d.id === quadrantMap.id)) {
            nextDiagrams = [...nextDiagrams, quadrantMap];
          }
          try {
            localStorage.setItem(essentialsFlagKey, 'true');
          } catch {
            // ignore
          }
          return {
            ...parsed,
            diagrams: nextDiagrams,
            activeId: nextDiagrams.some((d) => d.id === parsed.activeId)
              ? parsed.activeId
              : coreVsShared.id,
          };
        }
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  try {
    localStorage.setItem(essentialsFlagKey, 'true');
  } catch {
    // ignore
  }
  return {
    diagrams: [coreVsShared, quadrantMap],
    activeId: coreVsShared.id,
  };
}

function compressImageFileToDataUrl(file, maxDim = 1280, quality = 0.82) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const rawUrl = String(ev.target?.result || '');
      if (!rawUrl || file.type === 'image/svg+xml') {
        resolve(rawUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const { width, height } = img;
        if (!width || !height || (width <= maxDim && height <= maxDim && file.size < 350000)) {
          resolve(rawUrl);
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/webp', quality));
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

function isSafeImageUrl(url) {
  if (typeof url !== 'string' || !url) return false;
  return url.startsWith('data:image/') || url.startsWith('https://');
}

function sanitizeImportedNode(n, idMap) {
  const rawData = n && typeof n.data === 'object' && n.data !== null ? n.data : {};
  const nextSubId =
    idMap && rawData.subDiagramId && idMap.has(rawData.subDiagramId)
      ? idMap.get(rawData.subDiagramId)
      : rawData.subDiagramId;
  return {
    ...n,
    id: String(n?.id || `node-${Date.now()}-${Math.floor(Math.random() * 1000)}`),
    type: 'shapeNode',
    position: {
      x: Number.isFinite(n?.position?.x) ? n.position.x : 100,
      y: Number.isFinite(n?.position?.y) ? n.position.y : 100,
    },
    data: {
      ...rawData,
      subDiagramId: nextSubId,
      imageUrl: isSafeImageUrl(rawData.imageUrl) ? rawData.imageUrl : '',
    },
  };
}

function CanvasEditorInner({ onOpenMermaid }) {
  const [store] = useState(() => loadDiagrams());
  const [diagrams, setDiagrams] = useState(store.diagrams);
  const [activeId, setActiveId] = useState(store.activeId);
  const [recentIds, setRecentIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CANVAS_RECENT_KEY) || '[]');
      if (Array.isArray(saved) && saved.length > 0) {
        return [store.activeId, ...saved.filter((id) => id !== store.activeId)].slice(0, 6);
      }
    } catch {
      // ignore
    }
    return [store.activeId];
  });
  const [showSidebar, setShowSidebar] = useState(true);
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [mermaidList, setMermaidList] = useState(() => {
    try {
      const raw = localStorage.getItem(MERMAID_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed?.items) ? parsed.items : [];
    } catch {
      return [];
    }
  });
  const [pendingMermaidId, setPendingMermaidId] = useState('');
  const [storageWarning, setStorageWarning] = useState('');

  useEffect(() => {
    const syncMermaid = () => {
      try {
        const raw = localStorage.getItem(MERMAID_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        setMermaidList(Array.isArray(parsed?.items) ? parsed.items : []);
      } catch {
        // ignore
      }
    };
    window.addEventListener('suct-storage-updated', syncMermaid);
    window.addEventListener('storage', syncMermaid);
    return () => {
      window.removeEventListener('suct-storage-updated', syncMermaid);
      window.removeEventListener('storage', syncMermaid);
    };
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

  const mermaidNamesMap = useMemo(
    () => Object.fromEntries(mermaidList.map((m) => [m.id, m.name])),
    [mermaidList]
  );

  const getSelectedMermaidIds = (node) => {
    if (!node) return [];
    if (Array.isArray(node.data.mermaidIds)) return node.data.mermaidIds;
    return node.data.mermaidId ? [node.data.mermaidId] : [];
  };

  const addMermaidLink = (mId) => {
    if (!mId || !selectedNode) return;
    const current = getSelectedMermaidIds(selectedNode);
    if (current.includes(mId)) return;
    updateSelectedNode('mermaidIds', [...current, mId]);
    setPendingMermaidId('');
  };

  const removeMermaidLink = (mId) => {
    if (!selectedNode) return;
    const current = getSelectedMermaidIds(selectedNode);
    updateSelectedNode(
      'mermaidIds',
      current.filter((id) => id !== mId)
    );
    if (selectedNode.data.mermaidId === mId) {
      updateSelectedNode('mermaidId', '');
    }
  };

  const activeDiagram = diagrams.find((d) => d.id === activeId) || diagrams[0];

  const [nodes, setNodes, onNodesChange] = useNodesState(activeDiagram.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(activeDiagram.edges);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);

  // Undo / Redo history stacks
  const [historyPast, setHistoryPast] = useState([]);
  const [historyFuture, setHistoryFuture] = useState([]);
  const fileInputRef = useRef(null);
  const nodeImageInputRef = useRef(null);
  const titleInputRef = useRef(null);
  const switchDiagramRef = useRef(null);
  const canvasHostRef = useRef(null);

  const { screenToFlowPosition, setViewport, zoomIn, zoomOut, getNodes } = useReactFlow();

  const fitDiagramWithMargin = useCallback(
    (duration = 250) => {
      const flowNodes = getNodes();
      if (!flowNodes.length) return;
      const bounds = getNodesBounds(flowNodes);
      const host = canvasHostRef.current;
      const hostW = host ? host.clientWidth : window.innerWidth;
      const hostH = host ? host.clientHeight : window.innerHeight;
      const marginX = 48;
      const marginTop = 44;
      const marginBottom = 76;
      const availW = Math.max(160, hostW - marginX * 2);
      const availH = Math.max(160, hostH - marginTop - marginBottom);
      const rawZoom = Math.min(availW / Math.max(1, bounds.width), availH / Math.max(1, bounds.height));
      const zoom = Math.min(1.05, Math.max(0.2, rawZoom));
      const x = marginX + (availW - bounds.width * zoom) / 2 - bounds.x * zoom;
      const y = marginTop + (availH - bounds.height * zoom) / 2 - bounds.y * zoom;
      setViewport({ x, y, zoom }, { duration });
    },
    [getNodes, setViewport]
  );
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    edgesRef.current = edges;
  }, [edges]);

  const pushHistory = useCallback(() => {
    setHistoryPast((prev) => [...prev.slice(-29), { nodes: nodesRef.current, edges: edgesRef.current }]);
    setHistoryFuture([]);
  }, []);

  const pushInspectorHistory = useCallback(() => {
    const now = Date.now();
    if (now - lastInspectorPushRef.current > 900) {
      pushHistory();
      lastInspectorPushRef.current = now;
    }
  }, [pushHistory]);

  const containerDragRef = useRef(null);

  const handleNodeDragStart = useCallback(
    (_e, node) => {
      pushHistory();
      const shape = node?.data?.shape;
      if (shape === 'swimlane' || shape === 'group') {
        const cw = node.measured?.width || node.width || node.style?.width || 760;
        const ch = node.measured?.height || node.height || node.style?.height || 220;
        const childIds = new Set();
        nodesRef.current.forEach((n) => {
          if (n.id === node.id) return;
          const nw = n.measured?.width || n.width || n.style?.width || 240;
          const nh = n.measured?.height || n.height || n.style?.height || 88;
          const cx = n.position.x + nw / 2;
          const cy = n.position.y + nh / 2;
          if (
            cx >= node.position.x &&
            cx <= node.position.x + cw &&
            cy >= node.position.y &&
            cy <= node.position.y + ch
          ) {
            childIds.add(n.id);
          }
        });
        containerDragRef.current = {
          containerId: node.id,
          lastPos: { ...node.position },
          childIds,
        };
      } else {
        containerDragRef.current = null;
      }
    },
    [pushHistory]
  );

  const handleNodesChange = useCallback(
    (changes) => {
      const hasRemove = Array.isArray(changes)
        ? changes.some((c) => c?.type === 'remove')
        : changes?.type === 'remove';
      if (hasRemove) {
        pushHistory();
      }
      let nextChanges = changes;
      const drag = containerDragRef.current;
      if (drag && Array.isArray(changes) && drag.childIds.size > 0) {
        const moveChange = changes.find(
          (c) => c?.type === 'position' && c.id === drag.containerId && c.position
        );
        if (moveChange) {
          const dx = moveChange.position.x - drag.lastPos.x;
          const dy = moveChange.position.y - drag.lastPos.y;
          drag.lastPos = { ...moveChange.position };
          if (dx !== 0 || dy !== 0) {
            const alreadyMoved = new Set(
              changes.filter((c) => c?.type === 'position').map((c) => c.id)
            );
            const childMoves = [];
            nodesRef.current.forEach((n) => {
              if (drag.childIds.has(n.id) && !alreadyMoved.has(n.id)) {
                childMoves.push({
                  id: n.id,
                  type: 'position',
                  dragging: moveChange.dragging,
                  position: { x: n.position.x + dx, y: n.position.y + dy },
                });
              }
            });
            if (childMoves.length > 0) {
              nextChanges = [...changes, ...childMoves];
            }
          }
        }
      }
      onNodesChange(nextChanges);
    },
    [onNodesChange, pushHistory]
  );

  const handleEdgesChange = useCallback(
    (changes) => {
      const hasRemove = Array.isArray(changes)
        ? changes.some((c) => c?.type === 'remove')
        : changes?.type === 'remove';
      if (hasRemove) {
        pushHistory();
      }
      onEdgesChange(changes);
    },
    [onEdgesChange, pushHistory]
  );

  // Multi-tab localStorage sync & global-search node focus
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if (Array.isArray(parsed.diagrams) && parsed.diagrams.length > 0) {
          setDiagrams(parsed.diagrams);
          const nextActive =
            parsed.diagrams.find((d) => d.id === activeId) ||
            parsed.diagrams.find((d) => d.id === parsed.activeId) ||
            parsed.diagrams[0];
          setActiveId(nextActive.id);
          setNodes(nextActive.nodes || []);
          setEdges(nextActive.edges || []);
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [activeId, setNodes, setEdges]);

  useEffect(() => {
    try {
      const targetNodeId = sessionStorage.getItem('suct-focus-node');
      if (!targetNodeId) return;
      const found = nodes.find((n) => n.id === targetNodeId);
      if (found) {
        sessionStorage.removeItem('suct-focus-node');
        queueMicrotask(() => {
          setSelectedNodeId(found.id);
          setSelectedEdgeId(null);
        });
      }
    } catch {
      // ignore
    }
  }, [activeId, nodes]);

  const undo = useCallback(() => {
    if (historyPast.length === 0) return;
    const prev = historyPast[historyPast.length - 1];
    setHistoryFuture((f) => [{ nodes, edges }, ...f]);
    setHistoryPast((p) => p.slice(0, -1));
    setNodes(prev.nodes);
    setEdges(prev.edges);
  }, [historyPast, nodes, edges, setNodes, setEdges]);

  const redo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryPast((p) => [...p, { nodes, edges }]);
    setHistoryFuture((f) => f.slice(1));
    setNodes(next.nodes);
    setEdges(next.edges);
  }, [historyFuture, nodes, edges, setNodes, setEdges]);

  const copiedNodesRef = useRef(null);
  const pasteOffsetRef = useRef(0);
  const lastInspectorPushRef = useRef(0);

  // Keyboard shortcuts Ctrl+Z / Ctrl+Y / Ctrl+C / Ctrl+D + Paste Shapes or Image (Ctrl+V)
  useEffect(() => {
    const isTyping = () =>
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) ||
      document.activeElement?.isContentEditable;

    const pasteStoredNodes = () => {
      const copied = copiedNodesRef.current;
      if (!copied || !copied.nodes || copied.nodes.length === 0) return false;
      pushHistory();
      pasteOffsetRef.current += 36;
      const offset = pasteOffsetRef.current;
      const stamp = Date.now();
      const idMap = new Map();

      const newNodes = copied.nodes.map((n, idx) => {
        const newId = `${n.id.split('-')[0] || 'node'}-${stamp}-${idx}`;
        idMap.set(n.id, newId);
        return {
          ...JSON.parse(JSON.stringify(n)),
          id: newId,
          selected: true,
          position: {
            x: (n.position?.x || 0) + offset,
            y: (n.position?.y || 0) + offset,
          },
        };
      });

      const newEdges = (copied.edges || [])
        .filter((ed) => idMap.has(ed.source) && idMap.has(ed.target))
        .map((ed, idx) => ({
          ...JSON.parse(JSON.stringify(ed)),
          id: `e-${stamp}-${idx}`,
          source: idMap.get(ed.source),
          target: idMap.get(ed.target),
          selected: false,
        }));

      setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), ...newNodes]);
      if (newEdges.length > 0) {
        setEdges((eds) => [...eds, ...newEdges]);
      }
      if (newNodes.length === 1) {
        setSelectedNodeId(newNodes[0].id);
        setSelectedEdgeId(null);
      } else {
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
      }
      return true;
    };

    const copySelection = () => {
      const selNodes = nodes.filter((n) => n.selected || n.id === selectedNodeId);
      if (selNodes.length === 0) return false;
      const selIds = new Set(selNodes.map((n) => n.id));
      const selEdges = edges.filter((ed) => selIds.has(ed.source) && selIds.has(ed.target));
      copiedNodesRef.current = {
        nodes: JSON.parse(JSON.stringify(selNodes)),
        edges: JSON.parse(JSON.stringify(selEdges)),
      };
      pasteOffsetRef.current = 0;
      try {
        navigator.clipboard?.writeText?.('SUCT_SHAPE_COPY')?.catch?.(() => {});
      } catch {
        // ignore clipboard permission errors
      }
      return true;
    };

    const onKeyDown = (e) => {
      if (isTyping()) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (key === 'y') {
        e.preventDefault();
        redo();
      } else if (key === 'c') {
        if (window.getSelection()?.toString()) return;
        if (copySelection()) {
          e.preventDefault();
        }
      } else if (key === 'd') {
        if (copySelection()) {
          e.preventDefault();
          pasteStoredNodes();
        }
      }
    };

    const onPaste = (e) => {
      if (isTyping()) return;
      const items = e.clipboardData?.items || [];
      let pastedImage = false;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          pastedImage = true;
          const file = item.getAsFile();
          if (!file) continue;
          compressImageFileToDataUrl(file).then((dataUrl) => {
            if (!dataUrl) return;
            pushHistory();
            const id = `img-${Date.now()}`;
            setNodes((nds) => [
              ...nds,
              {
                id,
                type: 'shapeNode',
                position: { x: 240, y: 120 },
                style: { width: 280, height: 200 },
                data: {
                  shape: 'image',
                  color: 'blue',
                  title: 'Pasted Screenshot',
                  subtitle: '',
                  imageUrl: dataUrl,
                },
              },
            ]);
            setSelectedNodeId(id);
          });
          break;
        }
      }
      if (!pastedImage && pasteStoredNodes()) {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [undo, redo, nodes, edges, selectedNodeId, pushHistory, setNodes, setEdges]);

  // Persist to localStorage (debounced so dragging stays 60fps smooth)
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const snapshot = diagrams.map((d) =>
          d.id === activeId ? { ...d, nodes, edges } : d
        );
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ diagrams: snapshot, activeId })
        );
        window.dispatchEvent(new Event('suct-storage-updated'));
        queueMicrotask(() => setStorageWarning(''));
      } catch {
        queueMicrotask(() =>
          setStorageWarning('Could not save canvas to localStorage (storage quota may be full).')
        );
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [diagrams, activeId, nodes, edges]);

  const switchDiagram = useCallback(
    (id) => {
      const target = diagrams.find((d) => d.id === id);
      if (!target || id === activeId) return;
      setDiagrams((prev) =>
        prev.map((d) => (d.id === activeId ? { ...d, nodes, edges } : d))
      );
      setActiveId(id);
      setRecentIds((prev) => {
        const next = [id, ...prev.filter((r) => r !== id)].slice(0, 6);
        try {
          localStorage.setItem(CANVAS_RECENT_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      setNodes(target.nodes);
      setEdges(target.edges);
      setHistoryPast([]);
      setHistoryFuture([]);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setTimeout(() => fitDiagramWithMargin(250), 40);
    },
    [diagrams, activeId, nodes, edges, setNodes, setEdges, fitDiagramWithMargin]
  );

  useEffect(() => {
    switchDiagramRef.current = switchDiagram;
  }, [switchDiagram]);

  const createNewDiagram = () => {
    const id = `diag-${Date.now()}`;
    const newDiag = {
      id,
      name: `Diagram ${diagrams.length + 1}`,
      nodes: [],
      edges: [],
    };
    setDiagrams((prev) => [
      ...prev.map((d) => (d.id === activeId ? { ...d, nodes, edges } : d)),
      newDiag,
    ]);
    setActiveId(id);
    setNodes([]);
    setEdges([]);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
  };

  const duplicateActiveDiagram = () => {
    const id = `diag-${Date.now()}`;
    const copyDiag = {
      id,
      name: `${activeDiagram.name} (Copy)`,
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    };
    setDiagrams((prev) => [
      ...prev.map((d) => (d.id === activeId ? { ...d, nodes, edges } : d)),
      copyDiag,
    ]);
    setActiveId(id);
    setNodes(copyDiag.nodes);
    setEdges(copyDiag.edges);
    setHistoryPast([]);
    setHistoryFuture([]);
  };

  const renameActiveDiagram = (name) => {
    setDiagrams((prev) => prev.map((d) => (d.id === activeId ? { ...d, name } : d)));
  };

  const deleteActiveDiagram = () => {
    if (diagrams.length <= 1) return;
    if (!window.confirm(`Delete diagram "${activeDiagram.name}"? This cannot be undone.`)) {
      return;
    }
    const deletedParentId = activeDiagram.parentId || null;
    const remaining = diagrams
      .filter((d) => d.id !== activeId)
      .map((d) => ({
        ...d,
        parentId: d.parentId === activeId ? deletedParentId : d.parentId,
        nodes: (d.nodes || []).map((n) =>
          n.data?.subDiagramId === activeId
            ? { ...n, data: { ...n.data, subDiagramId: '' } }
            : n
        ),
      }));
    setDiagrams(remaining);
    const next = remaining[0];
    setActiveId(next.id);
    setNodes(next.nodes);
    setEdges(next.edges);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
  };

  // Build breadcrumb chain from parentId links
  const breadcrumbs = [];
  let cursor = activeDiagram;
  const seen = new Set();
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    breadcrumbs.unshift(cursor);
    cursor = cursor.parentId ? diagrams.find((d) => d.id === cursor.parentId) : null;
  }

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId) || null;

  const createChildSubFlow = () => {
    if (!selectedNode) return;
    const id = `diag-${Date.now()}`;
    const childName = `${selectedNode.data.title} — Sub-Flow`;
    const newDiag = {
      id,
      parentId: activeId,
      name: childName,
      nodes: [
        {
          id: `sub-start-${Date.now()}`,
          type: 'shapeNode',
          position: { x: 80, y: 120 },
          data: { shape: 'terminator', color: 'green', title: 'Start', subtitle: selectedNode.data.title },
        },
        {
          id: `sub-step-${Date.now() + 1}`,
          type: 'shapeNode',
          position: { x: 400, y: 120 },
          data: { shape: 'process', color: 'blue', title: 'Step 1', subtitle: 'Define sub-flow step' },
        },
      ],
      edges: [],
    };
    const updatedNodes = nodes.map((n) =>
      n.id === selectedNode.id ? { ...n, data: { ...n.data, subDiagramId: id } } : n
    );
    setDiagrams((prev) => [
      ...prev.map((d) => (d.id === activeId ? { ...d, nodes: updatedNodes, edges } : d)),
      newDiag,
    ]);
    setActiveId(id);
    setNodes(newDiag.nodes);
    setEdges(newDiag.edges);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setTimeout(() => fitDiagramWithMargin(250), 40);
  };

  const edgeStyleCleanup = null;
  void edgeStyleCleanup;

  const onConnect = useCallback(
    (connection) => {
      pushHistory();
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            id: `edge-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            ...BASE_EDGE_STYLE,
          },
          eds
        )
      );
    },
    [setEdges, pushHistory]
  );

  const onReconnect = useCallback(
    (oldEdge, newConnection) => {
      pushHistory();
      setEdges((eds) => reconnectEdge(oldEdge, newConnection, eds));
    },
    [setEdges, pushHistory]
  );

  const addShape = useCallback(
    (tpl, position = null) => {
      pushHistory();
      const id = `node-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const pos = position || {
        x: 240 + Math.round(Math.random() * 140),
        y: 120 + Math.round(Math.random() * 140),
      };
      const isGroup = tpl.shape === 'group' || tpl.shape === 'swimlane';
      setNodes((nds) => [
        ...nds,
        {
          id,
          type: 'shapeNode',
          position: pos,
          zIndex: isGroup ? -1 : 0,
          style:
            tpl.shape === 'swimlane'
              ? { width: 760, height: 220 }
              : isGroup
                ? { width: 380, height: 240 }
                : undefined,
          data: {
            shape: tpl.shape,
            color: tpl.color,
            title: tpl.title,
            subtitle: tpl.subtitle,
            ...(tpl.columns ? { columns: JSON.parse(JSON.stringify(tpl.columns)) } : {}),
          },
        },
      ]);
      setSelectedNodeId(id);
      setSelectedEdgeId(null);
    },
    [setNodes, pushHistory]
  );

  const onDragStart = (event, tpl) => {
    event.dataTransfer.setData('application/suct-shape', JSON.stringify(tpl));
    event.dataTransfer.effectAllowed = 'copyMove';
  };

  const onDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }, []);

  const onDrop = useCallback(
    (event) => {
      event.preventDefault();
      const raw = event.dataTransfer.getData('application/suct-shape');
      if (!raw) return;
      try {
        const tpl = JSON.parse(raw);
        const flowPos = screenToFlowPosition({ x: event.clientX, y: event.clientY });
        addShape(tpl, {
          x: Math.round(flowPos.x - 105),
          y: Math.round(flowPos.y - 38),
        });
      } catch {
        // ignore invalid drop
      }
    },
    [screenToFlowPosition, addShape]
  );

  const updateSelectedNode = (field, value) => {
    if (!selectedNodeId) return;
    pushInspectorHistory();
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== selectedNodeId) return n;
        const nextData = { ...n.data, [field]: value };
        const isGroup = nextData.shape === 'group' || nextData.shape === 'swimlane';
        return {
          ...n,
          zIndex: isGroup ? -1 : 0,
          data: nextData,
        };
      })
    );
  };

  const duplicateSelectedNode = () => {
    if (!selectedNode) return;
    pushHistory();
    const id = `node-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    setNodes((nds) => [
      ...nds,
      {
        id,
        type: 'shapeNode',
        zIndex: selectedNode.zIndex || 0,
        style: selectedNode.style ? { ...selectedNode.style } : undefined,
        position: {
          x: selectedNode.position.x + 36,
          y: selectedNode.position.y + 36,
        },
        data: { ...selectedNode.data },
      },
    ]);
    setSelectedNodeId(id);
  };

  const updateSelectedEdge = (patch) => {
    if (!selectedEdgeId) return;
    pushInspectorHistory();
    setEdges((eds) => eds.map((e) => (e.id === selectedEdgeId ? { ...e, ...patch } : e)));
  };

  const getEdgeDirection = (edge) => {
    const hasStart = Boolean(edge.markerStart);
    const hasEnd = Boolean(edge.markerEnd);
    if (hasStart && hasEnd) return 'both';
    if (hasEnd) return 'oneway';
    return 'none';
  };

  const setEdgeColor = (colorHex) => {
    if (!selectedEdge) return;
    updateSelectedEdge({
      style: { ...(selectedEdge.style || {}), stroke: colorHex, strokeWidth: 2 },
      markerStart: selectedEdge.markerStart
        ? { ...selectedEdge.markerStart, color: colorHex }
        : undefined,
      markerEnd: selectedEdge.markerEnd
        ? { ...selectedEdge.markerEnd, color: colorHex }
        : undefined,
    });
  };

  const setEdgeDirection = (dir) => {
    const strokeColor = selectedEdge?.style?.stroke || '#60a5fa';
    if (dir === 'oneway') {
      updateSelectedEdge({
        markerStart: undefined,
        markerEnd: { type: MarkerType.ArrowClosed, color: strokeColor },
      });
    } else if (dir === 'both') {
      updateSelectedEdge({
        markerStart: { type: MarkerType.ArrowClosed, color: strokeColor },
        markerEnd: { type: MarkerType.ArrowClosed, color: strokeColor },
      });
    } else {
      updateSelectedEdge({
        markerStart: undefined,
        markerEnd: undefined,
      });
    }
  };

  const deleteSelected = () => {
    pushHistory();
    if (selectedNodeId) {
      setNodes((nds) => nds.filter((n) => n.id !== selectedNodeId));
      setEdges((eds) =>
        eds.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId)
      );
      setSelectedNodeId(null);
    } else if (selectedEdgeId) {
      setEdges((eds) => eds.filter((e) => e.id !== selectedEdgeId));
      setSelectedEdgeId(null);
    }
  };

  const autoFormat = async (direction = 'RIGHT') => {
    const isContainer = (n) => n.data?.shape === 'group' || n.data?.shape === 'swimlane';
    const containers = nodes.filter(isContainer);
    const regularNodes = nodes.filter((n) => !isContainer(n));
    if (regularNodes.length === 0 && containers.length === 0) return;

    pushHistory();
    const isHorizontal = direction === 'RIGHT';
    const hasAnyLabels = edges.some((e) => Boolean(String(e.label || '').trim()));

    const getNodeSize = (n) => {
      const isEntity = n.data?.shape === 'entity';
      const colCount = Array.isArray(n.data?.columns) ? n.data.columns.length : 0;
      const defaultH = isEntity ? Math.max(120, 68 + colCount * 26) : 88;
      return {
        w: n.measured?.width || n.width || n.style?.width || (isEntity ? 260 : 240),
        h: n.measured?.height || n.height || n.style?.height || defaultH,
      };
    };

    // Map each node (including nested containers) to the smallest enclosing container
    const childrenByContainer = new Map(containers.map((c) => [c.id, []]));
    const parentOfNode = new Map();
    const standaloneNodes = [];

    const findEnclosingContainer = (n) => {
      const { w, h } = getNodeSize(n);
      const cx = n.position.x + w / 2;
      const cy = n.position.y + h / 2;
      let matched = null;
      let smallestArea = Infinity;
      containers.forEach((c) => {
        if (c.id === n.id) return;
        const cw = c.measured?.width || c.width || c.style?.width || 760;
        const ch = c.measured?.height || c.height || c.style?.height || 220;
        if (
          cx >= c.position.x &&
          cx <= c.position.x + cw &&
          cy >= c.position.y &&
          cy <= c.position.y + ch
        ) {
          const area = cw * ch;
          if (area < smallestArea) {
            smallestArea = area;
            matched = c;
          }
        }
      });
      return matched;
    };

    regularNodes.forEach((n) => {
      const matched = findEnclosingContainer(n);
      if (matched) {
        childrenByContainer.get(matched.id).push(n);
        parentOfNode.set(n.id, matched.id);
      } else {
        standaloneNodes.push(n);
      }
    });

    const rootContainers = [];
    containers.forEach((c) => {
      const matched = findEnclosingContainer(c);
      if (matched) {
        childrenByContainer.get(matched.id).push(c);
        parentOfNode.set(c.id, matched.id);
      } else {
        rootContainers.push(c);
      }
    });

    // Helper: top-level root ancestor id for any node
    const getRootOwner = (nodeId) => {
      let cur = nodeId;
      const seen = new Set();
      while (parentOfNode.has(cur) && !seen.has(cur)) {
        seen.add(cur);
        cur = parentOfNode.get(cur);
      }
      return cur;
    };

    const maxDegree = (() => {
      const deg = new Map();
      edges.forEach((e) => {
        if (e.source === e.target) return;
        deg.set(e.source, (deg.get(e.source) || 0) + 1);
        deg.set(e.target, (deg.get(e.target) || 0) + 1);
      });
      return Math.max(0, ...deg.values());
    })();

    const buildElkOptions = (dir, isRootWithContainers = false) => {
      const horiz = dir === 'RIGHT';
      const denseHub = maxDegree >= 4;
      const betweenLayers = isRootWithContainers
        ? hasAnyLabels
          ? horiz
            ? '120'
            : '90'
          : horiz
            ? '84'
            : '64'
        : hasAnyLabels
          ? horiz
            ? denseHub
              ? '116'
              : '96'
            : denseHub
              ? '78'
              : '64'
          : horiz
            ? '56'
            : '40';
      return {
        'elk.algorithm': 'layered',
        'elk.direction': dir,
        'elk.layered.cycleBreaking.strategy': 'GREEDY',
        'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
        'elk.spacing.nodeNode': hasAnyLabels
          ? horiz
            ? '36'
            : '48'
          : horiz
            ? '28'
            : '32',
        'elk.layered.spacing.nodeNodeBetweenLayers': betweenLayers,
        'elk.layered.spacing.edgeNodeBetweenLayers': hasAnyLabels ? '24' : '16',
        'elk.layered.spacing.edgeEdgeBetweenLayers': hasAnyLabels ? '14' : '10',
        'elk.spacing.edgeNode': hasAnyLabels ? '18' : '12',
        'elk.spacing.edgeEdge': hasAnyLabels ? '12' : '8',
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      };
    };

    const packComponentResults = (compResults, packAxis, allowGridWrap = false) => {
      const gap = 32;
      const outPos = new Map();
      if (allowGridWrap && compResults.length > 4) {
        const cols = Math.min(4, Math.ceil(Math.sqrt(compResults.length)));
        const rows = Math.ceil(compResults.length / cols);
        const colWidths = Array(cols).fill(0);
        const rowHeights = Array(rows).fill(0);
        compResults.forEach((comp, idx) => {
          const r = packAxis === 'X' ? Math.floor(idx / cols) : idx % rows;
          const c = packAxis === 'X' ? idx % cols : Math.floor(idx / rows);
          colWidths[c] = Math.max(colWidths[c], comp.w);
          rowHeights[r] = Math.max(rowHeights[r], comp.h);
        });
        const colX = [];
        let cx = 0;
        for (let c = 0; c < cols; c += 1) {
          colX.push(cx);
          cx += colWidths[c] + gap;
        }
        const rowY = [];
        let ry = 0;
        for (let r = 0; r < rows; r += 1) {
          rowY.push(ry);
          ry += rowHeights[r] + gap;
        }
        let totalW = 0;
        let totalH = 0;
        compResults.forEach((comp, idx) => {
          const r = packAxis === 'X' ? Math.floor(idx / cols) : idx % rows;
          const c = packAxis === 'X' ? idx % cols : Math.floor(idx / rows);
          const ox = colX[c] + Math.round((colWidths[c] - comp.w) / 2);
          const oy = rowY[r] + Math.round((rowHeights[r] - comp.h) / 2);
          comp.positions.forEach((p, id) => {
            outPos.set(id, { x: ox + p.x, y: oy + p.y });
          });
          totalW = Math.max(totalW, colX[c] + colWidths[c]);
          totalH = Math.max(totalH, rowY[r] + rowHeights[r]);
        });
        return { positions: outPos, width: totalW, height: totalH };
      }

      let cursor = 0;
      const maxCompW = Math.max(0, ...compResults.map((c) => c.w));
      const maxCompH = Math.max(0, ...compResults.map((c) => c.h));
      let totalW = 0;
      let totalH = 0;

      compResults.forEach((comp) => {
        const ox = packAxis === 'X' ? cursor : Math.round((maxCompW - comp.w) / 2);
        const oy = packAxis === 'Y' ? cursor : Math.round((maxCompH - comp.h) / 2);
        comp.positions.forEach((p, id) => {
          outPos.set(id, { x: ox + p.x, y: oy + p.y });
        });
        if (packAxis === 'X') {
          cursor += comp.w + gap;
          totalW = Math.max(totalW, ox + comp.w);
          totalH = Math.max(totalH, oy + comp.h);
        } else {
          cursor += comp.h + gap;
          totalW = Math.max(totalW, ox + comp.w);
          totalH = Math.max(totalH, oy + comp.h);
        }
      });

      return { positions: outPos, width: totalW, height: totalH };
    };

    // Lay out connected components independently with ELK, then pack components along packAxis ('X' or 'Y')
    const layoutWithComponents = async (
      elk,
      items,
      itemEdges,
      dir,
      packAxis,
      sizeFn,
      allowGridWrap = false,
      isRootWithContainers = false
    ) => {
      const itemMap = new Map(items.map((it) => [it.id, it]));
      const adj = new Map(items.map((it) => [it.id, new Set()]));
      const cleanEdges = itemEdges.filter(
        (e) =>
          e.sources?.[0] &&
          e.targets?.[0] &&
          e.sources[0] !== e.targets[0] &&
          itemMap.has(e.sources[0]) &&
          itemMap.has(e.targets[0])
      );
      cleanEdges.forEach((e) => {
        adj.get(e.sources[0]).add(e.targets[0]);
        adj.get(e.targets[0]).add(e.sources[0]);
      });

      const visited = new Set();
      const components = [];
      items.forEach((it) => {
        if (visited.has(it.id)) return;
        const compIds = [];
        const queue = [it.id];
        visited.add(it.id);
        while (queue.length > 0) {
          const cur = queue.shift();
          compIds.push(cur);
          adj.get(cur).forEach((nxt) => {
            if (!visited.has(nxt)) {
              visited.add(nxt);
              queue.push(nxt);
            }
          });
        }
        components.push(compIds);
      });

      const compResults = [];
      for (const compIds of components) {
        if (compIds.length === 1) {
          const id = compIds[0];
          const sz = sizeFn(itemMap.get(id));
          compResults.push({
            ids: compIds,
            positions: new Map([[id, { x: 0, y: 0 }]]),
            w: sz.w,
            h: sz.h,
          });
          continue;
        }
        const compSet = new Set(compIds);
        const compEdges = cleanEdges.filter(
          (e) => compSet.has(e.sources[0]) && compSet.has(e.targets[0])
        );
        const laid = await elk.layout({
          id: `comp-${compIds[0]}`,
          layoutOptions: buildElkOptions(dir, isRootWithContainers),
          children: compIds.map((id) => {
            const sz = sizeFn(itemMap.get(id));
            return { id, width: sz.w, height: sz.h };
          }),
          edges: compEdges,
        });
        let minX = Infinity;
        let minY = Infinity;
        let maxX = 0;
        let maxY = 0;
        const rawPos = new Map();
        (laid.children || []).forEach((c) => {
          minX = Math.min(minX, c.x);
          minY = Math.min(minY, c.y);
          maxX = Math.max(maxX, c.x + (c.width || 240));
          maxY = Math.max(maxY, c.y + (c.height || 88));
          rawPos.set(c.id, { x: c.x, y: c.y });
        });
        if (!Number.isFinite(minX)) minX = 0;
        if (!Number.isFinite(minY)) minY = 0;
        const normPos = new Map();
        rawPos.forEach((p, id) => {
          normPos.set(id, { x: Math.round(p.x - minX), y: Math.round(p.y - minY) });
        });
        compResults.push({
          ids: compIds,
          positions: normPos,
          w: Math.max(1, Math.round(maxX - minX)),
          h: Math.max(1, Math.round(maxY - minY)),
        });
      }

      const packed = packComponentResults(compResults, packAxis, allowGridWrap);
      return { ...packed, compResults, packAxis, allowGridWrap };
    };

    try {
      const { default: ELK } = await import('elkjs/lib/elk.bundled.js');
      const elk = new ELK();

      // Pass 1: Lay out containers bottom-up (deepest nested containers first)
      const containerInnerPos = new Map();
      const containerInnerMeta = new Map();
      const containerSizeMap = new Map();
      const containerPadTopMap = new Map();
      const containerContentSpan = new Map();
      const padX = 28;
      const padBottom = 26;

      const getContainerPadTop = (c, contentW) => {
        const approxChars = Math.max(24, Math.floor((contentW + 24) / 7.2));
        const titleLines = Math.max(1, Math.ceil(String(c.data?.title || '').length / approxChars));
        const subLen = String(c.data?.subtitle || '').length;
        const subLines = subLen > 0 ? Math.ceil(subLen / (approxChars + 6)) : 0;
        return Math.max(70, 26 + titleLines * 20 + subLines * 16 + 18);
      };

      const getDepth = (cid) => {
        let d = 0;
        let cur = cid;
        const seen = new Set();
        while (parentOfNode.has(cur) && !seen.has(cur)) {
          seen.add(cur);
          cur = parentOfNode.get(cur);
          d += 1;
        }
        return d;
      };
      const containersBottomUp = [...containers].sort((a, b) => getDepth(b.id) - getDepth(a.id));

      const sizeWithContainers = (item) =>
        isContainer(item) ? containerSizeMap.get(item.id) || getNodeSize(item) : getNodeSize(item);

      for (const c of containersBottomUp) {
        const kids = childrenByContainer.get(c.id) || [];
        if (kids.length === 0) {
          const { w, h } = getNodeSize(c);
          containerPadTopMap.set(c.id, getContainerPadTop(c, Math.max(260, w - padX * 2)));
          containerSizeMap.set(c.id, { w, h });
          continue;
        }
        const kidSet = new Set(kids.map((k) => k.id));
        const innerEdges = edges
          .filter((e) => {
            // Include edges directly between kids or between sub-children inside kids
            const src = kidSet.has(e.source) ? e.source : parentOfNode.get(e.source);
            const tgt = kidSet.has(e.target) ? e.target : parentOfNode.get(e.target);
            return src && tgt && src !== tgt && kidSet.has(src) && kidSet.has(tgt);
          })
          .map((e) => ({
            id: e.id,
            sources: [kidSet.has(e.source) ? e.source : parentOfNode.get(e.source)],
            targets: [kidSet.has(e.target) ? e.target : parentOfNode.get(e.target)],
          }));

        // Inside horizontal bands (when root flows DOWN), children flow RIGHT & pack along X;
        // inside vertical columns (when root flows RIGHT), children flow DOWN & pack along Y.
        const innerDir = isHorizontal ? 'DOWN' : 'RIGHT';
        const innerPack = isHorizontal ? 'Y' : 'X';
        const laidInner = await layoutWithComponents(
          elk,
          kids,
          innerEdges,
          innerDir,
          innerPack,
          sizeWithContainers,
          true
        );
        const containerW = Math.max(320, laidInner.width + padX * 2);
        const padTop = getContainerPadTop(c, containerW - padX * 2);
        containerPadTopMap.set(c.id, padTop);
        containerInnerPos.set(c.id, laidInner.positions);
        containerInnerMeta.set(c.id, {
          compResults: laidInner.compResults,
          packAxis: innerPack,
          allowGridWrap: true,
        });
        containerContentSpan.set(c.id, { w: laidInner.width, h: laidInner.height });
        containerSizeMap.set(c.id, {
          w: containerW,
          h: Math.max(160, laidInner.height + padTop + padBottom),
        });
      }

      // Align root-level swimlane widths (in Format DOWN) or heights (in Format RIGHT) for clean bands
      const rootSwimlanes = rootContainers.filter((c) => c.data?.shape === 'swimlane');
      if (rootSwimlanes.length > 1) {
        if (!isHorizontal) {
          const maxLaneW = Math.max(...rootSwimlanes.map((c) => containerSizeMap.get(c.id).w));
          rootSwimlanes.forEach((c) => {
            const sz = containerSizeMap.get(c.id);
            const span = containerContentSpan.get(c.id);
            const relMap = containerInnerPos.get(c.id);
            if (span && relMap && sz.w < maxLaneW) {
              const extraX = Math.round((maxLaneW - padX * 2 - span.w) / 2);
              if (extraX > 0) {
                relMap.forEach((p, childId) => {
                  relMap.set(childId, { x: p.x + extraX, y: p.y });
                });
              }
            }
            containerSizeMap.set(c.id, { w: maxLaneW, h: sz.h });
          });
        } else {
          const maxLaneH = Math.max(...rootSwimlanes.map((c) => containerSizeMap.get(c.id).h));
          rootSwimlanes.forEach((c) => {
            const sz = containerSizeMap.get(c.id);
            containerSizeMap.set(c.id, { w: sz.w, h: maxLaneH });
          });
        }
      }

      // Pass 2: Lay out root containers + standalone nodes at root level
      const rootItems = [...rootContainers, ...standaloneNodes];
      const rootSet = new Set(rootItems.map((r) => r.id));
      const rootEdgesMap = new Map();
      edges.forEach((e) => {
        const rs = getRootOwner(e.source);
        const rt = getRootOwner(e.target);
        if (rs === rt || !rootSet.has(rs) || !rootSet.has(rt)) return;
        const key = `${rs}->${rt}`;
        const labelStr = String(e.label || '').trim();
        const existing = rootEdgesMap.get(key);
        if (!existing) {
          rootEdgesMap.set(key, {
            id: `re-${e.id}`,
            sources: [rs],
            targets: [rt],
            ...(labelStr
              ? {
                  labels: [
                    {
                      text: labelStr,
                      width: Math.max(52, Math.min(200, labelStr.length * 7 + 16)),
                      height: 24,
                    },
                  ],
                }
              : {}),
          });
        } else if (
          labelStr &&
          (!existing.labels?.length || labelStr.length > existing.labels[0].text.length)
        ) {
          existing.labels = [
            {
              text: labelStr,
              width: Math.max(52, Math.min(200, labelStr.length * 7 + 16)),
              height: 24,
            },
          ];
        }
      });

      const rootPack =
        rootContainers.length > 0 ? (isHorizontal ? 'X' : 'Y') : isHorizontal ? 'Y' : 'X';
      const laidRoot = await layoutWithComponents(
        elk,
        rootItems,
        Array.from(rootEdgesMap.values()),
        direction,
        rootPack,
        sizeWithContainers,
        false,
        rootContainers.length > 0
      );
      const rootPosMap = laidRoot.positions;

      // Compute initial absolute positions top-down (root -> nested containers -> leaf nodes)
      const finalPosMap = new Map();
      rootItems.forEach((item) => {
        if (rootPosMap.has(item.id)) {
          finalPosMap.set(item.id, rootPosMap.get(item.id));
        }
      });
      const containersTopDown = [...containers].sort((a, b) => getDepth(a.id) - getDepth(b.id));
      const applyContainerChildren = (c) => {
        const cp = finalPosMap.get(c.id) || c.position;
        finalPosMap.set(c.id, cp);
        const relMap = containerInnerPos.get(c.id);
        const cPadTop = containerPadTopMap.get(c.id) || 74;
        if (relMap) {
          relMap.forEach((rel, childId) => {
            finalPosMap.set(childId, {
              x: cp.x + padX + rel.x,
              y: cp.y + cPadTop + rel.y,
            });
          });
        }
      };
      containersTopDown.forEach(applyContainerChildren);

      // Cross-layer barycenter refinement: reorder components inside each container
      // to align with connected external nodes and minimize cross-layer edge crossings.
      const extNeighbors = new Map();
      edges.forEach((e) => {
        if (e.source === e.target) return;
        if (!extNeighbors.has(e.source)) extNeighbors.set(e.source, []);
        if (!extNeighbors.has(e.target)) extNeighbors.set(e.target, []);
        extNeighbors.get(e.source).push(e.target);
        extNeighbors.get(e.target).push(e.source);
      });
      containersTopDown.forEach((c) => {
        const meta = containerInnerMeta.get(c.id);
        if (!meta || meta.compResults.length < 2) return;
        const kidIds = new Set((childrenByContainer.get(c.id) || []).map((k) => k.id));
        const scored = meta.compResults.map((comp, idx) => {
          const coords = [];
          comp.ids.forEach((nid) => {
            (extNeighbors.get(nid) || []).forEach((otherId) => {
              if (kidIds.has(otherId)) return;
              const op = finalPosMap.get(otherId);
              if (op) coords.push(meta.packAxis === 'X' ? op.x : op.y);
            });
          });
          const bary =
            coords.length > 0 ? coords.reduce((a, b) => a + b, 0) / coords.length : null;
          return { comp, idx, bary };
        });
        if (scored.some((s) => s.bary !== null)) {
          scored.sort((a, b) => {
            if (a.bary !== null && b.bary !== null) return a.bary - b.bary;
            if (a.bary !== null) return -1;
            if (b.bary !== null) return 1;
            return a.idx - b.idx;
          });
          const repacked = packComponentResults(
            scored.map((s) => s.comp),
            meta.packAxis,
            meta.allowGridWrap
          );
          const sz = containerSizeMap.get(c.id);
          if (!isHorizontal && sz && repacked.width + padX * 2 < sz.w) {
            const extraX = Math.round((sz.w - padX * 2 - repacked.width) / 2);
            if (extraX > 0) {
              repacked.positions.forEach((p, id) => {
                repacked.positions.set(id, { x: p.x + extraX, y: p.y });
              });
            }
          }
          containerInnerPos.set(c.id, repacked.positions);
          applyContainerChildren(c);
        }
      });

      setNodes((nds) =>
        nds.map((n) => {
          const nextPos = finalPosMap.get(n.id);
          if (isContainer(n) && containerSizeMap.has(n.id)) {
            const sz = containerSizeMap.get(n.id);
            return {
              ...n,
              zIndex: -1,
              position: nextPos || n.position,
              width: sz.w,
              height: sz.h,
              style: { ...(n.style || {}), width: sz.w, height: sz.h },
            };
          }
          return nextPos ? { ...n, position: nextPos } : n;
        })
      );

      const nodeById = new Map(nodes.map((n) => [n.id, n]));
      const outgoingByNode = new Map();
      edges.forEach((e) => {
        if (!outgoingByNode.has(e.source)) outgoingByNode.set(e.source, []);
        outgoingByNode.get(e.source).push(e);
      });

      setEdges((eds) =>
        eds.map((e) => {
          const sp = finalPosMap.get(e.source);
          const tp = finalPosMap.get(e.target);
          const srcNode = nodeById.get(e.source);
          const outList = outgoingByNode.get(e.source) || [];
          const isDecisionOrMulti =
            srcNode?.data?.shape === 'decision' || outList.length >= 2;

          let sourceHandle = isHorizontal ? 'right' : 'bottom';
          let targetHandle = isHorizontal ? 'left' : 'top';
          if (sp && tp) {
            const dx = tp.x - sp.x;
            const dy = tp.y - sp.y;
            if (!isHorizontal) {
              // Vertical flow: if target is in the same horizontal band, connect left<->right
              if (Math.abs(dy) < 48 && Math.abs(dx) >= 48) {
                sourceHandle = dx >= 0 ? 'right' : 'left';
                targetHandle = dx >= 0 ? 'left' : 'right';
              } else if (dy < 0 && Math.abs(dx) < 48) {
                // Loop-back directly above in same column: loop cleanly around the right side
                sourceHandle = 'right';
                targetHandle = 'right';
              } else if (dy < 0) {
                sourceHandle = dx >= 0 ? 'right' : 'left';
                targetHandle = dx >= 0 ? 'left' : 'right';
              } else if (isDecisionOrMulti && dy > 40 && Math.abs(dx) > 160) {
                // Decision / multi-branch side exit when another branch goes straighter down
                const hasStraighter = outList.some((other) => {
                  if (other.id === e.id) return false;
                  const otp = finalPosMap.get(other.target);
                  return otp && otp.y - sp.y > 40 && Math.abs(otp.x - sp.x) < Math.abs(dx) * 0.6;
                });
                if (hasStraighter) {
                  sourceHandle = dx >= 0 ? 'right' : 'left';
                  targetHandle = 'top';
                }
              }
            } else {
              // Horizontal flow: if target is in the same vertical column, connect top<->bottom
              if (Math.abs(dx) < 48 && Math.abs(dy) >= 48) {
                sourceHandle = dy >= 0 ? 'bottom' : 'top';
                targetHandle = dy >= 0 ? 'top' : 'bottom';
              } else if (dx < 0 && Math.abs(dy) < 48) {
                // Loop-back directly to the left in same row: loop cleanly underneath
                sourceHandle = 'bottom';
                targetHandle = 'bottom';
              } else if (dx < 0) {
                sourceHandle = dy >= 0 ? 'bottom' : 'top';
                targetHandle = dy >= 0 ? 'top' : 'bottom';
              } else if (isDecisionOrMulti && dx > 40 && Math.abs(dy) > 120) {
                // Decision / multi-branch side exit when another branch goes straighter right
                const hasStraighter = outList.some((other) => {
                  if (other.id === e.id) return false;
                  const otp = finalPosMap.get(other.target);
                  return otp && otp.x - sp.x > 40 && Math.abs(otp.y - sp.y) < Math.abs(dy) * 0.6;
                });
                if (hasStraighter) {
                  sourceHandle = dy >= 0 ? 'bottom' : 'top';
                  targetHandle = 'left';
                }
              }
            }
          }

          return {
            ...e,
            sourceHandle,
            targetHandle,
            pathOptions: { offset: hasAnyLabels ? 14 : 10 },
          };
        })
      );
      setTimeout(() => fitDiagramWithMargin(300), 50);
    } catch {
      // ignore layout errors
    }
  };

  const exportDiagram = () => {
    const blob = new Blob([JSON.stringify(activeDiagram, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDiagram.name.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCanvasImage = async (format = 'png') => {
    const flowNodes = getNodes();
    if (flowNodes.length === 0) return;
    const viewportEl = canvasHostRef.current?.querySelector('.react-flow__viewport');
    if (!viewportEl) return;

    const bounds = getNodesBounds(flowNodes);
    const pad = 100;
    const imageWidth = Math.max(900, Math.round(bounds.width + pad * 2));
    const imageHeight = Math.max(600, Math.round(bounds.height + pad * 2));
    const tx = Math.round(-bounds.x + pad);
    const ty = Math.round(-bounds.y + pad);

    const options = {
      backgroundColor: '#0b1120',
      width: imageWidth,
      height: imageHeight,
      pixelRatio: format === 'svg' ? 1 : 2,
      quality: format === 'jpeg' ? 0.96 : 1,
      style: {
        width: `${imageWidth}px`,
        height: `${imageHeight}px`,
        transform: `translate(${tx}px, ${ty}px) scale(1)`,
        transformOrigin: '0 0',
      },
      filter: (domNode) => {
        if (domNode?.classList?.contains('react-flow__resize-control')) return false;
        return true;
      },
    };

    try {
      const dataUrl =
        format === 'jpeg'
          ? await toJpeg(viewportEl, options)
          : format === 'svg'
            ? await toSvg(viewportEl, options)
            : await toPng(viewportEl, options);
      const slug = activeDiagram.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${slug}.${format === 'jpeg' ? 'jpg' : format}`;
      a.click();
    } catch {
      window.alert('Could not export diagram image. Try zooming or removing external image URLs.');
    }
  };

  const handleImportJson = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(String(e.target?.result || '{}'));

        // Case 1: Full workspace backup or multi-diagram file
        const multiDiagrams = parsed?.canvasData?.diagrams || parsed?.diagrams;
        if (Array.isArray(multiDiagrams) && multiDiagrams.length > 0) {
          const baseTs = Date.now();
          const validDiagrams = multiDiagrams.filter(
            (d) => Array.isArray(d.nodes) && Array.isArray(d.edges)
          );
          if (validDiagrams.length === 0) {
            window.alert('No valid diagrams found in this JSON file.');
            return;
          }

          const idMap = new Map();
          validDiagrams.forEach((d, idx) => {
            idMap.set(d.id, `diag-${baseTs}-${idx}`);
          });

          const importedList = validDiagrams.map((d, idx) => ({
            id: idMap.get(d.id),
            parentId: d.parentId && idMap.has(d.parentId) ? idMap.get(d.parentId) : null,
            name: d.name || `Imported ${idx + 1}`,
            nodes: d.nodes.map((n) => sanitizeImportedNode(n, idMap)),
            edges: d.edges,
          }));

          setDiagrams((prev) => [
            ...prev.map((d) => (d.id === activeId ? { ...d, nodes, edges } : d)),
            ...importedList,
          ]);
          const first = importedList[0];
          setActiveId(first.id);
          setNodes(first.nodes);
          setEdges(first.edges);
          setHistoryPast([]);
          setHistoryFuture([]);
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          setTimeout(() => fitDiagramWithMargin(250), 40);
          return;
        }

        // Case 2: Single diagram file ({ nodes, edges })
        if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
          const id = `diag-${Date.now()}`;
          const imported = {
            id,
            name: parsed.name || file.name.replace(/\.json$/i, ''),
            nodes: parsed.nodes.map((n) => sanitizeImportedNode(n, null)),
            edges: parsed.edges,
          };
          setDiagrams((prev) => [
            ...prev.map((d) => (d.id === activeId ? { ...d, nodes, edges } : d)),
            imported,
          ]);
          setActiveId(id);
          setNodes(imported.nodes);
          setEdges(imported.edges);
          setHistoryPast([]);
          setHistoryFuture([]);
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          setTimeout(() => fitDiagramWithMargin(250), 40);
          return;
        }

        window.alert('Unsupported JSON format. Please select a valid SUCT diagram or backup JSON file.');
      } catch {
        window.alert('Could not read this file. Make sure it is valid JSON.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const updateSelectedNodeMeta = (metaField, value) => {
    if (!selectedNodeId) return;
    pushInspectorHistory();
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== selectedNodeId) return n;
        const nextMeta = { ...(n.data.meta || {}), [metaField]: value };
        return { ...n, data: { ...n.data, meta: nextMeta } };
      })
    );
  };

  const handleNodeImageUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file || !selectedNodeId) return;
    compressImageFileToDataUrl(file).then((dataUrl) => {
      if (dataUrl) updateSelectedNode('imageUrl', dataUrl);
    });
    event.target.value = '';
  };

  const enrichedNodes = useMemo(
    () =>
      nodes.map((n) => ({
        ...n,
        data: {
          ...n.data,
          mermaidNames: mermaidNamesMap,
          onOpenSub: (id) => switchDiagramRef.current?.(id),
          onOpenMermaid: (mmdId) => onOpenMermaid?.(mmdId),
        },
      })),
    [nodes, mermaidNamesMap, onOpenMermaid]
  );

  return (
    <div className="ce-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={handleImportJson}
      />
      <input
        ref={nodeImageInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleNodeImageUpload}
      />

      {/* Left Rail: Compact Icon-Only Shapes */}
      {showSidebar && (
        <aside className="ce-palette" aria-label="Shapes Rail">
          <div className="ce-template-list">
            {SHAPE_TEMPLATES.map((tpl) => {
              const Icon = tpl.icon;
              return (
                <div
                  key={tpl.shape}
                  className="ce-template-item"
                  draggable
                  title={`${tpl.label} — ${tpl.subtitle} (Drag or click)`}
                  onDragStart={(e) => onDragStart(e, tpl)}
                  onClick={() => addShape(tpl)}
                >
                  <Icon size={16} />
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* Canvas with Hierarchy Breadcrumb Bar */}
      <div className="ce-canvas-wrap">
        {storageWarning && (
          <div className="mmd-error" role="alert">
            {storageWarning}
          </div>
        )}
        <div className="ce-breadcrumbs">
          <button
            type="button"
            className="ce-panel-toggle"
            onClick={() => setShowSidebar((v) => !v)}
            title={showSidebar ? 'Hide Shapes panel' : 'Show Shapes panel'}
          >
            {showSidebar ? <PanelLeftClose size={13} /> : <PanelLeftOpen size={13} />}
            <span>{showSidebar ? 'Hide Shapes' : 'Shapes'}</span>
          </button>
          {breadcrumbs.length > 1 && (
            <button
              type="button"
              className="ce-crumb-back-prominent"
              onClick={() => switchDiagram(breadcrumbs[breadcrumbs.length - 2].id)}
            >
              <ArrowLeft size={13} />
              <span>Back to {breadcrumbs[breadcrumbs.length - 2].name}</span>
            </button>
          )}
          {breadcrumbs.map((b, idx) => (
            <span key={b.id} className="ce-crumb-item">
              {idx > 0 && <ChevronRight size={13} className="ce-crumb-sep" />}
              <button
                type="button"
                className={`ce-crumb-btn ${b.id === activeId ? 'is-current' : ''}`}
                onClick={() => switchDiagram(b.id)}
              >
                {b.name}
              </button>
            </span>
          ))}
          <div className="dm-quick-switcher">
            {recentIds[1] && diagrams.some((d) => d.id === recentIds[1]) && (
              <button
                type="button"
                className="ce-panel-toggle"
                onClick={() => switchDiagram(recentIds[1])}
                title={`Switch back to ${diagrams.find((d) => d.id === recentIds[1])?.name}`}
              >
                <ArrowLeft size={12} />
                <span>Previous</span>
              </button>
            )}
            <input
              type="text"
              className="dm-inline-rename"
              value={activeDiagram.name}
              onChange={(e) => renameActiveDiagram(e.target.value)}
              title="Rename active diagram"
              aria-label="Diagram name"
            />
            <button
              type="button"
              className="ce-panel-toggle"
              onClick={createNewDiagram}
              title="New blank diagram"
            >
              <FolderPlus size={12} />
              <span>New</span>
            </button>
            <button
              type="button"
              className="ce-panel-toggle"
              onClick={duplicateActiveDiagram}
              title="Duplicate current diagram"
            >
              <Copy size={12} />
            </button>
            <button
              type="button"
              className="ce-panel-toggle"
              onClick={() => fileInputRef.current?.click()}
              title="Import diagram(s) from .json"
            >
              <Upload size={12} />
            </button>
            <button
              type="button"
              className="ce-panel-toggle"
              onClick={exportDiagram}
              title="Export active diagram as .json"
            >
              <Download size={12} />
            </button>
            <button
              type="button"
              className="ce-panel-toggle"
              onClick={() => exportCanvasImage('png')}
              title="Export high-res PNG image"
            >
              <ImageIcon size={12} />
              <span>PNG</span>
            </button>
            <button
              type="button"
              className="ce-panel-toggle"
              onClick={() => exportCanvasImage('jpeg')}
              title="Export high-res JPEG image"
            >
              <ImageIcon size={12} />
              <span>JPG</span>
            </button>
            <button
              type="button"
              className="ce-panel-toggle"
              onClick={() => exportCanvasImage('svg')}
              title="Export active diagram as .svg"
            >
              <FileCode2 size={12} />
              <span>SVG</span>
            </button>
            {diagrams.length > 1 && (
              <button
                type="button"
                className="ce-panel-toggle ce-panel-del"
                onClick={deleteActiveDiagram}
                title="Delete this diagram"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
        </div>

        <div ref={canvasHostRef} className="ce-canvas" onDrop={onDrop} onDragOver={onDragOver}>
          <ReactFlow
            nodes={enrichedNodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            nodesDraggable
            nodesConnectable
            elementsSelectable
            connectionMode={ConnectionMode.Loose}
            connectionLineType={ConnectionLineType.SmoothStep}
            connectionLineStyle={{ stroke: '#60a5fa', strokeWidth: 2 }}
            defaultEdgeOptions={BASE_EDGE_STYLE}
            onNodesChange={handleNodesChange}
            onEdgesChange={handleEdgesChange}
            onConnect={onConnect}
            onReconnect={onReconnect}
            onNodeDragStart={handleNodeDragStart}
            onNodeDragStop={() => {
              containerDragRef.current = null;
            }}
            onNodeClick={(_e, node) => {
              setSelectedNodeId(node.id);
              setSelectedEdgeId(null);
            }}
            onNodeDoubleClick={(_e, node) => {
              if (node.data?.subDiagramId) {
                switchDiagram(node.data.subDiagramId);
              } else {
                setSelectedNodeId(node.id);
                setSelectedEdgeId(null);
                setTimeout(() => {
                  titleInputRef.current?.focus();
                  titleInputRef.current?.select();
                }, 20);
              }
            }}
          onEdgeClick={(_e, edge) => {
            setSelectedEdgeId(edge.id);
            setSelectedNodeId(null);
          }}
          onPaneClick={() => {
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
          }}
          onInit={() => setTimeout(() => fitDiagramWithMargin(0), 30)}
          minZoom={0.15}
          maxZoom={4}
          deleteKeyCode={['Backspace', 'Delete']}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#1e293b" gap={20} size={1.4} />
          <Panel position="bottom-left" className="ce-floating-tools">
            <button
              type="button"
              className="ce-tool-btn ce-tool-primary"
              onClick={() => autoFormat('RIGHT')}
              title="Auto-align left to right"
            >
              <Wand2 size={13} /> Format →
            </button>
            <button
              type="button"
              className="ce-tool-btn ce-tool-primary"
              onClick={() => autoFormat('DOWN')}
              title="Auto-align top to bottom"
            >
              <Wand2 size={13} /> Format ↓
            </button>
            <span className="ce-tool-sep" />
            <button
              type="button"
              className="ce-tool-btn"
              onClick={undo}
              disabled={historyPast.length === 0}
              title="Undo (Ctrl+Z)"
            >
              <Undo2 size={13} />
            </button>
            <button
              type="button"
              className="ce-tool-btn"
              onClick={redo}
              disabled={historyFuture.length === 0}
              title="Redo (Ctrl+Y)"
            >
              <Redo2 size={13} />
            </button>
            <span className="ce-tool-sep" />
            <button
              type="button"
              className="ce-tool-btn"
              onClick={() => zoomOut({ duration: 200 })}
              title="Zoom Out"
            >
              <ZoomOut size={13} />
            </button>
            <button
              type="button"
              className="ce-tool-btn"
              onClick={() => zoomIn({ duration: 200 })}
              title="Zoom In"
            >
              <ZoomIn size={13} />
            </button>
            <button
              type="button"
              className="ce-tool-btn"
              onClick={() => fitDiagramWithMargin(250)}
              title="Fit to screen"
            >
              <Maximize2 size={13} /> Fit
            </button>
            <span className="ce-tool-sep" />
            <button
              type="button"
              className={`ce-tool-btn ${showMiniMap ? 'is-active' : ''}`}
              onClick={() => setShowMiniMap((v) => !v)}
              title={showMiniMap ? 'Hide MiniMap' : 'Show MiniMap'}
            >
              <MapIcon size={13} /> Map
            </button>
            <button
              type="button"
              className="ce-tool-btn"
              onClick={() => {
                if (nodes.length === 0 && edges.length === 0) return;
                if (!window.confirm('Clear all shapes and lines on this diagram?')) return;
                pushHistory();
                setNodes([]);
                setEdges([]);
                setSelectedNodeId(null);
                setSelectedEdgeId(null);
              }}
              title="Clear canvas"
            >
              <Eraser size={13} /> Clear
            </button>
          </Panel>
          {showMiniMap && (
            <MiniMap
              position="bottom-right"
              pannable
              zoomable
              nodeColor="#60a5fa"
              maskColor="rgba(11, 17, 32, 0.78)"
            />
          )}
          </ReactFlow>
        </div>
      </div>

      {/* Right Edit Panel */}
      {(selectedNode || selectedEdge) && (
        <aside className="ce-inspector">
          <div className="ce-inspector-head">
            <h3>{selectedNode ? 'Edit Shape' : 'Edit Line'}</h3>
            <div className="ce-head-btns">
              {selectedNode && (
                <button
                  type="button"
                  className="ce-copy-btn"
                  onClick={duplicateSelectedNode}
                  title="Duplicate"
                >
                  <Copy size={13} />
                </button>
              )}
              <button type="button" className="ce-del-btn" onClick={deleteSelected}>
                <Trash2 size={14} /> Delete
              </button>
              <button
                type="button"
                className="ce-copy-btn"
                onClick={() => {
                  setSelectedNodeId(null);
                  setSelectedEdgeId(null);
                }}
                title="Close Inspector"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {selectedNode && (
            <div className="ce-inspector-form">
              <label>
                <span>Title</span>
                <input
                  ref={titleInputRef}
                  type="text"
                  value={selectedNode.data.title || ''}
                  onChange={(e) => updateSelectedNode('title', e.target.value)}
                />
              </label>
              <label>
                <span>Subtitle / Details</span>
                <textarea
                  rows={3}
                  value={selectedNode.data.subtitle || ''}
                  onChange={(e) => updateSelectedNode('subtitle', e.target.value)}
                />
              </label>
              <label>
                <span>Shape</span>
                <select
                  value={selectedNode.data.shape || 'process'}
                  onChange={(e) => updateSelectedNode('shape', e.target.value)}
                >
                  {SHAPE_TEMPLATES.map((t) => (
                    <option key={t.shape} value={t.shape}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              {selectedNode.data.shape === 'entity' && (
                <div>
                  <span className="dm-label-span">
                    Table Columns ({(selectedNode.data.columns || []).length})
                  </span>
                  <div className="dm-subflow-controls">
                    {(selectedNode.data.columns || []).map((col, idx) => (
                      <div key={idx} className="dm-linked-row">
                        <select
                          style={{ width: 64 }}
                          value={col.key || ''}
                          onChange={(e) => {
                            const next = [...(selectedNode.data.columns || [])];
                            next[idx] = { ...next[idx], key: e.target.value };
                            updateSelectedNode('columns', next);
                          }}
                        >
                          <option value="">—</option>
                          <option value="PK">PK</option>
                          <option value="FK">FK</option>
                        </select>
                        <input
                          type="text"
                          placeholder="column"
                          value={col.name || ''}
                          onChange={(e) => {
                            const next = [...(selectedNode.data.columns || [])];
                            next[idx] = { ...next[idx], name: e.target.value };
                            updateSelectedNode('columns', next);
                          }}
                        />
                        <input
                          type="text"
                          style={{ width: 84 }}
                          placeholder="type"
                          value={col.type || ''}
                          onChange={(e) => {
                            const next = [...(selectedNode.data.columns || [])];
                            next[idx] = { ...next[idx], type: e.target.value };
                            updateSelectedNode('columns', next);
                          }}
                        />
                        <button
                          type="button"
                          className="dm-icon-del"
                          onClick={() => {
                            const next = (selectedNode.data.columns || []).filter(
                              (_c, cIdx) => cIdx !== idx
                            );
                            updateSelectedNode('columns', next);
                          }}
                          title="Remove column"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="ce-action-btn"
                      onClick={() => {
                        const next = [
                          ...(selectedNode.data.columns || []),
                          { name: 'field', type: 'string', key: '' },
                        ];
                        updateSelectedNode('columns', next);
                      }}
                    >
                      <Plus size={12} /> Add Column
                    </button>
                  </div>
                </div>
              )}
              <div>
                <span className="dm-label-span">Hierarchy / Sub-Flow Link</span>
                <div className="dm-subflow-controls">
                  <select
                    value={selectedNode.data.subDiagramId || ''}
                    onChange={(e) => updateSelectedNode('subDiagramId', e.target.value)}
                  >
                    <option value="">None (No Sub-Flow)</option>
                    {diagrams
                      .filter((d) => d.id !== activeId)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                  {selectedNode.data.subDiagramId ? (
                    <button
                      type="button"
                      className="ce-action-btn ce-action-primary"
                      onClick={() => switchDiagram(selectedNode.data.subDiagramId)}
                    >
                      <CornerDownRight size={13} /> Open Sub-Flow
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ce-action-btn"
                      onClick={createChildSubFlow}
                    >
                      <Plus size={13} /> Create Sub-Flow
                    </button>
                  )}
                </div>
              </div>
              <div>
                <span className="dm-label-span">
                  Linked Mermaid / PUML Diagrams ({getSelectedMermaidIds(selectedNode).length})
                </span>
                <div className="dm-subflow-controls">
                  {getSelectedMermaidIds(selectedNode).map((mId) => (
                    <div key={mId} className="dm-linked-row">
                      <button
                        type="button"
                        className="ce-action-btn ce-action-primary dm-linked-open"
                        onClick={() => onOpenMermaid?.(mId)}
                      >
                        <CornerDownRight size={12} /> {mermaidNamesMap[mId] || mId}
                      </button>
                      <button
                        type="button"
                        className="dm-icon-del"
                        onClick={() => removeMermaidLink(mId)}
                        title="Remove link"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  <div className="dm-linked-row">
                    <select
                      value={pendingMermaidId}
                      onChange={(e) => setPendingMermaidId(e.target.value)}
                    >
                      <option value="">Select Mermaid / PUML to link...</option>
                      {mermaidList
                        .filter((m) => !getSelectedMermaidIds(selectedNode).includes(m.id))
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      className="dm-new-btn"
                      disabled={!pendingMermaidId}
                      onClick={() => addMermaidLink(pendingMermaidId)}
                    >
                      <Plus size={12} /> Add
                    </button>
                  </div>
                </div>
              </div>
              <div>
                <span className="dm-label-span">Image / Screenshot</span>
                <div className="dm-subflow-controls">
                  <button
                    type="button"
                    className="ce-action-btn"
                    onClick={() => nodeImageInputRef.current?.click()}
                  >
                    <ImageIcon size={13} />{' '}
                    {selectedNode.data.imageUrl ? 'Replace Image' : 'Upload Image'}
                  </button>
                  {selectedNode.data.imageUrl && (
                    <button
                      type="button"
                      className="ce-del-btn"
                      onClick={() => updateSelectedNode('imageUrl', '')}
                    >
                      Remove Image
                    </button>
                  )}
                </div>
              </div>
              <div>
                <span className="dm-label-span">Shape Color</span>
                <div className="dm-swatches">
                  {COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.id}
                      type="button"
                      className={`dm-swatch-pill ${selectedNode.data.color === sw.id ? 'is-active' : ''}`}
                      onClick={() => updateSelectedNode('color', sw.id)}
                    >
                      <span
                        className="dm-swatch-dot"
                        style={{ backgroundColor: sw.border }}
                      />
                      <span>{sw.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <details className="ce-meta-details" open={Boolean(selectedNode.data.meta)}>
                <summary className="dm-label-span" style={{ cursor: 'pointer' }}>
                  Requirement Details (Optional)
                </summary>
                <div className="ce-meta-fields">
                  <label>
                    <span>Status</span>
                    <select
                      value={selectedNode.data.meta?.status || 'Confirmed'}
                      onChange={(e) => updateSelectedNodeMeta('status', e.target.value)}
                    >
                      <option value="Confirmed">Confirmed</option>
                      <option value="Draft">Draft</option>
                      <option value="Phase 2+">Phase 2+</option>
                    </select>
                  </label>
                  <label>
                    <span>Who Runs It</span>
                    <input
                      type="text"
                      value={selectedNode.data.meta?.whoRuns || ''}
                      onChange={(e) => updateSelectedNodeMeta('whoRuns', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>Who Approves</span>
                    <input
                      type="text"
                      value={selectedNode.data.meta?.whoApproves || ''}
                      onChange={(e) => updateSelectedNodeMeta('whoApproves', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>What Enters</span>
                    <input
                      type="text"
                      value={selectedNode.data.meta?.enters || ''}
                      onChange={(e) => updateSelectedNodeMeta('enters', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>Member Profile Update</span>
                    <input
                      type="text"
                      value={selectedNode.data.meta?.memberUpdate || ''}
                      onChange={(e) => updateSelectedNodeMeta('memberUpdate', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>What Goes Out</span>
                    <input
                      type="text"
                      value={selectedNode.data.meta?.outputs || ''}
                      onChange={(e) => updateSelectedNodeMeta('outputs', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>Open Question</span>
                    <input
                      type="text"
                      value={selectedNode.data.meta?.openQuestion || ''}
                      onChange={(e) => updateSelectedNodeMeta('openQuestion', e.target.value)}
                    />
                  </label>
                </div>
              </details>
            </div>
          )}

          {selectedEdge && (
            <div className="ce-inspector-form">
              <label>
                <span>Line Label</span>
                <input
                  type="text"
                  placeholder="e.g. Yes, No, Sends Data"
                  value={selectedEdge.label || ''}
                  onChange={(e) => updateSelectedEdge({ label: e.target.value })}
                />
              </label>
              <label>
                <span>DB Cardinality Preset</span>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) updateSelectedEdge({ label: e.target.value });
                  }}
                >
                  <option value="">Set cardinality label...</option>
                  <option value="1 : 1">1 : 1 (One-to-One)</option>
                  <option value="1 : N">1 : N (One-to-Many)</option>
                  <option value="N : 1">N : 1 (Many-to-One)</option>
                  <option value="M : N">M : N (Many-to-Many)</option>
                </select>
              </label>
              <label>
                <span>Arrow Direction</span>
                <select
                  value={getEdgeDirection(selectedEdge)}
                  onChange={(e) => setEdgeDirection(e.target.value)}
                >
                  <option value="oneway">One-Way (→)</option>
                  <option value="both">Two-Way (↔)</option>
                  <option value="none">No Arrow (—)</option>
                </select>
              </label>
              <label>
                <span>Line Routing</span>
                <select
                  value={selectedEdge.type || 'smoothstep'}
                  onChange={(e) => updateSelectedEdge({ type: e.target.value })}
                >
                  <option value="smoothstep">Step (Orthogonal)</option>
                  <option value="default">Curved (Bezier)</option>
                  <option value="straight">Straight</option>
                </select>
              </label>
              <label>
                <span>Line Style</span>
                <select
                  value={selectedEdge.animated ? 'animated' : selectedEdge.style?.strokeDasharray ? 'dashed' : 'solid'}
                  onChange={(e) => {
                    const v = e.target.value;
                    const strokeColor = selectedEdge.style?.stroke || '#60a5fa';
                    if (v === 'animated') {
                      updateSelectedEdge({
                        animated: true,
                        style: { stroke: strokeColor, strokeWidth: 2 },
                      });
                    } else if (v === 'dashed') {
                      updateSelectedEdge({
                        animated: false,
                        style: { stroke: strokeColor, strokeWidth: 2, strokeDasharray: '5 5' },
                      });
                    } else {
                      updateSelectedEdge({
                        animated: false,
                        style: { stroke: strokeColor, strokeWidth: 2 },
                      });
                    }
                  }}
                >
                  <option value="solid">Solid</option>
                  <option value="dashed">Dashed</option>
                  <option value="animated">Animated Flow</option>
                </select>
              </label>
              <div>
                <span className="dm-label-span">Line Color</span>
                <div className="dm-swatches">
                  {COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.id}
                      type="button"
                      className={`dm-swatch-pill ${
                        (selectedEdge.style?.stroke || '#60a5fa') === sw.border ? 'is-active' : ''
                      }`}
                      onClick={() => setEdgeColor(sw.border)}
                    >
                      <span
                        className="dm-swatch-dot"
                        style={{ backgroundColor: sw.border }}
                      />
                      <span>{sw.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

export function CanvasReadOnlyPreview({ diagram }) {
  const nodes = Array.isArray(diagram?.nodes) ? diagram.nodes : [];
  const edges = Array.isArray(diagram?.edges) ? diagram.edges : [];
  return (
    <div style={{ width: '100%', height: '100%', background: '#0b1120' }}>
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          panOnDrag
          zoomOnScroll
          minZoom={0.15}
          maxZoom={6}
          fitView
          fitViewOptions={{ padding: 0.14 }}
          colorMode="dark"
        >
          <Background color="#1e293b" gap={20} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  );
}

export default function CanvasEditor({ onOpenMermaid }) {
  return (
    <ReactFlowProvider>
      <CanvasEditorInner onOpenMermaid={onOpenMermaid} />
    </ReactFlowProvider>
  );
}
