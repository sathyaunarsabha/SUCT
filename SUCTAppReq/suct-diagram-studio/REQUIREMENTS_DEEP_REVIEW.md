# SUCT Requirements — Deep Logical Review (Organisation, Flow & Recruitment)

**Review date:** 2026-12-15
**Scope reviewed:** all 56 seeded requirements in `src/components/SpecStudio.jsx` (`FROZEN_IAM_SPECS`), the area taxonomy (`MANAGEMENT_AREAS`), the dependency/parent graph, the export generator (`src/utils/specMarkdown.js`), the quality gate (`src/utils/specQuality.js`), diagram links (`src/examples/*`), and the second requirement model in `src/examples/trustHierarchy.js`.
**Method:** full read of every requirement plus a graph/consistency script over `parentId`, `dependsOn`, `area`, `level`, `phase`, `priority`, in-text `REQ-*` references, and diagram names.
**Files modified:** none. This document is the only new file.

---

## 0. Verdict in one paragraph

Your requirements are **rich in business detail but loosely organised as a specification set**. Content quality per requirement is high (real actors, real states, real tables, real acceptance criteria), but the *arrangement* has four systemic problems: (1) the identifier order contradicts the dependency order, so the document reads "platform → auth → authz → thulir" while the logic runs "platform → auth → authz → notifications → member → thulir" with many platform items actually depending on later business items; (2) the hierarchy is used inconsistently (two L3-under-L1 jumps, six cross-area parent/child pairs, L3 used both for "details of a parent" and for "standalone concern"); (3) the same concept is described in two parallel requirement models (the Pillars explorer and the Spec store) with no mapping; and (4) the recruitment (Thulir intake) state machine is *almost* right but has two overloaded state names, one contradictory ordering of `Submitted`/`PhoneVerified`, and a handful of missing terminal/transition states. All 56 items are marked `Approved` with zero owners, approvers, versions or verification evidence — so the "approved" status currently carries no information.

---

## 1. Top 5 clean points (fix these first)

These are the five changes with the highest structural payoff. Everything else in this document is evidence and detail.

1. **Stop using ID order as reading order.** Add an explicit `order`/bundle field (or sort by `parent → dependsOn → id`) and use it in the UI tree *and* the Markdown export. Today the export emits "5. Shared Platform Services" as section 1 and prints `AUTH-01, AUTH-02, AUTH-05, AUTH-03, AUTH-04…`, which contradicts the dependency graph in 26 places. **Do not renumber IDs** — IDs are already referenced 100+ times; renumbering destroys traceability.
2. **Fix the foundation dependency inversion.** Ten foundation items (`PLAT-03/05/06/07`, `AUTH-03/06/07/08/13`, `AUTHZ-06`) depend on requirements that logically come *after* them, and 63 of 103 dependency edges cross families. A platform/test/environment requirement must never depend on a top-level business requirement (`PLAT-06 → THULIR-01`, `PLAT-05 → AUTHZ-08`, `PLAT-03 → AUTH-03`).
3. **Repair the recruitment state machine** (Section 6). Rename `Accepted` (recommendation) vs `Closed` (enrolled), add `Withdrawn`/`Declined`, add `InterviewScheduled`, and resolve `Submitted` vs `PhoneVerified`.
4. **Resolve the 15 hard contradictions** in Section 7, especially: `AUTH-06` contradicting itself about applicant member-linking; `THULIR-05` sending a pre-approval applicant to `portal.suct.in`; the applicant tracker showing **Approved** before the Trustee Checker approves; and `AUTHZ-06` saying roles become active "in MariaDB and Keycloak" while `PLAT-02` forbids a MariaDB role store.
5. **Make the requirement set self-checking.** The quality gate is missing the checks that would have caught everything in this review (area/level/phase consistency, dangling in-text IDs, ordering, owner/approver, AC depth). Add them and the taxonomy problems stop recurring.

---

## 2. What is actually in the set (metrics)

| Metric | Value | Read |
|---|---|---|
| Requirements | 56 | 7 families |
| Families | PLAT 7 · AUTH 13 · AUTHZ 9 · NOTIF 3 · MEM 3 · THULIR 17 · RPT 4 | No `SEC`, `INT`, `TECH` family exists |
| Levels | L1 = 10 · L2 = 26 · L3 = 20 | Reasonable shape |
| Areas used | 3.1, 3.2, 3.3, 3.12, 3.13, 3.14, 5 | **6 of 14 business areas covered** |
| Areas with zero requirements | 3.4 Activity/Event, 3.5 Facility, 3.6 Front Desk, 3.7 Financial, 3.8 Inventory, 3.9 Certificate, 3.10 Content/Archive, 3.11 Commerce | 9 areas empty (3.11 is "Phase 2+") |
| Statuses | 56 × `Approved` | No Draft / In Review / Implemented / Verified |
| Phase | 56 × `Phase 1` | The Phase 2+ lane is never used |
| Priority | 44 P0 · 12 P1 · **0 P2** | No de-scoped backlog |
| Acceptance criteria | 111 total, avg 2.0 | 25 requirements have exactly **1** AC |
| Owners / Approvers / Version / Verification / Conflicts / Linked decisions / Supporting docs | **0 / 56 each** | Governance fields completely unused |
| Dependency edges | 103 (63 cross-family, 60 cross-area) | 23 redundant, 13 duplicate an ancestor, 26 point "forward" |
| In-text refs not declared as deps | 18 requirements | ~32% hidden coupling |
| Dangling IDs | 3 (`REQ-THULIR-18`, `REQ-INT-01`, `REQ-SEC-01`) | Referenced, never defined |
| ID gaps | 1 (`REQ-NOTIF-03`) | `NOTIF-04` exists without `NOTIF-03` |

**Interpretation:** the backlog is 100% "approved, must-have, phase 1" — which is not a plan, it is a wish. There is no evidence trail for the approvals and no owner for any requirement, so the only defensible status for all 56 items is **Draft**. Treat the current `Approved` flags as "business-validated content", not as "signed off".

---

## 3. Taxonomy & area model problems

### 3.1 The taxonomy has no section 4, and shared services are numbered last
`MANAGEMENT_AREAS` runs `3.1 … 3.14` then jumps to `5. Shared Platform Services`. There is no `4.` band, and the foundational layer is numbered *after* the business areas it enables. Non-functional requirements (performance, accessibility, retention, testing) have no home at all, so they are scattered inside business requirements (`REQ-THULIR-16`, `REQ-PLAT-01`).

**Recommendation:** introduce an explicit `4. Non-Functional & Constraints` band and move `PLAT-01/02/05/06` (+ the NFR parts of `THULIR-16`) there. Keep the existing numbers as-is if you want to avoid churn, but add the band so NFRs stop living inside programme requirements.

### 3.2 Area numbers cited inside requirements do not match the taxonomy
`REQ-MEM-01` says: *"Finance/Donations (`3.4`), Campus/Rooms (`3.5`–`3.6`), and Events (`3.12`)"*. In the actual taxonomy **3.4 = Activity & Event, 3.5 = Facility & Resource, 3.6 = Front Desk, 3.7 = Financial, 3.12 = Communication**. Three of the four citations are wrong. This is the kind of defect that silently propagates into the generated SDD.

### 3.3 Cross-area parenting (child area ≠ parent area)
| Child | Child area | Parent | Parent area |
|---|---|---|---|
| `REQ-PLAT-04` | 3.14 Compliance & Audit | `REQ-PLAT-01` | 5. Shared Platform |
| `REQ-AUTH-06` | 3.2 People & Relationship | `REQ-AUTH-01` | 5. Shared Platform |
| `REQ-AUTH-13` | 3.2 People & Relationship | `REQ-AUTH-01` | 5. Shared Platform |
| `REQ-AUTHZ-05` | 3.14 Compliance & Audit | `REQ-AUTHZ-02` | 3.1 Trust Management |
| `REQ-AUTHZ-08` | 5. Shared Platform | `REQ-AUTHZ-01` | 3.1 Trust Management |
| `REQ-NOTIF-04` | 3.12 Communication | `REQ-NOTIF-01` | 5. Shared Platform |

Each of these is defensible in isolation ("it *belongs* to compliance"), but together they mean **the area facet and the hierarchy facet describe different trees**. A reader browsing `3.2 People` sees `AUTH-06` with no parent present; a reader browsing the `AUTH-01` tree sees children that live in another area. Pick one rule and enforce it — either "area is inherited from parent" or "area is a free tag, hierarchy is authoritative" — and state it in the taxonomy.

### 3.4 Level vocabulary is overloaded
- **Two L3-under-L1 jumps:** `REQ-PLAT-03` (L3, parent `PLAT-01` L1) and `REQ-AUTHZ-08` (L3, parent `AUTHZ-01` L1). These are the only true hierarchy violations in the set.
- **L3 used for "standalone concern", not "third-level detail":** `AUTH-05`, `AUTH-09`, `AUTH-11`, `AUTHZ-05`, `AUTHZ-08`, `PLAT-03`. None has children and none is genuinely a *detail of a detail*. Meanwhile `AUTHZ-09` (11 role blocks, 11 "CAN/CANNOT" clusters) is a single L3 that should arguably be L2 with one child per role.
- **`REQ-THULIR-02` references `THULIR_FIELD_VISITOR` / `THULIR_STUDENT` but does not depend on `REQ-THULIR-17`** (the role definition). It also depends only on `AUTH-07`/`AUTHZ-03`. If `THULIR-17` were deleted, the state machine would still claim to be complete.

**Recommendation:** define level semantically in the taxonomy: *L1 = capability, L2 = behaviour/state machine, L3 = field/step/rule detail of exactly one L2*. Under that rule `PLAT-03` becomes L2 under `PLAT-01`, `AUTHZ-08` becomes L2 under `AUTHZ-01`, and `AUTHZ-09` becomes L2 with per-role L3 children.

### 3.5 Scope drift: 5 programmes declared, 1 specified
`PROGRAMME_OPTIONS` and `AUTHZ-02` declare five programmes (`THULIR`, `GURUKULAM`, `SPIRITUAL`, `AMUTHA_BHOJANAM`, `KOSALAI`). **Only Thulir has requirements.** `REQ-PLAT-03` already publishes `/gurukulam`, `/spiritual`, `/amutha-bhojanam`, `/kosalai` routes, `REQ-MEM-01` claims all five resolve to one `member_id`, and `AUTH-01`/`MEM-02` reason about them — all with zero requirements behind them. Either the other four are Phase 2 (then say so and mark the L1 capability rows as `Phase 2+` / `P2`), or they are missing entirely.

---

## 4. Ordering & dependency problems (the core "logical arrangement" issue)

### 4.1 ID order ≠ logical order
Because `loadSavedSpecs()` sorts by the frozen array order and returns `sortOrder` as the display order, **the numeric order is the document order**. Today that order declares foundation items before the things they need:

| Requirement | Declared dependency | Why this is inverted |
|---|---|---|
| `PLAT-03` Domain map / CORS | `AUTH-03`, `AUTH-04` | You cannot configure SSO domains *after* session & JWT middleware exist; the domain map is a precondition for both |
| `PLAT-04` Storage & encryption | `AUTHZ-05` | Compliance audit logging is a consequence of the storage/audit design, not its input |
| `PLAT-05` Env segregation / CI-CD | `AUTHZ-08` | The production mock-guard is a *check inside* the deploy pipeline |
| `PLAT-06` Test strategy | `PLAT-05`, `AUTH-01`, `AUTHZ-01`, `THULIR-01` | A test constraint cannot wait for the top-level business requirement it is supposed to validate |
| `PLAT-07` Config tables | `NOTIF-01`, `AUTHZ-03` | `master_locations` / `app_settings` are pure reference data and are needed *by* notifications, not after them |
| `AUTH-03` Sessions | `NOTIF-04` | Session lifecycle does not need security-alert notifications to exist first (the alert is a side effect) |
| `AUTH-06` Member linking | `NOTIF-04` | Same inversion — linking is a data rule, the alert is a consequence |
| `AUTH-07/08/09/10` | `NOTIF-04` | Four auth requirements are blocked behind a notification requirement |
| `AUTH-13` Self-deactivation | `AUTH-11`, `AUTH-12`, `AUTHZ-05`, `NOTIF-04` | Correct in intent, but 4 hard deps make it un-schedulable |

**Pattern:** 63 of 103 edges are cross-family and 26 point *forward* in the current reading order. The dependency graph is not wrong in the sense of cycles (there are none), but it is **inverted in the sense of layering**: the platform layer is modelled as depending on the business layer.

**Fix policy (recommended):**
- Foundation → Foundation: allowed.
- Foundation → Business: **forbidden** (a constraint may be *referenced* in text, not in `dependsOn`).
- Business → Foundation: allowed and expected.
- Sibling → sibling within a state machine: allowed only if it is a real state transition prerequisite (`THULIR-03 → THULIR-04`), not "related to".

### 4.2 Redundant and duplicate dependencies
23 edges are transitively implied by other edges, and 13 edges duplicate the `parentId` chain:

`PLAT-05→PLAT-01`, `PLAT-06→AUTH-01`, `AUTH-07→NOTIF-04`, `AUTH-08→NOTIF-04`, `AUTH-13→AUTH-11`, `AUTHZ-06→AUTHZ-03`, `THULIR-06→AUTH-06`, `THULIR-11→NOTIF-02`, `THULIR-12→THULIR-02`, `THULIR-12→NOTIF-02`, `THULIR-14→THULIR-02`, `THULIR-14→AUTH-06`, `THULIR-17→AUTHZ-02`, `THULIR-17→AUTHZ-03`, `THULIR-04→AUTHZ-03`, `THULIR-15→THULIR-03`, `THULIR-15→NOTIF-01`, `THULIR-15→NOTIF-02`, `RPT-02→AUTHZ-02`, `RPT-03→THULIR-02`, `RPT-03→AUTHZ-02`, `RPT-04→THULIR-03`, `RPT-04→AUTHZ-02`.

Plus parent-as-dependency in 13 places (`PLAT-04→PLAT-01`, `MEM-02→MEM-01`, `THULIR-11/12/13/14→THULIR-02`, `RPT-03/04→RPT-01`, …). This is what makes the sidebar "Depends On" panel unreadable and inflates impact analysis (changing `AUTHZ-02` appears to touch 20 requirements when it really touches 6).

**Rule:** `dependsOn` = *scheduling* dependency (must be built first). Parent/child = *decomposition*. Never encode one with the other. Remove all 36 redundant/parent edges; keep 67 meaningful ones.

### 4.3 Missing dependencies (hidden coupling)
18 requirements reference other requirements in prose but do not declare them. The important ones:

- `THULIR-02` → `THULIR-17` (roles used by the state machine), `THULIR-09` (documents required before `PhoneVerified`).
- `AUTH-08` → `AUTH-11` (reset explicitly sets `token_valid_after`), `AUTH-03` (reset revokes sessions).
- `AUTHZ-07` → `AUTHZ-03` (break-glass "no Checker" is a deliberate *exception*, so it must declare the rule it is exempting).
- `MEM-03` → `AUTH-06`/`AUTHZ-03` (merge is defined by collision handling and Maker-Checker).
- `NOTIF-02` → `AUTH-08`, `AUTH-13` (push-token revocation on reset/deactivation).
- `PLAT-07` → `THULIR-04`, `THULIR-12`, `NOTIF-02`, `RPT-04` (its rules explicitly configure their thresholds).
- `THULIR-01` → `THULIR-02`, `THULIR-03` (it *defines* that two state machines exist).

### 4.4 Dangling identifiers (real bugs)
| Referenced | Where | Status |
|---|---|---|
| `REQ-THULIR-18` | `PLAT-07` ("Alumni check-in cadence (`REQ-THULIR-18`)") | **Does not exist** |
| `REQ-INT-01` | `AUTHZ-08` (Eazypay webhooks) | **Does not exist**; there is no `INT` family at all |
| `REQ-SEC-01` | `specMarkdown.js` foundation bundle | **Does not exist** |
| `REQ-NOTIF-03` | — | **Gap in numbering**; `NOTIF-04` exists alone |
| `REQ-SEC-*`, `REQ-TECH-*`, `REQ-INT-*` | `buildAllSpecKitFiles()` bundle `001-foundation-auth` | Filters on families that have no members, silently producing an incomplete bundle |

Also note the seed itself is out of sequence: `THULIR-16` and `THULIR-17` are defined *before* `THULIR-03`–`THULIR-15`, and `AUTH-05` is defined before `AUTH-03`/`AUTH-04`.

---

## 5. Authentication & authorisation — deep review

This is the strongest part of the set (13 AUTH + 9 AUTHZ items, coherent Keycloak-first model). The issues are boundary, duplication and sequencing, not missing security thinking.

### 5.1 Content strengths (keep these)
- Keycloak as the single IAM store with an explicit "no `member_roles` table" rule (`PLAT-02`) — excellent, and it is the right call.
- `0s` revocation via `members.token_valid_after` (`AUTH-11`) is a genuinely good design decision, correctly reasoned against a 5–15 min token window.
- Step-up re-auth with `auth_time ≤ 300s` + `amr`/`acr` for payouts/role grants (`AUTH-12`).
- Day-0 bootstrap + break-glass with Maker-Checker for Trustee resets (`AUTHZ-07`, `AUTH-09`) — usually forgotten.
- Maker != Checker enforced at the DB/route level and repeated in acceptance criteria.

### 5.2 AUTH-family findings
| # | Finding | Evidence / impact |
|---|---|---|
| A1 | **`AUTH-06` contradicts itself.** It says applicants stay in `thulir_applications` with `member_id = NULL` until `Closed`, then adds *"This also applies to programme applicants (e.g., Thulir / Gurukulam) upon Phone OTP verification before/during application submission."* | The second sentence reverses the first. Anyone implementing from this spec will create member rows at OTP time and break `THULIR-02`/`MEM-01`. |
| A2 | **`AUTH-02` has no declared dependencies** but requires the phone-OTP SPI, SMTP, and TOTP policy from `PLAT-01/02`; it is also the prerequisite of `AUTH-05/09/12` while being numbered after `AUTH-05`. | Scheduling + reading order. |
| A3 | **`AUTH-05` mixes 4 controls, 1 AC.** Brute force (AC), OTP throttle, CAPTCHA/Turnstile, SMS spend breaker. Only the first is testable from the AC. | 3 of 4 rules unverified. |
| A4 | **`AUTH-04` owns CORS, `PLAT-03` also owns CORS.** Both list the same 6 origins (good), but two requirements own one invariant. | Duplicate ownership → drift risk. Keep CORS in `PLAT-03`, reference it from `AUTH-04`. |
| A5 | **`AUTH-03` uses a range where a value belongs:** "Access Token lifetime: 5–15 minutes … 12–24 hour session expiry". `AUTH-11` then assumes "a valid 15-minute access token". | Non-testable configuration; make it one value + a config key. |
| A6 | **`AUTH-03` silently drops the 401→re-auth loop for background/worker contexts** and has no idle-timeout rule (only absolute expiry). | Security gap in the session model. |
| A7 | **`AUTH-08` does not depend on `AUTH-11`** even though its whole revocation story is `token_valid_after = now()`; it also does not depend on `AUTH-03` for session revocation. | Broken traceability of the core revocation mechanism. |
| A8 | **`AUTH-13` (member self-deactivation) is L2 under an auth L1 but lives in area 3.2**, and overlaps `AUTHZ-04` (staff offboarding) on the same flags (`is_active`, `token_valid_after`). No precedence rule exists for "member is also staff". | Two writers, one flag, no arbitration. |
| A9 | **Phone uniqueness assumption vs Thulir reality.** `AUTH-06` asserts "1 phone = 1 Member ID … shared family phone numbers are not used", while `THULIR-01` allows a **guardian phone** for young applicants and `THULIR-05` assumes **shared kiosk** use. | Either the assumption or the recruitment flow must change. |
| A10 | **`AUTH-10` is P1 but `AUTH-06` depends on contact uniqueness it enforces**; contact change is not optional in a phone-first system. | Priority mis-set. |
| A11 | **`AUTH-12` step-up has no UI fallback AC** when the user has no MFA enrolled (recovery-code login forces `CONFIGURE_TOTP`, per `AUTH-09`) — the two compose only by inference. | Add one AC covering "recovery-code session attempts a payout". |

### 5.3 AUTHZ-family findings
| # | Finding | Evidence / impact |
|---|---|---|
| Z1 | **`AUTHZ-06` AC contradicts `PLAT-02`.** AC: *"The role becomes active in MariaDB and Keycloak"*. `PLAT-02`: roles live **only** in Keycloak; there is *"no duplicate `member_roles` table"*. | Implementation would create the forbidden table. Also contradicts `MEM-01` "Single Role Store". |
| Z2 | **Maker-Checker model is too small for Thulir payouts.** `AUTHZ-03` models `maker_id`/`checker_id` only, but `THULIR-04` needs **three** parties: verifier (`entered_by`), Maker (`FINANCE_ADMIN`), Checker (`HEAD_TRUSTEE`), and the rule `entered_by != approved_by`. | `approval_requests` has no verifier column → the "Coordinator entered it on behalf" rule cannot be enforced as specified. |
| Z3 | **`AUTHZ-04` offboarding has no pending-work rule.** `SYSTEM_ADMIN` may immediately offboard `THULIR_LEAD` — but that role may hold pending scholarship approvals, coordinator record assignments, and issued field-visit tokens. | Mid-flow deactivation orphans approvals; no reassignment requirement exists. |
| Z4 | **`AUTHZ-02` grants `THULIR_FIELD_VISITOR` to volunteers, but `AUTHZ-02` also says general volunteers have no Keycloak role** and `THULIR-12` requires Keycloak login to open the visit link. | Nobody owns "provision an account for a field visitor". See R14 in Section 6. |
| Z5 | **`AUTHZ-09` grants capabilities for modules that have no requirements**: 80G receipts, refunds, certificates, rooms/bookings, inventory/PO, donations verification. | Roles are specified ahead of the domains they act on. Every "CAN" there is an untraceable promise. |
| Z6 | **`AUTHZ-05` retains audit logs "at least 7 years"** while `PLAT-04` purges rejected applicant documents after 12 months. | Not a contradiction, but the audit entry must remain meaningful after the referenced object is gone — state explicitly that audit keeps metadata only. |
| Z7 | **`AUTHZ-08` is a grab-bag**: worker DB access + webhook HMAC + prod mock guard + commit ordering. Four concerns, one L3, one AC (prod guard). | Split into Worker/Integration boundary, Webhook verification, Deployment guard. |
| Z8 | **`AUTHZ-01` references itself** ("Authorization (`REQ-AUTHZ-01`) governs…") and its AC is generic ("any SUCT domain action"). | Acceptable as an L1, but the self-reference reads like a copy error. |

### 5.4 Notification dependency direction (affects all auth flows)
`NOTIF-04` (security alerts) is an **L2 under `NOTIF-01`**, depends on `AUTH-01`, and is then depended on by **six** auth requirements. Net effect: the auth layer cannot be signed off until the notification layer exists, and the notification layer cannot be built until auth exists. It is acyclic in the graph, but it is a **layering knot**. Recommended fix: make security alerts *event-driven side effects* (auth publishes `auth.lockout`, `role.changed` events) and let `NOTIF-04` depend on the event contract, not on the auth requirements.

---

## 6. End-to-end recruitment analysis (Thulir intake → scholar → alumnus)

The recruitment pipeline is the most complete flow in the set: `THULIR-02` (10-stage application), `THULIR-05..09` (5 wizard tabs), `THULIR-12` (field visit), `THULIR-13` (remarks), `THULIR-11` (stage notifications/SLA), `THULIR-14` (legacy import), then `THULIR-03/04/10/15` (student → alumnus). Here is the stage-by-stage audit.

### 6.1 Stage table — as specified

| # | Stage | Actor (per spec) | What actually happens | Verdict |
|---|---|---|---|---|
| 1 | `Submitted` | Applicant | "fills all 5 tabs & uploads documents" | ❌ **Not a state — a draft action.** No submit gate described here |
| 2 | `PhoneVerified` | Applicant | "verifies Phone OTP *before final submission*" | ❌ **This is where submission happens**, so the order is reversed |
| 3 | `ShortListed` | Coordinator / Lead | screens application & documents | ⚠ No document-verification outcome; screening is subjective, no criteria |
| 4 | `FieldVisitScheduled` | Coordinator | schedules home visit, assigns visitor(s), issues tokens | ⚠ Name says "scheduled" but the field also holds "visit in progress / awaiting review" |
| 5 | `FieldVisited` | Field Visitor (or Coordinator proxy) | logs verification | ✅ but no evaluation schema, no visit date/photo/consent |
| 6 | `Interviewed` | Lead / Coordinator | conducts interview, records notes | ❌ **No `InterviewScheduled` state** — hence no place for interview logistics or the SLA "interview scheduling" (`THULIR-11`) to attach |
| 7 | `Waitlisted` | Lead | places on waitlist | ⚠ No ordering, no seat/quota, no expiry |
| 8 | `Accepted` | Lead Maker → Trustee Checker | "approves selection and triggers finalization" | ❌ **Overloaded**: it is both "recommended" and "approved". `THULIR-01` AC and `THULIR-02` AC disagree on when `Accepted` is set |
| 9 | `Closed` | System | creates/links member, issues `thulir_id`, grants `THULIR_STUDENT`, unlocks portal | ⚠ "Closed" reads like *termination*, not *enrolment* |
| 10 | `Rejected` | Any pre-Closed actor | mandatory reason + audit + notice | ⚠ Rejection authority changes mid-flow with no matrix |

### 6.2 Logical-flow defects (ranked)

**R1 — `Submitted` / `PhoneVerified` ordering is inverted (highest impact).**
`THULIR-02` lists `Submitted` first with "fills all 5 tabs", then `PhoneVerified` as "verifies OTP **before final submission**". The wizard (`THULIR-05`) also says OTP comes "before final submission". So either (a) the application is created at submit and OTP is a *precondition* (then `Submitted` is the first state and `PhoneVerified` is a flag, not a state), or (b) OTP happens first and submission lands directly in `PhoneVerified`. `THULIR-09` AC confirms the ambiguity: *"the application moves to `Submitted` / `PhoneVerified`"* — two states in one transition.
**Fix:** `Draft → Submitted` (OTP-verified at submit). Model `phone_verified_at` as a column, not a state. Delete `PhoneVerified` from the enum or rename it to `Submitted`.

**R2 — `Accepted` is both a recommendation and an approval.**
`THULIR-01` AC: "THULIR_LEAD recommends **Accepted** and HEAD_TRUSTEE **approves to finalize Closed**" → `Accepted` = recommendation.
`THULIR-02` AC: "**THULIR_LEAD recommends `Accepted` and HEAD_TRUSTEE approves** → `Waitlisted → Accepted → Closed`" → `Accepted` = post-approval.
`AUTHZ-03`/`THULIR-17` require Maker != Checker, so there *must* be a pending-approval state. There isn't one.
**Fix:** `Recommended → PendingTrusteeApproval → Approved → Enrolled`. Never let "recommended" be visible to the applicant as approved.

**R3 — The applicant tracker leaks "Approved" before approval.**
`THULIR-02`: *"`Accepted` / `Closed` displays as **Approved**"*. If `Accepted` is the recommendation, the applicant sees "Approved" while the Trustee Checker has not acted. This is the single most damaging business bug in the flow.
**Fix:** tracker shows `Approved` **only** on `Closed`; show "Under review" for Accepted-pending/Approved.

**R4 — `THULIR-05` sends a pre-approval applicant to the portal.**
AC: *"They save as draft and log back into `portal.suct.in` later"* — directly contradicts `THULIR-02`/`THULIR-01`/`AUTH-06` ("no Keycloak account or `portal.suct.in` access until Closed"). Also, draft resume needs an identity key *before* `application_no` exists, which the spec never defines.
**Fix:** `suct.in/thulir` draft + a short-lived draft token (or application_no issued at first save). Never `portal.suct.in`.

**R5 — No `InterviewScheduled` state.** `THULIR-11` tracks SLA on "interview scheduling" but there is no state for it, so the reminder job has nothing to measure. Interview panel, slot, mode (online/in-person), and reschedule are entirely unspecified.

**R6 — No `Withdrawn` / `Declined` / `OfferExpired` states.** Applicants who vanish or decline can only be **Rejected**, which corrupts the rejection-reason analytics in `RPT-03` and hides true funnel loss. Waitlist has no expiry, so seats can sit indefinitely.

**R7 — No duplicate-person detection.** The only hard anti-duplicate control is "1 active application per phone per cycle" (`THULIR-16`). Aadhaar is captured only as an uploaded *file* on `thulir_application_documents`; the `aadhaar_hmac` blind index exists on `MEMBERS` (`MEM-02`) but **not on applications**. Changing the phone number trivially defeats the rule, and siblings/relatives commonly share documents.
**Fix:** add `aadhaar_hmac` (or a hash of the document) to `thulir_applications` and block duplicates regardless of phone.

**R8 — No conflict-of-interest control on field visits.** `THULIR-08` captures a **referee** and `THULIR-12` assigns a **field visitor**, with no check that they are distinct from the referee, relatives, or the applicant's household. For a scholarship programme this is the classic fraud vector.
**Fix:** visitor ≠ referee ≠ family member (declaration + soft block).

**R9 — No consent artefact for the home visit.** `THULIR-09` captures broad media/terms consent at *application* time, but the visit includes home photos, income verification and Aadhaar inspection. No visit-date confirmation, no visit-specific consent, no retention rule for visit photos.

**R10 — No language preference.** Templates support `EN|TA` (`PLAT-07`) but neither the application nor the member record stores a preferred language, so all notifications default arbitrarily.

**R11 — No re-application linkage.** `THULIR-02` assumption allows re-applying next cycle, but no `previous_application_id` / `cycle_id` relation exists, so history is not connected and `RPT-03` cannot compute repeat-candidate rates.

**R12 — Acceptance of the scholarship award is never captured.** Terms are accepted at *application* (`THULIR-09`). At award time there is no "accept scholarship / accept renewed terms / provide bank details" step, yet payout (`THULIR-04`) immediately assumes verified bank details and a college enrolment.

**R13 — Field-visitor provisioning is missing (recruitment-blocking).** `THULIR-12` requires the visitor to authenticate in Keycloak as `THULIR_FIELD_VISITOR`, but nothing creates that account, sends first-login credentials, or handles a visitor who is a non-login volunteer (`AUTHZ-02`). Today the flow only works via the Coordinator proxy — which is the fallback, not the design.

**R14 — Legacy import bypasses recruitment entirely, then dead-ends.** `THULIR-14` writes `Closed` + `members` with `keycloak_sub = NULL` and suppresses all notifications. Imported alumni therefore have **no way to learn they have a portal account**, and no credential-invite requirement exists. "End-to-end" stops at import.

**R15 — Fee/status model has two pause concepts.** `Studying (Self-Funded)` (student choice) and `OnHold` (system, triggered by missing receipts in `THULIR-04/15`) are both "paused", but only `OnHold` is system-driven; there is no rule for which wins if both apply, and `RPT-04` excludes Self-Funded from forecasts but not OnHold (it should arguably exclude both).

**R16 — Student vs alumni status vocabularies diverge.** `THULIR-03` has 7 statuses; `THULIR-10` has `employment_status` including `SelfEmployed` and `HigherStudies` which do not exist in the student enum. Two parallel lifecycles for the same person.

**R17 — Rejection authority is under-specified.** "Coordinator/Lead during screening/field visit, Lead + Trustee post-interview" is prose, not a matrix. `THULIR-02` step 10 assigns it to "Any Pre-Closed Stage" generically. Add a `stage → allowed rejecter → requires_checker` table.

**R18 — Notifications are incomplete for the pipeline.** `THULIR-11` covers `PhoneVerified`, `FieldVisitScheduled`, `Interviewed/Waitlisted`, `Accepted→Closed`, `Rejected` — but **not** `ShortListed` and **not** `FieldVisited` (the two stages where the applicant is most anxious), and nothing tells the applicant about a *change of field-visit date*.

### 6.3 Proposed corrected recruitment state machine

```
Draft ──submit(OTP)──> Submitted
Submitted ──screen──> ShortListed ──────────────┐
ShortListed ──schedule──> FieldVisitScheduled   │
FieldVisitScheduled ──visit+evaluation(s)──> FieldVisited
FieldVisited ──schedule──> InterviewScheduled ──┐
InterviewScheduled ──complete──> Interviewed    │
Interviewed ──decide──> Waitlisted              │
Interviewed|Waitlisted ──recommend──> Recommended
Recommended ──Trustee Checker──> Approved ──system finalize──> Enrolled
any pre-Enrolled ──reject(reason, authority matrix)──> Rejected
any pre-Enrolled ──applicant action──> Withdrawn
Approved ──no response in N days──> OfferExpired
Waitlisted ──seat exhausted/cycle closed──> WaitlistClosed
```
* `Enrolled` replaces `Closed` (keep `Closed` only as a data-migration label if needed).
* `Accepted` disappears as a state; it becomes "Recommended" (pending) and "Approved" (decided).
* `PhoneVerified` becomes a column (`phone_verified_at`), not a state.
* Every rejection carries `rejected_by_role` + `rejected_at_stage`.

This maps 10 states → 12 states with no loss of information and closes R1–R6.

---

## 7. Hard contradictions (must resolve before implementation)

| # | Requirement A | Requirement B | Conflict |
|---|---|---|---|
| C1 | `AUTH-06` (rule 3) | `AUTH-06` (same rule, last sentence) | Applicants stay `member_id = NULL` until `Closed` **vs** linking applies "upon Phone OTP verification before/during submission" |
| C2 | `THULIR-02` / `THULIR-01` / `AUTH-06` | `THULIR-05` AC | No portal account before `Closed` **vs** "log back into `portal.suct.in` later" |
| C3 | `THULIR-02` tracker rule | `THULIR-02` step 8 / `THULIR-01` AC | Tracker shows **Approved** at `Accepted` (recommendation) **vs** `Accepted` is only a Maker recommendation |
| C4 | `PLAT-02` / `MEM-01` | `AUTHZ-06` AC | Roles only in Keycloak, no `member_roles` table **vs** "role becomes active in MariaDB and Keycloak" |
| C5 | `PLAT-07` ("3 tables only") | `THULIR-11` tech notes (`notification_policies`) | Lean 3-table configuration **vs** a 4th policy table |
| C6 | `MANAGEMENT_AREAS` | `MEM-01` rules | 3.4 = Activity & Event, 3.7 = Financial, 3.12 = Communication **vs** Finance `3.4`, Rooms `3.5–3.6`, Events `3.12` |
| C7 | `AUTH-01` ("all 14 Management Areas") | `MANAGEMENT_AREAS` (15 entries) | 14 vs 14 business + shared |
| C8 | `AUTH-06` assumption | `THULIR-01` assumption / `THULIR-05` | "1 phone = 1 Member, no shared family phones" **vs** guardian-phone OTP and shared kiosks |
| C9 | `THULIR-02` (uses `THULIR_FIELD_VISITOR`, `THULIR_STUDENT`) | `THULIR-02` `dependsOn` | References roles defined in `THULIR-17` without declaring the dependency |
| C10 | `AUTHZ-02` (volunteers have no Keycloak role) | `AUTHZ-02` + `THULIR-12` (`THULIR_FIELD_VISITOR` must log in) | Same document grants a Keycloak role to volunteers and denies volunteers Keycloak roles |
| C11 | `AUTHZ-03` (2-party Maker-Checker) | `THULIR-04` (`entered_by != approved_by`, verify→initiate→approve) | 2-party model **vs** 3-party control with no verifier column |
| C12 | `RPT-01` (AUDITOR gets trust-wide views) | `RPT-02` (audience excludes AUDITOR), `RPT-03` (excludes AUDITOR) | Auditor read-only access is granted in one place and revoked in two others |
| C13 | `PLAT-06` (test suite covers `REQ-THULIR-06..09`) | `PLAT-06` `dependsOn` | Test strategy depends on `THULIR-01` while claiming to validate its children |
| C14 | `AUTH-13` (self-deactivation) | `AUTHZ-04` (staff offboarding) | Both write `is_active` / `token_valid_after` with no precedence for a member who is also staff |
| C15 | `AUTHZ-05` (7-year immutable audit) | `PLAT-04` (12-month document purge) | Audit entries outlive the objects they reference; metadata-only retention is not stated |

---

## 8. Requirement-management (tooling) review

The app is a capable spec editor; the *process* around it has gaps.

| # | Finding | Where |
|---|---|---|
| M1 | **Two parallel requirement models.** `trustHierarchy.js` (`PILLARS` → `subAreas` → `flows`) uses its own IDs (`sub-member-master`, `flow-visitor-to-donor`), has no status/deps/ACs, and still drives the Project Explorer and canvas seeding. The Spec store uses `REQ-*`. Nothing maps one to the other. | `trustHierarchy.js`, `App.jsx` (`ProjectExplorer`, "Load SUCT Pillars & Flows") |
| M2 | **Decision log is disconnected.** `OPEN_DECISIONS` has 1 item; `linkedDecisions` is used by the spec schema **but set on 0 of 56 specs**. Decisions never appear in a requirement's traceability. | `trustHierarchy.js`, `specMarkdown.js` |
| M3 | **The "approved" state is decorative.** 0 owners, 0 approvers, 0 versions, 0 verification refs, all 56 `Approved`. There is no requirement-level approval workflow (ironic, given the programme has Maker-Checker for everything else). | `FROZEN_IAM_SPECS` |
| M4 | **The quality gate cannot see structure.** `analyzeSpecQuality` checks title/story/rules/AC/parent-exists/dep-exists/cycle/tech-notes. It does **not** check: area ∈ taxonomy, child area = parent area, level = parent level ± 1, phase/priority vs parent, dangling in-text `REQ-*`, ID gaps, dependency order, owner/approver presence, single-AC thinness, duplicate titles. Every issue in this document passes the gate with a 100 score. | `specQuality.js` |
| M5 | **Seed version bumps are destructive.** `loadSavedSpecs()` returns the frozen seed whenever the `SPEC_SEED_VERSION` flag is missing — silently discarding user edits. `computeImportDiff()` exists but is only used by the import path. | `SpecStudio.jsx` L1929–1993 |
| M6 | **Display/export order = frozen array order.** `sortOrder = FROZEN_IAM_SPECS.map(...)`. Adding a requirement at the "right" logical place means editing array position, not the graph. | `SpecStudio.jsx` L1938 |
| M7 | **Export flattens the hierarchy.** `generateFullSddMarkdown` groups by area only, in first-seen order, and prints children as siblings. Section "### 5. Shared Platform Services" is emitted **first**, and no L1/L2/L3 nesting is visible in the document. | `specMarkdown.js` L278–353 |
| M8 | **Facets are unused.** `phase` and `priority` exist but no item is Phase 2+/P2; `conflictsWith`, `supportingDocs`, `allocatedComponents`, `verification*` are always empty. The model is broader than the data. | all |
| M9 | **Diagram traceability is one-way and partial.** All 56 specs resolve their `linkedMermaid` (good), but 9 mermaid diagrams and 3 canvas diagrams are referenced by no requirement — including **"Donation & 80G Receipt (Sequence)"**, **"Application Approval (State)"**, **"System Black Box"**, and **"SUCT 14-Area Quadrant Map (v2.1)"**. | `mermaidExamples.js`, `seedSuctCanvas.js` |
| M10 | **No coverage metrics.** The UI has no "requirements per area / per programme / per AC depth / unowned" dashboard, so the 9 empty areas are invisible. | `SpecStudio.jsx` |

---

## 9. Traceability & coverage gaps

### 9.1 Diagrams with no requirement
`SUCT Maker-Checker Business Approvals (BA View)`, `System Black Box (Flowchart)`, `Thulir Application (Sequence)`, `Donation & 80G Receipt (Sequence)`, `Member Data Model (ER Diagram)`, `Application Approval (State)`, `SUCT 14-Area Quadrant Map (v2.1)`, `SUCT Full Trust Management`, `Member Data Model (DB Entities)`.

Two of these matter a lot: **Donation & 80G** and **Application Approval (State)** describe behaviour that has *no requirement at all* (3.7 Financial is empty), and **Application Approval (State)** likely encodes a different state machine than `THULIR-02` — a live contradiction between diagram and spec.

### 9.2 Capabilities promised by roles but never required
`AUTHZ-09` grants: donations & 80G receipts (`FINANCE_ADMIN`), refunds (`FINANCE_ASSISTANT` cannot), certificates (`<PROG>_LEAD`, `AUDITOR`), rooms/bookings & inventory/PO (`MAGARAGAM_MANAGER`), content publishing & broadcasts (`CONTENT_COMMS`), payouts (`FINANCE_ADMIN`, `HEAD_TRUSTEE`). **None of these domains has a requirement.** Either 9 areas are missing, or the role matrix over-promises.

### 9.3 Programmes with no requirements
Gurukulam, Spiritual, Amutha Bhojanam, Kosalai: 0 requirements, yet referenced by `PLAT-03` (routes), `MEM-01/02` (associations), `AUTHZ-02` (roles), `AUTH-06` (applicant linking).

---

## 10. Recommended logical arrangement (target order)

**Do not renumber IDs.** Introduce a reading order and use it everywhere (UI tree, export, specs kit). The order below respects layering, dependencies, and hierarchy; the "moves" table tells you exactly what changes.

### Bundle A — Foundation & constraints
| # | ID | Note |
|---|---|---|
| A1 | `REQ-PLAT-01` | Stack & Docker topology |
| A2 | `REQ-PLAT-02` | Lean architecture / single source of truth |
| A3 | `REQ-PLAT-03` | Domain map & CORS — **remove deps on AUTH-03/04**, becomes a precondition for auth |
| A4 | `REQ-PLAT-05` | Env segregation & CI/CD — **remove dep on AUTHZ-08** |
| A5 | `REQ-PLAT-04` | Storage / encryption / retention — **remove dep on AUTHZ-05** |
| A6 | `REQ-PLAT-07` | Config tables & locations — **remove deps on NOTIF-01/AUTHZ-03**, keep soft refs |
| A7 | `REQ-PLAT-06` | Test strategy — **remove `THULIR-01`/`AUTH-01`/`AUTHZ-01` deps**, keep `PLAT-05` |
| A8 | `REQ-PLAT-01`-derived NFRs | Move the NFR clauses out of `THULIR-16` into a new `4.x` band |

### Bundle B — Identity (AuthN)
`AUTH-01` → `AUTH-02` → `AUTH-05` → `AUTH-04` → `AUTH-11` → `AUTH-09` → `AUTH-12` → `AUTH-03` → `AUTH-07` → `AUTH-06` → `AUTH-08` → `AUTH-10` → `AUTH-13`

Rationale: identity root → methods → abuse controls → token verification → zero-second revocation → MFA recovery → step-up → session UX → registration → member linking → reset → contact change → self-deactivation. `AUTH-03` moves after `AUTH-11` because session lifecycle is downstream of the revocation mechanism it must respect.

### Bundle C — Shared services (worker, notifications, integration boundary)
`NOTIF-01` → `NOTIF-02` → `NOTIF-04` → `AUTHZ-08`

`NOTIF-04` sits *after* auth but must be re-expressed as event-driven (Section 5.4) so it no longer blocks `AUTH-03/06/07/08/09/10/13`.

### Bundle D — Authorization & trust governance
`AUTHZ-01` → `AUTHZ-02` → `AUTHZ-09` → `AUTHZ-03` → `AUTHZ-05` → `AUTHZ-07` → `AUTHZ-06` → `AUTHZ-04`

Model → role matrix → role boundaries → approval mechanism → audit → bootstrap/break-glass → assignment → offboarding. (`AUTHZ-04` last: it depends on the assignment model, and it needs the pending-work rule from Z3.)

### Bundle E — Member domain
`MEM-01` → `MEM-02` → `MEM-03`

### Bundle F — Recruitment (Thulir intake)
`THULIR-01` (L1) → `THULIR-17` (roles) → `THULIR-02` (state machine) → `THULIR-16` (constraints) → `THULIR-05` → `THULIR-06` → `THULIR-07` → `THULIR-08` → `THULIR-09` (wizard tabs, in tab order) → `THULIR-12` (field visit) → `THULIR-13` (remarks) → `THULIR-11` (stage notifications/SLA) → `THULIR-14` (legacy import)

Note `THULIR-17` now **precedes** `THULIR-02` and must be declared as its dependency; the wizard tabs already follow the natural 1→2→3→4→5 order, which is the one part of the current order that is already logical.

### Bundle G — Post-enrolment (student → alumnus)
`THULIR-03` (student lifecycle) → `THULIR-04` (fees & payouts) → `THULIR-10` (alumni profile) → `THULIR-15` (fee/alumni notifications)

### Bundle H — Insight
`RPT-01` → `RPT-03` (recruitment funnel) → `RPT-02` (alumni) → `RPT-04` (funds)

Rationale: funnel first (it reports on Bundle F), then alumni (Bundle G), then finance (Bundle G), all under the L1 reporting capability. Fix the AUDITOR scope inconsistency before publishing.

### Moves summary (what changes vs today)
| Requirement | Today | Proposed | Why |
|---|---|---|---|
| `PLAT-03` | 3rd | after `PLAT-02` but before AUTH | domain/SSO map precedes auth |
| `PLAT-04` | 5th | after `PLAT-05` | storage is infrastructure, not a consequence of audit |
| `PLAT-06` | 6th | last in Bundle A | constraint, not a build step |
| `PLAT-07` | 7th | last in Bundle A | pure reference data |
| `AUTH-05` | 3rd in AUTH | after `AUTH-02` | it is a child of `AUTH-02` |
| `AUTH-03` | 5th | after `AUTH-11` | must respect revocation |
| `AUTH-06` | 8th | after `AUTH-07` | linking happens at/after registration |
| `NOTIF-04` | last in NOTIF | after `NOTIF-02`, event-driven | unknots auth |
| `AUTHZ-09` | 2nd in AUTHZ | after `AUTHZ-02` | it is the detail of the role matrix |
| `THULIR-17` | 14th of THULIR | 2nd | roles before state machine |
| `THULIR-03..15` | interleaved | Bundles F then G | intake vs post-enrolment separation |
| `RPT-03` | after `RPT-02` | before `RPT-02` | funnel is the primary recruitment report |

---

## 11. Action checklist

Status as of the 2026-12-15 fix pass (see Section 13 for what changed).

**Structure**
- [x] Add an explicit reading order and use it in the tree and both exports (done as `SPEC_ORDER`; IDs unchanged).
- [x] Enforce "level = parent level + 1" (fixed `PLAT-03`, `AUTHZ-08`).
- [x] Decide "area is inherited" vs "area is a tag" and fix the 6 cross-area parents (area is inherited; `REQ-CMPL-01` added as the missing compliance parent).
- [ ] Add the `4. Non-Functional & Constraints` band; move NFR text out of `THULIR-16` (deferred: would renumber areas).
- [ ] Fill or explicitly defer the 9 empty areas (mark `Phase 2+` / `P2`).
- [ ] Fill or explicitly defer Gurukulam / Spiritual / Amutha Bhojanam / Kosalai.

**Dependencies**
- [x] Remove redundant/ancestor edges; add the missing ones (`THULIR-02→17/09`, `AUTH-08→11/03`, `AUTHZ-07→03`, `NOTIF-02→08/13`). 103 → 85 edges.
- [x] Apply the "foundation never depends on business" rule; fix the inversions.
- [x] Resolve the 3 dangling IDs (`THULIR-18`, `INT-01`, `SEC-01`) and the `NOTIF-03` gap (references retargeted; the deliberately absent `NOTIF-03` is now annotated).

**Content**
- [x] Resolve contradictions C1–C15.
- [~] Split `PLAT-04`, `AUTHZ-08`, `AUTHZ-09`; merge the two CORS owners. CORS now has one owner (`PLAT-03`) and `AUTH-04` consumes it; the two over-broad requirement splits are still open.
- [x] Add the verifier column/rule to `AUTHZ-03` for `THULIR-04`'s 3-party payout.
- [x] Rewrite the recruitment state machine per Section 6.3; fix R1, R2, R3, R4 first.
- [x] Add the missing recruitment behaviours: `Withdrawn`/`OfferExpired`, `InterviewScheduled`/`Interviewed`, duplicate-person (Aadhaar) check, conflict-of-interest, visit consent, re-application link, award acceptance, field-visitor provisioning, legacy-import invite (folded into existing IDs, no new IDs).

**Governance / tooling**
- [x] Downgrade everything to `In Review` until signed off.
- [ ] Set owners + approvers.
- [ ] Populate `verificationRef` with the AC that proves each requirement.
- [ ] Link the 9 orphan diagrams; retire or map the Pillars model.
- [ ] Link decisions to requirements (`linkedDecisions`).
- [x] Extend `analyzeSpecQuality` with the missing structural checks (M4).
- [x] Make seed bumps additive (merge by ID) instead of replacing.

---

## 12. Summary judgement

| Dimension | Rating | Comment |
|---|---|---|
| Business content quality | **Strong** | Real actors, real states, real tables, bilingual consent, DPDP thinking |
| Authentication design | **Strong (with 11 fixable defects)** | Keycloak-first, 0s revocation, step-up, break-glass — but `AUTH-06` contradicts itself and `AUTHZ-06` breaks the single role store |
| Requirement hierarchy | **Weak** | 2 level jumps, 6 cross-area parents, overloaded `level` semantics |
| Dependency graph | **Weak** | 26 forward edges, 63 cross-family edges, 23 redundant, 18 undeclared, 3 dangling IDs |
| Recruitment flow | **Good bones, 6 blocking defects** | Overloaded `Accepted`, inverted `Submitted`/`PhoneVerified`, premature "Approved", missing withdrawal/interview states, no duplicate-person control |
| Taxonomy coverage | **Poor** | 6 of 14 areas, 1 of 5 programmes, no NFR band, no section 4 |
| Requirement management process | **Weak** | 56/56 "Approved" with 0 owners/approvers; weak quality gate; destructive seeds; dual requirement models |

**Net:** the *thinking* is solid; the *systematisation* is not. Applying Sections 3–7 and the Section 10 order would turn this from a very good set of notes into a genuinely navigable, schedulable specification — and none of it requires rewriting the requirements themselves.

> The ratings above describe the **pre-fix** state. Section 13 records the fixes applied on 2026-12-15.

---

## 13. Fix log (2026-12-15)

Scope applied: structural + contradiction fixes, explicit reading order, extended quality gate, recruitment state-machine rewrite, and the affected Mermaid diagram seeds. **No requirement ID was renumbered or removed**; the new `REQ-CMPL-01` is the only added ID.

### 13.1 Recruitment state machine (R1–R6, C1–C4)

`ThulirApplicationStatus` is now 13 explicit states:

`Submitted → ShortListed → FieldVisitScheduled → FieldVisited → InterviewScheduled → Interviewed → (Waitlisted →) Recommended → Approved → Enrolled`, plus terminals `Rejected`, `Withdrawn`, `OfferExpired`.

| Change | Before | After | Why |
|---|---|---|---|
| Verification is a field, not a state | `PhoneVerified` as state #2 | `phone_verified_at` timestamp set at `Submitted` | R2 (inverted/duplicated state) |
| Final state renamed | `Closed` | `Enrolled` | C1/R3 — "Closed" read as "rejected/closed file" |
| Approval states split | `Accepted` overloaded | `Recommended` (Lead, Maker) → `Approved` (Trustee, Checker) | C2/R1 — the applicant must never see "Approved" before enrolment |
| Interview made explicit | Interview collapsed into `FieldVisited`/`Interviewed` | `InterviewScheduled` + `Interviewed` | R4 |
| Exit paths added | withdrawal/offer lapse undefined | `Withdrawn` (not a rejection) and `OfferExpired` | R6 |
| Duplicate-person control | phone-only uniqueness | verified phone **plus** Aadhaar blind index (`aadhaar_hmac`) in `THULIR-16` | R5 |

Also fixed: applicant-facing tracker labels (`In Progress` / `Under Final Approval` / `Approved` only after `Enrolled`), the rejection authority matrix (per stage, Checker required from `InterviewScheduled` onward), offer acceptance before enrolment, and legacy-import mapping (`Closed` → `Enrolled`).

### 13.2 Hierarchy, area and dependencies

- **New L1 `REQ-CMPL-01` (3.14 Compliance & Audit)** now parents `REQ-PLAT-04` (encryption/storage/retention) and `REQ-AUTHZ-05` (immutable audit), so compliance is no longer a hidden dependency of business requirements (C9/C15).
- **Area is inherited.** Every child now sits in its parent's area; the 6 cross-area parents (`AUTH-06/10/13`, `NOTIF-04`, `PLAT-04`, `AUTHZ-05/08`) were resolved by re-homing them under `5. Shared Platform Services` or `3.14`, not by moving parents.
- **Level is parent + 1.** `PLAT-03` and `AUTHZ-08` fixed; `AUTH-10` is now a proper L3 child.
- **Dependency graph rebuilt:** 103 → 85 edges, **0 dangling, 0 forward** references, 0 foundation→business inversions. `THULIR-18`, `INT-01` and `SEC-01` references retargeted to real IDs; the absent `NOTIF-03` ID is documented rather than silently skipped.
- **Read order made explicit** as `SPEC_ORDER` in `SpecStudio.jsx`, used for display, export and the spec-kit. Dependencies always point backwards in that order.
- **Contradictions closed:** CORS has one owner (`PLAT-03`; `AUTH-04` consumes it), token lifetimes are single values in `APP_SETTINGS` (`AUTH-03`), `AUTHZ-06` no longer writes roles to MariaDB (Keycloak is the single role store) and bumps `token_valid_after`, `AUTHZ-03` gained the third-party `verified_by` column for `THULIR-04` payouts, `AUTHZ-04` gained pending-work handover, `AUTH-13` gained staff-role precedence, `AUDITOR` access made consistent across `RPT-02/03`, `MEM-01` area list corrected, and `PLAT-06/07` no longer depend on Thulir content.
- **Governance:** all 57 requirements set to `In Review`; `AUTH-10` and `RPT-01` raised to `P0 Must` (they gate every member-facing flow).

### 13.3 Tooling

- `analyzeSpecQuality` now also reports: hierarchy level mismatch (error), area vs parent (warning), parent duplicated in `dependsOn` (warning), unknown `REQ-*` IDs in prose (error), single-AC thinness, missing owner, missing planning tags, and `Approved` with no approver. The old phase-vs-parent warning was removed with the `phase` field.
- `generateFullSddMarkdown` emits a **Requirement Index** table (reading order, level, parent) before the per-area sections, and the area heading that was missing from that block is restored.
- Spec-kit module `001-foundation-auth` now also claims `REQ-CMPL-*`.
- **Coverage & Gaps panel** (Matrix view) now shows: areas with zero requirements against the 15-area taxonomy, programme coverage, Mermaid/canvas diagrams no requirement references, open decisions not linked to any requirement, and a "why the score is not 100" list with the point gain for each fix. The average score alone could not show any of this.
- **Second acceptance criteria added to 23 specs** (derived from each spec's own rules, not invented): `PLAT-01/02/03`, `AUTH-01/04/06/07/08/09/10/11/12/13`, `NOTIF-01/04`, `AUTHZ-01/02/05/06/07/08`, `MEM-02`, `RPT-01`. No ID, story, or rule changed.
- **Owner & Approver pickers added:** both are hard-coded to `Rakesh` and `Surya` (`PEOPLE_OPTIONS`), with a bulk **Assign Owner** action in the Matrix bar. The human work is documented end-to-end in `REQUIREMENTS_SIGNOFF_PLAYBOOK.md`.
- **Additive seed refresh:** `mergeSeedSpecs()` keeps user-added specs and preserves user-owned governance/edit fields (`owner`, `approver`, `version`, `verification*`, `linkedDecisions`, `supportingDocs`, `conflictsWith`, `allocatedComponents`, `tags`) while refreshing frozen content. `status` is deliberately **not** preserved so a stale `Approved` cannot survive a content refresh. Seed version `v58 → v59 → v60` (all 57 requirements seeded with owner `Surya`); Mermaid seed `v50 → v51`.
- **`phase` replaced by `tags`:** the single-value phase field is gone. A requirement now carries one or more tags from a controlled list (`Phase 1`, `Phase 2+`, `MVP`, `Release 1`, `Release 2`, `Compliance`, `NFR`) plus optional per-spec custom tags, so a requirement can be Phase 1 *and* Release 1 *and* Compliance at once. Single-spec toggle UI and a bulk **Add Tag** action were added; the Coverage panel reports tag counts and untagged specs. Legacy data is normalised on load (`phase` → `tags`), legacy `- **Phase:**` markdown imports as one tag, and export writes `- **Tags:** …` plus a Tags column in the Requirement Index. The export/import round-trip was tested with multi-tag and legacy input.

### 13.4 Diagrams

- Renamed **"Thulir Application Process (10-Stage Status Flow)" → "(Recruitment State Flow)"** everywhere, and redrew it with the 13 states, rejection-authority labels, withdrawal/expiry exits, and the tracker-visibility note.
- Updated the Thulir L1 overview, Thulir roles, notification sequence, fee/payout sequence, ER status columns, and member lifecycle arrows (`Closed` → `Enrolled`, `Accepted` → `Recommended`/`Approved`).

### 13.5 Verification

- Seed graph: 57 specs, 0 dangling deps, 0 forward deps, 0 dangling narrative references, 0 area/level mismatches, 0 quality-gate **errors** (warnings only).
- Quality score after the AC additions and owner assignment: 37 specs at 94 → **100**, 20 at 88 → **94**, average **89 → 92 → 98**. The remaining 6-point deductions are advisory structure warnings only (18 parent-in-`dependsOn`, 2 `Constraint` L1s without children); nothing is below 94.
- `npm run build` passes. `npm run lint` reports no new findings; the remaining errors in `SpecStudio.jsx` / `MermaidStudio.jsx` (`react-refresh/only-export-components`, `set-state-in-effect`, `immutable`) are pre-existing.

### 13.6 Still open (deliberately not changed)

- **9 empty business areas** (3.4–3.12) and **4 programmes** (Gurukulam, Spiritual, Amutha Bhojanam, Kosalai) have no requirements. Fixing this is authoring work, not restructuring, and would add IDs.
- **No approvers, no `verificationRef`, no `linkedDecisions`** yet — owners are now assigned (all 57 = `Surya`), and the remaining gaps are honestly reported as quality warnings instead of claiming `Approved`.
- **`PLAT-04`, `AUTHZ-08`, `AUTHZ-09` are still broad** ("split" was listed as optional in the review; content was tightened instead).
- **The Pillars/Flows model (`trustHierarchy.js`)** still runs the Project Explorer in parallel with the `REQ-*` store.
- 18 parent-in-`dependsOn` warnings remain because the sequence dependencies are also genuinely meaningful; they are advisory only.
- **The score meaning is unchanged** (strict: owned + approved + verified). Re-weighting it into content-only or dual scores was offered but not applied, so a spec cannot read 100% until it has an owner.
