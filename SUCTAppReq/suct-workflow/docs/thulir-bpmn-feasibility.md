# Thulir on the SUCT BPMN stack — feasibility assessment

Source: `Thulir-Requirements-v5-Audited.json` (REQ-THULIR-01…23 plus the recruitment,
student-lifecycle, fee-payout, and notification Mermaid diagrams).

Engine in this repo: `bpmn-engine` 26 / `bpmn-elements` 18, driven by
`server/process-manager.js`.

## Verdict

**Yes, but as an orchestration layer, not as the system of record.**

Roughly 70–80% of Thulir is process: a defined sequence of human decisions, approvals,
notifications, and time-based waits. That is exactly what a BPMN engine is good at.
The other 20–30% is data, UI, identity, eligibility policy, document storage, and
scheduling — none of which belong inside a BPMN model, and none of which this starter
currently provides.

The failure mode to avoid is drawing one giant years-long BPMN diagram per student.
Thulir should be split into a small number of short-lived process definitions that own
*transitions*, while Thulir tables keep the authoritative current status.

## Requirement-by-requirement fit

| Requirement | Fit | Where it lives |
| --- | --- | --- |
| 02 Application recruitment (13 states + On Hold) | **Good — flow proven in the prototype; scale caveat remains** | BPMN, one instance per application |
| 03 Student lifecycle (7 states) | **Weak as a long-running BPMN instance** | Prefer DB status + short BPMN transitions/notifications |
| 04 Multi-college, semester fees, payout | **Good** | One BPMN instance per student × enrollment × semester |
| 04 Receipt gate / overdue hold / termination review | **Good** | Boundary timer + review task in the payout process |
| 05–09 Wizard, drafts, schema, documents, consent | **Not workflow** | React forms + DB + document service |
| 11 / 15 Notifications and SLA reminders | **Partial** | Service tasks for events; durable scheduler for SLA |
| 12 Field-visitor one-time link | **Partial** | BPMN assigns the task; tokenised link is app code |
| 13 Remarks timeline | **Not workflow** | Append-only audit/remarks table |
| 14 Legacy bulk import | **Do not model** | Direct DB writes, notifications suppressed |
| 16 Privacy, performance, accessibility | **Not workflow** | Platform concerns |
| 17 Roles and access boundaries | **Not enforceable by the engine** | API + Keycloak |
| 18–23 Trust-configurable policy | **Not workflow** | Config/policy tables or a rules service |

## What maps cleanly

- **Sequential stage tasks.** `Submitted → ShortListed → FieldVisitScheduled → … →
  Recommended` is a straight chain of user tasks with exclusive gateways for outcomes.
- **Maker-checker.** Two sequential user tasks (`recommend` by `THULIR_LEAD`,
  `approve` by `HEAD_TRUSTEE`/`TRUSTEE`) plus a service-side check. The engine sequences
  it; the API enforces the identity rules.
- **Per-semester payout.** A subprocess (or separate instance) per semester, with the
  receipt of semester N−1 as a precondition for N.
- **Notification steps.** Service tasks calling `NotificationService` map directly onto
  the stage events in REQ-THULIR-11/15.
- **Timed waits.** Offer window and SLA escalation can use timer boundary events and
  message/signal catch events — subject to the durability caveat below.
- **Rejection / withdrawal from many stages.** Interrupting boundary events or an event
  subprocess let any stage terminate the flow without duplicating the end states.
  Note that rejection authority differs by stage (Coordinator/Lead, Lead+Trustee,
  Trustee only) — that is an API rule, not a BPMN rule.

## The hard parts

### 1. Application On Hold + resume at the saved stage

This is the one requirement that does **not** map cleanly. BPMN has no native
"return to whatever node we were on before". A model that supports eight hold points
and eight resume paths becomes unreadable and fragile.

Options, best first:

1. **Recommended — status in DB, BPMN per stage.** Keep `thulir_applications.status`
   and `previous_stage` in MariaDB. Starting a stage launches/signals a BPMN instance;
   placing on hold suspends or ends it; resuming starts the next stage instance from
   the saved stage. Status remains queryable for the public tracker without touching
   the engine.
2. **Single instance + event subprocess.** One `placeOnHold` signal moves the token to a
   hold capture event; `resume` routes back through a gateway over `resumeStage`. Works,
   but needs 8 gateway branches and careful modelling, and the engine must be able to
   re-enter completed paths.
3. **Suspend the instance.** Store the serialized engine state and the stage, then
   "resume" by starting the stage's process again. Effectively option 1 with extra steps.

Also note the domain distinction: **application On Hold is not student OnHold**, and
**Withdrawn** is applicant-initiated, not a rejection. The tracker should never expose
"Rejected" for a withdrawal.

**Prototype status.** Option 2 is implemented in
`shared/thulir-application-recruitment.bpmn`: one shared hold task writes `holdAction` and
`resumeStage`, and `Gateway_ResumeStage` routes to the saved stage (Submitted through
Recommended). The prototype has been exercised through the API for happy path, hold/resume,
rejection, waitlist, withdrawal and offer expiry. The production caveat is volume, not
modelling: keeping long-lived instances in `bpmn-engine` still needs durable persistence and
restart recovery, which is why option 1 remains the recommended production shape.

### 2. Roles, maker-checker, Step-Up MFA

`bpmn-engine` does not enforce `candidateGroups`, assignees, separation of duties, or
MFA freshness. All of it must be enforced in the task-completion API before calling
`completeTask()`:

- caller's Keycloak role is allowed to act on this task type;
- `maker_id !== checker_id` for approvals;
- Step-Up MFA assertion is recent (timestamp claim);
- the caller is the assigned coordinator/lead for that application.

Represent the assignment as `bpmn:potentialOwner` / extension metadata so the inbox can
filter, but treat it as display metadata only.

### 3. Public applicant tracker without Keycloak

The tracker (`suct.in/thulir/status`, application number + email/phone OTP) is a
separate public API. The engine should emit status changes to it, not serve it. This
also means the engine's instance IDs must not be the public identifier.

### 4. Offer expiry and SLA timers

Timers in `bpmn-engine` are **in-process**. If the API restarts, a plain timer may not
fire, and there is no shared scheduler across replicas. Do not rely on engine timers
alone for legal/operational deadlines:

- store `offer_expires_at` / `sla_due_at` in the database;
- run a scheduler (cron/worker) that sends a signal or message to the instance;
- keep the BPMN timer as a fast path, with the scheduler as the durable backstop.

### 5. Fee payout structure

Semester N depends on N−1 and a student may have several concurrent enrollments
(B.E. + M.E.). Do **not** model a student's whole degree as one process instance.

- one instance per `(student, academic_enrollment, semester)`;
- preconditions checked before start (payout eligibility, prior receipt verified);
- overdue receipt = boundary timer → `OnHold` + termination-review task, never an
  automatic `Discontinued`;
- payout service task is idempotent (a retry must not pay twice).

### 6. Membership and identity at enrolment

`member_id`, `thulir_id`, and the `THULIR_STUDENT` role are created only at
`Enrolled`. The service task that does this must be idempotent and external to the
engine, because:
- the process may crash after the payout/member call but before state commit;
- a human may retry the task.

### 7. Expressions and eligibility

This starter's expression handler resolves **paths only**
(`${environment.variables.data.verified}`). It does not evaluate `>`, `===`, `&&`, or
`includes`. Options:

- keep gateways boolean and compute the booleans in the task payload or a service task;
- register helper services (`${environment.services.isEligible}`) and branch on the result;
- swap in a JS expression handler if you accept the security implications.

Complex eligibility (age, income, First Graduate, 7.5%, course pathway) should be a
policy/config service evaluated **before** a gateway, not a long condition expression.

### 8. Long-lived student lifecycle

`Studying` can last years, with occasional transitions. Keeping thousands of
multi-year instances resident in the engine is wasteful and complicates recovery. Treat
the seven statuses as a database state machine, and use BPMN only for the transitions
that need approval/notification (self-funded switch, hold, completion, discontinuation
review).

## Recommended decomposition

| Definition | Lifetime | Purpose |
| --- | --- | --- |
| `thulir-application-recruitment` | Weeks | Submitted → screening → field visit → interview → waitlist/recommend → approve → enrol, with rejection/withdrawal/expiry ends |
| `thulir-offer-acceptance` (optional) | Days | Isolates the Approved → Enrolled/OfferExpired timer + applicant signal |
| `thulir-semester-payout` | Days–weeks | Upload/verify → finance maker → trustee checker (MFA) → disburse → receipt → close or hold + termination review |
| `thulir-student-transition` (optional) | Hours–days | Short approval flows for self-funded, hold, discontinuation, completion |
| *not BPMN* | — | Forms, tracker, documents, OTP, policy config, notifications, scheduler, audit |

A call activity from recruitment to offer-acceptance keeps the main diagram readable.
`bpmn-engine` supports call activities, but this starter does not yet load dependent
definitions, so prototype it as an embedded subprocess first.

## Gaps in the current starter

| Area | Current state | Needed for Thulir |
| --- | --- | --- |
| Auth / roles | None | Keycloak JWT validation, role-to-task mapping |
| Assignment | Every task visible to everyone | Assignee/candidate groups, claim/release |
| Maker-checker / MFA | None | Checks in the complete-task endpoint |
| Persistence | SQLite, JSON engine state | MariaDB, Thulir domain tables, audit log |
| Timers / SLA | In-process | Durable scheduler + signal delivery |
| Forms | Generic variable inputs | 5-tab wizard, document upload, OTP, consent |
| Expressions | Path-only | Helper services or richer evaluator |
| Public tracker | None | Separate OTP-authenticated API |
| Call activities | Engine support, not wired | Definition registry / versioning |
| Concurrency | No optimistic locking | Guard duplicate task completion |
| Scale | All running instances in memory | One runner per active instance / worker model |

## Suggested delivery order

1. **Prototype the recruitment flow** in the studio with real stage tasks, gateways,
   data outputs, and notification service tasks. This validates the modelling style.
2. Add **task assignment + role/MFA checks** to the API and an assignment-aware inbox.
3. Add **MariaDB domain tables** and move `member_id`/status ownership out of the engine.
4. Add the **durable scheduler** and wire offer expiry / SLA signals.
5. Build the **semester payout** definition.
6. Treat the student lifecycle as **status + short workflows**, not a years-long instance.
7. Keep **legacy import** and **policy/config** entirely outside BPMN.

## Bottom line

The Thulir state machines are a good BPMN fit, and `bpmn-engine` supports the needed
constructs (user/service tasks, exclusive/parallel/event-based gateways, subprocesses,
event subprocesses, boundary events, timers, message/signal/error/escalation events,
call activities). What it cannot do is be the applicant database, the auth system, the
scheduler, or the form engine. Build those around it, keep the BPMN definitions
short-lived and stage-scoped, and Thulir will run cleanly on this stack.
