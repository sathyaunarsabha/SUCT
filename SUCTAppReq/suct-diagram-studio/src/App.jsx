import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  PenTool,
  Plus,
  Download,
  Upload,
  FileDown,
  FileCode2,
  FolderTree,
  Check,
  Layers,
  Cloud,
  LogOut,
  FileText,
  GitBranch,
} from 'lucide-react';
import './App.css';
import { OPEN_DECISIONS } from './examples/trustHierarchy';
import { buildSuctCanvasHierarchy } from './examples/seedSuctCanvas';
import { generateFullSddMarkdown } from './utils/specMarkdown';
import DecisionsDrawer from './components/DecisionsDrawer';
import GoogleDriveModal from './components/GoogleDriveModal';
import GitHubSyncModal from './components/GitHubSyncModal';
import LoginGate from './components/LoginGate';
import { clearAuthSession, getValidAuthSession } from './utils/authSession';
import { getOrRefreshDriveToken, saveWorkspaceToDrive } from './utils/googleDriveSync';
import ProjectExplorer from './components/ProjectExplorer';
import CanvasEditor from './components/CanvasEditor';
import MermaidStudio, { ensureLatestMermaidSeeded } from './components/MermaidStudio';
import SpecStudio, { ensureLatestSpecsSeeded } from './components/SpecStudio';

const CANVAS_STORAGE_KEY = 'suct-diagram-manager-v2';
const MERMAID_STORAGE_KEY = 'suct-mermaid-studio-v2';
const SPEC_STORAGE_KEY = 'suct-specs-sdd-v1';
const DEC_STORAGE_KEY = 'suct-decision-notes';
const PRE_RESTORE_KEY = 'suct-pre-restore-snapshot-v1';
const GDRIVE_CLIENT_ID_KEY = 'suct-gdrive-client-id';
const GDRIVE_AUTOSYNC_KEY = 'suct-gdrive-autosync';
const DEFAULT_GDRIVE_CLIENT_ID =
  '560577462247-b1i8smmlsno22jv9vc1v3cagh774u4lg.apps.googleusercontent.com';

function readHashRoute() {
  const hash = window.location.hash.replace(/^#/, '');
  const [mode, id] = hash.split('/');
  if (mode === 'mermaid') return { mode: 'mermaid', id: id || '' };
  if (mode === 'canvas') return { mode: 'canvas', id: id || '' };
  if (mode === 'specs') return { mode: 'specs', id: id || '' };
  return { mode: 'specs', id: '' };
}

export default function App() {
  const [authSession, setAuthSession] = useState(() => getValidAuthSession());
  const [initialRoute] = useState(() => readHashRoute());
  const [appMode, setRawAppMode] = useState(initialRoute.mode); // 'canvas' | 'mermaid' | 'specs'
  const [showDecisions, setShowDecisions] = useState(false);
  const [showGoogleDrive, setShowGoogleDrive] = useState(false);
  const [showGitHubSync, setShowGitHubSync] = useState(false);
  const [ghSyncStatus, setGhSyncStatus] = useState('idle'); // 'idle' | 'synced' | 'conflict' | 'error'
  const [driveClientId, setDriveClientId] = useState(() => {
    try {
      return (
        localStorage.getItem(GDRIVE_CLIENT_ID_KEY) ||
        import.meta.env.VITE_GOOGLE_CLIENT_ID ||
        DEFAULT_GDRIVE_CLIENT_ID
      );
    } catch {
      return import.meta.env.VITE_GOOGLE_CLIENT_ID || DEFAULT_GDRIVE_CLIENT_ID;
    }
  });
  const [driveToken, setDriveToken] = useState(null);
  const [driveAutoSync, setDriveAutoSync] = useState(() => {
    try {
      const saved = localStorage.getItem(GDRIVE_AUTOSYNC_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [driveSyncStatus, setDriveSyncStatus] = useState('idle'); // 'idle' | 'syncing' | 'synced' | 'error'
  const driveTokenRef = useRef(null);
  const driveAutoTimerRef = useRef(null);
  const [showProjectExplorer, setShowProjectExplorer] = useState(
    () =>
      initialRoute.mode !== 'specs' &&
      (typeof window !== 'undefined' ? window.innerWidth >= 900 : true)
  );
  const [explorerWidth, setExplorerWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('suct-explorer-width-v1'));
      if (Number.isFinite(saved) && saved >= 180 && saved <= 520) return saved;
    } catch {
      // ignore
    }
    return 245;
  });
  const [resizingExplorer, setResizingExplorer] = useState(false);
  const explorerDragRef = useRef({ startX: 0, startWidth: 245 });
  const [openMenu, setOpenMenu] = useState(null); // 'file' | 'view' | null
  const [showDiagramsMenu, setShowDiagramsMenu] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const [mermaidKey, setMermaidKey] = useState(0);
  const [specKey, setSpecKey] = useState(0);
  const [hasPreRestore, setHasPreRestore] = useState(() => {
    try {
      return Boolean(localStorage.getItem(PRE_RESTORE_KEY));
    } catch {
      return false;
    }
  });
  const backupInputRef = useRef(null);
  const menuBarRef = useRef(null);
  const diagramsMenuRef = useRef(null);

  const setAppMode = (mode) => {
    setRawAppMode(mode);
    if (mode !== 'canvas' && mode !== 'mermaid') {
      setShowProjectExplorer(false);
    } else if (typeof window !== 'undefined' && window.innerWidth >= 900) {
      setShowProjectExplorer(true);
    }
  };

  useEffect(() => {
    ensureLatestSpecsSeeded();
    ensureLatestMermaidSeeded();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('suct-explorer-width-v1', String(explorerWidth));
    } catch {
      // ignore
    }
  }, [explorerWidth]);

  useEffect(() => {
    if (!resizingExplorer) return undefined;
    const onMove = (e) => {
      const dx = e.clientX - explorerDragRef.current.startX;
      const next = Math.min(520, Math.max(180, explorerDragRef.current.startWidth + dx));
      setExplorerWidth(next);
    };
    const onUp = () => setResizingExplorer(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [resizingExplorer]);

  const startExplorerResize = (e) => {
    e.preventDefault();
    explorerDragRef.current = { startX: e.clientX, startWidth: explorerWidth };
    setResizingExplorer(true);
  };

  useEffect(() => {
    const onHashChange = () => {
      const { mode, id } = readHashRoute();
      setAppMode(mode);
      if (mode === 'canvas' && id) {
        try {
          const raw = localStorage.getItem(CANVAS_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.diagrams) && parsed.diagrams.some((d) => d.id === id)) {
              parsed.activeId = id;
              localStorage.setItem(CANVAS_STORAGE_KEY, JSON.stringify(parsed));
              setCanvasKey((k) => k + 1);
            }
          }
        } catch {
          // ignore
        }
      } else if (mode === 'mermaid' && id) {
        try {
          const raw = localStorage.getItem(MERMAID_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.items) && parsed.items.some((i) => i.id === id)) {
              parsed.activeId = id;
              localStorage.setItem(MERMAID_STORAGE_KEY, JSON.stringify(parsed));
              setMermaidKey((k) => k + 1);
            }
          }
        } catch {
          // ignore
        }
      } else if (mode === 'specs' && id) {
        try {
          const raw = localStorage.getItem(SPEC_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.specs) && parsed.specs.some((s) => s.id === id)) {
              parsed.activeId = id;
              localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(parsed));
              setSpecKey((k) => k + 1);
            }
          }
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const syncHash = () => {
      try {
        if (appMode === 'mermaid') {
          const raw = localStorage.getItem(MERMAID_STORAGE_KEY);
          const id = raw ? JSON.parse(raw)?.activeId || '' : '';
          const next = id ? `#mermaid/${id}` : '#mermaid';
          if (window.location.hash !== next) window.history.replaceState(null, '', next);
        } else if (appMode === 'specs') {
          const raw = localStorage.getItem(SPEC_STORAGE_KEY);
          const id = raw ? JSON.parse(raw)?.activeId || '' : '';
          const next = id ? `#specs/${id}` : '#specs';
          if (window.location.hash !== next) window.history.replaceState(null, '', next);
        } else {
          const raw = localStorage.getItem(CANVAS_STORAGE_KEY);
          const id = raw ? JSON.parse(raw)?.activeId || '' : '';
          const next = id ? `#canvas/${id}` : '#canvas';
          if (window.location.hash !== next) window.history.replaceState(null, '', next);
        }
      } catch {
        // ignore
      }
    };
    syncHash();
    window.addEventListener('suct-storage-updated', syncHash);
    return () => window.removeEventListener('suct-storage-updated', syncHash);
  }, [appMode]);

  useEffect(() => {
    if (!authSession) return;
    const timer = setInterval(() => {
      if (!getValidAuthSession()) {
        setAuthSession(null);
      }
    }, 60000);
    return () => clearInterval(timer);
  }, [authSession]);

  const handleLogOff = () => {
    clearAuthSession();
    setAuthSession(null);
    setDriveToken(null);
    setDriveSyncStatus('idle');
    setOpenMenu(null);
  };

  useEffect(() => {
    driveTokenRef.current = driveToken;
  }, [driveToken]);

  const handleDriveClientIdChange = (val) => {
    setDriveClientId(val);
    try {
      localStorage.setItem(GDRIVE_CLIENT_ID_KEY, val.trim());
    } catch {
      // ignore
    }
  };

  const handleToggleDriveAutoSync = (enabled) => {
    setDriveAutoSync(enabled);
    try {
      localStorage.setItem(GDRIVE_AUTOSYNC_KEY, String(enabled));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
      if (diagramsMenuRef.current && !diagramsMenuRef.current.contains(e.target)) {
        setShowDiagramsMenu(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setShowDiagramsMenu(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const [decisionNotes, setDecisionNotes] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(DEC_STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  });

  const [statusInfo, setStatusInfo] = useState({ activeName: 'SUCT Studio', storageKb: 0 });

  useEffect(() => {
    const refreshStatus = () => {
      try {
        let activeName = 'SUCT Studio';
        if (appMode === 'mermaid') {
          const raw = localStorage.getItem(MERMAID_STORAGE_KEY);
          const parsed = raw ? JSON.parse(raw) : null;
          const item = parsed?.items?.find((i) => i.id === parsed.activeId) || parsed?.items?.[0];
          if (item?.name) activeName = item.name;
        } else if (appMode === 'specs') {
          const raw = localStorage.getItem(SPEC_STORAGE_KEY);
          const parsed = raw ? JSON.parse(raw) : null;
          const spec =
            parsed?.specs?.find((s) => s.id === parsed.activeId) || parsed?.specs?.[0];
          if (spec?.id) activeName = spec.id;
        } else {
          const raw = localStorage.getItem(CANVAS_STORAGE_KEY);
          const parsed = raw ? JSON.parse(raw) : null;
          const diag =
            parsed?.diagrams?.find((d) => d.id === parsed.activeId) || parsed?.diagrams?.[0];
          if (diag?.name) activeName = diag.name;
        }
        let totalBytes = 0;
        for (let i = 0; i < localStorage.length; i += 1) {
          const k = localStorage.key(i);
          if (k && k.startsWith('suct-')) {
            totalBytes += (k.length + (localStorage.getItem(k)?.length || 0)) * 2;
          }
        }
        setStatusInfo({ activeName, storageKb: Math.round(totalBytes / 1024) });
      } catch {
        // ignore
      }
    };
    refreshStatus();
    window.addEventListener('suct-storage-updated', refreshStatus);
    window.addEventListener('storage', refreshStatus);
    return () => {
      window.removeEventListener('suct-storage-updated', refreshStatus);
      window.removeEventListener('storage', refreshStatus);
    };
  }, [appMode]);

  const openDecisionCount = OPEN_DECISIONS.filter((d) => !decisionNotes[d.id]?.resolved).length;

  const updateDecisionNote = (id, patch) => {
    setDecisionNotes((prev) => {
      const next = { ...prev, [id]: { ...prev[id], ...patch } };
      try {
        localStorage.setItem(DEC_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const exportMarkdown = () => {
    let diagrams = [];
    let mermaidItems = [];
    let specs = [];
    try {
      const cParsed = JSON.parse(localStorage.getItem(CANVAS_STORAGE_KEY) || 'null');
      diagrams = Array.isArray(cParsed?.diagrams) ? cParsed.diagrams : [];
      const mParsed = JSON.parse(localStorage.getItem(MERMAID_STORAGE_KEY) || 'null');
      mermaidItems = Array.isArray(mParsed?.items) ? mParsed.items : [];
      const sParsed = JSON.parse(localStorage.getItem(SPEC_STORAGE_KEY) || 'null');
      specs = Array.isArray(sParsed?.specs) ? sParsed.specs : [];
    } catch {
      // ignore storage errors
    }

    const md = generateFullSddMarkdown({
      specs,
      diagrams,
      mermaidItems,
      openDecisions: OPEN_DECISIONS,
      decisionNotes,
    });
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SUCT_Spec_Driven_Master.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildWorkspaceBundle = useCallback(() => {
    let canvasData = null;
    let mermaidData = null;
    let specsData = null;
    try {
      canvasData = JSON.parse(localStorage.getItem(CANVAS_STORAGE_KEY) || 'null');
      mermaidData = JSON.parse(localStorage.getItem(MERMAID_STORAGE_KEY) || 'null');
      specsData = JSON.parse(localStorage.getItem(SPEC_STORAGE_KEY) || 'null');
    } catch {
      // ignore storage errors
    }
    return {
      version: 3,
      exportedAt: new Date().toISOString(),
      decisionNotes,
      canvasData,
      mermaidData,
      specsData,
    };
  }, [decisionNotes]);

  useEffect(() => {
    if (!authSession || !driveAutoSync || !driveClientId.trim() || !driveToken) return;
    const scheduleSync = () => {
      if (driveAutoTimerRef.current) clearTimeout(driveAutoTimerRef.current);
      driveAutoTimerRef.current = setTimeout(async () => {
        setDriveSyncStatus('syncing');
        try {
          const fresh = await getOrRefreshDriveToken(driveClientId, driveTokenRef.current);
          setDriveToken(fresh);
          await saveWorkspaceToDrive(fresh.accessToken, buildWorkspaceBundle());
          setDriveSyncStatus('synced');
        } catch {
          setDriveSyncStatus('error');
        }
      }, 2000);
    };
    window.addEventListener('suct-storage-updated', scheduleSync);
    return () => {
      window.removeEventListener('suct-storage-updated', scheduleSync);
      if (driveAutoTimerRef.current) clearTimeout(driveAutoTimerRef.current);
    };
  }, [authSession, driveAutoSync, driveClientId, driveToken, buildWorkspaceBundle]);

  const applyWorkspaceBundle = (bundle) => {
    try {
      const snapshot = {
        decisionNotes: JSON.parse(localStorage.getItem(DEC_STORAGE_KEY) || '{}'),
        canvasData: JSON.parse(localStorage.getItem(CANVAS_STORAGE_KEY) || 'null'),
        mermaidData: JSON.parse(localStorage.getItem(MERMAID_STORAGE_KEY) || 'null'),
      };
      localStorage.setItem(PRE_RESTORE_KEY, JSON.stringify(snapshot));
      setHasPreRestore(true);
    } catch {
      // ignore snapshot quota error
    }
    if (bundle.decisionNotes) {
      setDecisionNotes(bundle.decisionNotes);
      localStorage.setItem(DEC_STORAGE_KEY, JSON.stringify(bundle.decisionNotes));
    }
    if (bundle.canvasData) {
      localStorage.setItem(CANVAS_STORAGE_KEY, JSON.stringify(bundle.canvasData));
      setCanvasKey((k) => k + 1);
    }
    if (bundle.mermaidData) {
      localStorage.setItem(MERMAID_STORAGE_KEY, JSON.stringify(bundle.mermaidData));
      setMermaidKey((k) => k + 1);
    }
    if (bundle.specsData) {
      localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(bundle.specsData));
      setSpecKey((k) => k + 1);
    }
    window.dispatchEvent(new Event('suct-storage-updated'));
  };

  const backupWorkspace = () => {
    const bundle = buildWorkspaceBundle();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suct-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const restoreWorkspace = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const bundle = JSON.parse(String(e.target?.result || '{}'));
        if (!bundle.canvasData && !bundle.mermaidData && !bundle.decisionNotes) {
          window.alert('Invalid backup file: no SUCT workspace data found.');
          return;
        }
        if (!window.confirm('Restore this backup? Current unsaved changes will be saved to a rollback snapshot first.')) {
          return;
        }
        applyWorkspaceBundle(bundle);
      } catch {
        window.alert('Could not read backup file. Please select a valid .json file.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const undoLastRestore = () => {
    try {
      const raw = localStorage.getItem(PRE_RESTORE_KEY);
      if (!raw) return;
      const snapshot = JSON.parse(raw);
      if (snapshot.decisionNotes) {
        setDecisionNotes(snapshot.decisionNotes);
        localStorage.setItem(DEC_STORAGE_KEY, JSON.stringify(snapshot.decisionNotes));
      }
      if (snapshot.canvasData) {
        localStorage.setItem(CANVAS_STORAGE_KEY, JSON.stringify(snapshot.canvasData));
        setCanvasKey((k) => k + 1);
      }
      if (snapshot.mermaidData) {
        localStorage.setItem(MERMAID_STORAGE_KEY, JSON.stringify(snapshot.mermaidData));
        setMermaidKey((k) => k + 1);
      }
      localStorage.removeItem(PRE_RESTORE_KEY);
      setHasPreRestore(false);
      window.dispatchEvent(new Event('suct-storage-updated'));
    } catch {
      window.alert('Could not roll back to previous snapshot.');
    }
    setOpenMenu(null);
  };

  const openMermaidById = (mmdId) => {
    try {
      const raw = localStorage.getItem(MERMAID_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        parsed.activeId = mmdId;
        localStorage.setItem(MERMAID_STORAGE_KEY, JSON.stringify(parsed));
        window.dispatchEvent(new Event('suct-storage-updated'));
      }
    } catch {
      // ignore
    }
    setMermaidKey((k) => k + 1);
    setAppMode('mermaid');
    if (mmdId) window.location.hash = `#mermaid/${mmdId}`;
  };

  const openCanvasById = (diagId) => {
    try {
      const raw = localStorage.getItem(CANVAS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.diagrams) && parsed.diagrams.length > 0) {
          const exists = parsed.diagrams.some((d) => d.id === diagId);
          const fallback =
            parsed.diagrams.find((d) => !d.parentId)?.id || parsed.diagrams[0].id;
          parsed.activeId = exists ? diagId : fallback;
          localStorage.setItem(CANVAS_STORAGE_KEY, JSON.stringify(parsed));
          window.dispatchEvent(new Event('suct-storage-updated'));
        }
      }
    } catch {
      // ignore
    }
    setCanvasKey((k) => k + 1);
    setAppMode('canvas');
    if (diagId) window.location.hash = `#canvas/${diagId}`;
  };

  const createNewCanvasFromMenu = () => {
    const id = `diag-${Date.now()}`;
    try {
      const raw = localStorage.getItem(CANVAS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : { diagrams: [] };
      const existing = Array.isArray(parsed.diagrams) ? parsed.diagrams : [];
      localStorage.setItem(
        CANVAS_STORAGE_KEY,
        JSON.stringify({
          diagrams: [...existing, { id, name: 'Untitled Diagram', nodes: [], edges: [] }],
          activeId: id,
        })
      );
      window.dispatchEvent(new Event('suct-storage-updated'));
    } catch {
      // ignore storage errors
    }
    setCanvasKey((k) => k + 1);
    setAppMode('canvas');
    setOpenMenu(null);
  };

  const createNewMermaidFromMenu = () => {
    const id = `mmd-${Date.now()}`;
    try {
      const raw = localStorage.getItem(MERMAID_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : { items: [] };
      const existing = Array.isArray(parsed.items) ? parsed.items : [];
      const newItem = {
        id,
        name: `Diagram ${existing.length + 1}`,
        code: `flowchart LR\n  A[Start] --> B{Check}\n  B -->|Yes| C[Proceed]\n  B -->|No| D[End]`,
      };
      localStorage.setItem(
        MERMAID_STORAGE_KEY,
        JSON.stringify({ items: [...existing, newItem], activeId: id })
      );
      window.dispatchEvent(new Event('suct-storage-updated'));
    } catch {
      // ignore
    }
    setMermaidKey((k) => k + 1);
    setAppMode('mermaid');
    setOpenMenu(null);
  };

  const loadSuctHierarchyIntoCanvas = () => {
    if (
      !window.confirm(
        'Load the full SUCT Pillars & Flows sub-flow hierarchy into Editable Canvas? Existing canvas diagrams with different IDs will be kept.'
      )
    ) {
      return;
    }
    try {
      const seeded = buildSuctCanvasHierarchy();
      const seededIds = new Set(seeded.map((d) => d.id));
      const raw = localStorage.getItem(CANVAS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : { diagrams: [] };
      const existing = Array.isArray(parsed.diagrams)
        ? parsed.diagrams.filter((d) => !seededIds.has(d.id))
        : [];
      localStorage.setItem(
        CANVAS_STORAGE_KEY,
        JSON.stringify({
          diagrams: [...seeded, ...existing],
          activeId: seeded[0].id,
        })
      );
      window.dispatchEvent(new Event('suct-storage-updated'));
    } catch {
      // ignore
    }
    setCanvasKey((k) => k + 1);
    setAppMode('canvas');
    setOpenMenu(null);
  };

  if (!authSession) {
    return <LoginGate onAuthenticated={setAuthSession} />;
  }

  return (
    <div className="exp-shell">
      <input
        ref={backupInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={restoreWorkspace}
      />

      {/* Header */}
      <header className="exp-topbar">
        <div className="exp-brand">
          <button
            type="button"
            className="exp-wordmark"
            onClick={() => setAppMode('specs')}
            title="SUCT Requirement Management System"
          >
            SUCT RMS
          </button>
          <div className="ide-menubar" ref={menuBarRef}>
            <div className="ide-menu-wrap">
              <button
                type="button"
                className={`ide-menu-btn ${openMenu === 'file' ? 'is-open' : ''}`}
                aria-haspopup="menu"
                aria-expanded={openMenu === 'file'}
                onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
              >
                File
              </button>
              {openMenu === 'file' && (
                <div className="ide-menu-dropdown">
                  <button type="button" onClick={createNewCanvasFromMenu}>
                    <Plus size={13} /> <span>New Canvas Diagram</span>
                  </button>
                  <button type="button" onClick={createNewMermaidFromMenu}>
                    <FileCode2 size={13} /> <span>New Mermaid Diagram</span>
                  </button>
                  <button type="button" onClick={loadSuctHierarchyIntoCanvas}>
                    <Layers size={13} /> <span>Load SUCT Hierarchy Sub-Flows</span>
                  </button>
                  <div className="ide-menu-sep" />
                  <button
                    type="button"
                    onClick={() => {
                      exportMarkdown();
                      setOpenMenu(null);
                    }}
                  >
                    <FileDown size={13} /> <span>Export Requirements (.md)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowGoogleDrive(true);
                      setOpenMenu(null);
                    }}
                  >
                    <Cloud size={13} /> <span>Google Drive Sync...</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      backupWorkspace();
                      setOpenMenu(null);
                    }}
                  >
                    <Download size={13} /> <span>Backup Full Workspace (.json)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      backupInputRef.current?.click();
                      setOpenMenu(null);
                    }}
                  >
                    <Upload size={13} /> <span>Restore Workspace (.json)...</span>
                  </button>
                  {hasPreRestore && (
                    <button type="button" onClick={undoLastRestore}>
                      <Layers size={13} /> <span>Undo Last Restore</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="ide-menu-wrap">
              <button
                type="button"
                className={`ide-menu-btn ${openMenu === 'view' ? 'is-open' : ''}`}
                aria-haspopup="menu"
                aria-expanded={openMenu === 'view'}
                onClick={() => setOpenMenu((m) => (m === 'view' ? null : 'view'))}
              >
                View
              </button>
              {openMenu === 'view' && (
                <div className="ide-menu-dropdown">
                  <button
                    type="button"
                    onClick={() => {
                      setShowProjectExplorer((v) => !v);
                      setOpenMenu(null);
                    }}
                  >
                    <span className="ide-check-slot">
                      {showProjectExplorer && <Check size={12} />}
                    </span>
                    <span>Project Hierarchy Sidebar</span>
                  </button>
                  <div className="ide-menu-sep" />
                  <button
                    type="button"
                    onClick={() => {
                      setAppMode('canvas');
                      setOpenMenu(null);
                    }}
                  >
                    <PenTool size={13} /> <span>Editable Canvas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAppMode('mermaid');
                      setOpenMenu(null);
                    }}
                  >
                    <FileCode2 size={13} /> <span>Mermaid / Sequence</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {(appMode === 'canvas' || appMode === 'mermaid') && (
            <button
              type="button"
              className={`exp-util-btn ${showProjectExplorer ? 'is-active' : ''}`}
              onClick={() => setShowProjectExplorer((v) => !v)}
              title="Toggle Project Hierarchy Explorer"
            >
              <FolderTree size={14} />
              <span>Explorer</span>
            </button>
          )}
        </div>

        <div className="exp-mode-tabs" role="tablist" aria-label="Workspace Mode">
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'specs'}
            className={`exp-mode-tab ${appMode === 'specs' ? 'is-active' : ''}`}
            onClick={() => setAppMode('specs')}
          >
            <FileText size={14} />
            <span>Requirements</span>
          </button>
          <div className="ide-menu-wrap" ref={diagramsMenuRef}>
            <button
              type="button"
              role="tab"
              aria-haspopup="menu"
              aria-expanded={showDiagramsMenu}
              aria-selected={appMode === 'canvas' || appMode === 'mermaid'}
              className={`exp-mode-tab ${appMode === 'canvas' || appMode === 'mermaid' ? 'is-active' : ''}`}
              onClick={() => setShowDiagramsMenu((v) => !v)}
            >
              <Layers size={14} />
              <span>
                {appMode === 'canvas'
                  ? 'Diagrams · Canvas ▾'
                  : appMode === 'mermaid'
                    ? 'Diagrams · Mermaid ▾'
                    : 'Diagrams ▾'}
              </span>
            </button>
            {showDiagramsMenu && (
              <div className="ide-menu-dropdown" role="menu" style={{ minWidth: 200 }}>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAppMode('canvas');
                    setShowDiagramsMenu(false);
                  }}
                >
                  <span className="ide-check-slot">
                    {appMode === 'canvas' && <Check size={12} />}
                  </span>
                  <PenTool size={13} />
                  <span>Canvas Diagrams</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAppMode('mermaid');
                    setShowDiagramsMenu(false);
                  }}
                >
                  <span className="ide-check-slot">
                    {appMode === 'mermaid' && <Check size={12} />}
                  </span>
                  <FileCode2 size={13} />
                  <span>Mermaid / Sequence</span>
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'matrix'}
            className={`exp-mode-tab ${appMode === 'matrix' ? 'is-active' : ''}`}
            onClick={() => setAppMode('matrix')}
          >
            <Layers size={14} />
            <span>Matrix</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'assumptions'}
            className={`exp-mode-tab ${appMode === 'assumptions' ? 'is-active' : ''}`}
            onClick={() => setAppMode('assumptions')}
          >
            <Check size={14} />
            <span>Assumptions</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'coverage'}
            className={`exp-mode-tab ${appMode === 'coverage' ? 'is-active' : ''}`}
            onClick={() => setAppMode('coverage')}
          >
            <AlertCircle size={14} />
            <span>Coverage &amp; Gaps</span>
          </button>
        </div>

        <div className="exp-actions">
          <button
            type="button"
            className={`exp-util-btn ${ghSyncStatus === 'synced' ? 'is-active' : ''}`}
            onClick={() => setShowGitHubSync(true)}
            title="Push or Pull Spec Kit (.specify/) with GitHub"
          >
            <GitBranch size={14} />
            <span>
              {ghSyncStatus === 'synced'
                ? 'GitHub · Synced'
                : ghSyncStatus === 'conflict'
                  ? 'GitHub · Conflict'
                  : 'GitHub Sync'}
            </span>
          </button>
          <button
            type="button"
            className={`exp-util-btn ${driveSyncStatus === 'synced' ? 'is-active' : ''}`}
            onClick={() => setShowGoogleDrive(true)}
            title="Save or load workspace on Google Drive"
          >
            <Cloud size={14} />
            <span>
              {driveSyncStatus === 'syncing'
                ? 'Drive · Syncing...'
                : driveSyncStatus === 'synced'
                  ? 'Drive · Synced'
                  : driveSyncStatus === 'error'
                    ? 'Drive · Reconnect'
                    : 'Drive'}
            </span>
          </button>
          <button
            type="button"
            className="exp-util-btn"
            onClick={handleLogOff}
            title="Log Off"
          >
            <LogOut size={14} />
            <span>Log Off</span>
          </button>
        </div>
      </header>

      <div className={`exp-workspace-frame ${resizingExplorer ? 'is-resizing' : ''}`}>
        {showProjectExplorer && (appMode === 'canvas' || appMode === 'mermaid') && (
          <>
            <ProjectExplorer
              appMode={appMode}
              onSelectCanvas={openCanvasById}
              onSelectMermaid={openMermaidById}
              onClose={() => setShowProjectExplorer(false)}
              width={explorerWidth}
            />
            <div
              className={`sdd-resizer ${resizingExplorer ? 'is-active' : ''}`}
              role="separator"
              aria-orientation="vertical"
              title="Drag to resize Project Explorer (double-click to reset)"
              onPointerDown={startExplorerResize}
              onDoubleClick={() => setExplorerWidth(245)}
            />
          </>
        )}

        <div className="exp-body">
          {appMode === 'mermaid' ? (
            <MermaidStudio key={mermaidKey} />
          ) : appMode === 'canvas' ? (
            <CanvasEditor key={canvasKey} onOpenMermaid={openMermaidById} />
          ) : (
            <SpecStudio
              key={specKey}
              openDecisions={OPEN_DECISIONS}
              decisionNotes={decisionNotes}
              topMode={appMode}
              onSelectRequirementsTab={() => setAppMode('specs')}
            />
          )}
        </div>
      </div>

      {showGitHubSync && (
        <GitHubSyncModal
          getWorkspaceBundle={buildWorkspaceBundle}
          openDecisions={OPEN_DECISIONS}
          decisionNotes={decisionNotes}
          onSyncedSpecs={() => setSpecKey((k) => k + 1)}
          onSyncStatusChange={setGhSyncStatus}
          onClose={() => setShowGitHubSync(false)}
        />
      )}

      {showGoogleDrive && (
        <GoogleDriveModal
          clientId={driveClientId}
          onChangeClientId={handleDriveClientIdChange}
          tokenObj={driveToken}
          onTokenChange={setDriveToken}
          autoSync={driveAutoSync}
          onToggleAutoSync={handleToggleDriveAutoSync}
          onSyncStatusChange={setDriveSyncStatus}
          getWorkspaceBundle={buildWorkspaceBundle}
          onRestoreBundle={applyWorkspaceBundle}
          onClose={() => setShowGoogleDrive(false)}
        />
      )}

      {/* IDE Status Bar Footer */}
      <footer className="exp-statusbar">
        <div className="exp-status-group">
          <span className="exp-status-pill">
            {appMode === 'mermaid' ? 'Mermaid' : appMode === 'specs' ? 'Specs' : 'Canvas'} ·{' '}
            {statusInfo.activeName}
          </span>
          <span className={`exp-status-item ${statusInfo.storageKb > 3800 ? 'is-warn' : ''}`}>
            Saved locally · {statusInfo.storageKb} KB / ~5 MB
          </span>
        </div>
        <div className="exp-status-group exp-status-hints">
          <span>
            {appMode === 'specs'
              ? 'Click pills to jump · AI Prompt for L1→L2→L3 · Export Spec Kit (.zip)'
              : appMode === 'mermaid'
                ? 'Edit Mermaid code · Live Preview · Export SVG / PNG'
                : 'Ctrl+Z Undo · Ctrl+D Duplicate · Ctrl+V Paste Image'}
          </span>
        </div>
      </footer>
    </div>
  );
}
