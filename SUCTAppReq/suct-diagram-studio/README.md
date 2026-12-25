# SUCT Diagram Studio

A local-first requirements explorer, visual diagramming canvas, and Mermaid sequence/architecture studio for the **SUCT Digital Trust Management System**.

## Features

1. **3-Level Explorer** (`src/App.jsx`, `src/data/trustHierarchy.js`)
   - **Level 1 (Overview):** Roles & Ownership + 5 operational pillars.
   - **Level 2 (Pillar Operations):** Editable requirements (`Confirmed`, `Draft`, `Phase 2+`), owners, inputs/outputs, and open questions.
   - **Level 3 (Step-by-Step Flows):** Editable operational flows with one-click conversion to Editable Canvas or Mermaid Sequence diagrams.
2. **Editable Canvas** (`src/components/CanvasEditor.jsx`)
   - Powered by `@xyflow/react` and `elkjs` auto-layout.
   - Supports shapes, groups, custom colors, undo/redo, copy/paste (including compressed image paste), and JSON/PNG/SVG export.
3. **Mermaid / Sequence Studio** (`src/components/MermaidStudio.jsx`)
   - Live debounced Mermaid rendering with zoom/fit controls, inline label editing, `.mmd` / `.svg` export, and Canvas-to-Mermaid import.
4. **Backup & Export**
   - Export requirements as Markdown (`SUCT_Requirements_Export.md`).
   - Backup and restore the entire workspace (requirements, decisions, canvas diagrams, and Mermaid diagrams) as `.json`.

## Development

```bash
npm install
npm run dev
```

## Build & Lint

```bash
npm run lint
npm run build
```

## Persistence

All data is stored locally in browser `localStorage`:
- `suct-requirements-v1`
- `suct-decision-notes`
- `suct-diagram-manager-v1`
- `suct-mermaid-studio-v1`
