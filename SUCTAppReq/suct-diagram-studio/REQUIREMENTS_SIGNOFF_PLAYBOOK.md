# SUCT Requirements — Owner, Approval & Sign-off Playbook

**Audience:** Rakesh and Surya.
**Purpose:** turn a set of well-written requirements into a signed-off, owned, traceable specification — and make the quality score mean something.
**Status of the data:** 57 requirements, all `In Review`, all at 88–94%, zero blocking errors.

---

## 1. What the quality score actually measures

The score is per requirement and shown in three places: the spec header (`Quality 94%`), the **Quality** column in the Matrix table, and the **Avg Quality Score** KPI card.

Formula (in `src/utils/specQuality.js`):

```
score = 100 − (errors × 18) − (warnings × 6)      // never below 0
```

### Errors — these block approval (`canApprove: false`)

| Error | Meaning |
|---|---|
| Missing title / story / rules | The requirement is not written yet |
| Fewer than 1 acceptance criterion | No testable proof |
| Incomplete Given/When/Then | An AC is half-written |
| Broken parent reference | Parent ID does not exist |
| Broken dependency reference | `dependsOn` points to a non-existent ID |
| Circular dependency | A → B → A |
| Hierarchy level not parent + 1 | e.g. L2 child of L1 is fine, L3 child of L1 is not |
| Unknown `REQ-*` ID in the prose | The text cites a requirement that does not exist |

### Warnings — these only lower the score

| Warning | Cost | Current count |
|---|---|---|
| No requirement owner | 6 pts | **0** (all owned by Surya) |
| Only one acceptance criterion | 6 pts | **0** (fixed) |
| No planning tags (phase / release / stream) | 6 pts | **0** (all tagged `Phase 1`) |
| Parent also listed in `Depends On` | 6 pts | 18 |
| L1 requirement has no L2 children | 6 pts | 2 (`PLAT-05`, `PLAT-06`) |
| Missing technical notes | 6 pts | 0 |
| Missing approver while status is `Approved` | 6 pts | 0 |
| Linked diagram / Mermaid not found | 6 pts | 0 |

### Current reality

| Score | Specs | Reason |
|---|---|---|
| 100% | 37 | nothing left to flag |
| 94% | 20 | one advisory (parent-in-deps or childless L1) |
| **Average** | **98%** | |

**The score is not a grade of your thinking.** It is a release-readiness signal: "can this requirement be handed to a developer and verified without asking a human?" All 57 now have an owner (Surya); what remains is advisory structural noise and the human sign-off.

---

## 2. Two roles: Owner vs Approver

| Role | Question they answer | Editable in |
|---|---|---|
| **Owner / Author** | "Who is accountable for this requirement being correct and current?" | Spec editor → Owner dropdown, or Matrix bulk bar |
| **Approver / Sign-off** | "Who accepted it as the agreed scope?" | Spec editor → Approver dropdown |

Rules of thumb:

- One owner per requirement. An owner may own many.
- The approver must not be the only author of the same requirement; four-eyes is the point.
- `Approved` without an approver is a warning, and it is exactly the failure the review found in the previous state (all 57 "Approved", 0 owners, 0 approvers).

**The people list is hard-coded to `Rakesh` and `Surya`.** Both dropdowns and the bulk bar offer only these names, so a typo cannot create "Rakesh " or "rake sh" as a second owner.

To add a person: edit `PEOPLE_OPTIONS` in `src/components/SpecStudio.jsx` (just above `MANAGEMENT_AREAS` usage, near line 113):

```js
const PEOPLE_OPTIONS = ['Rakesh', 'Surya'];
```

---

## 3. Where to work

Open **Specs & .md**, then use the view buttons at the top right:

| View | Use it for |
|---|---|
| **Matrix** | Bulk work: select many specs, apply status or owner; see coverage and score reasons |
| **edit** (default) | Single-spec work: read the story/rules/ACs, set owner/approver/verification |
| **.md Preview** | Read the generated document exactly as an engineer/AI will receive it |
| **Assumptions** | Review assumptions across all levels in one list |

Useful controls:

- **Select all** checkbox in the Matrix header selects every filtered row.
- The left sidebar filter (level pills, search) changes `filteredSpecs`, and bulk actions only apply to selected rows.
- **Undo / Redo** buttons next to the view switcher revert structural and bulk changes.
- **Coverage & Gaps** panel sits under the KPI cards in Matrix view.

### Tags replace the old Phase field

A requirement no longer has a single `Phase` dropdown. It has **tags**, so one requirement can be planned in several dimensions at once: a phase, a release, and a stream.

The controlled list (`TAG_OPTIONS` in `src/components/SpecStudio.jsx`) is:

`Phase 1`, `Phase 2+`, `MVP`, `Release 1`, `Release 2`, `Compliance`, `NFR`

Examples:

| Requirement | Tags |
|---|---|
| Core authentication | `Phase 1`, `Release 1` |
| Statutory 80G receipting | `Phase 2+`, `Compliance` |
| A latency SLA | `Phase 1`, `NFR` |

**Where to edit**

- Single spec: open it → **Tags (phase / release / stream)** → click a tag to toggle it. Type in **+ custom tag** and press Enter to add a one-off tag.
- Many specs: **Matrix** → select rows → pick a tag in the bulk bar → **Add Tag**. This adds the tag without removing existing ones.

**Why tags instead of phase**

- The same requirement is often in Phase 1 *and* Release 1 *and* Compliance; a single field cannot say that.
- The controlled list prevents `Phase 1` / `phase-1` / `P1` spelling drift.
- `phase` was never used by the quality gate for approval; tags are. A spec with no tags now gets an advisory warning.
- Old data is migrated: a legacy `phase` becomes a tag on load, and an imported `- **Phase:**` line is read as one tag. Exports now write `- **Tags:** Phase 1, Release 1`.

---

## 4. The work, in order

Do these in order. Each step is independently valuable; the score moves as you go.

### Step 1 — Assign owners (already done: all 57 = Surya)

> **Already applied.** Every requirement is now owned by `Surya`. Skip this step unless you want to split ownership between Rakesh and Surya; if so, filter the family (e.g. `THULIR`), select all, and bulk-assign `Rakesh`.

**Where:** Matrix view → select specs → owner dropdown in the bulk bar → **Assign Owner**.

1. Open **Matrix**.
2. Tick **select all** (or filter first, e.g. by level or area).
3. Choose **Rakesh** or **Surya** in the dropdown next to **Apply Status**.
4. Click **Assign Owner**.
5. Repeat for the other person's set of specs (see Section 5 for a suggested split).

**Effect:** every spec gains 6 points. This has been applied: average is now **98%** (37 specs at 100%, 20 at 94%).

For a single spec: open it → **Owner / Author** dropdown → pick a name.

> Do not assign a name you would not defend in a review. Ownership is accountability, not a checkbox. If something is genuinely unowned, leave it unassigned and schedule the decision; the warning is honest.

### Step 2 — Read and confirm each requirement

For every spec, in the editor:

1. Read **Specification / User Story** and **Business Rules**.
2. Check the **Acceptance Criteria**: there are now at least 2 per spec. Confirm they are testable and match the rules.
3. Check **Technical Notes** — they should name the table/column/enum an engineer needs.
4. Check **Depends On** and **Parent Requirement** — the parent link already implies build order.

If something is wrong, edit it. This is the only step that cannot be delegated to a tool. Budget roughly 2–4 minutes per requirement; 57 specs is roughly 3–4 hours total, and can be split.

### Step 3 — Assign approvers

Same editor, **Approver / Sign-off** dropdown. For a requirement the owner wrote, the approver should be the other person. Record it before moving the status.

### Step 4 — Approve in dependency order

Approval is a status change: `In Review → Approved`.

**Order matters.** Approve parents before children, because a child inherits the parent's area and depends on it:

1. Foundation: `PLAT-01`, `PLAT-02`, `PLAT-03`, `PLAT-05`, `PLAT-06`, `PLAT-07`
2. Identity: `AUTH-01 → AUTH-02 → AUTH-05 → AUTH-04 → AUTH-11 → AUTH-09 → AUTH-12 → AUTH-03 → AUTH-07 → AUTH-06 → AUTH-08 → AUTH-10 → AUTH-13`
3. Notifications: `NOTIF-01 → NOTIF-02 → NOTIF-04 → AUTHZ-08`
4. Authorization: `AUTHZ-01 → AUTHZ-02 → AUTHZ-09 → AUTHZ-03 → AUTHZ-07 → AUTHZ-06 → AUTHZ-04`
5. Compliance: `CMPL-01 → PLAT-04 → AUTHZ-05`
6. People: `MEM-01 → MEM-02 → MEM-03`
7. Recruitment: `THULIR-01 → THULIR-17 → THULIR-02 → THULIR-16 → THULIR-05 → THULIR-06 → THULIR-07 → THULIR-08 → THULIR-09 → THULIR-12 → THULIR-13 → THULIR-11 → THULIR-03 → THULIR-14 → THULIR-04 → THULIR-10 → THULIR-15`
8. Reporting: `RPT-01 → RPT-03 → RPT-02 → RPT-04`

This is the same order the app uses for display and export (`SPEC_ORDER`), and it is the order of the generated **Requirement Index**.

Two ways to do it:

- **One by one:** editor → status `Approved` (safest; forces you to look at each).
- **In bulk per bundle:** Matrix → filter by prefix → select → status `Approved` → **Apply Status**. The quality gate refuses any spec with errors and reports skipped IDs.

> Never set `Approved` before assigning an approver. The gate will warn, and the claim is hollow.

### Step 5 — Record verification references

In the editor, **Verification Ref (Test ID / PR)** — e.g. `tests/test_auth.py#L45`, `PR #12`, or an AC number once tests exist. This is how "Approved" becomes auditable later. Not scored today, but it is in the definition of done.

### Step 6 — Link diagrams and decisions

Open **Matrix** → **Coverage & Gaps** → **Traceability**.

Currently unlinked:

- 6 Mermaid diagrams:
  - `SUCT Maker-Checker Business Approvals (BA View)`
  - `System Black Box (Flowchart)`
  - `Thulir Application (Sequence)`
  - `Donation & 80G Receipt (Sequence)`
  - `Member Data Model (ER Diagram)`
  - `Application Approval (State)`
- 3 canvas diagrams:
  - `SUCT Full Trust Management`
  - `Member Data Model (DB Entities)`
  - `SUCT 14-Area Quadrant Map (v2.1)`

For each, choose one:

1. **Link** it: add its name to a requirement's `linkedMermaid` / `linkedDiagram`.
2. **Retire** it if it is obsolete (delete from the diagram store).
3. **Keep as an index** diagram and note that in the requirement that owns the map.

`Donation & 80G Receipt` and `Application Approval (State)` matter most: the first describes behaviour that has no requirement (area 3.7 is empty), the second used to encode a different state machine than the Thulir spec. It has since been aligned; confirm it still matches.

For decisions: set `linkedDecisions` on the requirement each decision governs. Any open decision not linked appears in the same card.

### Step 7 — Decide the empty areas and programmes

The Coverage panel lists **9 areas with zero requirements**:

| Area | Decision to make |
|---|---|
| 3.4 Activity & Event Mgmt | fill now / defer |
| 3.5 Facility & Resource Mgmt | fill now / defer |
| 3.6 Front Desk & Operations | fill now / defer |
| 3.7 Financial Management | fill now / defer (blocks 80G requirement) |
| 3.8 Inventory & Procurement | fill now / defer |
| 3.9 Certificate & Credential | fill now / defer |
| 3.10 Content & Digital Archive | fill now / defer |
| 3.11 Commerce & Sales (Phase 2+) | already planned for Phase 2 — tag it `Phase 2+` and set `P2 Nice` |
| 3.12 Communication Management | fill now / defer |

And **4 programmes with zero requirements**: Gurukulam, Spiritual, Amutha Bhojanam, Kosalai.

"How to defer" is a real answer: create one L1 per area/programme with the tag `Phase 2+`, `priority: P2 Nice`, a one-paragraph story, and a "deferred" assumption. That makes the gap explicit and the score honest, instead of leaving an invisible hole (finding M10 in the review).

**Do not add new requirement IDs casually.** IDs are referenced 100+ times. If you add, use the next free number in the family (`REQ-FIN-01`, `REQ-GURUKULAM-01`, …) and add it to `SPEC_ORDER`.

---

## 5. Suggested split of work

This is a proposal; swap freely. The point is that every requirement has exactly one owner.

| Owner | Requirement families | Count | Why |
|---|---|---|---|
| **Surya** | `PLAT` (7), `AUTH` (13), `NOTIF` (3), `AUTHZ` (9), `CMPL` (1), `MEM` (3) | **36** | Platform, identity, authorization, compliance, member model — the technical foundation everything else inherits |
| **Rakesh** | `THULIR` (17), `RPT` (4) | **21** | Programme operations, recruitment lifecycle, reporting and analytics |

If the actual expertise is the other way round, just use the bulk bar: filter `AUTH`, select all, assign the correct name. It takes under a minute to change.

**Approvers:** the person who did not author the spec. For shared/foundation specs, cross-approve (Surya authors → Rakesh approves, and vice versa). For programme policy (`THULIR-02` state machine, rejection authority), the approver should be whoever owns the operational policy.

---

## 6. Score roadmap

| After | Average | Minimum | What is left |
|---|---|---|---|
| Today | **98%** | 94% | 18 parent-in-deps, 2 childless L1 (advisory) |
| Mechanical cleanup: remove parent from `dependsOn`, exempt `Constraint` L1s | **100%** | 100% | nothing numeric; real work remains |

Reaching 100% does **not** mean the specification is finished. It means the gate has nothing left to complain about. The remaining work — verification refs, diagram links, decisions, empty areas — is tracked in Section 4 and in the Coverage panel.

If you prefer a different meaning for the score (content-only, or dual "Content vs Governance" scores), that is a code change in `specQuality.js` and the KPI cards. Say so before you start assigning, because it changes what the number means.

---

## 7. Definition of Done

Tick all of these before calling the requirements baseline signed off:

**Per requirement**
- [ ] Owner assigned (Rakesh or Surya)
- [ ] Approver assigned and different from the author
- [ ] Story, rules, and at least 2 testable ACs read and confirmed
- [ ] Technical notes name the concrete table/column/enum
- [ ] Parent and dependencies correct
- [ ] Status is `Approved` (or explicitly `Draft` / deferred)
- [ ] Verification ref recorded (or a dated action to add it)

**Project-wide**
- [ ] Average quality score 100% (or a documented reason why not)
- [ ] 0 errors, 0 specs below 94%
- [ ] Every area has at least one requirement or an explicit `Phase 2+` deferral
- [ ] All 4 non-Thulir programmes have an L1 or an explicit deferral
- [ ] 0 orphan Mermaid diagrams, 0 orphan canvas diagrams
- [ ] Every open decision linked to a requirement
- [ ] `npm run build` passes and the seed verifier reports 0 problems

---

## 8. Rules of the road

1. **Never renumber an existing ID.** Add the next free number in the family instead.
2. **Never bulk-approve unread requirements.** The gate cannot detect "I did not read it".
3. **Do not invent owners to raise the score.** The score is a signal; faking it removes the signal.
4. **Keep area and level inherited.** A child's `area` must equal its parent's, and its level must be parent + 1. The gate now flags violations.
5. **The parent is already a dependency.** Do not repeat it in `Depends On`.
6. **Notifications are event-driven.** Do not reintroduce `NotificationService` as a hard dependency of authentication requirements.
7. **New seed content is merged, not replaced.** Your own specs and fields survive a seed bump; `status` resets on refresh, so re-approve after a content refresh.

---

## 9. FAQ

**Why did the score drop from 100?**
It never was 100. The old quality gate only checked title/story/rules/AC/parent-exists/dependency-exists/cycle/technical-notes. It could not see ownership, AC thinness, hierarchy, or dangling references — so every spec passed. The gate now checks them, and reports pre-existing gaps.

**Why does every spec lose 6 points?**
It does not any more. Owners are assigned, so that 6-point deduction is gone. The 20 specs at 94% each carry exactly one advisory: the parent is repeated in `Depends On` (18 specs) or an L1 constraint has no L2 children (`PLAT-05`, `PLAT-06`). Both are structural noise, not approval blockers.

**Why is 94% not "bad"?**
94% = one warning, zero errors. The requirement is complete and approvable. It just has one structural nicety to clean up.

**Does a low score block me?**
Only **errors** block approval. Warnings are advisory.

**Where is the score calculated?**
`src/utils/specQuality.js` → `analyzeSpecQuality()`. The KPI average is computed in `SpecStudio.jsx` (`healthStats`).

**Where do the owner names come from?**
`PEOPLE_OPTIONS` in `src/components/SpecStudio.jsx`. Add a name there and it appears in both dropdowns and the bulk bar.

**Are my previous local edits safe?**
Yes. Seed refreshes now merge by ID: frozen content updates, your added specs and fields (`owner`, `approver`, `verification*`, `linkedDecisions`, …) are preserved. `status` resets to the seed value on a content refresh, by design.

**Can I undo a mistake?**
Yes — **Undo** next to the view switcher covers structural and bulk changes. For anything else, use **Export → AI Workspace (.json)** before large edits.

**What does "defer" mean concretely?**
Create one L1 for the area, tag it `Phase 2+`, set `P2 Nice`, write a short story and one assumption saying it is deferred, and add the ID to `SPEC_ORDER`. The gap becomes visible and intentional.

---

## 10. What has already been done (do not redo)

- Recruitment state machine rewritten: 13 states, `Enrolled` replaces `Closed`, `PhoneVerified` became a column, `Recommended`/`Approved` split, `Withdrawn`/`OfferExpired` added, per-stage rejection authority matrix.
- Hierarchy fixed: new L1 `REQ-CMPL-01`, area inherited from parent, level = parent + 1.
- Dependencies rebuilt: 85 edges, 0 dangling, 0 forward references.
- Contradictions closed (CORS single owner, token lifetimes, Keycloak as single role store, verifier column, AUDITOR consistency, etc.).
- All 57 statuses set to `In Review`; `AUTH-10` and `RPT-01` raised to P0.
- Quality gate extended with hierarchy/area/tag/dangling-reference/owner/AC checks.
- Full-SDD export now starts with a **Requirement Index** in reading order.
- 23 second acceptance criteria added from each spec's own rules.
- Coverage & Gaps panel added to Matrix view.
- Owner/Approver dropdowns hard-coded to Rakesh and Surya, plus bulk owner assignment.
- The separate `phase` field is gone. Every requirement now carries `tags`, all 57 are tagged `Phase 1`, and both single-spec and bulk tag editing are available.
- Additive seed refresh; seed `v60`, Mermaid seed `v51`.

---

## 11. File map

| Concern | File |
|---|---|
| Requirement seed, `SPEC_ORDER`, seed merge, KPI/coverage UI | `src/components/SpecStudio.jsx` |
| Quality rules and score formula | `src/utils/specQuality.js` |
| Markdown export (index table, per-area sections) | `src/utils/specMarkdown.js` |
| Mermaid diagram seeds (incl. Thulir state flow) | `src/examples/mermaidExamples.js` |
| Canvas diagram seeds | `src/examples/seedSuctCanvas.js` |
| Review findings and fix log | `REQUIREMENTS_DEEP_REVIEW.md` |
| This playbook | `REQUIREMENTS_SIGNOFF_PLAYBOOK.md` |

---

## 12. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Score looks wrong after a refresh | Statuses reset on seed refresh; re-approve. Owners/approvers are preserved |
| Owner dropdown does not show a new person | Add the name to `PEOPLE_OPTIONS` and rebuild |
| "Apply Status" did nothing | The selected specs have errors; the gate skipped them and shows a notice |
| A spec cannot be approved | Open its Flags column; fix the error first (broken dep, level jump, unknown ID) |
| Coverage says a diagram is orphaned | No requirement's `linkedMermaid`/`linkedDiagram` matches the name exactly |
| Bulk assign hit the wrong specs | Press **Undo** immediately; bulk changes are undoable |
| The app shows older requirements | `SPEC_SEED_VERSION` mismatch; hard-reload once after a deploy |

