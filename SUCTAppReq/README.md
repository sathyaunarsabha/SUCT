# SUCT Apps

This folder contains two independent Vite + React web apps for SUCT:

| App | Folder | Purpose | Default URL |
| --- | --- | --- | --- |
| **SUCT Diagram Studio** | `suct-diagram-studio/` | Requirements explorer + visual diagram/Mermaid studio | <http://localhost:5173> |
| **SUCT Workflow Studio** | `suct-workflow/` | BPMN 2.0 designer + workflow execution engine | <http://localhost:5173> (UI), <http://localhost:3001> (API) |

Each app has its own `package.json`, `node_modules`, and `.gitignore`, so they are installed and run separately.

## Prerequisites

- **Node.js 22.5 or newer** (required by `suct-workflow` for the built-in `node:sqlite` module)
- **npm** (bundled with Node.js)

Check your versions:

```bash
node -v
npm -v
```

## 1. SUCT Diagram Studio

```bash
cd suct-diagram-studio
npm install
npm run dev
```

Then open <http://localhost:5173>.

Other scripts:

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run ESLint |

Data is stored in the browser's `localStorage`; no backend is required.

## 2. SUCT Workflow Studio

```bash
cd suct-workflow
npm install
npm run dev
```

`npm run dev` starts both the API (`http://localhost:3001`) and the Vite UI (`http://localhost:5173`) together. The UI proxies `/api` requests to the API.

Other scripts:

| Command | Description |
| --- | --- |
| `npm run dev` | Start API + web UI together |
| `npm run dev:api` | Start only the API (`server/index.js`, auto-restart) |
| `npm run dev:web` | Start only the Vite UI |
| `npm run build` | Build the UI into `dist/` |
| `npm start` | Serve the built `dist/` and API from port `3001` |
| `npm run preview` | Preview the production build |

Environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | API / production HTTP port |
| `SUCT_DATA_DIR` | `server/data/` | Directory for the SQLite database |

## Running both apps at the same time

Open **two terminals** from this folder:

```bash
# Terminal 1
cd suct-diagram-studio
npm run dev
```

```bash
# Terminal 2
cd suct-workflow
npm run dev
```

Both apps default to port `5173`. The first one to start takes `5173`; Vite automatically serves the second on the next free port (usually `5174`). Use the URL printed in each terminal. The Workflow API always runs on `3001`.

## Notes for contributors

- Each app is currently its own Git repository (it has a `.git` folder). If you want one repository for both apps, decide whether to keep them as submodules or remove the nested `.git` folders before adding them to a parent repository.
- See each app's own `README.md` for architecture and feature details.
