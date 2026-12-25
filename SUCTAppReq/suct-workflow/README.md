# SUCT Workflow Studio

A self-contained BPMN 2.0 workflow stack for SUCT:

- **React + Vite** single-page app
- **bpmn-js** modeler for designing and versioning processes
- **Node + Express** execution API
- **bpmn-engine** running the BPMN XML headlessly
- **SQLite** (built into Node) for definitions and run history

The designer produces standard BPMN 2.0 XML. The API executes that XML and streams live execution events back over SSE, so the diagram shows which steps are active, waiting, completed, and which paths were taken.

## Quick start

Requirements: **Node.js 22.5 or newer** (for the built-in `node:sqlite` module).

```bash
npm install
npm run dev
```

- UI: <http://localhost:5173>
- API: <http://localhost:3001>
- Vite proxies `/api` to the API, including the SSE stream.

On first boot the API seeds two workflows: the small **Member Enrolment Approval** sample and the **Thulir Application Recruitment** process (see below). Open **Run & monitor**, start a run, and complete tasks from the inbox.

## Production build

```bash
npm run build
npm start
```

`npm start` serves the built `dist/` folder and the API from <http://localhost:3001>.

Environment variables:

| Variable        | Default        | Purpose                    |
| --------------- | -------------- | -------------------------- |
| `PORT`          | `3001`         | API / production HTTP port |
| `SUCT_DATA_DIR` | `server/data/` | SQLite database directory  |

## Architecture

```
React (Vite)                            Node (Express)
┌────────────────────────────┐          ┌──────────────────────────────┐
│ Designer                   │  BPMN    │ POST /api/definitions        │
│  bpmn-js Modeler           │ ───────► │   validate + store version   │
├────────────────────────────┤          ├──────────────────────────────┤
│ Run monitor                │  REST    │ Process manager              │
│  bpmn-js NavigatedViewer   │ ───────► │  bpmn-engine instances       │
│  + live markers            │ ◄─ SSE ─ │  user task queue             │
├────────────────────────────┤          │  service handlers            │
│ Task inbox                 │  REST    │  SQLite persistence          │
└────────────────────────────┘          │  restart recovery            │
                                        └──────────────────────────────┘
```

### Key design choices

- **Definitions are immutable versions.** Saving from the designer inserts a new row. A run stores a copy of its XML, so editing a workflow never changes a process that is already running.
- **The browser never executes BPMN.** `bpmn-js` only edits/renders; every state transition happens on the server.
- **Live updates use SSE.** The API emits the full run snapshot on every meaningful engine event. `BpmnViewer` turns that into node markers.
- **Recovery is built in.** Engine state is persisted when a run waits. After an API restart, `Engine.recover(state)` + `resume()` restores waiting runs. Service handlers are re-registered because functions cannot be serialized.
- **The demo is intentionally small.** It is a starter, not a hardened workflow platform. See *Production hardening* below.

## Project layout

```
suct-workflow/
├─ shared/sample-process.bpmn     Seeded BPMN process
├─ server/
│  ├─ index.js                    Express routes, SSE, static hosting
│  ├─ db.js                       node:sqlite repositories
│  ├─ process-manager.js          Engine lifecycle, tasks, recovery
│  └─ services.js                 Service-task handlers
├─ src/
│  ├─ App.jsx                     Shell, tabs, SSE client
│  ├─ api.js                      Fetch helpers
│  ├─ styles.css                  UI + execution marker styles
│  └─ components/
│     ├─ Designer.jsx             bpmn-js Modeler wrapper
│     ├─ Monitor.jsx              Runs, task inbox, variables, event log
│     └─ BpmnViewer.jsx           bpmn-js Viewer + marker overlays
└─ vite.config.js
```

## API

| Method | Route                                              | Purpose                       |
| ------ | -------------------------------------------------- | ----------------------------- |
| GET    | `/api/health`                                      | Liveness check                |
| GET    | `/api/sample`                                      | Seeded BPMN XML               |
| GET    | `/api/definitions`                                 | All definitions (with XML)    |
| POST   | `/api/definitions`                                 | `{ name, xml }` → new version |
| GET    | `/api/definitions/:id`                             | One definition                |
| GET    | `/api/instances`                                   | Runs (summary)                |
| POST   | `/api/instances`                                   | `{ definitionId, variables }` |
| GET    | `/api/instances/:id`                               | Run + BPMN XML                |
| POST   | `/api/instances/:id/tasks/:activityId/complete`    | `{ variables }` → signal task |
| POST   | `/api/instances/:id/stop`                          | Stop a run                    |
| GET    | `/api/tasks`                                       | Open tasks across runs        |
| GET    | `/api/events`                                      | SSE run updates               |

### Run shape

```json
{
  "id": "…",
  "definitionName": "Member Enrolment Approval",
  "status": "running | completed | failed | stopped | interrupted",
  "variables": {},
  "tasks": [{ "activityId": "UserTask_Verify", "name": "Verify member details", "outputs": [] }],
  "activeIds": ["UserTask_Verify"],
  "completedIds": ["StartEvent_Enrolment"],
  "takenFlows": ["Flow_Start_Verify"],
  "log": [],
  "xml": "…"
}
```

## How the sample works

The sample uses two user tasks, two exclusive gateways, and one service task. Decisions are carried by **BPMN data objects**:

```xml
<userTask id="UserTask_Verify">
  <ioSpecification>
    <dataOutput id="DataOutput_Verified" name="verified" />
  </ioSpecification>
  <dataOutputAssociation sourceRef="DataOutput_Verified" targetRef="DataObjectReference_Verified" />
</userTask>
```

When a task is completed, the API maps each submitted variable to the matching `dataOutput` name and signals the task with an `ioSpecification`. The gateway condition is then a plain property path:

```xml
<conditionExpression xsi:type="tFormalExpression">${environment.variables.data.verified}</conditionExpression>
```

### Expression gotcha

`bpmn-engine`'s default expression handler resolves **paths**, not JavaScript operators. These are supported:

```text
${environment.variables.data.verified}
${environment.variables.customer.name}
${environment.services.isAllowed}          <!-- resolves to a function, see below -->
```

These are **not** evaluated as JavaScript:

```text
${environment.variables.amount > 100}       <!-- false / unexpected -->
${environment.variables.status === 'ok'}
```

For logic, either:

1. Map a boolean into a data object (as the sample does), or
2. Use a **service function condition**:

```xml
<conditionExpression xsi:type="tFormalExpression">${environment.services.isAllowed}</conditionExpression>
```

```js
// server/services.js
isAllowed(scope) {
  return scope.environment.variables.data.amount > 100;
}
```

The no-parentheses form receives the sequence-flow execution scope and may return synchronously or accept a callback.

## Thulir application recruitment

`shared/thulir-application-recruitment.bpmn` models the application stage of the Thulir scholarship:

```text
Submitted → ShortListed → FieldVisitScheduled (visitor evaluation → Coordinator review)
→ FieldVisited → InterviewScheduled → Interviewed → Waitlisted / Recommended
→ Approved → Offer acceptance → Enrolled
```

It also covers what the state diagram needs but a simple happy path does not:

| Concern | Model |
| --- | --- |
| Field-visit review | `UserTask_RecordFieldVisit` captures the visitor evaluation; `UserTask_ReviewFieldVisit` is the Coordinator/Lead review that actually advances the application |
| Interviewed step | `UserTask_RecordInterview` records structured notes; `UserTask_LeadDecision` records the separate Lead decision (recommend, waitlist, hold, withdraw or reject) |
| Maker-checker | `UserTask_Recommend` (THULIR_LEAD) and `UserTask_Approve` (TRUSTEE/HEAD_TRUSTEE) are separate tasks; the API enforces `maker_id != checker_id` |
| Rejection | Every decision routes to `ServiceTask_NotifyRejected`, then `EndEvent_Rejected`; tasks capture `decisionReason` |
| Withdrawal | Submitted through Interviewed can withdraw directly; interview-stage withdrawal is recorded on `UserTask_LeadDecision`; offer decline also ends at Withdrawn |
| Application On Hold | Shared `UserTask_ApplicationOnHold`; `holdAction` resumes, withdraws, rejects, or stays on hold. Allowed from Submitted through Recommended, not Approved |
| Resume at stage | Stage tasks output `resumeStage`; `Gateway_ResumeStage` routes back to that stage, including `UserTask_ReviewFieldVisit` and `UserTask_LeadDecision` |
| Offer expiry | Interrupting boundary timer on `UserTask_OfferAcceptance` reads `offerWindow` (ISO 8601 duration, default `P7D`) and ends at `Offer expired` |

Decision outcomes are carried by one BPMN data object per variable (`screenOutcome`, `fieldVisitOutcome`, `interviewOutcome`, …). Gateways use `decisionIs(actual, expected)` from `server/services.js` because `bpmn-engine` expressions resolve paths, not JavaScript operators.

Decision traceability outputs: `decisionReason`, `interviewNotes`, `waitlistRank`, `holdReason`, `holdFollowUpDate`, and `offerTermsVersion`.

Run it from **Run & monitor** with start variables such as:

```json
{
  "applicationNo": "TLR-APP-2026-0001",
  "memberName": "Asha",
  "offerWindow": "P7D"
}
```

The task inbox pre-fills the happy-path answer for each task. To exercise other branches, edit the JSON before completing a task:

- Rejection after the field visit: task `UserTask_ReviewFieldVisit` → `{"fieldVisitOutcome": "reject", "decisionReason": "Field check failed", "resumeStage": "FieldVisitScheduled"}`
- On Hold at screening: task `UserTask_Screen` → `{"screenOutcome": "hold", "decisionReason": "Awaiting document", "resumeStage": "Submitted"}`; then `UserTask_ApplicationOnHold` → `{"holdAction": "resume", "holdReason": "Document received"}`
- On Hold at Interviewed: task `UserTask_LeadDecision` → `{"interviewOutcome": "hold", "resumeStage": "Interviewed"}`; resume returns to the Lead decision task
- Offer expiry: start with `"offerWindow": "PT1S"` and leave the offer task open

See `docs/thulir-bpmn-feasibility.md` for the wider assessment.

Designer and run views:

![Thulir workflow in the designer](docs/thulir-recruitment-studio.png)

![A running Thulir application waiting at offer acceptance](docs/thulir-recruitment-run.png)

## Adding integrations

Service tasks resolve through `environment.services`. Register a handler in `server/services.js`:

```js
export const services = {
  async sendEmail(scope, callback) {
    await mailer.send(scope.environment.variables.email);
    callback(null, { sent: true });
  },
};
```

Reference it from BPMN XML:

```xml
<serviceTask id="SendEmail" implementation="${environment.services.sendEmail}" />
```

The handler receives the activity scope (`scope.environment.variables`) and a Node-style callback. Keep handlers idempotent if you plan to reuse recovered state.

## Production hardening

This starter deliberately leaves these out; add them before real use:

1. **Authentication and authorisation.** There is none. Add login, roles, and a task-assignment model (`candidateGroups` / `assignee` are not enforced yet).
2. **Assignment and claiming.** Every open task is visible to every user. Add claim/assign/release APIs and filter `/api/tasks`.
3. **BPMN validation rules.** `bpmn-js` can draw elements `bpmn-engine` cannot execute (compensation, ad-hoc sub-processes, some event combinations, vendor extensions). Validate before deploy and reject unsupported constructs.
4. **Definition editing UX.** The designer exposes the bpmn-js palette only. Add `bpmn-js-properties-panel` for names, conditions, forms, and service-task bindings.
5. **DB and retention.** SQLite is fine for a single node. Move to Postgres and add retention/archival for `engineState` snapshots.
6. **Timers and clustering.** `bpmn-engine` timers live in-process. For multiple API instances or durable timers, use a shared scheduler and a single runner per process instance.
7. **Security.** Validate/limit XML size, sanitise names, rate-limit signals, and run the engine with no access to unrelated secrets.
8. **Observability.** Add structured logs, metrics, and audit trails per task decision.

## Swapping the engine

Everything is standard BPMN 2.0 XML, so the designer and stored definitions survive an engine change. If you outgrow `bpmn-engine`, the usual upgrades are:

- **bpmn-server** (DB-backed, more complete lifecycle)
- **Camunda 7 / 8** (full engine, forms, DMN, cockpit)
- **Flowable** or **Temporal** (Temporal for code-first orchestration)

The React app only depends on the API contract in this README, not on `bpmn-engine` itself.

## Scripts

| Script          | Purpose                                  |
| --------------- | ---------------------------------------- |
| `npm run dev`   | API + Vite dev server together           |
| `npm run dev:api` | API only (`node --watch`)              |
| `npm run dev:web` | Vite only                              |
| `npm run build` | Production client build                  |
| `npm start`     | API + built client                       |
| `npm run preview` | Vite preview of the built client       |
