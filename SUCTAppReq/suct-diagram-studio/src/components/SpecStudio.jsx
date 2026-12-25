import { useEffect, useMemo, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { CanvasReadOnlyPreview } from './CanvasEditor';
import MarkdownPreview from './MarkdownPreview';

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
import {
  Plus,
  Trash2,
  Download,
  Upload,
  Copy,
  Check,
  FileText,
  Sparkles,
  Search,
  Eye,
  Edit3,
  Link2,
  GitBranch,
  ArrowUpRight,
  X,
  CornerDownRight,
  ChevronRight,
  ChevronDown,
  Wand2,
  PanelRight,
  CopyPlus,
  ListTree,
  MoreHorizontal,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Undo2,
  Redo2,
  Table2,
  Paperclip,
  Code2,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from 'lucide-react';
import {
  buildAiBreakdownPrompt,
  buildAiContextSlice,
  buildAllSpecKitFiles,
  createZipFromFiles,
  generateAiWorkspaceJson,
  generateFullSddMarkdown,
  generateSingleSpecMarkdown,
  parseSpecsFromMarkdown,
} from '../utils/specMarkdown';
import {
  analyzeSpecQuality,
  computeImportDiff,
} from '../utils/specQuality';

export const SPEC_STORAGE_KEY = 'suct-specs-sdd-v1';

const PANE_WIDTHS_KEY = 'suct-sdd-pane-widths-v1';
const FILTERS_STORAGE_KEY = 'suct-sdd-filters-v1';
const CANVAS_STORAGE_KEY = 'suct-diagram-manager-v2';
const MERMAID_STORAGE_KEY = 'suct-mermaid-studio-v2';

const MANAGEMENT_AREAS = [
  '3.1 Trust Management',
  '3.2 People & Relationship Mgmt',
  '3.3 Programme & Offering Mgmt',
  '3.4 Activity & Event Mgmt',
  '3.5 Facility & Resource Mgmt',
  '3.6 Front Desk & Operations',
  '3.7 Financial Management',
  '3.8 Inventory & Procurement',
  '3.9 Certificate & Credential',
  '3.10 Content & Digital Archive',
  '3.11 Commerce & Sales (Phase 2+)',
  '3.12 Communication Management',
  '3.13 Reporting & Analytics',
  '3.14 Compliance & Audit',
  '5. Shared Platform Services',
];

const STATUS_OPTIONS = ['Draft', 'In Review', 'Approved', 'Implemented', 'Verified'];
// Planning tags replace the old single `phase` field. Controlled list so the same
// concept cannot be spelled three ways; a custom tag can still be added per spec.
const TAG_OPTIONS = ['Phase 1', 'Phase 2+', 'MVP', 'Release 1', 'Release 2', 'Compliance', 'NFR'];
const PRIORITY_OPTIONS = ['P0 Must', 'P1 Should', 'P2 Nice'];
const REQ_TYPE_OPTIONS = ['Functional', 'Non-Functional', 'Constraint'];
const LEVEL_OPTIONS = ['L1', 'L2', 'L3'];
const PROGRAMME_OPTIONS = ['Thulir', 'Gurukulam', 'Spiritual', 'Amutha Bhojanam', 'Kosalai'];

// Hard-coded people who can be assigned as a requirement owner/approver.
// Add a name here and it appears in the Owner picker and the Matrix bulk bar.
const PEOPLE_OPTIONS = ['Rakesh', 'Surya'];

function getSpecProgramme(spec) {
  if (!spec) return '';
  if (spec.programme) return spec.programme;
  const id = String(spec.id || '');
  const text = `${spec.title || ''} ${spec.story || ''}`;
  if (id.startsWith('REQ-THULIR-') || /\bthulir\b/i.test(text)) return 'Thulir';
  if (id.startsWith('REQ-GURUKULAM-') || /\bgurukulam\b/i.test(text)) return 'Gurukulam';
  if (id.startsWith('REQ-SPIRITUAL-') || /\bspiritual\b/i.test(text)) return 'Spiritual';
  if (id.startsWith('REQ-AMUTHA-') || /\bamutha\s*bhojanam\b/i.test(text)) return 'Amutha Bhojanam';
  if (id.startsWith('REQ-KOSALAI-') || /\bkosalai\b/i.test(text)) return 'Kosalai';
  return '';
}
const SYSTEM_COMPONENTS = [
  'Web SPA',
  'FastAPI API',
  'Worker',
  'Keycloak IAM',
  'MariaDB',
  'External Adapter',
];
const DOC_TYPES = ['ADR', 'API Contract', 'Wireframe', 'Regulation', 'Test Report', 'Sign-off'];

const FROZEN_IAM_SPECS = [
  {
    id: 'REQ-PLAT-01',
    title: 'Core Technology Stack & Docker Topology',
    area: '5. Shared Platform Services',
    reqType: 'Constraint',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: '',
    dependsOn: [],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'SUCT Core Technology Stack & Architecture (Flowchart)',
    story:
      'Standardize the SUCT (Sathya Unar Charitable Trust) Digital Trust Management System on a single integrated React SPA, Python FastAPI backend, MariaDB relational database, and self-hosted Keycloak IAM running in Docker.',
    rules:
      '- Frontend: React (Vite) responsive SPA for Windows desktop, tablet, and mobile.\n- Backend: Python FastAPI with Pydantic schemas, SQLAlchemy/SQLModel, and Alembic migrations.\n- Background Worker: Python worker container for async notifications/jobs (`REQ-NOTIF-01`).\n- Database: Existing MariaDB container hosting `suct` app DB and separate `keycloak` (`utf8mb4`) DB.\n- IAM: Self-hosted Keycloak (Quarkus) container (~768 MB–1 GB RAM budget).',
    assumptions:
      '- Single-tenant deployment for Sathya Unar Charitable Trust (SUCT) on Docker Compose; `utf8mb4` supports Tamil/Unicode names; English is the primary UI language.',
    acceptanceCriteria: [
      {
        given:
          'All platform services are configured in Docker Compose',
        when:
          'Healthchecks run for MariaDB, Keycloak, FastAPI, Python Worker, and React/Nginx',
        then:
          'All services start cleanly and communicate over the internal Docker network'
      },
      {
        given:
          'A fresh Docker Compose deployment runs Alembic migrations against the `suct` database while Keycloak initialises its own `keycloak` database',
        when:
          'Migrations are re-run a second time',
        then:
          'The two databases stay separate and both use `utf8mb4`, and the second migration run is idempotent with no schema drift'
      }
    ],
    techNotes:
      'Stack locked: React + Python FastAPI + Python Worker + MariaDB + Keycloak (Docker).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-PLAT-02',
    title: 'Lean, Maintainable Architecture & Single Source of Truth',
    area: '5. Shared Platform Services',
    reqType: 'Constraint',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: null,
    dependsOn: [],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'SUCT Core Technology Stack & Architecture (Flowchart)',
    story:
      'Keep the SUCT platform lean, clean, and maintainable by a small Trust team—preferring built-in platform features and a single source of truth over custom plugins, redundant sync jobs, and premature enterprise complexity.',
    rules:
      '- Single Source of Truth: Keycloak owns authentication, sessions, MFA, and all RBAC realm roles (`HEAD_TRUSTEE`, `TRUSTEE`, `SYSTEM_ADMIN`, `FINANCE_ADMIN`, `FINANCE_ASSISTANT`, `MAGARAGAM_MANAGER`, `CONTENT_COMMS`, `AUDITOR`, `MEMBER`, plus 3-tier programme roles `<PROG>_LEAD` / `<PROG>_COORDINATOR` / `<PROG>_STUDENT|_PARTICIPANT` for `THULIR`, `GURUKULAM`, `SPIRITUAL`, `AMUTHA_BHOJANAM`, `KOSALAI`, plus `THULIR_FIELD_VISITOR` under Thulir). MariaDB stores only SUCT business records (`members` + `is_active`/`token_valid_after`), coordinator record assignments, Maker-Checker (`approval_requests`), and `audit_logs`—no duplicate `member_roles` table.\n- Built-In Over Custom: Use Keycloak built-in SMTP, TOTP, recovery codes, and brute-force protection rather than custom Java Email SPIs.\n- No Premature Infrastructure: No Redis in Phase 1; the Python worker shares `app` DB models directly over the Docker network without OAuth2 `client_credentials`.\n- Keep High-ROI Security: Retain OIDC+PKCE, `InMemoryWebStorage` + `auth.suct.in`, `PyJWT[crypto]` + `aud=suct-api`, `0s` `token_valid_after`, `Maker != Checker`, immutable `audit_logs`, and production `AUTH_MOCK_MODE` guard.',
    assumptions:
      '- SUCT is a single-tenant Trust operated by a small technical team; fewer moving parts directly improves reliability and upgrade safety.',
    acceptanceCriteria: [
      {
        given:
          'Any new L2/L3 requirement or integration is proposed',
        when:
          'It is reviewed against platform constraints',
        then:
          'It avoids duplicate state syncs, custom Keycloak Java SPIs (beyond Phone OTP), and extra infrastructure unless strictly required'
      },
      {
        given:
          'A change proposal introduces a new infrastructure component, a second role store, or a custom Keycloak Java SPI',
        when:
          'It is reviewed against the lean-architecture rules',
        then:
          'It is rejected unless it is the single documented Phone OTP SPI, because built-in Keycloak features and the existing MariaDB models already cover the need'
      }
    ],
    techNotes:
      'Architectural guardrail: Lean Phase 1 baseline; NotificationService remains the shared service for all SUCT business and security alerts.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-PLAT-03',
    title: 'Unified Domain Map, Portal Routing & CORS Boundaries',
    area: '5. Shared Platform Services',
    reqType: 'Constraint',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-PLAT-01',
    dependsOn: [],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'SUCT Domain & Portal Map',
    story:
      'Standardize SUCT public websites, donation pages, Member/Student portal, Staff Admin portal, and Keycloak SSO onto a clear domain map without duplicating applications per programme.',
    rules:
      '- Public Websites (no login required): `suct.in` (main Trust + `/thulir`, `/gurukulam`, `/spiritual`, `/amutha-bhojanam`, `/kosalai` pages) and `sathyaunarsabha.org`.\n- Donations: `donate.suct.in` and `donate.sathyaunarsabha.org` (public checkout + optional login).\n- Member & Student Portal (login required): `portal.suct.in` (role-driven tabs for `MEMBER` and `<PROG>_STUDENT`/`_PARTICIPANT`).\n- Admin & Staff Portal (staff login + MFA): `admin.suct.in` (`admin.sathyaunarsabha.org` 301-redirects to `admin.suct.in`).\n- Identity Server: `auth.suct.in` (Keycloak SSO on `*.suct.in`); any login link on `sathyaunarsabha.org` redirects to `portal.suct.in` so `SameSite=Lax` SSO works reliably.',
    assumptions:
      '- All 5 programmes share one React SPA and one FastAPI backend; marketing subdomains (if ever needed) are 301 Nginx redirects to `suct.in/<programme>`.',
    acceptanceCriteria: [
      {
        given:
          'A student or member logs in via `auth.suct.in`',
        when:
          'They navigate between `portal.suct.in`, `donate.suct.in`, and `suct.in`',
        then:
          'Keycloak SSO and FastAPI CORS allowlists work seamlessly across all `*.suct.in` origins'
      },
      {
        given:
          'A user opens `admin.sathyaunarsabha.org`, or clicks a login link on `sathyaunarsabha.org`',
        when:
          'The request is routed',
        then:
          '`admin.sathyaunarsabha.org` 301-redirects to `admin.suct.in` and the login link lands on `portal.suct.in`, so `SameSite=Lax` SSO works'
      }
    ],
    techNotes:
      'CORS & OIDC redirect allowlist: `suct.in`, `donate.suct.in`, `portal.suct.in`, `admin.suct.in`, `sathyaunarsabha.org`, `donate.sathyaunarsabha.org`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-PLAT-05',
    title: 'Environment Segregation, One-Click Local Docker Compose & GitHub CI/CD to AWS',
    area: '5. Shared Platform Services',
    reqType: 'Non-Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: null,
    dependsOn: ['REQ-PLAT-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'SUCT Core Technology Stack & Architecture (Flowchart)',
    story:
      'Maintain clean separation between Local, Development, and Production environments with one-click local Docker Compose startup (~1 min) and automated GitHub Actions workflows that build/test on push & pull requests and deploy to AWS.',
    rules:
      '- Environment Segregation: Strictly separate `local`, `development`, and `production` configurations via environment files/variables (`APP_ENV`, Keycloak realm URLs, MariaDB credentials, AWS S3 bucket, SMTP/SMS/WhatsApp keys), enforcing `REQ-AUTHZ-08` Prod Mock-Guard in production.\n- One-Click Local Docker Compose: Provide a reproducible `docker-compose.yml` so developers can spin up the full stack (React SPA, FastAPI, Python Worker, Keycloak, MariaDB) locally in a single command (`docker compose up -d`) within ~1 minute.\n- GitHub Actions CI/CD Workflows:\n  - On every `push` and `pull_request`: run automated lint, unit/integration tests, and production Docker/Vite build checks.\n  - On target branch merge/release: automatically deploy containers/artifacts to the AWS environment using GitHub OIDC / encrypted repository secrets (zero hardcoded cloud credentials).',
    assumptions:
      '- Existing Docker Compose and GitHub Actions setup in the reference system serves as the baseline pattern to carry over and adopt.',
    acceptanceCriteria: [
      {
        given:
          'A developer clones the repository locally',
        when:
          'They run `docker compose up -d` with local env config',
        then:
          'All SUCT services start cleanly and become reachable within ~1 minute without manual host setup'
      },
      {
        given:
          'A developer pushes a commit or opens a Pull Request on GitHub',
        when:
          'The GitHub Actions CI workflow runs',
        then:
          'Automated build and test checks execute before merge, and main/release deployments push cleanly to AWS'
      }
    ],
    techNotes:
      'Reference baseline to adopt: `docker-compose.yml` + `.github/workflows/*.yml` (Push/PR build & AWS deploy).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-PLAT-06',
    title: 'Automated Testing Strategy & End-to-End Regression Suite',
    area: '5. Shared Platform Services',
    reqType: 'Non-Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: null,
    dependsOn: ['REQ-PLAT-01', 'REQ-PLAT-05'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'SUCT Core Technology Stack & Architecture (Flowchart)',
    story:
      'Maintain a comprehensive automated testing pyramid—Unit, API Integration, Security/RBAC, and End-to-End (E2E) Regression tests—executed automatically on every GitHub push and pull request before AWS deployment.',
    rules:
      '- Unit & Schema Validation Tests: Pytest for FastAPI domain logic, Indian-standard regexes/bounds (`REQ-THULIR-06..09`), `AES-256-GCM` field encryption/decryption, fee forecasting math, and Vitest for React SPA components.\n- API Integration & Security/RBAC Tests: FastAPI + test MariaDB + Keycloak JWKS tests covering all 13 `ThulirApplicationStatus` & 7 `ThulirStudentStatus` transitions, Maker-Checker `403` self-approval/self-escalation guards, `0s` token revocation (`token_valid_after`), Step-Up `auth_time <= 300s`, Field Visit `410 Gone` lockout, and unauthorized S3 document `403` rejections.\n- End-to-End (E2E) Browser Regression Suite (Playwright): Automated E2E flows across `suct.in`, `portal.suct.in`, `admin.suct.in`, and `auth.suct.in` covering: Applicant Phone OTP -> 5-tab Thulir wizard + draft resume + upload -> Coordinator screening -> Field Visit 1-time link -> Interview -> Lead `Recommended` -> Trustee `Approved` -> `Enrolled` -> College/Semester fee forecast & payout -> Overdue `OnHold` & Termination Review -> `Completed` -> `Working` alumni mentorship analytics (`REQ-RPT-02..04`), plus `Withdrawn` and `OfferExpired` terminal paths.\n- CI/CD Quality Gate: GitHub Actions (`REQ-PLAT-05`) blocks merge/AWS deployment if any unit, integration, security, or E2E regression test fails.',
    assumptions:
      '- Running automated unit, RBAC security, and Playwright E2E regression tests in CI prevents regressions across AuthN, AuthZ, and Thulir releases.',
    acceptanceCriteria: [
      {
        given:
          'A pull request modifies FastAPI auth/RBAC, Thulir workflows, or React SPA forms',
        when:
          'The GitHub Actions CI pipeline executes',
        then:
          'Pytest unit/integration/security suites and Vitest checks run and must pass before merge'
      },
      {
        given:
          'A release candidate is prepared for AWS deployment',
        when:
          'The Playwright E2E regression suite runs against the disposable Docker Compose stack',
        then:
          'All critical AuthN, Maker-Checker, and Thulir end-to-end journeys pass with zero skipped security assertions'
      }
    ],
    techNotes:
      'Stack: `pytest` + `httpx` (FastAPI), `vitest` (React), `playwright` (E2E regression against Docker Compose).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-PLAT-07',
    title: 'Lean Runtime Configuration, Master Locations & Notification Templates',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-PLAT-02',
    dependsOn: ['REQ-PLAT-01', 'REQ-PLAT-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'System Configuration & Notification Templates Schema (ER Diagram)',
    story:
      'Provide a lean, 3-table runtime configuration layer (`MASTER_LOCATIONS`, `APP_SETTINGS`, `NOTIFICATION_TEMPLATES`) for canonical geographic dropdowns, Trust/Programme runtime policies, and bilingual India-compliant notification templates without over-engineering.',
    rules:
      '- Lean 3-Table Database Boundary:\n  1. `MASTER_LOCATIONS` (Self-referencing `Country -> State -> District -> City` hierarchy): Canonical geo reference for Indian States/Districts (`THULIR_APPLICATIONS`, `MEMBERS`) and global Alumni employment locations (`THULIR_ALUMNI_EMPLOYMENT`, `REQ-RPT-04`), preventing spelling drift (`"Tamil Nadu"` vs `"TN"`).\n  2. `APP_SETTINGS` (`scope`, `config_key`, `value_json`, `is_sensitive`, `updated_by`): Runtime policies editable in `admin.suct.in` without redeploys—covering Thulir `intake_cycle` & open/close dates, stage SLA reminder cadence (`REQ-THULIR-12`), fee overdue `OnHold` thresholds (`REQ-THULIR-04`), Alumni check-in cadence (`REQ-THULIR-10`), Notification quiet hours (`REQ-NOTIF-02`), bilingual Terms & Consent text (`EN+TA`), and configurable dropdown lists (`thulir_courses`, `fee_categories`, `rejection_reasons`, `alumni_skills`).\n  3. `NOTIFICATION_TEMPLATES` (`template_key`, `management_area`, `channel`, `language` `EN|TA`, `subject_template`, `body_template`, `dlt_template_id`, `whatsapp_template_name`, `is_transactional_mandatory`): Multi-channel templates supporting India TRAI DLT SMS IDs and Meta WhatsApp template names.\n- What Stays Out of DB (`REQ-PLAT-02`): IANA timezones use Python `zoneinfo` / browser `Intl` (storing `iana_timezone` string, default `Asia/Kolkata`); secrets, S3 buckets, and upload limits stay in `.env`; fixed workflow state enums (`ThulirApplicationStatus`, 7-state `ThulirStudentStatus`) stay in code.\n- Governance & Audit: Only `SYSTEM_ADMIN` (or scoped `HEAD_TRUSTEE` / `<PROG>_LEAD`) may update settings/templates; every change appends before/after values (with `is_sensitive` masked) to `audit_logs`.',
    assumptions:
      '- Keeping runtime configuration to 3 tables avoids EAV complexity while letting Trust admins adjust cycles, SLAs, locations, and DLT/WhatsApp templates without code deployments.',
    acceptanceCriteria: [
      {
        given:
          'THULIR_LEAD or SYSTEM_ADMIN updates `thulir.sla_rules` or a `NOTIFICATION_TEMPLATES` row in `admin.suct.in`',
        when:
          'The configuration is saved',
        then:
          'The new policy/template takes effect immediately for subsequent jobs and an immutable `CONFIG_UPDATED` / `TEMPLATE_UPDATED` entry is written to `audit_logs`'
      },
      {
        given:
          'An applicant selects State & District on `suct.in/thulir` or an alumnus selects Country/State/City in `portal.suct.in`',
        when:
          'The UI loads location dropdowns from `MASTER_LOCATIONS`',
        then:
          'Canonical location names are stored cleanly so `REQ-RPT-04` geographic analytics aggregate without duplicate spelling variants'
      }
    ],
    techNotes:
      'Tables: `master_locations`, `app_settings`, `notification_templates`; Python `zoneinfo` for timezones.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-AUTH-01',
    title: 'Unified Identity & Authentication (OIDC/PKCE S256 & RS256 JWT)',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: '',
    dependsOn: ['REQ-PLAT-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Authentication & Recovery Flow (Sequence)',
    story:
      'Provide a single, centralized OIDC-compatible OAuth2 Authorization Code + PKCE (S256) authentication service for all SUCT login-enabled users (Trustees, Staff, Volunteers, Donors, and Members).',
    rules:
      '- All interactive web logins use Authorization Code + PKCE (`S256`, `code_challenge` regex `[A-Za-z0-9_\\-.~]{43,128}`) and RS256-signed JWT access tokens (`aud = suct-api`).\n- Authentication is implemented in `suct-auth` (FastAPI `SUCT Identity Service`) exposing a Keycloak-compatible OIDC discovery contract (`/.well-known/openid-configuration`, `/.well-known/jwks.json`, `/auth/jwks.json`, `/auth/token`, `/auth/logout`).\n- Frontend routes separate public portals from protected workspaces: `/thulir/apply` and `/thulir/status` render without member login (OTP-gated for applicants, `auth: false` API calls, never redirecting to `/login` or `/app`), while `/app`, `/admin`, `/thulir`, `/thulir/applications/:id`, and `/thulir/students/:id` require authentication and RBAC permissions (`Protected` / `RequirePermission`).\n- Unknown routes (`*`) currently redirect `/` → `/app` → `/login` when signed out.',
    assumptions:
      '- Each login-enabled human user has one member identity record; public Thulir visitors apply and track via OTP without creating a member account. The `note` field in discovery metadata allows pointing issuer/keys at Keycloak in production if desired.',
    acceptanceCriteria: [
      {
        given:
          'A user accesses a protected route (`/app`, `/admin`, `/thulir`) without an active session',
        when:
          'React evaluates `Protected` or `RequirePermission`',
        then:
          'The user is redirected to `/login` to authenticate via PKCE S256'
      },
      {
        given:
          'A visitor (signed out or signed in) accesses `/thulir/apply` or `/thulir/status`',
        when:
          'The page loads and calls public Thulir endpoints with `auth: false`',
        then:
          'The public portal renders directly with no redirect to `/login` or `/app`'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/wellknown.py` & `app/auth/routes/`. Auth code TTL: 120s (`auth_code_ttl_seconds`). Frontend guards in `frontend/src/App.tsx`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-02',
    title: 'Multi-Method Login (Password, Email OTP, Phone OTP) & TOTP MFA',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-AUTH-01',
    dependsOn: ['REQ-AUTH-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Multi-Method Login & Conditional TOTP MFA (Sequence)',
    story:
      'Support Password, Phone OTP, and Email OTP login methods plus mandatory TOTP MFA for privileged roles, backed by FastAPI endpoints and encrypted TOTP secrets.',
    rules:
      '- Password sign-in (`POST /auth/login`) accepts email, mobile number, or username/member code, verifies bcrypt (`password_hash_rounds = 12` default) with dummy hash timing-oracle protection for unknown/inactive accounts, and issues an authorization code (or MFA challenge).\n- Passwordless OTP sign-in (`POST /auth/otp/request`, `POST /auth/otp/verify`) supports `sms` and `email` channels (`purpose = login` or `password_reset`). Email OTP is only delivered when `email_verified` is true.\n- Privileged roles (`HEAD_TRUSTEE`, `TRUSTEE`, `SYSTEM_ADMIN`, `FINANCE_ADMIN`, `AUDITOR`) have `mfa_required = true` in the DB-backed RBAC catalog and must complete TOTP MFA (`POST /auth/login/mfa`) with single-use 30s step replay prevention (`totp_last_step`).\n- Channel availability and providers (`dev` | `smtp` | `disabled`) are env-driven via `EMAIL_ENABLED`, `SMS_ENABLED`, `EMAIL_PROVIDER`, `SMS_PROVIDER`.',
    assumptions:
      '- Every login-enabled user has at least one email or mobile number; privileged role holders use an authenticator app for TOTP MFA.',
    acceptanceCriteria: [
      {
        given:
          'A member requests a login OTP via SMS or verified email',
        when:
          'They submit a valid 6-digit code to `POST /auth/otp/verify`',
        then:
          'The API returns a PKCE-bound authorization code (or MFA challenge if MFA is required)'
      },
      {
        given:
          'A user with a privileged role (`HEAD_TRUSTEE`, `TRUSTEE`, `SYSTEM_ADMIN`, `FINANCE_ADMIN`, `AUDITOR`) signs in without TOTP enrolled',
        when:
          '`issue_code_response` evaluates `requires_mfa`',
        then:
          'The API returns `mfa_setup_required` with a scoped `setup_ticket` (900s TTL) to enroll TOTP before issuing tokens'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/auth/routes/login.py` and `app/core/rbac.py`. TOTP secrets encrypted via `SecretBox` (`mfa_encryption_key` with `mfa_encryption_key_previous` rotation). OTP TTL: 300s login / 600s reset.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-05',
    title: 'Brute-Force Lockout & OTP Rate Limiting',
    area: '5. Shared Platform Services',
    reqType: 'Non-Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-AUTH-02',
    dependsOn: ['REQ-AUTH-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Authentication & Recovery Flow (Sequence)',
    story:
      'Protect login, MFA, step-up, registration, recovery, and OTP endpoints against credential stuffing, brute-force guessing, and SMS/email abuse through atomic lockouts and layered rate limits.',
    rules:
      '- Account & MFA lockout: atomic DB increment of `failed_login_count`; after `login_max_failures = 5` consecutive failures (shared across password and MFA steps so re-entering password cannot reset MFA failures), locks account for `login_lockout_seconds = 300` (5 min), writes `ACCOUNT_LOCKED` audit event, and sends `auth_lockout_alert`.\n- Unknown/inactive identifiers share an in-memory per-identifier throttle returning the same lockout response to prevent account enumeration.\n- Step-up lockout: separate `step_up_failed_count` / `step_up_locked_until` counters with the same 5-failure / 300s lockout.\n- OTP throttling: `otp_max_per_window = 3` per 10 min (`otp_window_seconds = 600`), `otp_max_per_target_window = 10` cross-IP cap, `otp_resend_cooldown_seconds = 60`, `otp_max_attempts = 5` per challenge, and `mfa_challenge_max_attempts = 5`.\n- Per-IP app-layer buckets (60s window): login/MFA/step-up `20`, OTP/recovery `15`, register `10`, password reset `10`, token/SSO `60`. Controlled by `rate_limit_enabled` / `ip_rate_limit_enabled` env flags.',
    assumptions:
      '- Multiple Trust staff/members may share one Wi-Fi NAT IP at SUCT events, so per-IP limits are higher than per-identifier/per-target limits. CAPTCHA/Turnstile and global SMS-spend circuit breakers are not yet implemented in `suct-auth`.',
    acceptanceCriteria: [
      {
        given:
          'A client submits 5 consecutive invalid passwords or MFA codes',
        when:
          'A 6th attempt is made within 300 seconds',
        then:
          'The API rejects the request with a lockout error and `retry_after` without revealing whether the account exists'
      },
      {
        given:
          'More than 3 OTP requests are sent for the same contact/purpose inside 10 minutes',
        when:
          'The 4th request arrives',
        then:
          'FastAPI returns HTTP 429 `otp_rate_limited` with `retry_after` and writes an `OTP_RATE_LIMITED` audit entry'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/core/config.py`, `app/core/ratelimit.py`, `app/auth/routes/login.py`, and `app/auth/routes/mfa.py`. Uniform non-enumerating 202 messages on `/auth/otp/request`, `/auth/register`, and `/auth/recovery/request`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-04',
    title: 'FastAPI RS256 JWKS JWT Verification Middleware',
    area: '5. Shared Platform Services',
    reqType: 'Non-Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-AUTH-03',
    dependsOn: ['REQ-AUTH-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Authentication & Recovery Flow (Sequence)',
    story:
      'Validate every protected FastAPI request against RS256 signing keys, issuer, audience, expiration, and active session state before executing any route handler.',
    rules:
      '- Verify `Authorization: Bearer <token>` signature using `KeyStore` (`RS256`, supporting planned key rotation via `jwt_previous_public_keys_pem`).\n- Validate `iss`, `aud` (`suct-api`), `exp`, `sub` (must match `member.keycloak_sub`), `member_id`, and `sid` claims strictly on every protected endpoint via `context_from_token` / `get_current_context`.\n- Enforce DB-backed RBAC permissions (`ensure_permission`) loaded live from `MemberRole` → `RolePermission`.\n- Cookie-authenticated POST endpoints (`/auth/sso`, `/auth/logout`) also run `ensure_allowed_origin` (rejects `Sec-Fetch-Site: cross-site` and disallowed `Origin` headers) as CSRF defense-in-depth.\n- Reject missing, expired, tampered, or claim-mismatched tokens with HTTP 401.',
    assumptions:
      '- Private signing key is injected via `JWT_PRIVATE_KEY_PEM` or stored in `KEYS_DIR/jwt_private.pem`. CORS allowlist is configured via `CORS_ORIGINS` (`Settings.allowed_origins`).',
    acceptanceCriteria: [
      {
        given:
          'An expired, tampered, or missing JWT is sent to a protected FastAPI endpoint',
        when:
          '`get_current_context` executes',
        then:
          'FastAPI immediately returns HTTP 401 without executing business logic'
      },
      {
        given:
          'A token with a valid RS256 signature has a mismatched `sub`, `aud`, `iss`, or revoked `sid`',
        when:
          '`context_from_token` validates the claims and session',
        then:
          'FastAPI returns HTTP 401 and denies access'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/core/deps.py` (`context_from_token`, `get_current_context`, `get_optional_context`, `ensure_permission`) and `app/core/security.py`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-11',
    title: 'Immediate Token Revocation Check (Zero-Second Cutoff)',
    area: '5. Shared Platform Services',
    reqType: 'Non-Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-AUTH-03',
    dependsOn: ['REQ-AUTH-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Authentication & Recovery Flow (Sequence)',
    story:
      'Eliminate access-token staleness so deactivated staff, password-reset users, MFA resets, or signed-out sessions are blocked within 0 seconds on every FastAPI request.',
    rules:
      '- Check `member.is_active`, `jwt.tv >= member.token_version`, and `jwt.iat >= member.token_valid_after` on every protected request via direct database lookup in `context_from_token`.\n- Also verify the referenced `AuthSession` (`jwt.sid`) exists, belongs to the member, has `revoked_at IS NULL`, and has not passed `idle_expires_at` or `absolute_expires_at`.\n- Call `bump_token_cutoff` and/or `revoke_all_sessions` on logout-all, MFA enable/disable/self-reset, password reset, refresh-token reuse detection, and deprovisioning.\n- Reject any stale, revoked, or disabled-account token immediately with HTTP 401 (`account_disabled`, `token_revoked`, `session_revoked`, or `session_expired`).',
    assumptions:
      '- Direct indexed database lookup per protected request completes in a few milliseconds without requiring a separate Redis revocation cache.',
    acceptanceCriteria: [
      {
        given:
          'A user holds an unexpired 10-minute access token and their account is deactivated or `token_valid_after` is bumped',
        when:
          'They immediately call a protected FastAPI endpoint',
        then:
          'FastAPI rejects the request with HTTP 401 even though JWT `exp` has not elapsed'
      },
      {
        given:
          'A user triggers `POST /auth/logout-all` or completes an MFA self-reset',
        when:
          'An access token issued before that action is replayed',
        then:
          'FastAPI rejects it with HTTP 401 because both `AuthSession.revoked_at` and `token_valid_after`/`tv` invalidate it'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/core/deps.py` (`context_from_token`) and `app/auth/service.py` (`bump_token_cutoff`, `revoke_all_sessions`, `revoke_session`).',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-09',
    title: 'MFA Backup Recovery Codes, Self-Service Reset & Audited Recovery',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-AUTH-02',
    dependsOn: ['REQ-AUTH-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Authentication & Recovery Flow (Sequence)',
    story:
      'Prevent account lockouts when a TOTP device is lost by issuing single-use backup recovery codes, allowing alternate-channel self-service MFA reset for non-privileged members, and routing privileged/account recovery through Maker-Checker governance.',
    rules:
      '- Users enrolling TOTP receive `recovery_code_count = 10` single-use 8-character backup recovery codes (spaces/hyphens normalized on input).\n- Signing in with a recovery code sets `mfa_reenroll_required = true`, issues a scoped `mfa_setup` ticket (900s TTL), logs `MFA_RECOVERY_CODE_USED`, and sends `mfa_change_alert`.\n- Regenerating recovery codes (`POST /auth/mfa/recovery-codes/regenerate`) and disabling MFA (`POST /auth/mfa/disable`, blocked for MFA-required roles) both require fresh step-up auth.\n- Non-privileged members can self-reset MFA (`POST /auth/mfa/recovery/request` + `/verify`) only via a **different verified contact channel** than the one used to sign in; reset clears old factor/codes, bumps `token_valid_after`, and revokes all sessions.\n- Privileged accounts (`is_privileged`) are blocked from self-service MFA reset (`403 mfa_reset_admin_required`) and must submit an audited recovery request (`POST /auth/recovery/request` + `/verify`) routed through Maker-Checker approval (`recovery_standard_approvals = 1`, `recovery_privileged_approvals = 2`, 72h TTL).',
    assumptions:
      '- Backup recovery codes are stored hashed with `otp_pepper` (with `otp_pepper_previous` fallback during rotation). Out-of-band verification for privileged resets is handled by Trustees in the Governance console.',
    acceptanceCriteria: [
      {
        given:
          'A user with MFA enabled enters a valid unused 8-character backup recovery code at `/auth/login/mfa`',
        when:
          'The code is validated',
        then:
          'The code is consumed, `mfa_reenroll_required` is set to true, an `mfa_setup` ticket is returned, and `mfa_change_alert` is sent'
      },
      {
        given:
          'A privileged user (`TRUSTEE`, `HEAD_TRUSTEE`, `SYSTEM_ADMIN`) attempts self-service MFA reset',
        when:
          '`/auth/mfa/recovery/request` executes',
        then:
          'FastAPI returns HTTP 403 `mfa_reset_admin_required` and requires the Maker-Checker recovery flow (2 approvals for privileged accounts)'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/auth/routes/login.py`, `app/auth/routes/mfa.py`, and `app/auth/routes/recovery.py`. Approval TTL: 7 days (`approval_ttl_seconds`).',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-12',
    title: 'Step-Up Re-Authentication & Active Session Control',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-AUTH-01',
    dependsOn: ['REQ-AUTH-02', 'REQ-AUTH-11'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Step-Up Re-Auth & Active Session Control (Sequence)',
    story:
      'Protect high-risk actions against unattended unlocked sessions via 5-minute step-up re-authentication, and allow users to inspect and revoke active device sessions.',
    rules:
      '- `ensure_step_up` requires `now - auth_time <= 300s` (`step_up_window_seconds = 300`). For privileged roles it also requires `totp` in `amr` and `mfa_reenroll_required = false`.\n- `POST /auth/step-up` verifies the member password (and TOTP code if MFA is enabled, enforcing single-use step replay check), updates `session.auth_time` and `amr`, mints a fresh access token, and logs `STEP_UP_SUCCESS`.\n- On the frontend, `AuthContext.requestStepUp()` opens `StepUpModal` and shares one pending promise across concurrent callers returning `step_up_required`.\n- Active session management: `GET /auth/sessions` (device, user-agent, IP, `amr`, created/last-seen/expiry), `DELETE /auth/sessions/{id}`, `POST /auth/sessions/revoke-others`, and `POST /auth/logout-all`.',
    assumptions:
      '- Trustees, Finance, and Admin users may stay signed in on multiple devices and accept a quick password + TOTP confirmation modal for sensitive actions.',
    acceptanceCriteria: [
      {
        given:
          'A privileged user calls a step-up-protected endpoint with `auth_time` older than 300 seconds (or without `totp` in `amr`)',
        when:
          '`ensure_step_up` executes',
        then:
          'FastAPI returns HTTP 403 `step_up_required` and the UI opens `StepUpModal` to refresh `auth_time` via `/auth/step-up`'
      },
      {
        given:
          'A member is signed in on multiple devices',
        when:
          'They invoke `POST /auth/sessions/revoke-others`',
        then:
          'All other active sessions are revoked immediately while the current session remains valid'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/auth/routes/mfa.py` (`/auth/step-up`), `app/auth/routes/sessions.py`, `app/core/deps.py` (`ensure_step_up`), and `frontend/src/shared/auth/AuthContext.tsx`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-03',
    title: 'Session Lifecycle, Token Rotation & Single Sign-Out',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-AUTH-01',
    dependsOn: ['REQ-AUTH-04', 'REQ-AUTH-11'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Session Lifecycle, Token Rotation & Contact Change (Sequence)',
    story:
      'Maintain short-lived access tokens with rotating refresh tokens, HttpOnly SSO cookie resume across reloads, multi-tab coordination, and complete revocation on Sign Out.',
    rules:
      '- Lifetimes (`Settings`): access token `600s` (10 min), idle timeout `1800s` (30 min), absolute session expiry `43200s` (12 hours).\n- Refresh rotation (`POST /auth/token` with `grant_type=refresh_token`) is atomic. Replaying the immediately-previous refresh token within `refresh_reuse_grace_seconds = 15` (same User-Agent) rotates gracefully for tab races; replay outside the grace window revokes **all** sessions and bumps `token_valid_after` (`REFRESH_TOKEN_REUSE_DETECTED`).\n- Access & refresh tokens are stored in **JavaScript memory only** (`tokenStore` in `frontend/src/shared/api.ts`, never `localStorage` or `sessionStorage`).\n- Reloads resume via the `suct_sso` cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in production, `POST /auth/sso` returning `204` when signed out; POST-only + origin check to block cross-site GET rotation).\n- Multi-tab sync uses `BroadcastChannel(\'suct.auth.tokens\')` and recovers via `/auth/sso` on refresh 401. Silent refresh runs ~60s before access-token expiry.\n- `POST /auth/logout` revokes the DB session, clears `suct_sso`, clears `tokenStore`, and invokes feature cleanup (`clearThulirLocalState`).',
    assumptions:
      '- Frontend and API run on the same eTLD+1 in production so `SameSite=Lax` HttpOnly cookies work reliably across browsers without third-party iframes.',
    acceptanceCriteria: [
      {
        given:
          'A signed-in user refreshes the browser tab',
        when:
          '`AuthProvider` calls `POST /auth/sso` on mount',
        then:
          'The HttpOnly `suct_sso` cookie resumes the session and issues fresh in-memory access/refresh tokens without re-login'
      },
      {
        given:
          'A previously rotated refresh token is replayed more than 15 seconds after rotation (or from a different User-Agent)',
        when:
          '`POST /auth/token` detects reuse',
        then:
          'FastAPI revokes all sessions for that member, bumps `token_valid_after`, logs `REFRESH_TOKEN_REUSE_DETECTED`, and returns HTTP 401'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/auth/routes/tokens.py`, `app/auth/routes/sessions.py`, `app/auth/routes/common.py` (`SSO_COOKIE = "suct_sso"`), `frontend/src/shared/api.ts`, and `frontend/src/shared/auth/AuthContext.tsx`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-NOTIF-01',
    title: 'Shared Async Notification Service',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: '',
    dependsOn: ['REQ-PLAT-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Notification Service & Async Worker Flow (Sequence)',
    story:
      'Provide a single asynchronous `NotificationService` in FastAPI/worker so all SUCT modules dispatch alerts without blocking API responses.',
    rules:
      '- API endpoints enqueue notification jobs asynchronously to the Python background worker.\n- All dispatches are tracked in `notification_logs` (`queued`, `sent`, `delivered`, `failed`).',
    assumptions:
      '- Notification delivery is non-blocking for API latency; Keycloak handles its own login/reset OTP delivery directly.',
    acceptanceCriteria: [
      {
        given:
          'Any SUCT workflow triggers a member notification',
        when:
          'FastAPI calls `NotificationService.enqueue(...)`',
        then:
          'The API responds immediately while the background worker processes delivery and updates `notification_logs`'
      },
      {
        given:
          'An SMS or WhatsApp provider call fails permanently for a queued notification',
        when:
          'The worker exhausts its retries',
        then:
          'The row in `notification_logs` is marked `failed` with the error, and the originating API request has already returned without waiting'
      }
    ],
    techNotes:
      'Table: `notification_logs(id, member_id, channel, template_key, status, provider_msg_id, created_at)`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-NOTIF-02',
    title: 'Configurable Channel Adapters (In-App, Push, Email, SMS, WhatsApp)',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-NOTIF-01',
    dependsOn: ['REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Notification Service & Async Worker Flow (Sequence)',
    story:
      'Isolate In-App, Mobile/Web Push (FCM/APNs), Email (SMTP), SMS, and WhatsApp delivery behind a `NotificationAdapter` interface so providers and fallback order can be configured via environment settings without changing business workflows.',
    rules:
      '- Channels: In-App DB alerts, Mobile/Web Push (`PushAdapter` via FCM/APNs when mobile app or PWA push is enabled), Email (SMTP), SMS adapter, WhatsApp adapter.\n- Configurable Fallback Order: Support cost-aware channel routing (e.g. `Push / In-App -> WhatsApp / SMS -> Email`), falling back to WhatsApp/SMS for non-login Volunteers or users without push tokens.\n- Device Push Token Lifecycle (`user_push_tokens`): Register `(member_id, device_token, platform, is_active)` on app login and immediately deactivate/revoke tokens on logout, password reset (`REQ-AUTH-08`), or account deactivation (`REQ-AUTH-13`).\n- Provider credentials and active adapters are configured via env vars without code rewrites.',
    assumptions:
      '- SUCT maintains at least one active SMTP server and SMS/WhatsApp provider; adding FCM/APNs push later requires no changes to FastAPI business modules.',
    acceptanceCriteria: [
      {
        given:
          'SMS or WhatsApp provider credentials are updated in environment config',
        when:
          'NotificationService dispatches a message',
        then:
          'The configured `NotificationAdapter` sends via the new provider without changing business modules'
      },
      {
        given:
          'A mobile app or PWA user registers a push token and later logs out or deactivates their account',
        when:
          'Another user signs in on the same device or an alert fires',
        then:
          'The previous `user_push_tokens` entry is revoked so alerts are never sent to the wrong person'
      },
      {
        given:
          'A notification policy prioritizes Push/In-App with WhatsApp/SMS fallback',
        when:
          'A recipient has no active push token (e.g. a non-login Volunteer)',
        then:
          'NotificationService automatically routes the alert via the configured WhatsApp/SMS adapter'
      }
    ],
    techNotes:
      'Supports MSG91 / Gupshup / Twilio + FCM/APNs behind `NotificationAdapter`; table `user_push_tokens(id, member_id, device_token, platform, is_active, updated_at)`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-NOTIF-04',
    title: 'Security & Auth Event Notifications (OTP, Lockout, Reset, Role Change)',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-NOTIF-01',
    dependsOn: ['REQ-NOTIF-02', 'REQ-AUTH-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Notification Service & Async Worker Flow (Sequence)',
    story:
      'Dispatch mandatory transactional security notifications for authentication and authorization events so users and trustees are immediately alerted to OTPs, lockouts, resets, and access changes.',
    rules:
      '- Mandatory security templates (cannot be opted out via marketing preferences): `auth_lockout_alert`, `password_reset_alert`, `mfa_change_alert`, `new_device_login_alert`, `role_changed_notice`, `account_deactivated_notice`.\n- Login/reset OTPs are sent directly by Keycloak (built-in SMTP + `keycloak-phone-provider` SPI); all SUCT business and security notifications flow through `NotificationService` (`REQ-NOTIF-01`).\n- All dispatches in `notification_logs` omit plaintext OTP codes or tokens.',
    assumptions:
      '- Transactional security alerts are mandatory for account safety and bypass user marketing opt-out preferences.',
    acceptanceCriteria: [
      {
        given:
          'A privileged user signs in from a new device or has their role changed',
        when:
          'The auth/authz event commits',
        then:
          'NotificationService dispatches a security alert via configured channels and logs delivery without secrets'
      },
      {
        given:
          'A member has opted out of all marketing notifications',
        when:
          'Their password is reset',
        then:
          '`password_reset_alert` is still delivered (mandatory templates bypass opt-out) and `notification_logs` contains no OTP, code, or token'
      }
    ],
    techNotes:
      'Mask OTPs in `notification_logs`; security templates bypass marketing opt-out. ID note: the number `03` under the NOTIF family is intentionally unused (its scope was folded into `REQ-NOTIF-02`); requirement IDs are never renumbered.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-AUTHZ-08',
    title: 'Worker Direct DB Access, Webhook Verification & Prod Mock-Guard',
    area: '3.1 Trust Management',
    reqType: 'Non-Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-AUTHZ-01',
    dependsOn: ['REQ-AUTH-04', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Authorization & Maker-Checker Flow (Sequence)',
    story:
      'Keep background worker execution simple inside the Docker network, verify all inbound external webhooks, and guarantee dev/CI mock auth cannot run in production.',
    rules:
      '- Role approvals, user deactivation, and contact updates commit MariaDB state (`approval_requests`, `audit_logs`, `token_valid_after`, `is_active`) first, then execute idempotently against Keycloak Admin REST API.\n- Background workers share `app` SQLAlchemy models and read/write MariaDB directly over the internal Docker network (no OAuth2 `client_credentials` dance).\n- Inbound external webhooks (SMS/WhatsApp delivery callbacks and ICICI Eazypay payment callbacks per `REQ-THULIR-04`) must verify provider HMAC/checksum/signature before processing.\n- Startup check hard-fails (`SystemExit`) if `AUTH_MOCK_MODE=true` is detected when `APP_ENV=production`.',
    assumptions:
      '- Keycloak is the authoritative store for authentication, sessions, MFA, and RBAC realm roles; MariaDB stores SUCT business data, `is_active`/`token_valid_after`, `approval_requests`, and `audit_logs`; external webhook providers support HMAC/signature verification.',
    acceptanceCriteria: [
      {
        given:
          'FastAPI starts with `APP_ENV=production` and `AUTH_MOCK_MODE=true`',
        when:
          'Application startup validation runs',
        then:
          'FastAPI refuses to boot and logs a critical configuration error'
      },
      {
        given:
          'A payment callback arrives with an invalid HMAC or checksum',
        when:
          'The webhook handler verifies the signature',
        then:
          'The callback is rejected with a 4xx response and no payment, enrolment, or audit state is written'
      }
    ],
    techNotes:
      'Startup guard in FastAPI lifespan; worker polls MariaDB job/notification tables directly.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-AUTHZ-01',
    title: 'Authorization, Role Matrix & Maker-Checker Governance',
    area: '3.1 Trust Management',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: '',
    dependsOn: ['REQ-AUTH-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Authorization & Maker-Checker Flow (Sequence)',
    story:
      'Enforce Trust-wide role boundaries, programme-scoped access, Maker-Checker dual approvals, and immutable authorization audit trails across all SUCT modules.',
    rules:
      '- Authentication (`REQ-AUTH-01`) proves identity; Authorization (`REQ-AUTHZ-01`) governs what actions and programmes a member may access.\n- Every sensitive financial, enrolment, or member-merge action requires dual-party Maker-Checker control.',
    assumptions:
      '- One human user has one `member_id` in SUCT and may hold one or more roles across programmes.',
    acceptanceCriteria: [
      {
        given:
          'An authenticated user calls any SUCT domain action',
        when:
          'FastAPI evaluates role, programme scope, and approval state',
        then:
          'Only authorized actions for the user’s assigned scope are permitted'
      },
      {
        given:
          'A financial payout requires Maker-Checker approval',
        when:
          'The same person who raised the request attempts to approve it',
        then:
          'FastAPI rejects the approval with HTTP 403 and the attempt is recorded, because Maker must differ from Checker'
      }
    ],
    techNotes:
      'Roles & programme scopes stored in Keycloak realm roles (`realm_access.roles` in RS256 JWT); Maker-Checker `approval_requests` & `audit_logs` in MariaDB.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-AUTHZ-02',
    title: 'SUCT Role Hierarchy & 5-Programme Composite RBAC',
    area: '3.1 Trust Management',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-AUTHZ-01',
    dependsOn: ['REQ-AUTH-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'SUCT Roles & Responsibilities',
    story:
      'Enforce SUCT Trust governance, Finance, Magaragam Campus Ops, Content/Comms, Read-Only Auditor, and 3-tier programme roles across Thulir, Gurukulam, Spiritual, Amutha Bhojanam, and Kosalai via Keycloak `realm_access.roles`.',
    rules:
      '- Governance & IT (inherit `MFA_REQUIRED`): `HEAD_TRUSTEE` (→ `TRUSTEE`), `TRUSTEE`, `SYSTEM_ADMIN` (IT/IAM only; blocked from silent financial edits), `AUDITOR` (read-only statutory/80G audit).\n- Finance: `FINANCE_ADMIN` (→ `FINANCE_ASSISTANT` + `MFA_REQUIRED`) and `FINANCE_ASSISTANT` (manual receipt entry only).\n- Campus & Comms: `MAGARAGAM_MANAGER` (Front Desk/Visitors, Rooms, Inventory, Members) and `CONTENT_COMMS` (Website/Archive/Broadcasts).\n- 5 Programmes (`THULIR`, `GURUKULAM`, `SPIRITUAL`, `AMUTHA_BHOJANAM`, `KOSALAI`): `<PROG>_LEAD` (→ `<PROG>_COORDINATOR`), `<PROG>_COORDINATOR` (record-filtered in MariaDB to assigned students/participants), `<PROG>_STUDENT` / `<PROG>_PARTICIPANT` (→ `MEMBER`), plus **`THULIR_FIELD_VISITOR`** under Thulir (scoped strictly to assigned `FieldVisitScheduled` 1-time link evaluations, `REQ-THULIR-17`).\n- Base & Non-Login: `MEMBER` (via `default-roles-suct`); general Volunteers have no Keycloak role by default (`members.keycloak_sub = NULL`, `is_volunteer = true`) and receive `NotificationService` alerts; the single exception is `THULIR_FIELD_VISITOR`, where a vetted volunteer is provisioned a scoped Keycloak account for the duration of assigned field visits.',
    assumptions:
      '- SUCT operates 5 programmes with uniform 3-tier Lead/Coordinator/Participant roles; `MAGARAGAM_MANAGER` unifies Front Desk, Rooms, Inventory, and Members.',
    acceptanceCriteria: [
      {
        given:
          'A THULIR_COORDINATOR signs in',
        when:
          'They request Gurukulam enrolments or unassigned Thulir students',
        then:
          'FastAPI denies Gurukulam access with HTTP 403 and filters Thulir queries to their assigned students'
      },
      {
        given:
          'A general volunteer with `keycloak_sub = NULL` is assigned to a Thulir field visit',
        when:
          'The Coordinator provisions the visit',
        then:
          'They either act through the Coordinator proxy path, or a scoped `THULIR_FIELD_VISITOR` account is provisioned for the visit only, with no `MEMBER` portal access'
      }
    ],
    techNotes:
      'Keycloak Composite Realm Roles (`default-roles-suct -> MEMBER`, `MFA_REQUIRED` marker, `<PROG>_LEAD -> <PROG>_COORDINATOR`); no `member_roles` table in MariaDB.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-AUTHZ-09',
    title: 'Role-by-Role Responsibilities, Can & Cannot Boundaries',
    area: '3.1 Trust Management',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-AUTHZ-02',
    dependsOn: ['REQ-AUTHZ-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'SUCT Roles & Responsibilities',
    story:
      'Define clear, unambiguous Can and Cannot boundaries for every SUCT role so staff, Trustees, volunteers, and members know their exact permissions.',
    rules:
      '- `HEAD_TRUSTEE` / `TRUSTEE`: CAN read all 14 areas, approve/reject Maker-Checker requests (payouts, POs, enrolments, merges, content, privileged roles), and view `audit_logs`; CANNOT self-approve own Maker requests (`maker_id != checker_id`).\n- `SYSTEM_ADMIN`: CAN manage Keycloak IAM, backups, integrations, initiate staff role grants, and offboard non-privileged staff; CANNOT silently edit financial records, approve payouts, or unilaterally deactivate Trustees.\n- `AUDITOR`: CAN read Financial records, 80G receipts, Certificates, and `audit_logs`; CANNOT create, edit, delete, or approve any record.\n- `FINANCE_ADMIN`: CAN manage donations, verify Eazypay/offline payments, issue 80G receipts, and initiate payouts (Maker); CANNOT self-approve payouts.\n- `FINANCE_ASSISTANT`: CAN enter manual offline receipts (cash/UPI/bank); CANNOT initiate payouts, issue refunds, or edit/delete verified ledger records.\n- `MAGARAGAM_MANAGER`: CAN manage Front Desk visitors/attendance/meals, Rooms/Bookings, Inventory/PO requests (Maker), and Member records/merges (Maker); CANNOT approve payouts or grant privileged roles.\n- `CONTENT_COMMS`: CAN manage digital archive, draft `suct.in` content (Maker), and send approved broadcasts; CANNOT publish without approval or access Finance.\n- `<PROG>_LEAD` (`THULIR`, `GURUKULAM`, `SPIRITUAL`, `AMUTHA_BHOJANAM`, `KOSALAI`): CAN manage all programme applications, assign coordinators, issue programme certificates, and initiate enrolments (Maker; `SPIRITUAL_LEAD` also manages Zoom/YouTube Live); CANNOT self-approve enrolments or access other programmes.\n- `<PROG>_COORDINATOR`: CAN view/update only their assigned students/participants (filtered in MariaDB); CANNOT view unassigned records, other programmes, or financial payouts.\n- `THULIR_FIELD_VISITOR` (Thulir Keycloak Role): CAN view only assigned `FieldVisitScheduled` application(s) via 1-time link and submit evaluation; CANNOT access other applications, admin menus, or expired/post-visit links (`410 Gone`).\n- `<PROG>_STUDENT` / `<PROG>_PARTICIPANT` & `MEMBER`: CAN manage own profile, own donations/80G PDFs, own event/programme portal, and self-deactivate (`REQ-AUTH-13`); CANNOT access staff views or other members.\n- `Volunteer` (`keycloak_sub = NULL`, `is_volunteer = true`): CAN receive WhatsApp/SMS/Email general volunteering task alerts via `NotificationService`; CANNOT log into the portal unless granted a scoped Keycloak role (such as `THULIR_FIELD_VISITOR`).',
    assumptions:
      '- One human user (`1 Member ID`) may hold multiple Keycloak roles simultaneously while still obeying `maker_id != checker_id` and explicit Cannot guards.',
    acceptanceCriteria: [
      {
        given:
          'A FINANCE_ASSISTANT or AUDITOR calls a payout-initiation or refund endpoint',
        when:
          'FastAPI evaluates `realm_access.roles`',
        then:
          'FastAPI denies the request with HTTP 403 and logs the denial to `audit_logs`'
      },
      {
        given:
          'A Volunteer record exists in MariaDB with `keycloak_sub = NULL` and `is_volunteer = true`',
        when:
          'A general event-support or student-call task is assigned',
        then:
          'NotificationService dispatches a WhatsApp/SMS/Email alert without requiring a Keycloak login'
      }
    ],
    techNotes:
      'Enforce least-privilege Can/Cannot checks in FastAPI route dependencies + record-level `coordinator_member_id` filter in SQLAlchemy.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-AUTHZ-03',
    title: 'Maker-Checker Approval Workflow',
    area: '3.1 Trust Management',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-AUTHZ-01',
    dependsOn: ['REQ-AUTHZ-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Maker-Checker State & Guard Flow (Sequence)',
    story:
      'Ensure no initiator can self-approve sensitive operations such as final programme enrolments, expense payouts, purchase orders, or member record merges.',
    rules:
      '- Maker (`<PROG>_LEAD`, `FINANCE_ADMIN`, `MAGARAGAM_MANAGER`, `CONTENT_COMMS`, `SYSTEM_ADMIN` for IAM role changes) creates a pending request.\n- Checker (`HEAD_TRUSTEE` or designated `TRUSTEE`) must be a different `member_id` (`maker_id != checker_id`).\n- Record `approved_by`, `decided_at`, and `remarks` on every decision.\n- Multi-Party Flows: where a flow needs a Verifier (e.g. `REQ-THULIR-04` payouts), `approval_requests` also stores `verified_by` and `verified_at`; `verified_by` must differ from both `maker_id` and `checker_id`.',
    assumptions:
      '- At least two distinct authorized officers (1 Maker + 1 Checker) exist in the Trust for any sensitive approval workflow.',
    acceptanceCriteria: [
      {
        given:
          'FINANCE_ADMIN submits an expense payout request',
        when:
          'The same FINANCE_ADMIN user attempts to approve it',
        then:
          'FastAPI rejects self-approval with HTTP 403'
      },
      {
        given:
          'FINANCE_ADMIN submits an expense payout request',
        when:
          'HEAD_TRUSTEE approves it',
        then:
          'Approval status transitions to Approved with `checker_id` and timestamp recorded'
      }
    ],
    techNotes:
      'Table: `approval_requests(id, domain, ref_id, maker_id, verified_by, verified_at, checker_id, status, remarks, decided_at)`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-AUTHZ-07',
    title: 'Day-0 Super-Admin Bootstrap & Break-Glass Emergency Recovery',
    area: '3.1 Trust Management',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-AUTHZ-01',
    dependsOn: ['REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Day-0 Bootstrap & Break-Glass Recovery (Sequence)',
    story:
      'Solve the Day-0 bootstrap problem for creating the initial HEAD_TRUSTEE and SYSTEM_ADMIN accounts, and provide an audited Break-Glass recovery path if all privileged admins are locked out.',
    rules:
      '- Provide an upsert-idempotent CLI/seed script that creates the initial `HEAD_TRUSTEE` and `SYSTEM_ADMIN` once on an empty system with forced first-login TOTP enrollment (disabled automatically once a `HEAD_TRUSTEE` exists).\n- Emergency Break-Glass recovery via server CLI requires physical/SSH host access (no Checker required), enforces immediate TOTP enrollment and 24-hour expiry/review, logs a high-severity entry to `audit_logs`, and alerts all Trustees (`REQ-NOTIF-04`, with stderr/local fallback if `NotificationService` is degraded).',
    assumptions:
      '- Initial Day-0 bootstrap runs once during deployment by the Trust technical lead before opening SUCT to users.',
    acceptanceCriteria: [
      {
        given:
          'A fresh MariaDB + Keycloak deployment with zero users',
        when:
          'The Day-0 bootstrap CLI runs',
        then:
          'Initial `HEAD_TRUSTEE` and `SYSTEM_ADMIN` accounts are seeded and subsequent runs become no-ops'
      },
      {
        given:
          'All privileged administrators are locked out of the production system',
        when:
          'Break-Glass recovery runs from the server host with physical/SSH access',
        then:
          'A recovery session is issued with forced TOTP enrolment and 24-hour expiry, a high-severity `audit_logs` entry is written, and all Trustees are alerted'
      }
    ],
    techNotes:
      'CLI command: `python -m app.cli bootstrap-iam` (guarded by existing `HEAD_TRUSTEE` check).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-AUTHZ-06',
    title: 'Role Assignment, Privilege Escalation Guard & Access Review',
    area: '3.1 Trust Management',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-AUTHZ-01',
    dependsOn: ['REQ-AUTHZ-02', 'REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Role Assignment & Privilege Escalation Guard (Sequence)',
    story:
      'Govern how staff and trustee roles are granted or revoked so no user can self-escalate privileges and privileged role changes require Maker-Checker approval.',
    rules:
      '- No user may grant or escalate their own role (`target_member_id != actor_member_id`).\n- Assigning or revoking privileged roles (`HEAD_TRUSTEE`, `TRUSTEE`, `FINANCE_ADMIN`, `SYSTEM_ADMIN`, `AUDITOR`) requires Maker-Checker approval.\n- Keycloak is the sole authoritative store for role assignments (`realm_access.roles`); on approval, FastAPI calls Keycloak Admin REST API to assign/remove the realm role, updates `members.token_valid_after = now()` and revokes Keycloak sessions on revocation/narrowing, logs to `audit_logs`, and notifies the affected user (`REQ-NOTIF-04`).',
    assumptions:
      '- Only `SYSTEM_ADMIN` or `HEAD_TRUSTEE` initiates staff role changes, and self-escalation is always forbidden.',
    acceptanceCriteria: [
      {
        given:
          'SYSTEM_ADMIN initiates a FINANCE_ADMIN role grant for a staff member',
        when:
          'HEAD_TRUSTEE approves the request',
        then:
          'The role becomes active in Keycloak (the single role store), `members.token_valid_after` is bumped, an audit entry is written, and the user receives a role-change notification'
      },
      {
        given:
          'A `SYSTEM_ADMIN` attempts to grant themselves the `TRUSTEE` role',
        when:
          'The role change is submitted',
        then:
          'FastAPI rejects it with HTTP 403 because `target_member_id = actor_member_id`, and the attempt is audited'
      }
    ],
    techNotes:
      'Enforce `target_member_id != actor_member_id` for self-escalation prevention.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-AUTHZ-04',
    title: 'Staff Deprovisioning & Immediate Access Revocation',
    area: '3.1 Trust Management',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-AUTHZ-01',
    dependsOn: ['REQ-AUTHZ-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Staff Deprovisioning & Zero-Second Revocation (Sequence)',
    story:
      'Immediately revoke system access when staff or volunteers leave SUCT without deleting their historical audit or member records.',
    rules:
      '- Commit MariaDB revocation first (`members.token_valid_after = now()`, and `members.is_active = false` for full suspension), then remove staff realm roles or disable user and terminate active sessions in Keycloak Admin API.\n- `SYSTEM_ADMIN` may offboard non-privileged staff roles (`<PROG>_LEAD`, `<PROG>_COORDINATOR`, `FINANCE_ASSISTANT`, `MAGARAGAM_MANAGER`, `CONTENT_COMMS`) immediately; revoking or deactivating any privileged role (`HEAD_TRUSTEE`, `TRUSTEE`, `FINANCE_ADMIN`, `SYSTEM_ADMIN`, `AUDITOR`) requires Maker-Checker dual approval (`REQ-AUTHZ-03`).\n- Pending Work Handover: offboarding a staff role must list and reassign that member\'s open `approval_requests`, coordinator record assignments, and unexpired `thulir_field_visit_tokens` before the role is removed; unreassignable requests are cancelled with an audit entry.\n- Staff role offboarding preserves `MEMBER` portal access unless `members.is_active = false` is explicitly set; FastAPI rejects **staff/admin endpoint** requests if `jwt.realm_access.roles` contains no active staff role.',
    assumptions:
      '- Deactivated staff records remain in `members` permanently for statutory Trust audit compliance (soft-deactivation only, never hard-delete), and no single admin can lock out Trustee governance unilaterally.',
    acceptanceCriteria: [
      {
        given:
          'A staff member is deactivated by SYSTEM_ADMIN or HEAD_TRUSTEE',
        when:
          'They attempt to refresh tokens or call a protected staff endpoint',
        then:
          'Access is immediately denied with HTTP 401/403 while historical records remain intact'
      },
      {
        given:
          'A THULIR_COORDINATOR with 3 pending approvals and 2 unexpired field-visit tokens is deprovisioned',
        when:
          'SYSTEM_ADMIN completes the offboarding',
        then:
          'The pending approvals are reassigned or cancelled, the visit tokens are invalidated, and every action is written to `audit_logs`'
      }
    ],
    techNotes:
      'Never hard-delete `members` rows referenced by `audit_logs` or `approval_requests`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-CMPL-01',
    title: 'Compliance, Privacy & Statutory Audit Governance',
    area: '3.14 Compliance & Audit',
    reqType: 'Constraint',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: '',
    dependsOn: ['REQ-PLAT-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'SUCT Core Technology Stack & Architecture (Flowchart)',
    story:
      'Provide one governance home for DPDP Act 2023 obligations, statutory retention, encryption/storage controls, and immutable audit so every business area inherits the same compliance rules instead of redefining them.',
    rules:
      '- Scope: this L1 owns data protection (consent, minimisation, retention), storage/encryption controls, and the immutable audit trail used by all 14 business areas.\n- Single Compliance Owner: `HEAD_TRUSTEE` approves retention and consent policy, `SYSTEM_ADMIN` implements storage and keys, `AUDITOR` verifies evidence read-only.\n- No business area may define its own retention, consent, or audit mechanism; it must reference the child requirements (`REQ-PLAT-04`, `REQ-AUTHZ-05`).\n- Evidence-Driven: every compliance claim must be provable from `audit_logs`, storage metadata, or a signed policy document.',
    assumptions:
      '- SUCT is a single-tenant Indian charitable trust subject to DPDP Act 2023, Aadhaar/UIDAI masking rules, and 12AB/80G record retention.',
    acceptanceCriteria: [
      {
        given:
          'Any new business requirement stores personal or financial data',
        when:
          'It is reviewed against this L1',
        then:
          'It references the shared encryption/storage rule (`REQ-PLAT-04`) and the audit rule (`REQ-AUTHZ-05`) instead of redefining them'
      },
      {
        given:
          'An auditor requests evidence of retention or consent handling',
        when:
          'They open the compliance pack',
        then:
          'Storage metadata, consent versions, and immutable audit entries are available read-only to `AUDITOR`'
      }
    ],
    techNotes:
      'Children: `REQ-PLAT-04` (encryption, storage, retention) and `REQ-AUTHZ-05` (immutable audit).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-PLAT-04',
    title: 'Data Protection, Encryption, Private Storage & Retention Compliance',
    area: '3.14 Compliance & Audit',
    reqType: 'Non-Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-CMPL-01',
    dependsOn: ['REQ-PLAT-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir & Member Database Schema (ER Diagram)',
    story:
      'Protect SUCT member, family, Aadhaar, financial, and attachment data under Indian legal standards (DPDP Act 2023, Aadhaar masking, 12AB/80G retention) using MariaDB encryption at rest, field-level encryption, and private S3-compatible object storage so Docker containers remain 100% stateless and rapidly disposable.',
    rules:
      '- Indian Legal & Statutory Compliance:\n  - **DPDP Act 2023:** Explicit bilingual consent (`terms_version`, `terms_accepted_at`, `info_sharing_consent`), data minimization, and immutable `audit_logs` on sensitive PII/document access.\n  - **Aadhaar Act / UIDAI:** Never store raw 12-digit Aadhaar numbers in plaintext; store only masked last-4 (`XXXX-XXXX-1234`) + optional HMAC-SHA256 blind index, with uploaded Aadhaar files encrypted in private storage.\n  - **Income Tax Act (12AB / 80G):** Retain financial, fee disbursement, receipt, and `audit_logs` records for statutory Trust audit periods.\n- Encryption in Transit & At Rest:\n  - Enforce **TLS 1.2/1.3** across all public endpoints and FastAPI ↔ MariaDB links.\n  - Enable **MariaDB InnoDB Data-at-Rest Encryption** (`innodb_encrypt_tables = ON`, encrypted redo/undo/binlogs) and encrypted automated backups.\n  - Apply **Application-Level Field Encryption (`AES-256-GCM`)** with versioned env/KMS keys (`enc_v1:...`) on `payee_bank_enc`, sensitive family/address PII (`residential_address_enc`), while keeping query/filter columns (`status`, `country`, `state`, `city`, `skills_json`) indexed under MariaDB TDE.\n- Attachment Storage & Disposable Docker Containers (`StorageAdapter`):\n  - Never store binary attachments as MariaDB BLOBs or inside ephemeral container layers.\n  - Store only metadata (`storage_key`, `mime_type`, `size_bytes`, `checksum_sha256`) in MariaDB and store encrypted files in **private S3-compatible object storage** (e.g. **AWS S3 `ap-south-1` Mumbai** or **Cloudflare R2** with Block Public Access + SSE + versioning; or encrypted external host volume in local dev) behind `StorageAdapter`, streamed only via RBAC-checked FastAPI endpoints so Docker containers can be destroyed and re-spun in minutes with minimal downtime.\n  - **Rejected Document Retention (DPDP Minimization):** Automatically purge uploaded S3 attachments (Aadhaar, Income, Community, Nativity, Ration Card) on `Rejected` applications **12 months after intake cycle close** (configurable retention job), while retaining anonymized/metadata application rows and `rejection_reason` for funnel analytics.',
    assumptions:
      '- Keeping Docker containers stateless and binary files in S3-compatible storage minimizes MariaDB backup size and enables fast disaster recovery.\n- Retaining `Rejected` applicant Aadhaar/income files beyond 12 months is unnecessary under DPDP Act 2023 data minimization once historical funnel metrics are preserved.',
    acceptanceCriteria: [
      {
        given:
          'An applicant uploads Aadhaar and certificates or a student adds bank details for fee payout',
        when:
          'FastAPI persists the record',
        then:
          'Raw Aadhaar is never stored in plaintext, bank/address secrets are `AES-256-GCM` encrypted in MariaDB, and files are stored in private S3-compatible storage (not MariaDB BLOBs)'
      },
      {
        given:
          'A Docker host fails and fresh containers are spun up from the latest MariaDB backup and S3/R2 env config',
        when:
          'Staff or students access profiles and attachments',
        then:
          'All records and attachments resolve immediately with zero container-local state loss'
      },
      {
        given:
          'A `Rejected` Thulir application passes its 12-month post-cycle retention window',
        when:
          'The scheduled DPDP retention cleanup job runs',
        then:
          'Its S3 document objects are purged while `thulir_applications` metadata and `rejection_reason` remain intact for reporting'
      }
    ],
    techNotes:
      'MariaDB `innodb_encrypt_tables=ON` + Python `cryptography` AES-256-GCM + `StorageAdapter` (AWS S3 `ap-south-1` / Cloudflare R2).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-AUTHZ-05',
    title: 'Immutable Auth & Role-Change Audit Log',
    area: '3.14 Compliance & Audit',
    reqType: 'Non-Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-CMPL-01',
    dependsOn: ['REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Authorization & Maker-Checker Flow (Sequence)',
    story:
      'Record every authentication event, failed access check, role assignment change, and Maker-Checker decision in an append-only audit log.',
    rules:
      '- Log login, logout, failed auth, 403 denials, role grant/revoke, and approval decisions.\n- `audit_logs` is append-only (no UPDATE or DELETE allowed via application DB user).\n- Scrub/never log JWTs, refresh tokens, TOTP secrets, backup codes, or plaintext OTPs.\n- Capture `actor_member_id`, `action`, `entity_type`, `entity_id`, `diff_json`, and `created_at`.\n- Retention vs Purge: audit rows persist for the statutory period even after the referenced document is purged (`REQ-PLAT-04`); an audit row must never contain the purged content itself.',
    assumptions:
      '- Trust statutory audits require immutable, tamper-evident auth & role logs retained for at least 7 years.',
    acceptanceCriteria: [
      {
        given:
          'A role is assigned, revoked, or an approval decision is recorded',
        when:
          'The transaction commits',
        then:
          'An immutable entry is written to `audit_logs` with actor, before/after diff, and UTC timestamp'
      },
      {
        given:
          'A supporting document reaches its retention limit and is purged under `REQ-PLAT-04`',
        when:
          'Audit rows that reference that document are inspected, and an UPDATE or DELETE is attempted on `audit_logs`',
        then:
          'The audit rows remain for the statutory period without the purged content, and the UPDATE/DELETE is rejected by the application DB user'
      }
    ],
    techNotes:
      'Table: `audit_logs(id, actor_user_id, actor_member_id, action, entity_type, entity_id, diff_json, created_at)`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-AUTH-06',
    title: 'First-Login Member ID Linking (No Duplicate Profiles)',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-AUTH-01',
    dependsOn: ['REQ-AUTH-01', 'REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'First-Login Member ID Linking & Collision Guard (Sequence)',
    story:
      'Link a user’s first login/registration to their existing offline SUCT Member record by verified phone number so offline donors/visitors never get duplicate Member IDs.',
    rules:
      '- During `POST /auth/register/verify`, after Phone OTP verification, FastAPI looks up `members` by `primary_phone` and (if provided) by `email`.\n- **Collision guard:** if verified phone and email match two *different* member records, FastAPI blocks auto-linking, creates a `PENDING` `ApprovalRequest` (`domain="member_link"`, `action="resolve_identity_collision"`), notifies checkers, logs `MEMBER_LINK_COLLISION`, and returns HTTP `409`.\n- **Staff guard:** if the matched phone record holds any non-`MEMBER` role, auto-linking is blocked, an `ApprovalRequest` (`verify_staff_first_login`) is raised, `STAFF_LINK_REVIEW_REQUIRED` is logged, and HTTP `409` is returned.\n- If the phone is new but the email already belongs to an existing account, registration returns HTTP `409 account_exists` (`REGISTRATION_BLOCKED_EXISTING_EMAIL`) without exposing a DB error.\n- If cleanly matched to a non-staff offline member without credentials, sets `keycloak_sub` (UUID), `password_hash`, `phone_verified = true`, preserves `member_code`, records `terms_version`/`terms_accepted_at`, and logs `MEMBER_ID_LINKED`.',
    assumptions:
      '- Every individual in SUCT has a unique mobile number; shared family phone numbers are not used.',
    acceptanceCriteria: [
      {
        given:
          'An offline donor already exists in `members` with a matching phone and no credentials',
        when:
          'They complete registration and verify Phone OTP',
        then:
          'FastAPI links credentials to their existing Member ID, preserves `member_code`, and logs `MEMBER_ID_LINKED`'
      },
      {
        given:
          'A registering user’s verified phone and email match two different `members` rows (or the phone belongs to a staff role)',
        when:
          '`POST /auth/register/verify` executes',
        then:
          'Auto-linking is blocked, a `member_link` Maker-Checker approval request is created, checkers are notified, and HTTP 409 is returned'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/auth/routes/register.py` (`register_verify`). Unique nullable `keycloak_sub` on `members`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-07',
    title: 'Self-Service User Registration & Contact Verification',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-AUTH-01',
    dependsOn: ['REQ-AUTH-02', 'REQ-AUTH-06'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Self-Service Registration & Phone Verification (Sequence)',
    story:
      'Allow new members and donors of Sathya Unar Charitable Trust (SUCT) to self-register with a mandatory verified mobile number (and optional email) before receiving access.',
    rules:
      '- `POST /auth/register` validates phone, optional email, first name, and password policy **and checks OTP throttling before running bcrypt** so rate-limited calls cannot burn CPU.\n- Returns uniform HTTP `202` response (`REGISTRATION_OTP_REQUESTED`) and sends an SMS OTP (`purpose="register"`, `otp_ttl_seconds = 300`).\n- `POST /auth/register/verify` consumes the OTP, checks duplicate/collision/staff guards (`REQ-AUTH-06`), creates or links the `members` record with default `MEMBER` role only, assigns `member_code`, stores `terms_version` + `terms_accepted_at`, logs `MEMBER_REGISTERED`, and returns a PKCE-bound auth code.\n- If an optional email was provided and is not yet verified, automatically issues a separate `email_verify` OTP challenge and returns `email_challenge_id`.',
    assumptions:
      '- Public self-registration only grants `MEMBER` access. CAPTCHA/Turnstile is not yet wired in `suct-auth`.',
    acceptanceCriteria: [
      {
        given:
          'A new visitor submits valid registration details with a unique mobile number',
        when:
          'They verify the SMS OTP via `POST /auth/register/verify`',
        then:
          'FastAPI creates a single `members` record with role `MEMBER`, records `terms_version`/`terms_accepted_at`, and issues a PKCE authorization code'
      },
      {
        given:
          'A visitor registers with an optional unverified email address',
        when:
          'Phone OTP verification succeeds',
        then:
          'Email is stored with `email_verified = false` and an `email_verify` OTP challenge is dispatched automatically'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/auth/routes/register.py` and `frontend/src/features/auth/pages/Register.tsx`. IP rate limit: 10 req/min (`ip_rate_limit_register_max`).',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-08',
    title: 'Forgot Password, Password Reset, Change Password & Session Revocation',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-AUTH-01',
    dependsOn: ['REQ-AUTH-11', 'REQ-AUTH-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Forgot Password, Reset & Session Revocation (Sequence)',
    story:
      'Provide secure self-service password reset (via time-limited OTP or single-use reset ticket) and authenticated password change that revoke all active sessions on completion.',
    rules:
      '- `POST /auth/password/forgot` delegates to `otp_request` (`purpose="password_reset"`, `reset_otp_ttl_seconds = 600` / 10 min) and returns a uniform non-enumerating HTTP `202`.\n- `POST /auth/password/reset` accepts either an OTP (`challenge_id` + `code`) or a single-use `ResetTicket` (`reset_ticket` consumed atomically via `consume_reset_ticket_atomic`), validates password policy, clears prior login & step-up lockouts, bumps `token_valid_after`, revokes all sessions, clears `suct_sso`, sends `password_reset_alert`, and logs `PASSWORD_RESET`.\n- `POST /auth/password/change` (authenticated) requires fresh step-up auth for privileged/MFA-enabled accounts, enforces separate `step_up_failed_count` lockout (5 failures / 300s), rejects reusing the current password (`password_unchanged`), revokes all sessions, sends `password_changed_alert`, and logs `PASSWORD_CHANGED`.',
    assumptions:
      '- Every user has access to at least one verified recovery contact (mobile or verified email) for self-service reset.',
    acceptanceCriteria: [
      {
        given:
          'A user verifies a `password_reset` OTP (10 min TTL) and submits a compliant new password',
        when:
          '`POST /auth/password/reset` succeeds',
        then:
          'Password is updated, prior login/step-up lockouts are cleared, all sessions are revoked, `suct_sso` is cleared, and `password_reset_alert` is sent'
      },
      {
        given:
          'A privileged or MFA-enabled user calls `POST /auth/password/change` with stale `auth_time`',
        when:
          '`ensure_step_up` runs',
        then:
          'FastAPI returns HTTP 403 `step_up_required` until the user completes `/auth/step-up`'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/auth/routes/profile.py` and `frontend/src/features/auth/pages/ForgotPassword.tsx`. IP rate limit: 10 req/min (`ip_rate_limit_password_reset_max`).',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-10',
    title: 'Primary Phone / Email Change & Re-Verification',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-AUTH-06',
    dependsOn: ['REQ-AUTH-12'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Session Lifecycle, Token Rotation & Contact Change (Sequence)',
    story:
      'Require fresh step-up auth plus OTP verification on the new contact, and send a security alert to the previous contact, before updating a user’s primary login phone or email.',
    rules:
      '- Both `POST /auth/me/contact/request` and `POST /auth/me/contact/verify` require fresh **step-up auth** (`ensure_step_up`).\n- Uniqueness check rejects any contact already linked to another member with HTTP `409 contact_in_use` and sends `contact_changed_alert` to the current contact.\n- Issues an OTP (`purpose="contact_change"`, 300s TTL) to the *new* phone/email; updates `primary_phone` / `email` and sets verified flag to `true` only after OTP succeeds.\n- Re-checks uniqueness at verify time to prevent race conditions, sends `contact_changed_alert` to the **old** contact, and logs `CONTACT_CHANGE_REQUESTED` / `CONTACT_CHANGED`.',
    assumptions:
      '- Every individual has a unique phone number and/or email belonging to only one Member ID.',
    acceptanceCriteria: [
      {
        given:
          'An authenticated member completes step-up auth and requests to change their primary phone or email',
        when:
          'They verify the OTP sent to the new contact',
        then:
          'The member record updates with the verified contact, the previous contact receives `contact_changed_alert`, and `CONTACT_CHANGED` is audited'
      },
      {
        given:
          'A member requests a change to a phone or email already linked to another account',
        when:
          '`POST /auth/me/contact/request` executes',
        then:
          'FastAPI returns HTTP 409 `contact_in_use`, leaves the other account untouched, and sends a security notice to the requester’s current contact'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/auth/routes/profile.py` (`request_contact_change`, `verify_contact_change`).',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-13',
    title: 'Account Deactivation (System Admin Only) & DPDP Record Retention',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'Implemented',
    parentId: 'REQ-AUTH-01',
    dependsOn: ['REQ-AUTH-11', 'REQ-AUTH-12', 'REQ-AUTHZ-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Account Deactivation (System Admin Only) & DPDP Retention (Sequence)',
    story:
      'Restrict online account deactivation strictly to System Admin (`SYSTEM_ADMIN`) — self-service deactivation is removed — while preserving statutory donation, 80G, and audit records under the DPDP Act.',
    rules:
      '- **Self-deactivation is removed:** there is no Danger Zone deactivation UI in the Member Dashboard and `POST /auth/me/deactivate` is removed.\n- **Admin-only deactivation:** account deactivation is performed exclusively by `SYSTEM_ADMIN` via the Governance Console (`/admin`), requiring fresh step-up auth (`auth_time <= 300s`).\n- Deactivating sets `members.is_active = false`, revokes all active sessions, bumps `token_valid_after`, and logs the action in `audit_logs`.\n- Never hard-deletes rows referenced by donation, 80G, financial, receipt, or `audit_logs` tables.',
    assumptions:
      '- Indian DPDP Act and Trust statutory accounting rules require retaining donor, 80G, financial, and audit ledger rows after an account is deactivated.',
    acceptanceCriteria: [
      {
        given:
          'Any signed-in user opens their Member Dashboard',
        when:
          'They inspect the account page',
        then:
          'No Danger Zone or self-deactivation button is displayed, and calling `POST /auth/me/deactivate` returns HTTP 404'
      },
      {
        given:
          'A `SYSTEM_ADMIN` deactivates a member account through the Governance Console',
        when:
          'The action completes',
        then:
          'The member’s login is disabled, active tokens/sessions are revoked immediately, the action is audited, and statutory records remain intact'
      }
    ],
    techNotes:
      'Removed `DangerZoneSection` from `suct-auth/frontend/src/features/dashboard/pages/Dashboard.tsx` and `POST /auth/me/deactivate` from `backend/app/auth/routes/profile.py`. Admin deactivation lives in `backend/app/admin/router.py`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-14',
    title: 'Audited Account Recovery Requests & Status Tracking',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'Implemented',
    parentId: 'REQ-AUTH-09',
    dependsOn: ['REQ-AUTH-02', 'REQ-AUTH-05', 'REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Authentication & Recovery Flow (Sequence)',
    story:
      'Provide an OTP-verified, non-enumerating self-service flow for members to submit `account_unlock` or `mfa_reset` requests into the Maker-Checker governance queue and track request status securely.',
    rules:
      '- `POST /auth/recovery/request` accepts `request_type` (`account_unlock` | `mfa_reset`), identifier, optional reason (500 chars), and alternate contact (200 chars); delivers OTP only to a verified contact (prefers typed channel, falls back to the other verified contact) and returns uniform HTTP `202`.\n- `POST /auth/recovery/verify` validates the OTP first, then checks whether action is actually needed (`no_action_needed` if already unlocked or MFA not enabled) so account state is never leaked prior to OTP proof.\n- Creates a `RecoveryRequest` (`REC-00001` reference, `recovery_request_ttl_seconds = 72h`, `token_hash = sha256(random_token(24))`), sends `recovery_request_recorded`, and logs `RECOVERY_REQUEST_CREATED`.\n- `POST /auth/recovery/status` looks up status strictly by hashed `tracking_token`, auto-marks overdue pending requests `EXPIRED`, and returns sanitized status (`pending_review`, `under_governance_review`, `approved`, `rejected`, `expired`).',
    assumptions:
      '- Governance approval thresholds follow `recovery_standard_approvals = 1` and `recovery_privileged_approvals = 2` (`approval_ttl_seconds = 7 days`).',
    acceptanceCriteria: [
      {
        given:
          'A locked or MFA-locked user submits `POST /auth/recovery/request`',
        when:
          'They verify the OTP via `POST /auth/recovery/verify`',
        then:
          'A `RecoveryRequest` (`REC-xxxxx`) is created in `PENDING` state with a one-time hashed tracking token and `recovery_request_recorded` is sent'
      },
      {
        given:
          'An unauthenticated caller submits `POST /auth/recovery/request` for a non-existent or already-unlocked account',
        when:
          'The request returns',
        then:
          'The HTTP 202 response shape is identical and reveals no account state prior to OTP verification'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/auth/routes/recovery.py` and `frontend/src/features/auth/pages/RecoveryRequest.tsx`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-AUTH-15',
    title: 'Self-Service Email Verification, Profile & Role/Permission Catalog APIs',
    area: '5. Shared Platform Services',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'Implemented',
    parentId: 'REQ-AUTH-01',
    dependsOn: ['REQ-AUTH-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Authentication & Recovery Flow (Sequence)',
    story:
      'Expose authenticated self-service endpoints for profile viewing/editing, bound email verification OTPs, and live DB-backed role/permission catalog discovery.',
    rules:
      '- `GET /auth/me` returns the authenticated member profile, active roles, role labels, and effective permissions.\n- `PATCH /auth/me` updates `first_name` (non-empty) and `last_name` and logs `PROFILE_UPDATED`.\n- `POST /auth/email/resend` (HTTP `202`, IP rate-limited) sends an `email_verify` OTP for an unverified email on the profile; `POST /auth/email/verify` validates both `challenge.member_id == ctx.member.id` and `challenge.target == ctx.member.email` (defense-in-depth against stale codes), sets `email_verified = true`, and logs `EMAIL_VERIFIED`.\n- `GET /auth/roles` and `GET /auth/permissions` expose the live DB-backed RBAC catalog (`SYSTEM_ADMIN` dynamically receives all active permissions).',
    assumptions:
      '- Email addresses verified via `/auth/email/verify` become eligible for Email OTP login (`REQ-AUTH-02`) and account recovery notifications.',
    acceptanceCriteria: [
      {
        given:
          'A signed-in member changes their email or receives an older verification code',
        when:
          'They submit the old code to `POST /auth/email/verify`',
        then:
          'FastAPI rejects it with HTTP 400 `invalid_code` because `challenge.target != ctx.member.email`'
      },
      {
        given:
          'A signed-in member calls `GET /auth/me`, `GET /auth/roles`, or `GET /auth/permissions`',
        when:
          'The JWT and session pass validation',
        then:
          'FastAPI returns live roles, labels, and effective permissions from the database'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/auth/routes/profile.py` and `suct-auth/backend/app/core/rbac.py`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-MEM-01',
    title: 'Unified Member Hub & Cross-Area Lifecycle (Single Source of Truth)',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: null,
    dependsOn: ['REQ-PLAT-02', 'REQ-AUTH-06'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'SUCT Member & Role Lifecycle (BA State Diagram)',
    story:
      'Establish `MEMBERS` as the Single Source of Truth across all 14 Management Areas so every Trustee, Staff member, Donor, Volunteer, Campus Visitor, and Programme Participant shares one unified `member_id` and can hold any combination of roles and activities.',
    rules:
      '- Universal Person Rule (`1 Human = 1 member_id`): Every individual interacting with SUCT across Trust Governance (`3.1`), Programmes (`3.3`), Financial Management & Donations (`3.7`), Facility/Resource (`3.5`) and Front Desk (`3.6`), and Activity & Event Management (`3.4`) resolves to a single `MEMBERS` row (`SUCT-MEM-YYYY-NNNN`).\n- Composite Multi-Area Participation: One `MEMBERS` record may simultaneously hold multiple Keycloak login roles (`TRUSTEE`, `FINANCE_ADMIN`, `<PROG>_LEAD`, etc.) AND multiple cross-area associations/seva activities without creating duplicate profiles.\n- Pre-Approval Applicant Boundary: Unapproved Thulir applicants remain solely in `THULIR_APPLICATIONS` (`member_id = NULL` unless already a member) until final `Enrolled` (`REQ-THULIR-02`), keeping `MEMBERS` clean of rejected applications.\n- Single Role Store (`REQ-PLAT-02`): Portal login permissions live exclusively in Keycloak `realm_access.roles` via `MEMBERS.keycloak_sub` (no duplicate `member_roles` table in MariaDB).',
    assumptions:
      '- Every individual has a unique primary `+91` phone number (`1 phone = 1 Member ID`), and offline walk-ins/donors/volunteers exist in `MEMBERS` with `keycloak_sub = NULL` until their first verified portal login.',
    acceptanceCriteria: [
      {
        given:
          'An individual is already a Donor and Kosalai volunteer in `MEMBERS`',
        when:
          'They are later granted `TRUSTEE` or `THULIR_COORDINATOR` in Keycloak and participate in Spiritual events',
        then:
          'All donations, seva logs, roles, and event attendances link to their single existing `member_id` without creating a second profile'
      },
      {
        given:
          'A new student submits a Thulir scholarship application on `suct.in/thulir` and is later `Rejected`',
        when:
          'Their application closes as `Rejected`',
        then:
          'No row is created in `MEMBERS` or Keycloak (unless they independently donated or registered as a member)'
      }
    ],
    techNotes:
      'Root entity: `MEMBERS` (`member_code`, `unique_uuid`, `keycloak_sub` nullable UK, `primary_phone` UK).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-MEM-02',
    title: 'Member Relationships, Cross-Area Associations & Seva Tags',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-MEM-01',
    dependsOn: ['REQ-MEM-01', 'REQ-AUTHZ-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Member, Roles & Cross-Programme Schema (ER Diagram)',
    story:
      'Model universal Member-to-Member relationships, Member-to-Management-Area composite associations, and non-login volunteering/seva tags in MariaDB so any cross-programme or interpersonal relationship is cleanly tracked.',
    rules:
      '- Core Schema (3 MariaDB Tables in `3.2`):\n  1. `MEMBERS`: Core identity, contact (`primary_phone`, `alternate_phone`, `email`), `AES-256-GCM` encrypted address, masked Aadhaar (`XXXX-XXXX-1234`) + `aadhaar_hmac` blind index, `is_volunteer`, `communication_preferences`, `is_active`, and `token_valid_after`.\n  2. `MEMBER_RELATIONSHIPS`: Links `member_id` ↔ `related_member_id` with `relationship_type` (`PARENT_OF | CHILD_OF | SPOUSE_OF | SIBLING_OF | GUARDIAN_OF | MENTOR_OF | REFEREE_OF | EMERGENCY_CONTACT`), optional `scope_area` (`TRUST | THULIR | GURUKULAM | KOSALAI | NULL`), `is_active`, and `notes`.\n  3. `MEMBER_ASSOCIATIONS`: Composite link connecting `member_id` to any of the 14 `management_area`s with `association_type` (`TRUSTEE | STAFF | LEAD | COORDINATOR | VOLUNTEER | STUDENT | PARTICIPANT | DONOR | VISITOR | GUEST | MENTOR`), optional `entity_type`/`entity_id`, `is_active`, `started_at`, and `ended_at`.\n  4. `MEMBER_VOLUNTEER_ACTIVITIES`: Non-login seva/volunteering tags (`THULIR_FIELD_VISIT | KOSALAI_SEVA | SPIRITUAL_SEVA | AMUTHA_BHOJANAM_SEVA | GURUKULAM_SUPPORT | EVENT_SUPPORT`) for task routing via `NotificationService`.\n- Cross-Programme FK Integrity: All domain tables (`DONATIONS`, `THULIR_STUDENTS`, `GURUKULAM_ENROLLMENTS`, `SPIRITUAL_PARTICIPATIONS`, `AMUTHA_BHOJANAM_PARTICIPATIONS`, `KOSALAI_SEVA_LOGS`, `MAGARAGAM_VISITS_BOOKINGS`, `APPROVAL_REQUESTS`, `NOTIFICATION_LOGS`, `USER_PUSH_TOKENS`, `AUDIT_LOGS`) reference `MEMBERS.id`.',
    assumptions:
      '- Member-to-Member links and cross-area associations are not limited to Thulir and apply uniformly across all SUCT programmes and Trust operations.',
    acceptanceCriteria: [
      {
        given:
          'Member A is a Thulir Alumnus (`THULIR_STUDENTS`), a Donor (`DONATIONS`), and a Kosalai volunteer (`KOSALAI_SEVA`)',
        when:
          'Member A is also linked as `MENTOR_OF` Member B (a new Thulir scholar) and `PARENT_OF` Member C',
        then:
          '`MEMBER_ASSOCIATIONS` records all area participations and `MEMBER_RELATIONSHIPS` records both interpersonal links without duplicating `MEMBERS`'
      },
      {
        given:
          'A `MEMBER_ASSOCIATIONS` or `MEMBER_RELATIONSHIPS` row references a member that does not exist, or repeats an existing active link',
        when:
          'The row is inserted',
        then:
          'The foreign key rejects the orphan row and the duplicate active link is not created, with no change to `MEMBERS`'
      }
    ],
    techNotes:
      'Indexed composite queries on `member_associations(member_id, management_area, is_active)` and `member_relationships(member_id, related_member_id, relationship_type)`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-MEM-03',
    title: 'Member 360° Unified Profile, Cross-Area Timeline & Duplicate Merge',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-MEM-02',
    dependsOn: ['REQ-MEM-02', 'REQ-AUTHZ-03', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Member, Roles & Cross-Programme Schema (ER Diagram)',
    story:
      'Provide authorized staff a unified Member 360° profile aggregating cross-area history, relationships, and notifications, plus a Maker-Checker duplicate-member merge workflow when offline records collide.',
    rules:
      '- Member 360° Read View (`admin.suct.in` / self-view in `portal.suct.in`): Aggregate a single `member_id`’s profile, `MEMBER_ASSOCIATIONS` across all 14 areas, `MEMBER_RELATIONSHIPS`, Donations & 80G receipts, Programme enrolments/seva, Campus visits, and `NOTIFICATION_LOGS` (filtered by caller’s RBAC visibility, e.g., Coordinators see only their assigned programme scope).\n- Maker-Checker Duplicate Merge: When an offline walk-in/cash-donor record collides with an existing `MEMBERS` row (`REQ-AUTH-06`), `MAGARAGAM_MANAGER` (Maker) submits a merge request in `APPROVAL_REQUESTS` (`action_type = MEMBER_MERGE`); `HEAD_TRUSTEE` or `TRUSTEE` (Checker, `maker != checker`) approves.\n- Transactional Re-Pointing: On approval, FastAPI atomically re-points all child FKs (`DONATIONS`, `MEMBER_RELATIONSHIPS`, `MEMBER_ASSOCIATIONS`, `MEMBER_VOLUNTEER_ACTIVITIES`, `NOTIFICATION_LOGS`, programme tables) to the surviving `member_id`, deactivates the merged duplicate, logs `MEMBER_MERGED` to `audit_logs`, and notifies the member.',
    assumptions:
      '- Duplicate member merges are rare exception workflows requiring two-person Trustee oversight to protect financial 80G and audit integrity.',
    acceptanceCriteria: [
      {
        given:
          'Two `MEMBERS` rows exist for the same person due to an offline cash donation with a typo in phone/email',
        when:
          'MAGARAGAM_MANAGER initiates `MEMBER_MERGE` and HEAD_TRUSTEE approves it',
        then:
          'All donations, relationships, and programme associations move transactionally to the surviving `member_id`, the duplicate is deactivated, and `audit_logs` records the merge'
      },
      {
        given:
          'HEAD_TRUSTEE or MAGARAGAM_MANAGER opens a member’s 360° profile',
        when:
          'FastAPI queries `MEMBERS` and its linked tables',
        then:
          'The UI renders Donations, Relationships, Seva tags, and Programme participations in one unified timeline without exposing restricted PII to unauthorized roles'
      }
    ],
    techNotes:
      'FastAPI endpoint `GET /api/v1/members/{member_id}/360` with RBAC field projection; transactional merge service.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-THULIR-01',
    title: 'Thulir Scholarship & Education Support Lifecycle',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: '',
    dependsOn: ['REQ-AUTH-06', 'REQ-AUTHZ-02', 'REQ-AUTHZ-03', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Scholarship End-to-End Overview (L1)',
    story:
      'Manage the complete Thulir scholarship journey—from public OTP-verified application submission and document upload through screening, field visit, interview, and direct final decision (`Accepted`, `Not Accepted`, or `Withdrawn`), plus post-acceptance student lifecycle tracking.',
    rules:
      '- Public applicants apply and track on `/thulir/apply` and `/thulir/status` (`<ThulirPublic />`) with **no member portal login required** (OTP-gated only; never redirects to `/login` or `/app`).\n- Simplified recruitment state machine (`REQ-THULIR-02`): `Submitted` → `Shortlisted` → `FieldVisitScheduled` → `FieldVisited` → `InterviewScheduled` → `Interviewed` → (`Waitlisted` optional) → **`Accepted`** | **`Not Accepted`** *(we reject)* | **`Withdrawn`** *(applicant withdraws)*. Recommendation, Trustee maker-checker approval, post-interview Rejection Checker, and Offer Acceptance were removed from the recruitment flow.\n- Legacy statuses (`Recommended`, `Approved`, `Enrolled`, `Rejected`, `OfferExpired`) are migrated idempotently at API startup via `migrate_application_statuses`.\n- On **`Accepted`**, the system provisions/links the member record, issues `thulir_id`, grants `THULIR_STUDENT`, and starts the student lifecycle (`Studying`, `Studying_Self_Funded`, `Discontinued`, `Completed`, `JobSearch`, `Working`).',
    assumptions:
      '- Thulir is open to UG students only with preference for government colleges. Each applicant verifies a unique mobile number (SMS) or email address via OTP before entering the wizard (or continues without OTP when both `EMAIL_ENABLED` and `SMS_ENABLED` are false).',
    acceptanceCriteria: [
      {
        given:
          'A public visitor opens `/thulir/apply` (signed out or signed in)',
        when:
          'They complete OTP verification, fill all 4 wizard sections, attach mandatory Aadhaar, accept Terms, and submit',
        then:
          'A `Submitted` application is created with a reference number and scoped tracker token, without redirecting to `/login` or `/app`'
      },
      {
        given:
          'An application completes screening, field visit, and interview',
        when:
          'The Thulir Lead decides `Accept` (directly or from `Waitlisted`)',
        then:
          'The application moves to `Accepted`, provisions/links the member and `thulir_id`, and no separate Trustee approval or Offer Acceptance step is required'
      },
      {
        given:
          'Staff reject an application at any stage, or the applicant withdraws',
        when:
          'The terminal action commits',
        then:
          'Staff rejection records `NotAccepted` (displayed as `Not Accepted`); applicant withdrawal records `Withdrawn`; no `thulir_id` or `THULIR_STUDENT` role is issued'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/programmes/thulir/router.py`, `backend/app/workflow/definitions/thulir-application-recruitment-fixed.bpmn`, and `frontend/src/features/thulir/`. Terminal states: `Accepted`, `NotAccepted`, `Withdrawn`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-THULIR-17',
    title: 'Thulir Programme Roles, Responsibilities & Access Boundaries',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-THULIR-01',
    dependsOn: ['REQ-AUTHZ-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir & Programme Roles & Responsibilities (L2)',
    story:
      'Define every Keycloak role, non-role participant tag, and cross-cutting governance/finance role involved in the Thulir programme along with their exact responsibilities and boundaries.',
    rules:
      '- Keycloak Thulir Roles (4 Roles under Thulir):\n  - `THULIR_LEAD`: Full Thulir operations, interview/waitlist decisions, Maker for `Recommended`->`Approved` (`Enrolled`) and `Discontinued`, fee verification, and alumni mentorship matching. Cannot self-approve `Enrolled`/`Discontinued` or disburse payouts. Confirms each Field Visitor holds an active scoped `THULIR_FIELD_VISITOR` account before assignment.\n  - `THULIR_COORDINATOR`: Screening/shortlisting, Field Visit scheduling & `THULIR_FIELD_VISITOR` assignment, proxy entry (`FieldVisited`, colleges/fees/alumni), overdue Termination Review (cancel or escalate), and Thulir operational dashboards. Cannot set `Recommended` or finalize `Enrolled`, and cannot initiate payouts.\n  - `THULIR_FIELD_VISITOR`: Keycloak role under Thulir scoped by FastAPI strictly to assigned `FieldVisitScheduled` application(s) via 1-time link; views single application and submits evaluation (`410 Gone` on submit/stage exit).\n  - `THULIR_STUDENT` (`portal.suct.in`): Unlocked only after the application reaches `Enrolled`; scholar/alumni self-service for colleges, expected/paid fee receipts, status tracking, and alumni employment/location/skills/mentorship updates.\n- Non-Keycloak Participant:\n  - `Applicant` (`suct.in/thulir` & `/thulir/status`): Submits 5-tab wizard + docs + Phone OTP, receives `application_no`, and tracks `In Progress` / `Approved` / `Rejected` via `application_no` + Email/Phone OTP (no Keycloak account or `portal.suct.in` login until `Enrolled`).\n- Cross-Cutting Trust & Finance Roles (`MFA Required`):\n  - `HEAD_TRUSTEE` / `TRUSTEE` (Checker): Final Step-Up MFA approval for `Recommended`->`Approved` (`Enrolled`), `Discontinued`, and fee payouts (`maker_id != checker_id`).\n  - `FINANCE_ADMIN` (Maker): Initiates verified fee payouts (`STUDENT` or `COLLEGE`) and views fund forecasts.\n  - `AUDITOR` (Read-Only): Audits Thulir fee ledger, receipts, and `audit_logs`.\n  - `SYSTEM_ADMIN` (Tech Only): Role provisioning (including scoped `THULIR_FIELD_VISITOR` accounts) and one-time legacy bulk import CLI (`REQ-THULIR-14`); cannot approve scholarships or payouts.',
    assumptions:
      '- Grouping `THULIR_LEAD`, `THULIR_COORDINATOR`, `THULIR_FIELD_VISITOR`, and `THULIR_STUDENT` under Thulir in Keycloak while keeping Applicants on `suct.in/thulir/status` avoids scattering programme permissions into `MEMBER` or creating Keycloak accounts for unapproved applicants.',
    acceptanceCriteria: [
      {
        given:
          'An administrator provisions Thulir staff, field visitors, and enrolled scholars in Keycloak',
        when:
          'Roles are assigned per `REQ-AUTHZ-02`',
        then:
          'Only the 4 Thulir roles (`THULIR_LEAD`, `THULIR_COORDINATOR`, `THULIR_FIELD_VISITOR`, `THULIR_STUDENT`) are provisioned under Thulir in Keycloak, while Applicants use `suct.in/thulir/status` without a Keycloak account'
      },
      {
        given:
          'THULIR_COORDINATOR, FINANCE_ADMIN, or SYSTEM_ADMIN attempts an action outside their Thulir boundary',
        when:
          'FastAPI evaluates RBAC + Maker-Checker',
        then:
          'Self-approval, unauthorized payout initiation, or unauthorized scholarship approval is rejected with HTTP 403 Forbidden'
      }
    ],
    techNotes:
      'Keycloak roles under Thulir: `THULIR_LEAD`, `THULIR_COORDINATOR`, `THULIR_FIELD_VISITOR`, `THULIR_STUDENT` (Applicants have no Keycloak account).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-THULIR-02',
    title: 'Thulir Application Portal, Status Tracker & Recruitment State Machine (Submitted to Accepted)',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-THULIR-01',
    dependsOn: ['REQ-THULIR-17', 'REQ-AUTH-07', 'REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Application Process (Recruitment State Flow)',
    story:
      'Allow Thulir applicants to apply via a 4-step public wizard on `/thulir/apply` (OTP-gated) and track progress, withdraw, upload requested documents, or resubmit edits on `/thulir/status` without creating a member portal login.',
    rules:
      '- **Public Shell & Navigation (`/thulir/apply` & `/thulir/status`):** Unified `<ThulirPublic />` view with programme flyer on the left and **Apply Scholarship** / **Track Application** tabs on the right (keeps both mounted to preserve unsaved state). Header brand links to `/thulir/apply`; Home icon opens `https://suct.in` in a new tab; **zero redirects to `/login` or `/app`**.\n- **Active Recruitment States (`ACTIVE_APPLICATION_STATUSES`):** `Submitted`, `PhoneVerified`, `Shortlisted`, `FieldVisitScheduled`, `FieldVisited`, `InterviewScheduled`, `Interviewed`, `Waitlisted`. Unsubmitted draft states: `Draft`, `Saved` (30-day TTL, refreshed on every save/upload; upload ticket TTL: `3600s`). Queue ageing flag: `OVERDUE_AFTER_DAYS = 7`.\n- **3 Terminal Business States (`TERMINAL_APPLICATION_STATUSES`):**\n  1. **`Accepted`** — Staff approves (Lead decision, directly or from `Waitlisted`). Provisions/links member record, issues `thulir_id` + `THULIR_STUDENT` role.\n  2. **`NotAccepted`** *(displayed as **Not Accepted**)* — Staff rejects at any active stage (direct decision; no Trustee confirmation required).\n  3. **`Withdrawn`** — Applicant withdraws via `POST /thulir/tracker/applications/{app_id}/withdraw` (requires remark + typed `"withdraw"` confirmation in UI).\n- **Legacy Migration:** Startup `migrate_application_statuses` maps `Recommended` / `Approved` → `Interviewed`, `Enrolled` → `Accepted`, `Rejected` / `OfferExpired` → `NotAccepted`.\n- **Public Tracker Endpoints:** `POST /thulir/tracker/request-otp`, `/tracker/verify`, `/tracker/session`, `/tracker/applications/{app_id}/withdraw`, `/tracker/applications/{app_id}/documents`, and `/tracker/applications/{app_id}/edit-data`, `/edit-request`, `/edit-resubmit`.',
    assumptions:
      '- Public Thulir APIs use `auth: false` and scoped verification/tracker tokens; duplicate active applications are blocked at OTP verification and submit time.',
    acceptanceCriteria: [
      {
        given:
          'A visitor (signed out or signed in) opens `/thulir/apply` or `/thulir/status`',
        when:
          'They navigate tabs, close the tracker gate, or click the header brand',
        then:
          'They remain strictly within `/thulir/apply` and `/thulir/status` and are never redirected to `/login` or `/app`'
      },
      {
        given:
          'An applicant completes submission on `/thulir/apply`',
        when:
          'They click **Track my application** (`/thulir/status?app=<trackingId>`)',
        then:
          'The scoped `trackerToken` handed off from submission opens their tracker session without requiring a second OTP'
      },
      {
        given:
          'An applicant wants to withdraw an active application on `/thulir/status`',
        when:
          'They enter a reason and type `"withdraw"` to confirm',
        then:
          '`POST /thulir/tracker/applications/{app_id}/withdraw` transitions the application to `Withdrawn`'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/programmes/thulir/router.py` (`APPLICATION_STATUSES`, `TERMINAL_APPLICATION_STATUSES`), `frontend/src/features/thulir/pages/ThulirPublic.tsx`, `ThulirApply.tsx`, and `ThulirStatus.tsx`. Verified E2E in `frontend/e2e/thulir-status.spec.ts` (`Thulir public navigation stays public`).',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-THULIR-16',
    title: 'Thulir Data Privacy, Performance, Accessibility & Operational Constraints',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Non-Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-THULIR-01',
    dependsOn: ['REQ-PLAT-04', 'REQ-THULIR-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir & Member Database Schema (ER Diagram)',
    story:
      'Enforce Thulir-specific privacy, performance, mobile accessibility, and domain constraints so rural students on low-bandwidth phones can apply smoothly while sensitive family/financial/Aadhaar data stays strictly protected.',
    rules:
      '- Domain Constraints: Eligible for **UG Courses only** with preference for **Government colleges**; maximum **1 active application per person per intake cycle**, enforced on the verified phone plus the Aadhaar blind index (`thulir_applications.aadhaar_hmac`), so changing a phone number cannot create a second concurrent application; zero hard-deletes of enrolled student, fee disbursement, or audit rows.\n- Data Privacy & Auditability: Never log raw Aadhaar, bank account numbers, passwords, or OTPs; mask Aadhaar (`XXXX-XXXX-1234`) in UI/exports; log every staff view/download of applicant Aadhaar or Income Certificates to `audit_logs`.\n- Performance & Low-Bandwidth Mobile UX: `suct.in/thulir` and `portal.suct.in` must be responsive for 360px mobile screens over 3G/4G connections with incremental tab draft saves; FastAPI list/filter queries for `thulir_applications`, `thulir_students`, and `thulir_alumni_employment` must be indexed (`status`, `district`, `cycle`, `thulir_id`, `country/state/city`) for `< 300ms` p95 response.',
    assumptions:
      '- Most Thulir applicants access `suct.in/thulir` and `suct.in/thulir/status` (and enrolled `THULIR_STUDENT` scholars access `portal.suct.in`) from entry-level Android smartphones on variable mobile networks.\n- Every staff view of sensitive student documents must be attributable in `audit_logs` under Indian DPDP Act 2023 accountability.',
    acceptanceCriteria: [
      {
        given:
          'An applicant opens `suct.in/thulir` or `suct.in/thulir/status` (or an enrolled `THULIR_STUDENT` opens `portal.suct.in`) on a 360px mobile viewport',
        when:
          'They fill tabs and upload documents',
        then:
          'All 5 tabs, bilingual English/Tamil terms, and upload controls render cleanly without horizontal overflow'
      },
      {
        given:
          'THULIR_COORDINATOR opens an applicant’s Aadhaar or Income Certificate in `admin.suct.in`',
        when:
          'FastAPI streams the private S3 document',
        then:
          'An immutable read event is appended to `audit_logs` and no raw Aadhaar/bank secrets appear in application logs'
      },
      {
        given:
          'The same person submits a second application in one cycle with a different phone number but the same Aadhaar document',
        when:
          'FastAPI validates the application against `aadhaar_hmac`',
        then:
          'The duplicate is blocked with a clear message and the attempt is written to `audit_logs`'
      }
    ],
    techNotes:
      'DB indexes on `thulir_applications(status, district, cycle)`, `thulir_students(status)`, `thulir_alumni_employment(country, state, city)`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-THULIR-05',
    title: '4-Step Thulir Application Wizard, OTP Gate, UG Eligibility & 30-Day Draft Persistence',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-THULIR-02',
    dependsOn: ['REQ-THULIR-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Application Process (Recruitment State Flow)',
    story:
      'Guide applicants through an instructions card, OTP contact-verification gate, and 4-tab wizard with UG eligibility rules, server-side 30-day draft persistence, and verified-contact change support.',
    rules:
      '- **Entry Flow:** Instructions card (`Start application`) → OTP verification modal (`POST /thulir/apply/request-otp`, `/verify-otp`, or `/skip-verification` when both `EMAIL_ENABLED` and `SMS_ENABLED` are false; channel flags read from `GET /thulir/config`).\n- **4-Tab Wizard (`APPLY_STEPS`):** (1) `Personal & Education`, (2) `Family Details`, (3) `Scholarship & Others`, (4) `Documents`.\n- **Progressive Unlock (`maxStep`):** Resumed drafts unlock every consecutive tab that validates cleanly; completed tabs stay clickable in both directions.\n- **Server-Side Draft Persistence:** `POST /thulir/applications/saved`, `PUT /thulir/applications/saved/{app_id}`, and `GET /thulir/applications/saved/latest`. Drafts stay resumable for **30 days** (`SAVED_DRAFT_TTL_SECONDS = 30 * 24 * 3600`); every save/upload refreshes TTL. Upload token TTL: `3600s`. Tab-scoped OTP identity is stored in `sessionStorage` (`suct.thulir.apply.otp`); legacy `localStorage` draft caches are cleared automatically.\n- **In-Place Contact Change:** Verified mobile/email is locked with a `Change` button that runs OTP verification on the new contact and migrates the saved draft via `POST /thulir/applications/saved/{app_id}/change-contact` (with conflict detection if the new contact already owns a draft or active application).\n- **Known Audit Note:** Wizard `step` is currently in React state only (not synced to URL history), active tab click triggers reset, and `next()` saves before returning on validation errors.',
    assumptions:
      '- Verified applicants may resume partial applications from any device by re-verifying the same mobile/email via OTP.',
    acceptanceCriteria: [
      {
        given:
          'An applicant verifies their mobile/email via OTP and saves partial edits',
        when:
          'They reload `/thulir/apply` in the same tab (or re-verify the same contact later within 30 days)',
        then:
          'The server-side Saved draft and uploaded file metadata are restored with `maxStep` unlocked across valid tabs'
      },
      {
        given:
          'An applicant clicks `Change` beside their verified mobile/email and verifies a new unused contact',
        when:
          '`POST /thulir/applications/saved/{app_id}/change-contact` succeeds',
        then:
          'The saved draft and uploaded documents stay intact under the newly verified contact'
      },
      {
        given:
          'An applicant submits the wizard',
        when:
          'The confirmation screen renders',
        then:
          'The applicant sees their reference/application number and can download the submitted application PDF (`POST /thulir/apply/application.pdf` / `GET /thulir/applications/{id}/application.pdf`), start another application, or jump to `/thulir/status?app=<trackingId>`'
      }
    ],
    techNotes:
      'Implemented in `suct-auth/frontend/src/features/thulir/pages/ThulirApply.tsx`, `applyValidation.ts`, `otp-config.ts`, and `backend/app/programmes/thulir/router.py`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-THULIR-06',
    title: 'Thulir Applicant Personal, Address (PIN Lookup) & Academic History Schema',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-THULIR-02',
    dependsOn: ['REQ-THULIR-05'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Application Process (Recruitment State Flow)',
    story:
      'Capture applicant identity, structured residential and parent/guardian addresses with PIN code & location lookup, and SSLC/HSC/college academic history in Tab 1 (`Personal & Education`).',
    rules:
      '- **Personal Information (`validateStep(0)`):**\n  - `First name *` & `Last name *`: required, max `120` chars.\n  - `Date of birth *`: valid past date (`>= 01-Jan-1900`, `<= today`).\n  - `Gender *`: required (`GENDER_OPTIONS`).\n  - `Primary mobile *`: Indian 10-digit mobile (`^[6-9]\\d{9}$`); locked with `Change` button when SMS-verified.\n  - `Alternate mobile`: optional, validated as 10-digit Indian mobile if provided.\n  - `Email *`: required valid email address in current wizard (`validateStep(0)`); locked with `Change` button when email-verified.\n- **Structured Addresses (`AddressPicker` + `PincodePicker`):**\n  - Backed by `GET /thulir/pincodes/{pincode}`, `/thulir/pincodes`, `/thulir/pincodes/facets`, and `/thulir/locations` (`auth: false`).\n  - `Residential address *`: requires Line 1, Post Office, 6-digit PIN, District, and State/UT.\n  - `Parent / guardian address`: optional as a block, but complete if started; includes **Same as residential address** copy helper.\n- **Academic History:**\n  - `SSLC school *` & `SSLC % *` (`0–100`, `hardMax=100`).\n  - `HSC school *` & `HSC % *` (`0–100`, `hardMax=100`).\n  - `College` (optional, via AISHE `CollegePicker` backed by `GET /thulir/colleges` & `/colleges/facets`) & `College %` (optional, `0–100`).',
    assumptions:
      '- Legacy free-text `address` and `parentAddress` strings are composed automatically from structured fields for backward compatibility.',
    acceptanceCriteria: [
      {
        given:
          'An applicant enters a valid 6-digit Indian PIN code',
        when:
          '`AddressPicker` calls `GET /thulir/pincodes/{pincode}`',
        then:
          'Post office, district, and state fields auto-populate with manual fallback still available'
      },
      {
        given:
          'An applicant leaves a required personal, residential address, or SSLC/HSC field blank (or enters marks outside `0–100`)',
        when:
          'They click `Continue`',
        then:
          'Validation lists the exact errors in a focusable alert banner and prevents advancing to Tab 2'
      }
    ],
    techNotes:
      'Implemented in `ThulirApply.tsx`, `applyValidation.ts`, `AddressPicker.tsx`, `PincodePicker.tsx`, and `CollegePicker.tsx`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-THULIR-07',
    title: 'Thulir Family, Guardian & Repeatable Sibling Financial Details',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-THULIR-02',
    dependsOn: ['REQ-THULIR-05'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Application Process (Recruitment State Flow)',
    story:
      'Collect parent status/occupation/annual income, a dynamic repeatable siblings table (including existing SUCT scholarship flag), and required guardian contact details in Tab 2 (`Family Details`).',
    rules:
      '- **Parents (Father & Mother):**\n  - `Father\'s name *` & `Mother\'s name *` required; `Occupation` optional.\n  - `Status` (`LIVING_STATUS`: default `Living`) → conditionally enables `With family?` (`Yes`/`No`) → conditionally enables `Annual income (₹)` (`0` to `MAX_ANNUAL_INCOME = 10,000,000`). Disabled dependent fields reset/hold income as `0`.\n- **Repeatable Siblings Table (`0..MAX_SIBLINGS`):**\n  - Columns: `S. No.`, `Name`, `Occupation`, `Living with family?`, `SUCT scholarship availed?` (`supportedBySuct`), `Annual income (₹)` (disabled when not living with family), remove button.\n  - If any editable detail is entered on a row (`siblingHasDetails`), `Name` becomes required; income validated `0..10,000,000` when `Living with family = Yes`.\n- **Guardian Information (required):**\n  - `Guardian name *` & `Guardian mobile *` (validated 10-digit Indian mobile).',
    assumptions:
      '- Parent/sibling rows with `Living with family != Yes` keep annual income `0` so household income calculations stay deterministic.',
    acceptanceCriteria: [
      {
        given:
          'An applicant sets Father or Mother status to non-`Living` (or `With family? = No`)',
        when:
          'The form updates',
        then:
          'Dependent fields disable and annual income is normalized to `0`'
      },
      {
        given:
          'An applicant adds a sibling row with occupation/SUCT flag but leaves `Name` blank',
        when:
          'Tab 2 validation runs',
        then:
          'Validation blocks advancing with `Sibling N name is required when other details are entered.`'
      }
    ],
    techNotes:
      'Implemented in `ThulirApply.tsx` (step `1`) and `applyValidation.ts` (`siblingHasDetails`, `MAX_ANNUAL_INCOME`).',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-THULIR-08',
    title: 'Thulir Scholarship Preferences, Reservations, Assets & Referee Capture',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-THULIR-02',
    dependsOn: ['REQ-THULIR-05'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Application Process (Recruitment State Flow)',
    story:
      'Capture preferred college (AISHE lookup), UG course & annual fee, admission & Tamil Nadu 7.5%/First Graduate eligibility, household assets, referee contact, personal statements, and discovery source in Tab 3 (`Scholarship & Others`).',
    rules:
      '- **Course & Fee:** `Preferred college *` (`CollegePicker` AISHE search/facets), `Course *`, `Level *` (must be `UG`), `Expected annual fee (₹) *` (`>= 0`), optional `College type`, `Year of study`, and `Completion` (`MonthYearInput`, `MMM-YYYY` format).\n- **Admission & Eligibility (`YES_NO`):** Admission received, Waiting for counselling, First graduate, First graduate certificate, 7.5% reservation (with info tooltip explaining TN Govt school rule), and 7.5% certificate.\n- **Household Assets:** Checkboxes for own house, own agricultural land, and own vehicle.\n- **Referee & Other Details:** `Referee name *`, `Referee mobile *` (10-digit Indian mobile), optional `Referee affiliation` (`REFEREE_AFFILIATIONS`).\n- **Statements & Conditionals:** Course motivation, Special skills, Achievements; `Volunteered for any social cause?` (reveals optional details when `Yes`); `Working part-time?` (reveals **required** details when `Yes`); `How did you hear about Thulir? *` (reveals **required** description when `Other`).',
    assumptions:
      '- `courseLevel` is restricted to `UG` in both validation and submission payload (`courseLevel: \'UG\'`).',
    acceptanceCriteria: [
      {
        given:
          'An applicant selects `Working part-time? = Yes` or `How did you hear about Thulir? = Other`',
        when:
          'They leave the conditional details input blank and click `Continue`',
        then:
          'Validation blocks advancing and highlights the missing conditional detail'
      },
      {
        given:
          'An applicant opens the `Preferred college` lookup popup',
        when:
          'They search and select an institution from AISHE facets',
        then:
          'The selected college name populates `preferredCollege` and persists in the draft'
      }
    ],
    techNotes:
      'Implemented in `ThulirApply.tsx` (step `2`), `applyValidation.ts`, `CollegePicker.tsx`, and `MonthYearInput.tsx`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-THULIR-09',
    title: 'Thulir Document Upload Constraints, Preview Review & Bilingual Terms/Consent',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-THULIR-02',
    dependsOn: ['REQ-THULIR-05', 'REQ-PLAT-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Application Process (Recruitment State Flow)',
    story:
      'Handle immediate per-file document uploads with client preparation/progress/retry/cancel, full application preview modal, and bilingual (English & Tamil) Terms & Conditions plus optional media consent before final submit in Tab 4 (`Documents`).',
    rules:
      '- **Document Checklist & Limits (`DOCUMENT_CHECKLIST`, `config.py`):**\n  - `Aadhaar Card` is **mandatory** and locked on.\n  - Maximum `MAX_CHECKLIST_ITEMS` checklist items.\n  - Standard documents (`pdf`, `jpg`, `jpeg`, `png`, `webp`): max **5 MB** each (`thulir_upload_max_bytes`), **20 MB** total (`thulir_total_upload_max_bytes`).\n  - `Passport Size Photo`: `jpg`/`jpeg` only (`PHOTO_TYPES`), max **1.5 MB** (`thulir_photo_max_bytes = 1,572,864`).\n- **Upload UX:** Selecting a file prepares it client-side (`prepareUploadFile`) and immediately uploads **one file per request** to `POST /thulir/applications/draft/{app_id}/documents` with live percentage progress, `Cancel upload` (AbortController), `Retry`, `Replace`, and `Remove`.\n- **Preview Modal:** **Preview your application** displays all 4 sections + document attachment statuses, with per-section **Edit** buttons jumping straight back to that tab.\n- **Bilingual Terms & Optional Media Consent:** Modal toggles between **English** (`TERMS_POINTS_EN`) and **தமிழ்** (`TERMS_POINTS_TA`). Mandatory `declaration` checkbox gates **Submit**; separate optional `mediaConsent` checkbox is persisted independently.\n- **Submit & Tracker Handoff:** `POST /thulir/applications/draft/{app_id}/submit` (or fallback `POST /thulir/applications`) uploads any un-uploaded files, submits the draft, clears local draft state, and persists `trackerToken` so post-submit tracking works without another OTP.',
    assumptions:
      '- Uploading each file immediately over a separate request ensures slow/dropped rural connections never lose files that already uploaded.',
    acceptanceCriteria: [
      {
        given:
          'An applicant selects a file on Tab 4 (`Documents`)',
        when:
          'Client preparation completes',
        then:
          'The file uploads immediately to the Saved draft with progress indicator, cancel, and retry controls'
      },
      {
        given:
          'An applicant opens the Terms & Conditions modal and toggles English ↔ தமிழ்',
        when:
          'They leave the declaration checkbox unchecked',
        then:
          'The **Submit** button stays disabled until the mandatory declaration is checked; `mediaConsent` remains optional'
      },
      {
        given:
          'Every selected document is attached (total ≤ 20 MB), validation passes, and declaration is checked',
        when:
          'The applicant clicks **Submit**',
        then:
          'The application transitions to `Submitted`, returns a reference/application number, enables PDF download, and hands a `trackerToken` to `/thulir/status`'
      }
    ],
    techNotes:
      'Implemented in `ThulirApply.tsx` (step `3`, Review & Terms modals), `uploads.ts`, `data.ts` (`TERMS_POINTS_EN`, `TERMS_POINTS_TA`), and `backend/app/programmes/thulir/router.py` (`POST /applications/draft/{app_id}/documents` & `/submit`).',
    owner: 'Surya',
    tags: ['Phase 1', 'Implemented'],
  },
  {
    id: 'REQ-THULIR-12',
    title: 'Thulir Field Visit Role (`THULIR_FIELD_VISITOR`) & One-Time Scoped Evaluation Link',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-THULIR-02',
    dependsOn: ['REQ-THULIR-02', 'REQ-THULIR-17'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Application End-to-End Notification Flow (L3 Sequence)',
    story:
      'Use the `THULIR_FIELD_VISITOR` Keycloak role under Thulir so Coordinators can assign vetted Field Visitors to a home visit and send each a unique, state-bound one-time URL to view that single application and submit an evaluation.',
    rules:
      '- Keycloak Role (`THULIR_FIELD_VISITOR`): Provisioned under Thulir in Keycloak (`REQ-THULIR-17`) instead of scattering Thulir permissions into `MEMBER`; FastAPI restricts `THULIR_FIELD_VISITOR` strictly to explicitly assigned `FieldVisitScheduled` application(s).\n- Visitor Account Provisioning: before a visitor can be assigned, `THULIR_COORDINATOR`/`THULIR_LEAD` must confirm the visitor has an active scoped `THULIR_FIELD_VISITOR` Keycloak account (provisioned by `SYSTEM_ADMIN` per `REQ-AUTHZ-06`); a visitor without an account can only be used through the Coordinator proxy path.\n- Per-Visitor One-Time Scoped Token (`thulir_field_visit_tokens`): When `THULIR_COORDINATOR` / `THULIR_LEAD` schedules `FieldVisitScheduled` and assigns one or more `THULIR_FIELD_VISITOR` members, FastAPI generates a separate cryptographically random token per assigned `member_id` (`token_hash`, `application_id`, `assigned_member_id`, `expire_on_submit` default `true`, `used_at`, `expires_at`) and sends it via WhatsApp/SMS/Push.\n- Identity & PII Protection: Opening the unique URL authenticates via Keycloak (`THULIR_FIELD_VISITOR`) and enforces `logged_in_member_id == assigned_member_id`, preventing forwarded links from exposing student Aadhaar/income details.\n- State-Bound & Burn-on-Submit Lockout: Access is strictly valid only while `thulir_applications.status == FieldVisitScheduled` (and `used_at IS NULL` when `expire_on_submit = true`). Submitting an evaluation burns **that visitor’s** token immediately while keeping the application in `FieldVisitScheduled` until `THULIR_COORDINATOR` reviews the evaluation(s) and advances to `FieldVisited` (which invalidates all remaining stage tokens with `410 Gone`).\n- Proxy Fallback: If a non-tech Field Visitor reports by phone, `THULIR_COORDINATOR` can still log `FieldVisited` in `admin.suct.in` (`REQ-THULIR-02`), which automatically invalidates unused tokens.',
    assumptions:
      '- Grouping `THULIR_FIELD_VISITOR` under Thulir in Keycloak while enforcing single-application, state-bound token scoping in FastAPI gives clean IAM governance and strict PII protection.\n- Field Visitors are provisioned in Keycloak before visit assignment, with `THULIR_COORDINATOR` proxy entry available for offline/non-tech visitors.\n- Keeping the application in `FieldVisitScheduled` until Coordinator review ensures that when 2 Field Visitors are assigned, the first submission does not prematurely lock out the second visitor.',
    acceptanceCriteria: [
      {
        given:
          'THULIR_COORDINATOR assigns two `THULIR_FIELD_VISITOR` users to a `FieldVisitScheduled` application',
        when:
          'Tokens are generated and sent via WhatsApp/SMS',
        then:
          'Each visitor receives a distinct one-time URL bound to their `member_id` and that single `application_id`'
      },
      {
        given:
          'An assigned `THULIR_FIELD_VISITOR` opens their unique URL and authenticates in Keycloak',
        when:
          'They view the application and submit their Field Visit Evaluation',
        then:
          'The evaluation is saved (`submitted_by = assigned_member_id`), `used_at` is set, and revisiting the URL immediately returns `410 Gone`'
      },
      {
        given:
          'A forwarded unique URL is opened by a different user whose `member_id != assigned_member_id`',
        when:
          'FastAPI validates the token',
        then:
          'Access is denied with HTTP 403 Forbidden and student PII is never exposed'
      },
      {
        given:
          'THULIR_COORDINATOR transitions the application from `FieldVisitScheduled` to `FieldVisited` or `Rejected`',
        when:
          'Any previously unused Field Visitor link for that application is clicked afterward',
        then:
          'FastAPI rejects access with `410 Gone` automatically'
      }
    ],
    techNotes:
      'Keycloak role `THULIR_FIELD_VISITOR` + table `thulir_field_visit_tokens(id, token_hash, application_id, assigned_member_id, expire_on_submit, used_at, expires_at)`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-THULIR-13',
    title: 'Thulir Application Remarks Timeline (Any-Stage Staff Notes)',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-THULIR-02',
    dependsOn: ['REQ-THULIR-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Application Process (Recruitment State Flow)',
    story:
      'Allow authorized Thulir staff and Trustees to record append-only remarks on an application at any stage—standalone or alongside a status transition—so decision context is always preserved.',
    rules:
      '- Append-Only Timeline (`thulir_application_remarks`): Store `(id, application_id, author_member_id, author_role, stage_at_time, remark_text, is_internal, created_at)`. Remarks cannot be edited or deleted once posted.\n- Any-Stage Entry: `THULIR_COORDINATOR`, `THULIR_LEAD`, `TRUSTEE`, and `HEAD_TRUSTEE` can add remarks at any application status without needing to change status.\n- Visibility Control: `is_internal = true` remarks (default) are visible only to staff in `admin.suct.in`; `is_internal = false` remarks may be surfaced to the applicant on `suct.in/thulir/status`.',
    assumptions:
      '- Recording standalone remarks lets Coordinators and Trustees collaborate across screening, field visits, and interviews.',
    acceptanceCriteria: [
      {
        given:
          'An application is in `ShortListed`, `FieldVisitScheduled`, or `Waitlisted`',
        when:
          'THULIR_COORDINATOR or THULIR_LEAD adds an internal remark without changing the status',
        then:
          'The remark is appended to `thulir_application_remarks` with author, role, stage, and timestamp while keeping the current status unchanged'
      },
      {
        given:
          'An internal staff remark (`is_internal = true`) is saved on an application',
        when:
          'The applicant views their status on `suct.in/thulir/status`',
        then:
          'Internal staff remarks are hidden from the applicant'
      }
    ],
    techNotes:
      'Table `thulir_application_remarks(id, application_id, author_member_id, author_role, stage_at_time, remark_text, is_internal, created_at)`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-THULIR-11',
    title: 'Thulir Recruitment Notification Flow & SLA Escalations',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-THULIR-02',
    dependsOn: ['REQ-THULIR-02', 'REQ-NOTIF-01', 'REQ-NOTIF-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Application End-to-End Notification Flow (L3 Sequence)',
    story:
      'Orchestrate all event-driven stage notifications and configurable pending-action SLA reminders/escalations across the Thulir recruitment state machine and the pre-enrolment offer window via `NotificationService` (Push, In-App, WhatsApp, SMS, Email).',
    rules:
      '- Event-Driven Stage Notifications (end to end):\n  1. `Submitted`: send `application_received` + `application_no` + `suct.in/thulir/status` tracker link to the **Applicant**, and alert **`THULIR_COORDINATOR`** of a new verified application.\n  2. `ShortListed`: notify the **Applicant** that review started (tracker label `In Progress`).\n  3. `FieldVisitScheduled`: notify the **Applicant** (visit scheduled) and each **`THULIR_FIELD_VISITOR`** via **WhatsApp / SMS / Push**.\n  4. `FieldVisited`: notify **`THULIR_COORDINATOR`** that evaluations are ready for review.\n  5. `InterviewScheduled` / `Interviewed` / `Waitlisted`: notify the **Applicant** (interview invite, waitlist notice) and **`THULIR_LEAD`** (ready for decision).\n  6. `Recommended`: alert **`HEAD_TRUSTEE` / `TRUSTEE`** that a Step-Up Checker decision is pending; do **not** tell the applicant they are approved.\n  7. `Approved`: send the offer + acceptance window to the **Applicant** (tracker label `Under Final Approval`).\n  8. `Enrolled`: send `thulir_approved` (`thulir_id` + `portal.suct.in` unlocked) to the **Applicant** and confirmation to **`THULIR_COORDINATOR`**.\n  9. `Rejected` / `Withdrawn` / `OfferExpired`: send the matching notice with the reason and tracker state; never label a withdrawal as a rejection.\n- Configurable Pending-Action SLA Reminders & Escalations:\n  - **Pending on Applicant** (`Submitted` with requested missing documents past SLA) -> notify the **Applicant** (`WhatsApp` / `SMS` / `Email` with the `suct.in/thulir/status` link).\n  - **Pending on `THULIR_COORDINATOR` / `THULIR_LEAD`** (screening, interview scheduling, or decision past SLA) -> notify the assigned **`THULIR_COORDINATOR`**, escalating to **`THULIR_LEAD`** after the configured missed-reminder count.\n  - **Pending on `THULIR_FIELD_VISITOR`** (`FieldVisitScheduled` past the scheduled visit date without `FieldVisited`) -> notify the **`THULIR_FIELD_VISITOR`** (`WhatsApp` / `SMS` / `Push`) and/or the **`THULIR_COORDINATOR`**.\n  - **Pending on Applicant offer acceptance** (`Approved` past the acceptance window) -> remind once, then let the system set `OfferExpired`.\n- Configurable Policy Parameters & Anti-Spam Guard: SLA thresholds, reminder cadence, max-reminder cap, quiet hours, enabled channels per stage, and the offer-acceptance window live in `APP_SETTINGS` (`REQ-PLAT-07`) — no separate policy table. Track `last_reminded_at` and `reminder_count`; re-verify live application status immediately before sending so completed transitions never trigger stale alerts.',
    assumptions:
      '- Combining event-driven stage alerts and SLA reminders in one configurable Thulir recruitment flow keeps applicants, Field Visitors, Coordinators, and Trustees aligned without manual follow-ups.',
    acceptanceCriteria: [
      {
        given:
          'An application reaches `Submitted`, `ShortListed`, `FieldVisitScheduled`, `FieldVisited`, `InterviewScheduled`, `Interviewed`, `Waitlisted`, `Recommended`, `Approved`, `Enrolled`, `Rejected`, `Withdrawn`, or `OfferExpired`',
        when:
          'The state transition commits',
        then:
          'The corresponding event-driven notification is enqueued via `NotificationService` to the right actor(s) across the configured channels'
      },
      {
        given:
          'An application is `Submitted` with missing Aadhaar past the configured SLA threshold',
        when:
          'The scheduled reminder job runs during allowed hours',
        then:
          'A reminder is dispatched to the Applicant and `last_reminded_at` / `reminder_count` are updated'
      },
      {
        given:
          'THULIR_LEAD sets `Recommended` and no Trustee has decided',
        when:
          'The SLA reminder job runs',
        then:
          'The pending Checker is reminded, and the applicant is not shown or told "Approved"'
      },
      {
        given:
          'A Coordinator moves an application from `Submitted` to `ShortListed` right before the reminder worker executes',
        when:
          'The worker re-checks the live status before sending',
        then:
          'The stale `Submitted` reminder is skipped and not sent'
      }
    ],
    techNotes:
      'Columns on `thulir_applications`: `last_reminded_at`, `reminder_count` (reset to 0 on status change), `escalated_at`, `offer_accepted_at`; SLA thresholds and the acceptance window are `APP_SETTINGS` rows (`REQ-PLAT-07`), not a new table.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-THULIR-03',
    title: 'Thulir Student Status Lifecycle (Studying to Working)',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-THULIR-01',
    dependsOn: ['REQ-THULIR-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Student Lifecycle (Studying to Working)',
    story:
      'Track enrolled Thulir students across their academic, self-funded, completion, and post-study employment journey while preserving their lifelong Member ID.',
    rules:
      '- 7 Student Statuses: `Studying`, `Studying (Self-Funded)`, `OnHold`, `Discontinued`, `Completed`, `JobSearch`, `Working`.\n- Only students in `Studying` status are eligible for SUCT tuition/hostel fee payout requests (`THULIR_LEAD` / `FINANCE_ADMIN` Maker → `HEAD_TRUSTEE` Checker).\n- `THULIR_LEAD` (or assigned `THULIR_COORDINATOR`) updates status transitions (`Studying` ↔ `Studying (Self-Funded)` / `OnHold`, `Completed` → `JobSearch` → `Working`, or `Discontinued`) with `audit_logs` entry.\n- Reaching `Completed` or `Working` retains their `MEMBER` portal access so alumni can seamlessly become donors, Volunteers, or Trustees on the same `member_id`.',
    assumptions:
      '- `Working` Thulir alumni remain valuable SUCT community members and future donors/volunteers.\n- At least two distinct accounts (`THULIR_LEAD` Maker and `HEAD_TRUSTEE` / `TRUSTEE` Checker) exist so `Discontinued` approvals never deadlock.',
    acceptanceCriteria: [
      {
        given:
          'An enrolled Thulir student finishes college (`Completed`) and secures employment (`Working`)',
        when:
          'THULIR_LEAD updates their Thulir student status (`Completed` -> `JobSearch` -> `Working`)',
        then:
          'Status updates to `Working`, fee payouts stop automatically, and their `MEMBER` portal access remains active for alumni donations/volunteering'
      },
      {
        given:
          'A student in `Studying` temporarily funds their own semester (`Studying (Self-Funded)`) or pauses (`OnHold`)',
        when:
          'THULIR_LEAD or assigned THULIR_COORDINATOR updates the status',
        then:
          'SUCT fee payout requests are blocked while paused/self-funded and resume only when transitioned back to `Studying`'
      },
      {
        given:
          'A student is finalized as `Discontinued` after Maker-Checker review',
        when:
          'Any user attempts to create a new fee payout request for that `thulir_id`',
        then:
          'FastAPI rejects the payout request and preserves historical records in `audit_logs`'
      }
    ],
    techNotes:
      'Enum `ThulirStudentStatus`: Studying, Studying (Self-Funded), OnHold, Discontinued, Completed, JobSearch, Working.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-THULIR-14',
    title: 'One-Time Legacy Thulir Application Bulk Import & Migration',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-THULIR-02',
    dependsOn: ['REQ-THULIR-02', 'REQ-THULIR-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Application Process (Recruitment State Flow)',
    story:
      'Support a one-time bulk import of historical/legacy Thulir applications (already closed/accepted or rejected) directly into their final states without triggering intermediate workflow gates or notification storms.',
    rules:
      '- Direct Final-State Mapping: Map legacy `Closed` (selected/approved) rows directly to `Enrolled` in `thulir_applications` (and seed `members` with `keycloak_sub = NULL` + `thulir_students` with `Completed`, `Working`, `Discontinued`, or `Studying`), and map legacy `Rejected` rows directly to `Rejected` (`member_id = NULL`, keeping `members` clean).\n- Silent Batch Import & Single Audit Summary: Executed once by `SYSTEM_ADMIN` / `THULIR_LEAD` via CLI or admin import tool; suppress `NotificationService` alerts for historical rows and write a single summary entry (`BULK_IMPORT_LEGACY_THULIR`) to `audit_logs`.\n- Legacy Validation Tolerance (`is_legacy_import = true`): Allow imported historical records to bypass new 5-tab mandatory UI/document checks (e.g. missing PIN code or Aadhaar PDF) while normalizing phone numbers to E.164 (`+91...`) and guarding against duplicate active `members.phone` collisions.\n- Seamless Future Login (`REQ-AUTH-06`): If an imported `Enrolled` alumnus later logs into `portal.suct.in` via Phone OTP, `REQ-AUTH-06` links their `keycloak_sub` to their existing `member_id` and `thulir_id` automatically.\n- Alumni Activation Invite: because notification storms are suppressed, the import must end with a single batched, rate-limited "activate your portal account" invite (WhatsApp/SMS/Email) to every imported `Enrolled` member with `keycloak_sub = NULL`; the invite is tracked in `notification_logs` and is not a per-application alert.',
    assumptions:
      '- Legacy data has already been processed offline or in the old system, and historical CSV/JSON records are pre-cleaned to unique `+91` phone numbers before bulk import so `members.primary_phone UK` never collides mid-batch.',
    acceptanceCriteria: [
      {
        given:
          'A CSV/JSON batch of legacy applications with statuses `Closed` (selected) and `Rejected`',
        when:
          'SYSTEM_ADMIN runs the one-time legacy import',
        then:
          '`Closed` rows are created as `Enrolled` with `members` (`keycloak_sub = NULL`) and `thulir_students`, `Rejected` rows stay only in `thulir_applications`, and zero notifications are sent'
      },
      {
        given:
          'A legacy `Closed` alumnus later logs into `portal.suct.in` for the first time with their verified `+91` phone',
        when:
          'REQ-AUTH-06 member linking runs',
        then:
          'Their `keycloak_sub` links 1:1 to their imported `member_id` and `thulir_id` without creating a duplicate profile'
      }
    ],
    techNotes:
      'Flag `is_legacy_import` boolean on `thulir_applications`; dry-run validation report before commit.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-THULIR-04',
    title: 'Thulir Multi-College, Semester Fee Forecasting & Controlled Disbursement',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-THULIR-01',
    dependsOn: ['REQ-THULIR-03', 'REQ-AUTHZ-03', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir College, Fee Forecast & Payout Flow (Sequence)',
    story:
      'Let enrolled Thulir students self-manage college/degree enrollments (including multiple degrees like B.E. then M.E.), semester-wise configurable fee types, and receipt uploads in `portal.suct.in`—enabling programme-wide cost forecasting, Maker-Checker payouts to either Student or College, and human-reviewed overdue holds.',
    rules:
      '- Multi-College & Degree Model: Link `thulir_students` (`1 thulir_id`) → `thulir_academic_enrollments` (supports 1st degree, 2nd degree, e.g., B.E. + M.E.) → `thulir_semesters` → `thulir_fee_items` (configurable fee types: `Tuition`, `Hostel`, `Mess`, `Exam`, `Books`, or custom).\n- Student Self-Service & Coordinator Shared Entry (Role-Configurable): Both `THULIR_STUDENT` (`portal.suct.in`) and assigned `THULIR_COORDINATOR` / `THULIR_LEAD` (`admin.suct.in`) can create/edit college enrollments, manage fee types, enter semester fees, upload demands/receipts, and update `JobSearch` / `Working` details (toggled via configurable role permissions). When a Coordinator enters data/receipts on behalf of a student, `THULIR_LEAD` / `FINANCE_ADMIN` + `HEAD_TRUSTEE` still verify/approve before payout (`entered_by != approved_by`).\n- Programme Cost Forecasting: Automatically computes per-student projected spend (`expected_per_semester × remaining_semesters`) and Trust-wide Thulir budget forecast (Committed vs. Disbursed vs. Remaining), recalculating on mid-course fee edits or `Studying (Self-Funded)` changes.\n- Flexible Payee & Next-Semester Gate: Each payout supports `payee_type = STUDENT` or `COLLEGE` (verified bank details). Semester `N+1` payout is blocked until Semester `N` paid receipt (unique receipt ref) and pass/promotion proof are verified by `THULIR_COORDINATOR` / `THULIR_LEAD`.\n- Payout Governance: `THULIR_LEAD` verifies → `FINANCE_ADMIN` initiates payout (Maker) → `HEAD_TRUSTEE` / `TRUSTEE` approves release (Checker). `FINANCE_ASSISTANT` and `SYSTEM_ADMIN` cannot alter payouts.\n- Overdue Reminders & No Auto-Termination: Background worker sends scheduled reminders for missing receipts/semester updates, then flags `OnHold` (pausing payouts) and creates a Pending Termination Review alert for `THULIR_COORDINATOR`. `THULIR_COORDINATOR` can **cancel** the termination request to resume `Studying`, or confirm so `THULIR_LEAD` (Maker) → `HEAD_TRUSTEE` / `TRUSTEE` (Checker) finalizes `Discontinued`.',
    assumptions:
      '- Pushing college/fee/receipt uploads to `portal.suct.in` keeps Coordinator/Lead workload focused purely on verification and student support.\n- SUCT supports both `COLLEGE` direct payouts and `STUDENT` reimbursement payouts across multiple degrees (`B.E. + M.E.`) without requiring annual re-application, and never auto-discontinues a scholar on overdue receipts without Coordinator Termination Review.',
    acceptanceCriteria: [
      {
        given:
          'An enrolled THULIR_STUDENT adds a 4-year B.E. enrollment with expected Tuition & Hostel fees per semester',
        when:
          'The enrollment saves',
        then:
          'SUCT updates the student and Trust-wide 8-semester Thulir budget forecast automatically'
      },
      {
        given:
          'A Thulir alumni completes B.E. and enrolls in a 2nd degree (e.g. M.E.) under the same `thulir_id`',
        when:
          'They or THULIR_COORDINATOR add a new `thulir_academic_enrollments` record',
        then:
          'Both degrees retain independent semester/fee histories and Trust forecasts without creating a second `thulir_id`'
      },
      {
        given:
          'THULIR_COORDINATOR enters college/fee items or uploads a receipt on behalf of a student',
        when:
          'Payout is requested',
        then:
          'The system enforces `entered_by != approved_by`, requiring `THULIR_LEAD`/`FINANCE_ADMIN` verification and `HEAD_TRUSTEE`/`TRUSTEE` Checker approval'
      },
      {
        given:
          'A payout is approved with `payee_type = STUDENT` or `payee_type = COLLEGE`',
        when:
          'Semester N+1 payout is initiated before Semester N paid receipt and pass/promotion proof are verified',
        then:
          'FastAPI blocks Semester N+1 payout until Semester N receipt (unique receipt ref) and promotion proof are verified'
      },
      {
        given:
          'A student misses the receipt upload deadline after reminders',
        when:
          'The scheduled job runs',
        then:
          'New payouts pause (`OnHold`) and THULIR_COORDINATOR receives a Termination Review task that they can cancel to resume `Studying` or escalate to `THULIR_LEAD` + `HEAD_TRUSTEE`—never auto-terminating'
      },
      {
        given:
          'FINANCE_ASSISTANT or SYSTEM_ADMIN attempts to initiate or approve a Thulir fee payout',
        when:
          'FastAPI evaluates RBAC permissions',
        then:
          'The request is denied with HTTP 403 Forbidden and logged to `audit_logs`'
      }
    ],
    techNotes:
      'Tables: `thulir_academic_enrollments`, `thulir_semesters`, `thulir_fee_items` (`payee_type`: STUDENT|COLLEGE, unique receipt check).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-THULIR-10',
    title: 'Thulir Alumni Employment & Mentorship Profile Capture',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-THULIR-01',
    dependsOn: ['REQ-THULIR-03', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Student Lifecycle (Studying to Working)',
    story:
      'Keep Thulir alumni employment, location, skill proficiency, and mentorship-readiness records continuously up to date via configurable student/coordinator notifications and dual self-service or Coordinator proxy updates.',
    rules:
      '- Triggered & Periodic Notifications (`NotificationService`): When a student transitions to `Completed`, `JobSearch`, or `Working`—or remains `Completed` with missing/stale employment details—the system dispatches configurable notifications (`Email`, `WhatsApp`, `SMS`, `In-App`) to the **Thulir Student** (`THULIR_STUDENT`) and/or the assigned **`THULIR_COORDINATOR`** (recipient target configurable and triggerable on-demand or on schedule).\n- Dual Self-Service & Coordinator Update (Role-Configurable): Both the **Thulir Student/Alumni** (`portal.suct.in`) and **`THULIR_COORDINATOR` / `THULIR_LEAD`** (`admin.suct.in`) can create/update employment records (`thulir_alumni_employment`), preserving audit history (`updated_by`, `updated_at`).\n- Structured Employment, Location & Skill Schema:\n  - Status & Role: `employment_status` (`Completed`, `JobSearch`, `Working`, `SelfEmployed`, `HigherStudies`), `company_name`, `job_title`, `industry_domain`, `start_date`.\n  - Geographic Location: standardized `country`, `state`, `city` fields.\n  - Skills & Mentorship Readiness: `skills` (searchable proficiency tags), `willing_to_mentor` (`Yes`/`No`), `mentorship_areas`, `can_refer_jobs` (`Yes`/`No`).',
    assumptions:
      '- Keeping structured location and skill tags on alumni records provides clean source data for `3.13 Reporting & Analytics` (`REQ-RPT-02`).',
    acceptanceCriteria: [
      {
        given:
          'A Thulir student transitions to `Completed` without employment details recorded',
        when:
          'The completion event or scheduled follow-up job runs',
        then:
          'Notifications are sent to the configured recipient(s) (`THULIR_STUDENT` and/or `THULIR_COORDINATOR`) prompting an employment update'
      },
      {
        given:
          'A Working alumnus (in `portal.suct.in`) or their THULIR_COORDINATOR (in `admin.suct.in`) updates job details',
        when:
          'They save `country`, `state`, `city`, `company_name`, `job_title`, `skills`, and `willing_to_mentor = Yes`',
        then:
          'The record persists in `thulir_alumni_employment` with `updated_by` and `updated_at` audit metadata'
      }
    ],
    techNotes:
      'Table `thulir_alumni_employment(id, thulir_id, employment_status, company_name, job_title, industry_domain, country, state, city, skills_json, willing_to_mentor, mentorship_areas, can_refer_jobs, updated_by, updated_at)`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-THULIR-15',
    title: 'Thulir Student, Fee Disbursement & Alumni Notification Flow',
    area: '3.3 Programme & Offering Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-THULIR-04',
    dependsOn: ['REQ-THULIR-04', 'REQ-THULIR-10'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Student, Fee & Alumni Notification Flow (L3 Sequence)',
    story:
      'Orchestrate end-to-end event-driven and SLA-based notifications for enrolled Thulir students—from enrolment welcome, semester fee verification, and Maker-Checker payouts through overdue receipt holds, Termination Reviews, and post-study alumni employment reminders.',
    rules:
      '- Enrolment & Fee Workflow Notifications:\n  1. `Enrolled (Studying)`: Send `thulir_welcome` (`thulir_id` + `portal.suct.in` onboarding prompt to add College/Degree & expected fees) to `THULIR_STUDENT`.\n  2. `Semester Docs Uploaded`: Alert `THULIR_COORDINATOR` / `THULIR_LEAD` to verify Semester `N` demand & prior receipt.\n  3. `Semester Docs Verified`: Notify `FINANCE_ADMIN` that Semester `N` payout is unlocked and ready to initiate (Maker).\n  4. `Payout Initiated`: Alert `HEAD_TRUSTEE` / `TRUSTEE` for Step-Up MFA Checker approval.\n  5. `Fee Disbursed`: Send `fee_disbursed_notice` to `THULIR_STUDENT` (`payee_type = STUDENT` or `COLLEGE`, amount, semester) + prompt for paid receipt upload.\n- Overdue Receipt SLA Reminders & Termination Review Alerts:\n  - Scheduled worker checks missing receipts / semester updates against configurable SLA thresholds (re-verifying live state & cooldown before sending) and reminds `THULIR_STUDENT` (`Push` / `In-App` / `WhatsApp` / `SMS` / `Email`).\n  - After max reminders, system sets `OnHold` (pausing payouts) and dispatches `termination_review_alert` to `THULIR_COORDINATOR` (never auto-`Discontinued`). If `Discontinued` is later finalized via Maker-Checker, notify `THULIR_STUDENT`.\n- Status & Alumni Employment Reminders (`REQ-THULIR-03`, `REQ-THULIR-10`):\n  - On transitions to `Studying (Self-Funded)`, `OnHold`, `Completed`, `JobSearch`, or `Working`—or when `Completed` alumni lack employment details—dispatch configurable `alumni_employment_prompt` notifications to `THULIR_STUDENT` and/or `THULIR_COORDINATOR`.',
    assumptions:
      '- Automated notifications across fee verification, Maker-Checker payouts, overdue holds, and alumni follow-ups eliminate manual chasing across Coordinators, Finance, and Trustees.',
    acceptanceCriteria: [
      {
        given:
          'A THULIR_STUDENT uploads Semester N fee demand and prior receipt',
        when:
          'Coordinator verifies, Finance Admin initiates payout, and Head Trustee approves',
        then:
          'NotificationService dispatches sequential alerts to Coordinator, Finance Admin, Checker, and finally `fee_disbursed_notice` to the Student'
      },
      {
        given:
          'A student misses the paid receipt upload deadline past the configured SLA',
        when:
          'The background worker runs',
        then:
          'Reminders are sent to the Student; after max reminders, payouts pause (`OnHold`) and `THULIR_COORDINATOR` receives a Termination Review alert without auto-terminating'
      },
      {
        given:
          'A student moves to `Completed`, `JobSearch`, or `Working` with missing/stale employment details',
        when:
          'The transition or scheduled alumni follow-up runs',
        then:
          'Configurable notifications prompt `THULIR_STUDENT` and/or `THULIR_COORDINATOR` to update job, location, skills, and mentorship readiness'
      }
    ],
    techNotes:
      'Uses `NotificationService` (`Push`, `In-App`, `WhatsApp`, `SMS`, `Email`) + configurable SLA policies and anti-spam cooldowns.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-RPT-01',
    title: 'Trust-Wide Reporting & Programme Analytics',
    area: '3.13 Reporting & Analytics',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: '',
    dependsOn: ['REQ-AUTHZ-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'SUCT Core Technology Stack & Architecture (Flowchart)',
    story:
      'Provide role-scoped operational, financial, and programme analytics dashboards and filterable reports across SUCT without exposing sensitive member PII to unauthorized roles.',
    rules:
      '- All reports and analytics queries enforce Keycloak RBAC (`realm_access.roles`) and programme scoping (`HEAD_TRUSTEE`, `TRUSTEE`, `AUDITOR` for Trust-wide/audit views; `<PROG>_LEAD` / `<PROG>_COORDINATOR` scoped to their assigned programme).\n- Reporting queries read from normalized MariaDB domain tables with server-side pagination and CSV/PDF export auditing.',
    assumptions:
      '- Separating `3.13 Reporting & Analytics` from transactional `3.3 Programme & Offering Mgmt` keeps data-capture rules and analytical views cleanly decoupled.',
    acceptanceCriteria: [
      {
        given:
          'A THULIR_LEAD opens Reporting & Analytics',
        when:
          'They view programme dashboards',
        then:
          'Only Thulir-scoped analytics are visible, while Trust-wide Trustee/Finance reports remain restricted to `HEAD_TRUSTEE`, `TRUSTEE`, and `AUDITOR`'
      },
      {
        given:
          'A `THULIR_COORDINATOR` requests a Trust-wide finance export',
        when:
          'The export endpoint evaluates role scope',
        then:
          'It returns HTTP 403 and writes the attempt to `audit_logs`; permitted CSV/PDF exports are paginated server-side and also audited'
      }
    ],
    techNotes:
      'FastAPI read-only analytics endpoints under `/api/v1/reports/*` with RBAC + `audit_logs` on sensitive exports.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-RPT-03',
    title: 'Thulir Application Funnel, SLA & Field-Visit Dashboard',
    area: '3.13 Reporting & Analytics',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-RPT-01',
    dependsOn: ['REQ-THULIR-02', 'REQ-THULIR-11'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Application Process (Recruitment State Flow)',
    story:
      'Provide Thulir Leads, Coordinators, and Trustees with an operational dashboard showing application funnel counts across all 13 recruitment states (through `Enrolled`, `Rejected`, `Withdrawn`, `OfferExpired`), rejection reasons, overdue SLA bottlenecks, and district/college-type intake metrics.',
    rules:
      '- Recruitment Funnel & Conversion: Aggregate live counts across `Submitted`, `ShortListed`, `FieldVisitScheduled`, `FieldVisited`, `InterviewScheduled`, `Interviewed`, `Waitlisted`, `Recommended`, `Approved`, `Enrolled`, `Rejected`, `Withdrawn`, and `OfferExpired`, filterable by intake cycle/year, District, and `College Type` (`Government`, `Government-Aided`, `Private`).\n- SLA Bottleneck & Field-Visit Tracker: Highlight stalled applications by pending actor (`Applicant`, `THULIR_COORDINATOR`, `THULIR_FIELD_VISITOR`, `THULIR_LEAD`) and overdue days (`last_reminded_at` / `reminder_count` / `escalated_at` on `thulir_applications`).\n- Rejection, Withdrawal & Eligibility Breakdown: Summarize `rejection_reason` counts separately from `Withdrawn`/`OfferExpired`, plus First Graduate % and 7.5% reservation counts.\n- RBAC & Export: Accessible to `THULIR_COORDINATOR`, `THULIR_LEAD`, `TRUSTEE`, `HEAD_TRUSTEE`, and read-only `AUDITOR` (CSV/PDF exports audited in `audit_logs`).',
    assumptions:
      '- Separating application funnel analytics into `3.13 Reporting & Analytics` keeps operational intake tables lean while giving Leads/Trustees real-time visibility.',
    acceptanceCriteria: [
      {
        given:
          'THULIR_LEAD opens the Thulir Application Dashboard for the current intake cycle',
        when:
          'They filter by District or College Type',
        then:
          'Accurate counts for all 13 `ThulirApplicationStatus` states, rejection reasons, and overdue SLA bottlenecks are displayed'
      },
      {
        given:
          'An unauthorized role (e.g. `MEMBER` or `FINANCE_ASSISTANT`) requests the Thulir Application Dashboard',
        when:
          'FastAPI evaluates RBAC',
        then:
          'Access is denied with HTTP 403 Forbidden'
      }
    ],
    techNotes:
      'Read-only aggregations over `thulir_applications` (including SLA reminder/escalation timestamps) scoped by cycle, district, and stage.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-RPT-02',
    title: 'Thulir Alumni Geographic, Skill & Mentorship Analytics',
    area: '3.13 Reporting & Analytics',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-RPT-01',
    dependsOn: ['REQ-THULIR-10'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir Student Lifecycle (Studying to Working)',
    story:
      'Enable Trustees, Leads, and Coordinators to filter and aggregate working Thulir alumni by Country, State, City, Industry, and Skill Proficiencies—and match willing alumni mentors or job referrers with current students.',
    rules:
      '- Geographic & Skill Breakdown: Aggregate and filter `thulir_alumni_employment` by `country`, `state`, `city`, `industry_domain`, `employment_status`, and `skills` tags (showing counts per Country/State/City/Skill cluster).\n- Mentorship & Job Referral Finder: Filter by `willing_to_mentor = Yes` and `can_refer_jobs = Yes` to pair current `Studying` / `JobSearch` Thulir students with verified alumni mentors or job opportunities.\n- Privacy & Access Control: Restricted to `THULIR_COORDINATOR`, `THULIR_LEAD`, `TRUSTEE`, `HEAD_TRUSTEE`, and read-only `AUDITOR` (never exposed publicly on `suct.in`).',
    assumptions:
      '- Clean normalized location and skill fields from `REQ-THULIR-10` power fast SQL aggregations without complex BI tools in Phase 1.',
    acceptanceCriteria: [
      {
        given:
          'THULIR_LEAD needs mentors for final-year `Studying` or `JobSearch` students in Chennai or Bengaluru with Python skills',
        when:
          'They filter the Thulir Alumni Analytics view by `country`, `state`, `city`, `skills`, and `willing_to_mentor = Yes`',
        then:
          'Matching working alumni and aggregate counts by country/state/city/skill are returned accurately'
      },
      {
        given:
          'An unauthenticated visitor or unrelated `MEMBER` requests the Thulir Alumni Analytics endpoint',
        when:
          'FastAPI evaluates RBAC',
        then:
          'Access is denied with HTTP 401/403'
      }
    ],
    techNotes:
      'Read-only aggregation over `thulir_alumni_employment` joined with `thulir_students` (`country`, `state`, `city`, `skills_json`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-RPT-04',
    title: 'Thulir Student Status, Fee Disbursement & Fund Forecasting Dashboard',
    area: '3.13 Reporting & Analytics',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-RPT-01',
    dependsOn: ['REQ-THULIR-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Thulir College, Fee Forecast & Payout Flow (Sequence)',
    story:
      'Give Trustees, Finance Admin, Auditors, and Thulir Leads a unified dashboard for enrolled student statuses, Trust-wide multi-semester fund forecasting, payee splits, and overdue receipt holds.',
    rules:
      '- 7-State Student Cohort Summary: Aggregate enrolled `thulir_students` across `Studying`, `Studying (Self-Funded)`, `OnHold`, `Discontinued`, `Completed`, `JobSearch`, and `Working`.\n- Trust-Wide & Per-Student Fund Forecasting: Display **Committed**, **Disbursed**, and **Remaining Projected Spend** across academic years, degrees (`thulir_academic_enrollments`), semesters, and configurable `fee_type` categories (`Tuition`, `Hostel`, `Mess`, `Exam`, `Books`), excluding `Studying (Self-Funded)` and `Discontinued` from future payout forecasts.\n- Disbursement & Overdue Hold Visibility: Show `payee_type` (`STUDENT` vs `COLLEGE`) payout totals, pending Maker-Checker approvals, and `OnHold` / Termination Review cases.\n- RBAC & Audit: Accessible to `HEAD_TRUSTEE`, `TRUSTEE`, `FINANCE_ADMIN`, `AUDITOR` (read-only), `THULIR_LEAD`, and `THULIR_COORDINATOR` (exports logged to `audit_logs`).',
    assumptions:
      '- Trustees need multi-year committed vs remaining Thulir budget forecasts to plan Trust fundraising and scholarship intake capacity.',
    acceptanceCriteria: [
      {
        given:
          'HEAD_TRUSTEE or FINANCE_ADMIN opens the Thulir Fund Forecasting Dashboard',
        when:
          'They select an academic year or degree cohort',
        then:
          'Committed, Disbursed, and Remaining projected amounts, `STUDENT` vs `COLLEGE` payout splits, and `OnHold` cases render accurately'
      },
      {
        given:
          'A student switches from `Studying` to `Studying (Self-Funded)` or `Discontinued`',
        when:
          'The forecasting dashboard refreshes',
        then:
          'Remaining future semester projections drop automatically without altering historical disbursed totals'
      }
    ],
    techNotes:
      'Read-only aggregations over `thulir_students`, `thulir_academic_enrollments`, `thulir_semesters`, and `thulir_fee_items`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
];

const SPEC_SEED_VERSION = 'suct-specs-auth-only-v61';

const SPEC_ORDER = [
  "REQ-PLAT-01",
  "REQ-PLAT-02",
  "REQ-PLAT-03",
  "REQ-PLAT-05",
  "REQ-PLAT-06",
  "REQ-PLAT-07",
  "REQ-AUTH-01",
  "REQ-AUTH-02",
  "REQ-AUTH-05",
  "REQ-AUTH-04",
  "REQ-AUTH-11",
  "REQ-AUTH-09",
  "REQ-AUTH-12",
  "REQ-AUTH-03",
  "REQ-NOTIF-01",
  "REQ-NOTIF-02",
  "REQ-NOTIF-04",
  "REQ-AUTHZ-08",
  "REQ-AUTHZ-01",
  "REQ-AUTHZ-02",
  "REQ-AUTHZ-09",
  "REQ-AUTHZ-03",
  "REQ-AUTHZ-07",
  "REQ-AUTHZ-06",
  "REQ-AUTHZ-04",
  "REQ-CMPL-01",
  "REQ-PLAT-04",
  "REQ-AUTHZ-05",
  "REQ-AUTH-06",
  "REQ-AUTH-07",
  "REQ-AUTH-08",
  "REQ-AUTH-10",
  "REQ-AUTH-13",
  "REQ-AUTH-14",
  "REQ-AUTH-15",
  "REQ-MEM-01",
  "REQ-MEM-02",
  "REQ-MEM-03",
  "REQ-THULIR-01",
  "REQ-THULIR-17",
  "REQ-THULIR-02",
  "REQ-THULIR-16",
  "REQ-THULIR-05",
  "REQ-THULIR-06",
  "REQ-THULIR-07",
  "REQ-THULIR-08",
  "REQ-THULIR-09",
  "REQ-THULIR-12",
  "REQ-THULIR-13",
  "REQ-THULIR-11",
  "REQ-THULIR-03",
  "REQ-THULIR-14",
  "REQ-THULIR-04",
  "REQ-THULIR-10",
  "REQ-THULIR-15",
  "REQ-RPT-01",
  "REQ-RPT-03",
  "REQ-RPT-02",
  "REQ-RPT-04"
];

const PRESERVED_ON_REFRESH = [
  'owner',
  'approver',
  'version',
  'verificationMethod',
  'verificationStatus',
  'verificationRef',
  'linkedDecisions',
  'supportingDocs',
  'conflictsWith',
  'allocatedComponents',
  'tags',
];

// `phase` was a single-value field; it is now one or more `tags`. Normalise legacy
// records on load so old localStorage data and old markdown imports keep working.
function normalizeSpecTags(spec) {
  if (!spec) return spec;
  const tags = Array.isArray(spec.tags) ? spec.tags.filter(Boolean) : [];
  if (tags.length === 0 && spec.phase) tags.push(String(spec.phase));
  if (tags.length === 0) tags.push('Phase 1');
  const next = { ...spec, tags };
  delete next.phase;
  return next;
}

// Frozen IDs refresh from the seed, but governance/edit fields set by a user are kept.
// `status` is intentionally NOT preserved: approval state is seed-governed, so a
// stale "Approved" cannot survive a content refresh.
// Specs a user added themselves are never dropped.
function mergeSeedSpecs(existing) {
  const existingById = new Map(
    (Array.isArray(existing) ? existing : []).filter((s) => s?.id).map((s) => [s.id, s])
  );
  const seedIds = new Set(FROZEN_IAM_SPECS.map((s) => s.id));
  const refreshed = FROZEN_IAM_SPECS.map((seed) => {
    const prev = normalizeSpecTags(existingById.get(seed.id));
    if (!prev) return seed;
    const next = { ...seed };
    for (const key of PRESERVED_ON_REFRESH) {
      if (prev[key] !== undefined && prev[key] !== '') next[key] = prev[key];
    }
    return next;
  });
  const userAdded = (Array.isArray(existing) ? existing : [])
    .filter((s) => s?.id && !seedIds.has(s.id))
    .map(normalizeSpecTags);
  return [...refreshed, ...userAdded];
}

function loadSavedSpecs() {
  const cleanV3FlagKey = SPEC_SEED_VERSION;
  let cleanV3Seeded = false;
  try {
    cleanV3Seeded = localStorage.getItem(cleanV3FlagKey) === 'true';
  } catch {
    // ignore
  }

  const sortOrder = [...SPEC_ORDER, ...FROZEN_IAM_SPECS.map((s) => s.id)];
  const sortSpecs = (list) =>
    [...list].sort((a, b) => {
      const ia = sortOrder.indexOf(a.id);
      const ib = sortOrder.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

  try {
    const raw = localStorage.getItem(SPEC_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.specs)) {
        if (!cleanV3Seeded) {
          const seeded = sortSpecs(mergeSeedSpecs(parsed.specs));
          try {
            localStorage.setItem(cleanV3FlagKey, 'true');
          } catch {
            // ignore
          }
          return {
            specs: seeded,
            activeId: seeded[0]?.id || '',
          };
        }
        return {
          specs: sortSpecs(parsed.specs.map(normalizeSpecTags)),
          activeId: parsed.activeId || parsed.specs[0]?.id || '',
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  const initialSorted = sortSpecs(FROZEN_IAM_SPECS);
  try {
    localStorage.setItem(cleanV3FlagKey, 'true');
  } catch {
    // ignore
  }
  return { specs: initialSorted, activeId: initialSorted[0].id };
}

export function ensureLatestSpecsSeeded() {
  try {
    if (localStorage.getItem(SPEC_SEED_VERSION) !== 'true') {
      const fresh = loadSavedSpecs();
      localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(fresh));
      window.dispatchEvent(new Event('suct-storage-updated'));
    }
  } catch {
    // ignore storage errors
  }
}

function readLocalDiagrams() {
  try {
    const cRaw = localStorage.getItem(CANVAS_STORAGE_KEY);
    const cParsed = cRaw ? JSON.parse(cRaw) : null;
    const mRaw = localStorage.getItem(MERMAID_STORAGE_KEY);
    const mParsed = mRaw ? JSON.parse(mRaw) : null;
    return {
      diagrams: Array.isArray(cParsed?.diagrams) ? cParsed.diagrams : [],
      mermaidItems: Array.isArray(mParsed?.items) ? mParsed.items : [],
    };
  } catch {
    return { diagrams: [], mermaidItems: [] };
  }
}

let previewSeq = 0;

function MermaidPanZoomPreview({ code }) {
  const [svg, setSvg] = useState('');
  const [err, setErr] = useState('');
  const [zoom, setZoom] = useState(1);
  const [fitMode, setFitMode] = useState(true);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);
  const viewportRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setFitMode(true);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    if (!code) {
      setSvg('');
      setErr('');
      return;
    }
    const id = `sdd-mmd-${++previewSeq}`;
    mermaid
      .render(id, code)
      .then(({ svg: rendered }) => {
        if (!cancelled) {
          setSvg(rendered);
          setErr('');
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setSvg('');
          setErr(e?.message || 'Unable to render Mermaid preview');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  // Apply true vector SVG width/height (zero pixel loss) + dynamic Fit on popup resize
  useEffect(() => {
    if (!svg) return;
    const applySize = () => {
      const vp = viewportRef.current;
      const svgEl = canvasRef.current?.querySelector('svg');
      if (!vp || !svgEl) return;

      const vb = svgEl.viewBox?.baseVal;
      const vbW = vb?.width || 0;
      const vbH = vb?.height || 0;
      const maxWStyle = parseFloat(svgEl.style.maxWidth || '0') || 0;
      const attrWStr = svgEl.getAttribute('width') || '';
      const attrW = attrWStr.endsWith('%') ? 0 : parseFloat(attrWStr) || 0;
      const attrHStr = svgEl.getAttribute('height') || '';
      const attrH = attrHStr.endsWith('%') ? 0 : parseFloat(attrHStr) || 0;

      const naturalW = vbW || maxWStyle || attrW || svgEl.getBoundingClientRect().width || 600;
      const naturalH = vbH || attrH || svgEl.getBoundingClientRect().height || 400;

      let activeZoom = zoom;
      if (fitMode) {
        const availW = Math.max(200, vp.clientWidth - 48);
        const availH = Math.max(200, vp.clientHeight - 48);
        activeZoom = Math.min(8, Math.max(0.2, +(Math.min(availW / naturalW, availH / naturalH)).toFixed(2)));
        if (activeZoom !== zoom) {
          setZoom(activeZoom);
        }
      }

      svgEl.style.maxWidth = 'none';
      svgEl.style.width = `${Math.round(naturalW * activeZoom)}px`;
      svgEl.style.height = 'auto';
      svgEl.style.display = 'block';
    };

    const t = setTimeout(applySize, 20);
    const ro = typeof ResizeObserver !== 'undefined' && viewportRef.current
      ? new ResizeObserver(applySize)
      : null;
    if (ro && viewportRef.current) ro.observe(viewportRef.current);
    window.addEventListener('resize', applySize);
    return () => {
      clearTimeout(t);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', applySize);
    };
  }, [fitMode, zoom, svg]);

  const onMouseDown = (e) => {
    if (e.button !== 0) return;
    dragRef.current = { startX: e.clientX - pan.x, startY: e.clientY - pan.y };
  };
  const onMouseMove = (e) => {
    if (!dragRef.current) return;
    setPan({ x: e.clientX - dragRef.current.startX, y: e.clientY - dragRef.current.startY });
  };
  const onMouseUp = () => {
    dragRef.current = null;
  };
  const onWheel = (e) => {
    e.preventDefault();
    setFitMode(false);
    const delta = e.deltaY < 0 ? 0.18 : -0.18;
    setZoom((z) => Math.min(8, Math.max(0.2, Number((z + delta).toFixed(2)))));
  };

  if (err) return <div className="sdd-diag-fallback">{err}</div>;
  if (!svg) return <div className="sdd-diag-fallback">Rendering preview…</div>;

  return (
    <div
      ref={viewportRef}
      className="sdd-panzoom-viewport"
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
      onWheel={onWheel}
    >
      <div className="sdd-panzoom-controls" onMouseDown={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => {
            setFitMode(false);
            setZoom((z) => Math.max(0.2, Number((z - 0.25).toFixed(2))));
          }}
          title="Zoom Out"
        >
          <ZoomOut size={14} />
        </button>
        <span>{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          onClick={() => {
            setFitMode(false);
            setZoom((z) => Math.min(8, Number((z + 0.25).toFixed(2))));
          }}
          title="Zoom In"
        >
          <ZoomIn size={14} />
        </button>
        <button
          type="button"
          className={fitMode ? 'is-fit-active' : ''}
          onClick={() => {
            setFitMode(true);
            setPan({ x: 0, y: 0 });
          }}
          title="Fit to Popup"
        >
          <Maximize2 size={13} /> Fit
        </button>
        <button
          type="button"
          onClick={() => {
            setFitMode(false);
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          title="Reset to 100%"
        >
          100%
        </button>
      </div>
      <div
        ref={canvasRef}
        className="sdd-panzoom-canvas mmd-svg-inner"
        style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}

const DEFAULT_LEFT_PANE_WIDTH = 640;
const DEFAULT_RIGHT_PANE_WIDTH = 275;

function readPaneWidths() {
  try {
    const raw = localStorage.getItem(PANE_WIDTHS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const parsedLeft = Number(p.left);
      const leftWidth =
        !parsedLeft || parsedLeft === 275 || parsedLeft === 360 || parsedLeft === 440 || parsedLeft === 560
          ? DEFAULT_LEFT_PANE_WIDTH
          : parsedLeft;
      return {
        left: Math.min(1000, Math.max(240, leftWidth)),
        right: Math.min(460, Math.max(210, Number(p.right) || DEFAULT_RIGHT_PANE_WIDTH)),
      };
    }
  } catch {
    // ignore
  }
  return { left: DEFAULT_LEFT_PANE_WIDTH, right: DEFAULT_RIGHT_PANE_WIDTH };
}

function readSavedFilters() {
  try {
    const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
    if (raw) {
      const f = JSON.parse(raw);
      return {
        search: typeof f.search === 'string' ? f.search : '',
        statusFilter: typeof f.statusFilter === 'string' ? f.statusFilter : 'ALL',
        areaFilter: typeof f.areaFilter === 'string' ? f.areaFilter : 'ALL',
        programmeFilter: typeof f.programmeFilter === 'string' ? f.programmeFilter : 'ALL',
        levelFilter: typeof f.levelFilter === 'string' ? f.levelFilter : 'ALL',
        typeFilter: typeof f.typeFilter === 'string' ? f.typeFilter : 'ALL',
        priorityFilter: typeof f.priorityFilter === 'string' ? f.priorityFilter : 'ALL',
        qualityFilter: typeof f.qualityFilter === 'string' ? f.qualityFilter : 'ALL',
        collapsedIds: Array.isArray(f.collapsedIds) ? new Set(f.collapsedIds) : new Set(),
        showRelPanel: typeof f.showRelPanel === 'boolean' ? f.showRelPanel : true,
        viewMode: f.viewMode === 'preview' ? 'preview' : 'edit',
      };
    }
  } catch {
    // ignore
  }
  return {
    search: '',
    statusFilter: 'ALL',
    areaFilter: 'ALL',
    programmeFilter: 'ALL',
    levelFilter: 'ALL',
    typeFilter: 'ALL',
    priorityFilter: 'ALL',
    qualityFilter: 'ALL',
    collapsedIds: new Set(),
    showRelPanel: true,
    viewMode: 'edit',
  };
}

function AutoResizeTextarea({ value, style, ...props }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight + 2, 46)}px`;
  }, [value]);
  useEffect(() => {
    const onResize = () => {
      const el = ref.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${Math.max(el.scrollHeight + 2, 46)}px`;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return (
    <textarea
      ref={ref}
      value={value}
      style={{ overflowY: 'hidden', resize: 'none', ...style }}
      {...props}
    />
  );
}

export default function SpecStudio({
  openDecisions = [],
  decisionNotes = {},
  topMode = 'specs',
  onSelectRequirementsTab,
}) {
  const [initial] = useState(() => loadSavedSpecs());
  const [savedFilters] = useState(() => readSavedFilters());
  const [specs, setSpecs] = useState(initial.specs);
  const [activeId, setActiveId] = useState(initial.activeId);
  const [search, setSearch] = useState(savedFilters.search);
  const [statusFilter, setStatusFilter] = useState(savedFilters.statusFilter);
  const [areaFilter, setAreaFilter] = useState(savedFilters.areaFilter);
  const [programmeFilter, setProgrammeFilter] = useState(savedFilters.programmeFilter);
  const [levelFilter, setLevelFilter] = useState(savedFilters.levelFilter);
  const [typeFilter, setTypeFilter] = useState(savedFilters.typeFilter);
  const [priorityFilter, setPriorityFilter] = useState(savedFilters.priorityFilter);
  const [qualityFilter, setQualityFilter] = useState(savedFilters.qualityFilter);
  const [collapsedIds, setCollapsedIds] = useState(savedFilters.collapsedIds);
  const [showRelPanel, setShowRelPanel] = useState(savedFilters.showRelPanel);
  const [paneWidths, setPaneWidths] = useState(() => readPaneWidths());
  const [resizingSide, setResizingSide] = useState(null);
  const dragStartRef = useRef({ startX: 0, startWidth: DEFAULT_LEFT_PANE_WIDTH });
  const [showMobileList, setShowMobileList] = useState(false);
  const [showCrudMenu, setShowCrudMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const crudMenuRef = useRef(null);
  const exportMenuRef = useRef(null);
  const [viewMode, setViewMode] = useState(savedFilters.viewMode); // 'edit' | 'preview' | 'matrix'
  const [copiedKey, setCopiedKey] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [gateNotice, setGateNotice] = useState('');
  const importMdRef = useRef(null);
  const [{ diagrams, mermaidItems }, setWorkspaceRefs] = useState(() => readLocalDiagrams());
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [pendingImport, setPendingImport] = useState(null);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkStatus, setBulkStatus] = useState('Approved');
  const [bulkOwner, setBulkOwner] = useState(PEOPLE_OPTIONS[0]);
  const [bulkTag, setBulkTag] = useState(TAG_OPTIONS[0]);
  const [tagDraft, setTagDraft] = useState('');
  const [newDocType, setNewDocType] = useState('ADR');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocUrl, setNewDocUrl] = useState('');
  const [previewModal, setPreviewModal] = useState(null);
  const [showRawMd, setShowRawMd] = useState(false);
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  const openPreviewInNewTab = () => {
    const container = document.querySelector('.sdd-preview-modal-stage');
    const svgEl = container?.querySelector('svg');
    if (!svgEl) return;
    const cloned = svgEl.cloneNode(true);
    cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const html = `<!doctype html><html><head><title>${previewModal?.title || 'Diagram Preview'}</title><style>body{margin:0;background:#0b1120;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;box-sizing:border-box}svg{max-width:100%;height:auto}</style></head><body>${cloned.outerHTML}</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  };

  useEffect(() => {
    try {
      if (localStorage.getItem(SPEC_SEED_VERSION) !== 'true') {
        const fresh = loadSavedSpecs();
        setSpecs(fresh.specs);
        setActiveId(fresh.activeId);
      }
    } catch {
      // ignore
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify({ specs, activeId }));
      window.dispatchEvent(new Event('suct-storage-updated'));
    } catch {
      // ignore storage errors
    }
  }, [specs, activeId]);

  useEffect(() => {
    const syncRefs = () => setWorkspaceRefs(readLocalDiagrams());
    window.addEventListener('suct-storage-updated', syncRefs);
    window.addEventListener('storage', syncRefs);
    return () => {
      window.removeEventListener('suct-storage-updated', syncRefs);
      window.removeEventListener('storage', syncRefs);
    };
  }, []);

  useEffect(() => {
    if (!showCrudMenu && !showExportMenu) return undefined;
    const handleOutside = (e) => {
      if (crudMenuRef.current && !crudMenuRef.current.contains(e.target)) {
        setShowCrudMenu(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setShowExportMenu(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [showCrudMenu, showExportMenu]);

  const commitSpecs = (updater) => {
    setSpecs((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev) return prev;
      setUndoStack((u) => [...u.slice(-24), prev]);
      setRedoStack([]);
      return next;
    });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, specs]);
    setSpecs(prevSnapshot);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnapshot = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, specs]);
    setSpecs(nextSnapshot);
  };

  const diagramNamesSet = useMemo(() => new Set(diagrams.map((d) => d.name)), [diagrams]);
  const mermaidNamesSet = useMemo(() => new Set(mermaidItems.map((m) => m.name)), [mermaidItems]);

  const specsById = useMemo(() => new Map(specs.map((s) => [s.id, s])), [specs]);

  const childrenByParent = useMemo(() => {
    const map = new Map();
    specs.forEach((s) => {
      if (!s.parentId || s.parentId === s.id) return;
      if (!map.has(s.parentId)) map.set(s.parentId, []);
      map.get(s.parentId).push(s);
    });
    return map;
  }, [specs]);

  const qualityById = useMemo(() => {
    const map = new Map();
    specs.forEach((s) => {
      map.set(
        s.id,
        analyzeSpecQuality(s, specsById, childrenByParent, diagramNamesSet, mermaidNamesSet)
      );
    });
    return map;
  }, [specs, specsById, childrenByParent, diagramNamesSet, mermaidNamesSet]);

  const filteredSpecs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return specs.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (areaFilter !== 'ALL' && s.area !== areaFilter) return false;
      if (programmeFilter !== 'ALL' && getSpecProgramme(s) !== programmeFilter) return false;
      if (levelFilter !== 'ALL' && (s.level || 'L1') !== levelFilter) return false;
      if (typeFilter !== 'ALL' && (s.reqType || 'Functional') !== typeFilter) return false;
      if (priorityFilter !== 'ALL' && (s.priority || 'P0 Must') !== priorityFilter) return false;
      if (qualityFilter !== 'ALL') {
        const qItem = qualityById.get(s.id);
        const hasIssues = Boolean(qItem && (qItem.errors.length > 0 || qItem.warnings.length > 0));
        if (qualityFilter === 'ISSUES' && !hasIssues) return false;
        if (qualityFilter === 'READY' && (hasIssues || (qItem?.score || 0) < 85)) return false;
      }
      if (!q) return true;
      return (
        String(s.id || '').toLowerCase().includes(q) ||
        String(s.title || '').toLowerCase().includes(q) ||
        String(s.area || '').toLowerCase().includes(q) ||
        String(s.story || '').toLowerCase().includes(q) ||
        String(s.assumptions || '').toLowerCase().includes(q)
      );
    });
  }, [specs, search, statusFilter, areaFilter, programmeFilter, levelFilter, typeFilter, priorityFilter, qualityFilter, qualityById]);

  const activeSpec = specs.find((s) => s.id === activeId) || filteredSpecs[0] || null;

  const nextReqCode = () => {
    const existing = new Set(specs.map((s) => s.id));
    let num = specs.length + 1;
    let candidate = `REQ-${String(num).padStart(3, '0')}`;
    while (existing.has(candidate)) {
      num += 1;
      candidate = `REQ-${String(num).padStart(3, '0')}`;
    }
    return candidate;
  };

  const addNewSpec = (parentSpec = null) => {
    const id = nextReqCode();
    const autoLevel = !parentSpec
      ? 'L1'
      : (parentSpec.level || 'L1') === 'L1'
        ? 'L2'
        : 'L3';
    const item = {
      id,
      title: parentSpec ? `Sub-Requirement of ${parentSpec.id}` : 'New Functional Requirement',
      area: parentSpec?.area || MANAGEMENT_AREAS[0],
      reqType: parentSpec?.reqType || 'Functional',
      level: autoLevel,
      tags: parentSpec?.tags?.length ? [...parentSpec.tags] : ['Phase 1'],
      priority: parentSpec?.priority || 'P0 Must',
      status: 'Draft',
      parentId: parentSpec?.id || '',
      dependsOn: [],
      linkedDiagram: parentSpec?.linkedDiagram || diagrams[0]?.name || '',
      linkedMermaid: parentSpec?.linkedMermaid || '',
      owner: '',
      verificationMethod: 'Test',
      verificationRef: '',
      version: 1,
      history: [],
      story: '',
      rules: '- ',
      assumptions: '- ',
      acceptanceCriteria: [{ given: '', when: '', then: '' }],
      techNotes: '',
    };
    commitSpecs((prev) => [item, ...prev]);
    setActiveId(id);
    setViewMode('edit');
    setShowMobileList(false);
  };

  const cloneActiveSpec = () => {
    if (!activeSpec) return;
    const id = nextReqCode();
    const cloned = {
      ...activeSpec,
      id,
      title: `${activeSpec.title || 'Untitled'} (Copy)`,
      status: 'Draft',
      version: 1,
      history: [],
      suspect: false,
      suspectReason: '',
      parentId: '',
      dependsOn: [],
      linkedDiagram: '',
      linkedMermaid: '',
      acceptanceCriteria: Array.isArray(activeSpec.acceptanceCriteria)
        ? activeSpec.acceptanceCriteria.map((ac) => ({ ...ac }))
        : [{ given: '', when: '', then: '' }],
    };
    commitSpecs((prev) => [cloned, ...prev]);
    setActiveId(id);
    setViewMode('edit');
    setShowMobileList(false);
  };

  const importSpecsFromCanvas = () => {
    const { diagrams: latestDiagrams } = readLocalDiagrams();
    const existingTitles = new Set(specs.map((s) => String(s.title || '').toLowerCase()));
    const created = [];
    let counter = specs.length + 1;

    latestDiagrams.forEach((diag) => {
      (diag.nodes || []).forEach((n) => {
        if (n.data?.shape === 'swimlane' || n.data?.shape === 'group') return;
        const title = String(n.data?.title || '').trim();
        if (!title || existingTitles.has(title.toLowerCase())) return;
        existingTitles.add(title.toLowerCase());
        const matchedArea =
          MANAGEMENT_AREAS.find((a) => title.startsWith(a.split(' ')[0])) || MANAGEMENT_AREAS[0];
        const m = n.data?.meta || {};
        created.push({
          id: `REQ-${String(counter++).padStart(3, '0')}`,
          title,
          area: matchedArea,
          reqType: 'Functional',
          level: 'L1',
          tags: title.includes('Phase 2') ? ['Phase 2+'] : ['Phase 1'],
          priority: 'P0 Must',
          status: m.status === 'Confirmed' ? 'Approved' : 'Draft',
          linkedDiagram: diag.name || '',
          linkedMermaid: '',
          story: n.data?.subtitle || '',
          rules: m.whoApproves ? `- Approver: ${m.whoApproves}` : '- ',
          acceptanceCriteria: [
            {
              given: m.enters ? `Input available (${m.enters})` : 'Authorized SUCT user is signed in',
              when: `${title} action is executed`,
              then: m.outputs
                ? `Record is saved and outputs generated (${m.outputs})`
                : 'Record is saved with audit trail',
            },
          ],
          techNotes: m.memberUpdate ? `Member update: ${m.memberUpdate}` : '',
        });
      });
    });

    if (created.length === 0) return;
    commitSpecs((prev) => [...prev, ...created]);
    if (!activeId) setActiveId(created[0].id);
  };

  const updateActive = (patch) => {
    if (!activeSpec) return;

    // Approval / Verification completeness gate
    if (
      (patch.status === 'Approved' || patch.status === 'Verified') &&
      activeSpec.status !== patch.status
    ) {
      const q = analyzeSpecQuality(
        { ...activeSpec, ...patch },
        specsById,
        childrenByParent,
        diagramNamesSet,
        mermaidNamesSet
      );
      if (!q.canApprove) {
        setGateNotice(
          `Cannot mark ${activeSpec.id} as ${patch.status}: ${q.errors[0]} (fix errors or keep In Review).`
        );
        setTimeout(() => setGateNotice(''), 5000);
        return;
      }
    }

    setGateNotice('');
    const now = new Date().toISOString();

    setSpecs((prev) =>
      prev.map((s) => (s.id === activeSpec.id ? { ...s, ...patch, updatedAt: now } : s))
    );
  };

  const deleteActive = () => {
    if (!activeSpec) return;
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`Delete ${activeSpec.id}: ${activeSpec.title || 'Untitled'}?`)
    ) {
      return;
    }
    const deletedId = activeSpec.id;
    const fallbackParent = activeSpec.parentId || '';
    const remaining = specs
      .filter((s) => s.id !== deletedId)
      .map((s) => ({
        ...s,
        parentId: s.parentId === deletedId ? fallbackParent : s.parentId,
        dependsOn: Array.isArray(s.dependsOn)
          ? s.dependsOn.filter((depId) => depId !== deletedId)
          : s.dependsOn,
      }));
    commitSpecs(remaining);
    setActiveId(remaining[0]?.id || '');
  };

  const hierarchicalSpecs = useMemo(() => {
    const visibleIds = new Set(filteredSpecs.map((s) => s.id));
    const visibleChildren = new Map();
    const roots = [];

    filteredSpecs.forEach((s) => {
      if (s.parentId && s.parentId !== s.id && visibleIds.has(s.parentId)) {
        if (!visibleChildren.has(s.parentId)) visibleChildren.set(s.parentId, []);
        visibleChildren.get(s.parentId).push(s);
      } else {
        roots.push(s);
      }
    });

    const ordered = [];
    const visited = new Set();
    const visit = (spec, depth) => {
      if (visited.has(spec.id)) return;
      visited.add(spec.id);
      const visibleKids = visibleChildren.get(spec.id) || [];
      ordered.push({ spec, depth, hasVisibleKids: visibleKids.length > 0 });
      if (collapsedIds.has(spec.id)) return;
      visibleKids.forEach((child) => visit(child, Math.min(depth + 1, 3)));
    };
    roots.forEach((r) => visit(r, 0));
    filteredSpecs.forEach((s) => {
      if (!visited.has(s.id) && (!s.parentId || !collapsedIds.has(s.parentId))) {
        visit(s, 0);
      }
    });
    return ordered;
  }, [filteredSpecs, collapsedIds]);

  const validParentOptions = useMemo(() => {
    if (!activeSpec) return [];
    const blocked = new Set([activeSpec.id]);
    const queue = [activeSpec.id];
    while (queue.length > 0) {
      const curr = queue.shift();
      (childrenByParent.get(curr) || []).forEach((ch) => {
        if (!blocked.has(ch.id)) {
          blocked.add(ch.id);
          queue.push(ch.id);
        }
      });
    }
    return specs.filter((s) => !blocked.has(s.id));
  }, [specs, activeSpec, childrenByParent]);

  const activeChildren = activeSpec ? childrenByParent.get(activeSpec.id) || [] : [];
  const activeDependsOn = Array.isArray(activeSpec?.dependsOn) ? activeSpec.dependsOn : [];

  const activeQuality = activeSpec ? qualityById.get(activeSpec.id) : null;

  const healthStats = useMemo(() => {
    const total = specs.length;
    if (total === 0) {
      return { total: 0, readyPct: 0, avgScore: 0, errorCount: 0 };
    }
    let ready = 0;
    let scoreSum = 0;
    let errorCount = 0;

    specs.forEach((s) => {
      if (s.status === 'Approved' || s.status === 'Implemented' || s.status === 'Verified') {
        ready += 1;
      }
      const q = qualityById.get(s.id);
      if (q) {
        scoreSum += q.score;
        if (q.errors.length > 0) errorCount += 1;
      }
    });
    return {
      total,
      readyPct: Math.round((ready / total) * 100),
      avgScore: Math.round(scoreSum / total),
      errorCount,
    };
  }, [specs, qualityById]);

  // Coverage & gap metrics. These are the things a bare average score cannot show:
  // where requirements are missing, which diagrams nothing references, and which
  // warnings are shared by most specs (so one fix moves the whole score).
  const coverageStats = useMemo(() => {
    const areaCounts = MANAGEMENT_AREAS.map((area) => ({
      area,
      count: specs.filter((s) => (s.area || '') === area).length,
    }));
    const programmeCounts = PROGRAMME_OPTIONS.map((programme) => ({
      programme,
      count: specs.filter((s) => getSpecProgramme(s) === programme).length,
    }));

    const linkedMermaid = new Set(specs.map((s) => s.linkedMermaid).filter(Boolean));
    const linkedCanvas = new Set(specs.map((s) => s.linkedDiagram).filter(Boolean));
    const orphanMermaid = [...new Set(mermaidItems.map((m) => m.name).filter(Boolean))].filter(
      (name) => !linkedMermaid.has(name)
    );
    const orphanCanvas = [...new Set(diagrams.map((d) => d.name).filter(Boolean))].filter(
      (name) => !linkedCanvas.has(name)
    );

    const decisionIds = (openDecisions || []).map((d) => d.id).filter(Boolean);
    const linkedDecisionIds = new Set(
      specs.flatMap((s) => (Array.isArray(s.linkedDecisions) ? s.linkedDecisions : []))
    );
    const unlinkedDecisions = [...new Set(decisionIds)].filter((id) => !linkedDecisionIds.has(id));

    const blockers = { noOwner: 0, thinAc: 0, parentInDeps: 0, childlessL1: 0, brokenLinks: 0 };
    specs.forEach((s) => {
      if (!String(s.owner || '').trim()) blockers.noOwner += 1;
      if ((s.acceptanceCriteria || []).length < 2) blockers.thinAc += 1;
      if (s.parentId && (s.dependsOn || []).includes(s.parentId)) blockers.parentInDeps += 1;
      if ((s.level || 'L1') === 'L1' && (childrenByParent.get(s.id) || []).length === 0) {
        blockers.childlessL1 += 1;
      }
      const q = qualityById.get(s.id);
      if (q && q.errors.length > 0) blockers.brokenLinks += 1;
    });

    const liftPerFix = [
      { key: 'owner', label: 'Assign an owner', count: blockers.noOwner, points: 6 },
      { key: 'ac', label: 'Add a 2nd acceptance criterion', count: blockers.thinAc, points: 6 },
      { key: 'parent', label: 'Remove parent from Depends On', count: blockers.parentInDeps, points: 6 },
      { key: 'child', label: 'Add L2 children to L1 constraints', count: blockers.childlessL1, points: 6 },
    ].filter((fix) => fix.count > 0);

    const tagNames = [...new Set(specs.flatMap((s) => (Array.isArray(s.tags) ? s.tags : [])))];
    const tagCounts = tagNames
      .map((tag) => ({ tag, count: specs.filter((s) => (s.tags || []).includes(tag)).length }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
    const untagged = specs.filter((s) => !Array.isArray(s.tags) || s.tags.length === 0).length;

    return {
      areaCounts,
      programmeCounts,
      tagCounts,
      untagged,
      orphanMermaid,
      orphanCanvas,
      unlinkedDecisions,
      blockers,
      liftPerFix,
    };
  }, [specs, mermaidItems, diagrams, openDecisions, childrenByParent, qualityById]);

  const usedByMap = useMemo(() => {
    const map = new Map();
    specs.forEach((s) => {
      (Array.isArray(s.dependsOn) ? s.dependsOn : []).forEach((targetId) => {
        if (!map.has(targetId)) map.set(targetId, []);
        map.get(targetId).push(s);
      });
    });
    return map;
  }, [specs]);

  const activeUsedBy = activeSpec ? usedByMap.get(activeSpec.id) || [] : [];

  const breadcrumbChain = useMemo(() => {
    if (!activeSpec) return [];
    const chain = [];
    const seen = new Set();
    let curr = activeSpec;
    while (curr && !seen.has(curr.id)) {
      seen.add(curr.id);
      chain.unshift(curr);
      curr = curr.parentId ? specsById.get(curr.parentId) : null;
    }
    return chain;
  }, [activeSpec, specsById]);

  const toggleCollapse = (id) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const fullMarkdown = useMemo(
    () =>
      generateFullSddMarkdown({
        specs,
        diagrams,
        mermaidItems,
        openDecisions,
        decisionNotes,
      }),
    [specs, diagrams, mermaidItems, openDecisions, decisionNotes]
  );

  const allSpecKitFiles = useMemo(
    () =>
      buildAllSpecKitFiles({
        allSpecs: specs,
        diagrams,
        mermaidItems,
        openDecisions,
        decisionNotes,
      }),
    [specs, diagrams, mermaidItems, openDecisions, decisionNotes]
  );

  const downloadMarkdown = (filename, content) => {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleImportMarkdown = (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target?.result || '');
      const imported = parseSpecsFromMarkdown(content);
      if (imported.length === 0) {
        setImportNotice('No REQ-* blocks found in this .md file.');
        setTimeout(() => setImportNotice(''), 3000);
        return;
      }
      const diff = computeImportDiff(specs, imported);
      setPendingImport({ fileName: file.name, imported, diff });
    };
    reader.readAsText(file);
    ev.target.value = '';
  };

  const applyPendingImport = () => {
    if (!pendingImport) return;
    const { fileName, imported } = pendingImport;
    const now = new Date().toISOString();

    commitSpecs((prev) => {
      const byId = new Map(prev.map((s) => [s.id, s]));
      imported.forEach((item) => {
        const existing = byId.get(item.id);
        byId.set(item.id, { ...(existing || {}), ...item, updatedAt: now });
      });
      return Array.from(byId.values());
    });
    setActiveId(imported[0].id);
    setPendingImport(null);
    setImportNotice(`Merged ${imported.length} spec(s) from ${fileName}`);
    setTimeout(() => setImportNotice(''), 3000);
  };

  const applyBulkPatch = (patch) => {
    if (selectedIds.size === 0) return;
    const requiresGate = patch.status === 'Approved' || patch.status === 'Verified';
    const skipped = [];
    const now = new Date().toISOString();

    commitSpecs((prev) =>
      prev.map((s) => {
        if (!selectedIds.has(s.id)) return s;
        if (requiresGate && s.status !== patch.status) {
          const q = analyzeSpecQuality(
            { ...s, ...patch },
            specsById,
            childrenByParent,
            diagramNamesSet,
            mermaidNamesSet
          );
          if (!q.canApprove) {
            skipped.push(s.id);
            return s;
          }
        }
        return { ...s, ...patch, updatedAt: now };
      })
    );

    if (skipped.length > 0) {
      setGateNotice(
        `Bulk ${patch.status} skipped ${skipped.length} spec(s) failing quality gate: ${skipped.slice(0, 5).join(', ')}${skipped.length > 5 ? '…' : ''}`
      );
      setTimeout(() => setGateNotice(''), 6000);
    }
    setSelectedIds(new Set());
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    levelFilter !== 'ALL' ||
    areaFilter !== 'ALL' ||
    programmeFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    priorityFilter !== 'ALL' ||
    qualityFilter !== 'ALL';

  const resetFilters = () => {
    setSearch('');
    setLevelFilter('ALL');
    setAreaFilter('ALL');
    setProgrammeFilter('ALL');
    setStatusFilter('ALL');
    setTypeFilter('ALL');
    setPriorityFilter('ALL');
    setQualityFilter('ALL');
  };

  useEffect(() => {
    try {
      localStorage.setItem(PANE_WIDTHS_KEY, JSON.stringify(paneWidths));
    } catch {
      // ignore
    }
  }, [paneWidths]);

  useEffect(() => {
    try {
      localStorage.setItem(
        FILTERS_STORAGE_KEY,
        JSON.stringify({
          search,
          statusFilter,
          areaFilter,
          programmeFilter,
          levelFilter,
          typeFilter,
          priorityFilter,
          qualityFilter,
          collapsedIds: Array.from(collapsedIds),
          showRelPanel,
          viewMode,
        })
      );
    } catch {
      // ignore
    }
  }, [search, statusFilter, areaFilter, programmeFilter, levelFilter, typeFilter, priorityFilter, qualityFilter, collapsedIds, showRelPanel, viewMode]);

  useEffect(() => {
    if (!resizingSide) return undefined;
    const onMove = (e) => {
      const dx = e.clientX - dragStartRef.current.startX;
      if (resizingSide === 'left') {
        const nextLeft = Math.min(1000, Math.max(240, dragStartRef.current.startWidth + dx));
        setPaneWidths((prev) => ({ ...prev, left: nextLeft }));
      } else {
        const nextRight = Math.min(460, Math.max(210, dragStartRef.current.startWidth - dx));
        setPaneWidths((prev) => ({ ...prev, right: nextRight }));
      }
    };
    const onUp = () => setResizingSide(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [resizingSide]);

  const startResize = (side, e) => {
    e.preventDefault();
    dragStartRef.current = {
      startX: e.clientX,
      startWidth: side === 'left' ? paneWidths.left : paneWidths.right,
    };
    setResizingSide(side);
  };

  const resetWidth = (side) => {
    setPaneWidths((prev) => ({
      ...prev,
      [side]: side === 'left' ? DEFAULT_LEFT_PANE_WIDTH : DEFAULT_RIGHT_PANE_WIDTH,
    }));
  };

  return (
    <div className={`sdd-shell ${resizingSide ? 'is-resizing' : ''}`}>
      {showMobileList && (
        <div
          className="sdd-mobile-backdrop"
          onClick={() => setShowMobileList(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`sdd-sidebar ${showMobileList ? 'is-mobile-open' : ''}`}
        style={{ width: `${paneWidths.left}px` }}
      >
        <div className="sdd-side-head">
          <div className="sdd-side-title-row">
            <div className="sdd-side-title">
              <FileText size={14} />
              <span>
                Requirements ({filteredSpecs.length}
                {hasActiveFilters ? `/${specs.length}` : ''})
              </span>
            </div>
            {hasActiveFilters && (
              <button type="button" className="sdd-reset-btn" onClick={resetFilters}>
                Reset
              </button>
            )}
            <button
              type="button"
              className="sdd-mobile-close"
              title="Close list"
              onClick={() => setShowMobileList(false)}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="sdd-filters">
          <div className="sdd-search-wrap">
            <Search size={13} />
            <input
              type="text"
              placeholder="Search REQ ID, title, area..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            value={areaFilter}
            aria-label="Filter by Management Area"
            onChange={(e) => setAreaFilter(e.target.value)}
          >
            <option value="ALL">All Management Areas</option>
            {MANAGEMENT_AREAS.map((area) => (
              <option key={area} value={area}>
                {area}
              </option>
            ))}
          </select>
          <div className="sdd-level-pills" role="group" aria-label="Filter by level">
            {['ALL', ...LEVEL_OPTIONS].map((lvl) => (
              <button
                key={lvl}
                type="button"
                className={`sdd-level-pill ${levelFilter === lvl ? 'is-active' : ''}`}
                onClick={() => setLevelFilter(lvl)}
              >
                {lvl === 'ALL' ? 'All Levels' : lvl}
              </button>
            ))}
          </div>
          <div className="sdd-filter-row">
            <select
              value={programmeFilter}
              aria-label="Filter by Programme"
              onChange={(e) => setProgrammeFilter(e.target.value)}
            >
              <option value="ALL">All Programmes</option>
              {PROGRAMME_OPTIONS.map((prog) => (
                <option key={prog} value={prog}>
                  {prog}
                </option>
              ))}
            </select>
            <select
              value={priorityFilter}
              aria-label="Filter by Priority"
              onChange={(e) => setPriorityFilter(e.target.value)}
            >
              <option value="ALL">All Priorities</option>
              {PRIORITY_OPTIONS.map((pr) => (
                <option key={pr} value={pr}>
                  {pr}
                </option>
              ))}
            </select>
          </div>
          <div className="sdd-filter-row">
            <select
              value={statusFilter}
              aria-label="Filter by Status"
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              aria-label="Filter by Type"
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="ALL">All Types</option>
              {REQ_TYPE_OPTIONS.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </select>
          </div>
          <select
            value={qualityFilter}
            aria-label="Filter by Quality"
            onChange={(e) => setQualityFilter(e.target.value)}
          >
            <option value="ALL">All Quality States</option>
            <option value="ISSUES">Needs Attention (Errors / Warnings)</option>
            <option value="READY">Ready (85%+ Score, No Issues)</option>
          </select>
        </div>

        <div className="sdd-list">
          {filteredSpecs.length === 0 ? (
            <div className="sdd-empty-list">
              <div>No specs match these filters.</div>
              {hasActiveFilters && (
                <button type="button" className="exp-btn" onClick={resetFilters}>
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            hierarchicalSpecs.map(({ spec: s, depth, hasVisibleKids }) => {
              const kids = childrenByParent.get(s.id) || [];
              const depCount = Array.isArray(s.dependsOn) ? s.dependsOn.length : 0;
              const isCollapsed = collapsedIds.has(s.id);
              const lvl = s.level || 'L1';
              const tp = s.reqType || 'Functional';
              const q = qualityById.get(s.id);
              const hasIssues = Boolean(q && q.errors.length > 0);
              return (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  className={`sdd-item ${activeSpec?.id === s.id ? 'is-active' : ''} ${
                    depth > 0 ? 'is-child' : ''
                  }`}
                  style={depth > 0 ? { marginLeft: `${depth * 14}px` } : undefined}
                  onClick={() => {
                    setActiveId(s.id);
                    setViewMode('edit');
                    onSelectRequirementsTab?.();
                    setShowMobileList(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveId(s.id);
                      setViewMode('edit');
                      onSelectRequirementsTab?.();
                      setShowMobileList(false);
                    }
                  }}
                >
                  <div className="sdd-item-top">
                    <span className="sdd-item-id">
                      {hasVisibleKids && (
                        <button
                          type="button"
                          className="sdd-tree-toggle"
                          title={isCollapsed ? 'Expand children' : 'Collapse children'}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCollapse(s.id);
                          }}
                        >
                          {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                        </button>
                      )}
                      {depth > 0 && <CornerDownRight size={11} className="sdd-child-arrow" />}
                      {s.id}
                    </span>
                    <div className="sdd-item-badges">
                      <span className={`sdd-level-badge is-${lvl.toLowerCase()}`}>{lvl}</span>
                      <span
                        className={`sdd-status is-${String(s.status || 'Draft')
                          .toLowerCase()
                          .replace(/\s+/g, '-')}`}
                      >
                        {s.status || 'Draft'}
                      </span>
                    </div>
                  </div>
                  <div className="sdd-item-title">{s.title || 'Untitled'}</div>
                  <div className="sdd-item-meta">
                    <span>
                      {tp}
                      {Array.isArray(s.tags) && s.tags.length > 0
                        ? ` · ${s.tags.join(' · ')}`
                        : ''}
                      {hasIssues ? ' · Incomplete' : ''}
                    </span>
                    {(kids.length > 0 || depCount > 0) && (
                      <span className="sdd-item-rel">
                        {kids.length > 0 ? `${kids.length} sub` : ''}
                        {kids.length > 0 && depCount > 0 ? ' · ' : ''}
                        {depCount > 0 ? `${depCount} link` : ''}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      <div
        className={`sdd-resizer ${resizingSide === 'left' ? 'is-active' : ''}`}
        role="separator"
        aria-orientation="vertical"
        title="Drag to resize · Double-click to reset"
        onPointerDown={(e) => startResize('left', e)}
        onDoubleClick={() => resetWidth('left')}
      />

      <section className="sdd-main">
        <div className="sdd-toolbar">
          <div className="sdd-view-tabs">
            <button
              type="button"
              className="exp-btn sdd-mobile-reqs-btn"
              onClick={() => setShowMobileList((v) => !v)}
            >
              <ListTree size={13} /> Reqs ({specs.length})
            </button>
            <div className="sdd-crud-wrap" ref={crudMenuRef}>
              <button
                type="button"
                className="exp-btn is-primary"
                onClick={() => setShowCrudMenu((v) => !v)}
              >
                <MoreHorizontal size={13} /> Requirement ▾
              </button>
              {showCrudMenu && (
                <div className="sdd-crud-menu" role="menu">
                  <button
                    type="button"
                    onClick={() => {
                      addNewSpec();
                      setShowCrudMenu(false);
                    }}
                  >
                    <Plus size={13} /> <span>New Requirement</span>
                  </button>
                  {activeSpec && (
                    <button
                      type="button"
                      onClick={() => {
                        addNewSpec(activeSpec);
                        setShowCrudMenu(false);
                      }}
                    >
                      <GitBranch size={13} />{' '}
                      <span>
                        New Child ({(activeSpec.level || 'L1') === 'L1' ? 'L2' : 'L3'})
                      </span>
                    </button>
                  )}
                  {activeSpec && (
                    <button
                      type="button"
                      onClick={() => {
                        cloneActiveSpec();
                        setShowCrudMenu(false);
                      }}
                    >
                      <CopyPlus size={13} /> <span>Clone (No Links)</span>
                    </button>
                  )}
                  <div className="sdd-crud-sep" />
                  <button
                    type="button"
                    onClick={() => {
                      importSpecsFromCanvas();
                      setShowCrudMenu(false);
                    }}
                  >
                    <Sparkles size={13} /> <span>Import From Canvas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      importMdRef.current?.click();
                      setShowCrudMenu(false);
                    }}
                  >
                    <Upload size={13} /> <span>Import From .md</span>
                  </button>
                  {activeSpec && (
                    <>
                      <div className="sdd-crud-sep" />
                      <button
                        type="button"
                        className="is-danger"
                        onClick={() => {
                          deleteActive();
                          setShowCrudMenu(false);
                        }}
                      >
                        <Trash2 size={13} /> <span>Delete Requirement</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              className={`exp-btn ${topMode === 'specs' && viewMode === 'edit' ? 'is-primary' : ''}`}
              onClick={() => {
                onSelectRequirementsTab?.();
                setViewMode('edit');
              }}
            >
              <Edit3 size={13} /> Editor
            </button>
            <button
              type="button"
              className={`exp-btn ${viewMode === 'preview' ? 'is-primary' : ''}`}
              onClick={() => {
                onSelectRequirementsTab?.();
                setViewMode('preview');
              }}
            >
              <Eye size={13} /> .md Preview
            </button>
            <button
              type="button"
              className="exp-btn"
              disabled={undoStack.length === 0}
              title="Undo last structural/batch change"
              onClick={handleUndo}
            >
              <Undo2 size={13} />
            </button>
            <button
              type="button"
              className="exp-btn"
              disabled={redoStack.length === 0}
              title="Redo"
              onClick={handleRedo}
            >
              <Redo2 size={13} />
            </button>
          </div>
          <div className="sdd-export-actions">
            <input
              ref={importMdRef}
              type="file"
              accept=".md,.markdown,text/markdown"
              style={{ display: 'none' }}
              onChange={handleImportMarkdown}
            />
            {importNotice && <span className="sdd-import-notice">{importNotice}</span>}
            <div className="sdd-crud-wrap" ref={exportMenuRef}>
              <button
                type="button"
                className="exp-btn"
                onClick={() => setShowExportMenu((v) => !v)}
              >
                <Download size={13} /> Export ▾
              </button>
              {showExportMenu && (
                <div className="sdd-crud-menu is-right" role="menu">
                  <button
                    type="button"
                    onClick={() => {
                      const zipBlob = createZipFromFiles(allSpecKitFiles);
                      const url = URL.createObjectURL(zipBlob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'suct-spec-kit-full.zip';
                      a.click();
                      URL.revokeObjectURL(url);
                      setShowExportMenu(false);
                    }}
                  >
                    <Download size={13} /> <span>Spec Kit (.zip)</span>
                  </button>
                  <div className="sdd-crud-sep" />
                  {activeSpec && (
                    <button
                      type="button"
                      onClick={() => {
                        downloadMarkdown(
                          `${activeSpec.id.toLowerCase()}.md`,
                          generateSingleSpecMarkdown(activeSpec)
                        );
                        setShowExportMenu(false);
                      }}
                    >
                      <Download size={13} /> <span>This Spec (.md)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      downloadMarkdown('suct-spec-driven-master.md', fullMarkdown);
                      setShowExportMenu(false);
                    }}
                  >
                    <Download size={13} /> <span>Full SDD (.md)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      copyText('full', fullMarkdown);
                      setShowExportMenu(false);
                    }}
                  >
                    {copiedKey === 'full' ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedKey === 'full' ? 'Copied Full .md' : 'Copy Full .md'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const jsonStr = generateAiWorkspaceJson({
                        specs,
                        diagrams,
                        mermaidItems,
                      });
                      const blob = new Blob([jsonStr], {
                        type: 'application/json;charset=utf-8',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'suct-rms-ai-workspace.json';
                      a.click();
                      URL.revokeObjectURL(url);
                      setShowExportMenu(false);
                    }}
                  >
                    <Code2 size={13} /> <span>AI Workspace (.json)</span>
                  </button>
                </div>
              )}
            </div>
            {viewMode === 'edit' && activeSpec && (
              <button
                type="button"
                className={`exp-btn ${showRelPanel ? 'is-primary' : ''}`}
                title="Toggle Relationships & Traceability panel"
                onClick={() => setShowRelPanel((v) => !v)}
              >
                <PanelRight size={13} /> Links
              </button>
            )}
          </div>
        </div>

        {topMode === 'specs' && viewMode === 'preview' ? (
          <div className="sdd-preview-wrap">
            <div className="sdd-md-preview-bar">
              <button
                type="button"
                className={`exp-btn ${!showRawMd ? 'is-primary' : ''}`}
                onClick={() => setShowRawMd(false)}
              >
                <Eye size={13} /> Rendered Preview
              </button>
              <button
                type="button"
                className={`exp-btn ${showRawMd ? 'is-primary' : ''}`}
                onClick={() => setShowRawMd(true)}
              >
                <Code2 size={13} /> Raw .md
              </button>
            </div>
            {showRawMd ? (
              <pre className="sdd-md-pre">{fullMarkdown}</pre>
            ) : (
              <MarkdownPreview markdown={fullMarkdown} />
            )}
          </div>
        ) : topMode === 'assumptions' ? (
          <div className="sdd-matrix-wrap">
            <div className="sdd-assump-header">
              <div>
                <h3>All Assumptions Across Levels ({filteredSpecs.length})</h3>
                <p className="sdd-muted">
                  Review and edit assumptions for L1, L2, and L3 requirements in one place. Use the level pills on the left to filter by L1, L2, or L3.
                </p>
              </div>
            </div>
            <div className="sdd-assump-list">
              {filteredSpecs.map((s) => (
                <div key={s.id} className="sdd-assump-card">
                  <div className="sdd-assump-card-head">
                    <div className="sdd-assump-card-title">
                      <span className={`sdd-level-badge is-${(s.level || 'L1').toLowerCase()}`}>
                        {s.level || 'L1'}
                      </span>
                      <strong>{s.id}</strong>
                      <span>{s.title}</span>
                    </div>
                    <button
                      type="button"
                      className="exp-btn"
                      onClick={() => {
                        setActiveId(s.id);
                        setViewMode('edit');
                        onSelectRequirementsTab?.();
                      }}
                    >
                      <ArrowUpRight size={12} /> Open Spec
                    </button>
                  </div>
                  <AutoResizeTextarea
                    rows={2}
                    placeholder="- Add or clarify assumptions for this requirement..."
                    value={s.assumptions || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      const now = new Date().toISOString();
                      setSpecs((prev) =>
                        prev.map((item) =>
                          item.id === s.id ? { ...item, assumptions: val, updatedAt: now } : item
                        )
                      );
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        ) : topMode === 'matrix' ? (
          <div className="sdd-matrix-wrap">
            <div className="sdd-health-kpis">
              <div className="sdd-kpi-card">
                <span className="sdd-kpi-label">Total Requirements</span>
                <strong className="sdd-kpi-val">{healthStats.total}</strong>
              </div>
              <div className="sdd-kpi-card">
                <span className="sdd-kpi-label">Approved / Verified</span>
                <strong className="sdd-kpi-val">{healthStats.readyPct}%</strong>
              </div>
              <div className="sdd-kpi-card">
                <span className="sdd-kpi-label">Avg Quality Score</span>
                <strong className="sdd-kpi-val">{healthStats.avgScore}%</strong>
              </div>
              <div className="sdd-kpi-card is-err">
                <span className="sdd-kpi-label">Incomplete / Errors</span>
                <strong className="sdd-kpi-val">{healthStats.errorCount}</strong>
              </div>
            </div>

            {selectedIds.size > 0 && (
              <div className="sdd-bulk-bar">
                <span>
                  <strong>{selectedIds.size}</strong> selected
                </span>
                <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="exp-btn is-primary"
                  onClick={() => applyBulkPatch({ status: bulkStatus })}
                >
                  Apply Status
                </button>
                <select
                  value={bulkOwner}
                  title="Assign a requirement owner to all selected specs"
                  onChange={(e) => setBulkOwner(e.target.value)}
                >
                  {PEOPLE_OPTIONS.map((person) => (
                    <option key={person} value={person}>
                      {person}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="exp-btn"
                  onClick={() => applyBulkPatch({ owner: bulkOwner })}
                >
                  Assign Owner
                </button>
                <select
                  value={bulkTag}
                  title="Add a planning tag to all selected specs"
                  onChange={(e) => setBulkTag(e.target.value)}
                >
                  {TAG_OPTIONS.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="exp-btn"
                  onClick={() => {
                    if (selectedIds.size === 0) return;
                    const now = new Date().toISOString();
                    commitSpecs((prev) =>
                      prev.map((s) =>
                        selectedIds.has(s.id)
                          ? {
                              ...s,
                              tags: [...new Set([...(Array.isArray(s.tags) ? s.tags : []), bulkTag])],
                              updatedAt: now,
                            }
                          : s
                      )
                    );
                  }}
                >
                  Add Tag
                </button>
                <button
                  type="button"
                  className="exp-btn"
                  onClick={() => setSelectedIds(new Set())}
                >
                  Deselect
                </button>
              </div>
            )}

            <div className="sdd-matrix-table-wrap">
              <table className="sdd-matrix-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        checked={
                          filteredSpecs.length > 0 &&
                          filteredSpecs.every((s) => selectedIds.has(s.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedIds(new Set(filteredSpecs.map((s) => s.id)));
                          } else {
                            setSelectedIds(new Set());
                          }
                        }}
                      />
                    </th>
                    <th>ID</th>
                    <th>Lvl</th>
                    <th>Title</th>
                    <th>Status</th>
                    <th>Owner</th>
                    <th>Parent</th>
                    <th>Deps</th>
                    <th>V&amp;V</th>
                    <th>Quality</th>
                    <th>Flags</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSpecs.map((s) => {
                    const q = qualityById.get(s.id) || { score: 100, errors: [], warnings: [] };
                    return (
                      <tr
                        key={s.id}
                        onClick={() => {
                          setActiveId(s.id);
                          setViewMode('edit');
                          onSelectRequirementsTab?.();
                        }}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.has(s.id)}
                            onChange={(e) => {
                              setSelectedIds((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) next.add(s.id);
                                else next.delete(s.id);
                                return next;
                              });
                            }}
                          />
                        </td>
                        <td className="sdd-mx-id">{s.id}</td>
                        <td>{s.level || 'L1'}</td>
                        <td className="sdd-mx-title">{s.title}</td>
                        <td>
                          <span
                            className={`sdd-status is-${String(s.status || 'Draft')
                              .toLowerCase()
                              .replace(/\s+/g, '-')}`}
                          >
                            {s.status || 'Draft'}
                          </span>
                        </td>
                        <td>{s.owner || '—'}</td>
                        <td>{s.parentId || '—'}</td>
                        <td>{Array.isArray(s.dependsOn) ? s.dependsOn.length : 0}</td>
                        <td>
                          {s.verificationRef
                            ? `${s.verificationMethod || 'Test'}: ${s.verificationRef}`
                            : s.verificationMethod || '—'}
                        </td>
                        <td>
                          <span
                            className={`sdd-q-pill ${
                              q.score >= 85 ? 'is-good' : q.score >= 60 ? 'is-warn' : 'is-bad'
                            }`}
                          >
                            {q.score}%
                          </span>
                        </td>
                        <td>
                          {q.errors.length > 0 && (
                            <span className="sdd-flag-err">{q.errors.length} err</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : topMode === 'coverage' ? (
          <div className="sdd-matrix-wrap">
            <div className="sdd-health-kpis">
              <div className="sdd-kpi-card">
                <span className="sdd-kpi-label">Total Requirements</span>
                <strong className="sdd-kpi-val">{healthStats.total}</strong>
              </div>
              <div className="sdd-kpi-card">
                <span className="sdd-kpi-label">Approved / Verified</span>
                <strong className="sdd-kpi-val">{healthStats.readyPct}%</strong>
              </div>
              <div className="sdd-kpi-card">
                <span className="sdd-kpi-label">Avg Quality Score</span>
                <strong className="sdd-kpi-val">{healthStats.avgScore}%</strong>
              </div>
              <div className="sdd-kpi-card is-err">
                <span className="sdd-kpi-label">Incomplete / Errors</span>
                <strong className="sdd-kpi-val">{healthStats.errorCount}</strong>
              </div>
            </div>

            <div className="sdd-coverage">
              <div className="sdd-coverage-head">
                <h3>Coverage &amp; Gaps</h3>
                <p className="sdd-muted">
                  The average score measures <em>completeness of what is written</em>. This panel shows
                  what is still missing, and which single fix moves the score the most.
                </p>
              </div>
              <div className="sdd-coverage-grid">
                <section className="sdd-coverage-card">
                  <h4>
                    Areas with no requirements (
                    {coverageStats.areaCounts.filter((a) => a.count === 0).length}/
                    {coverageStats.areaCounts.length})
                  </h4>
                  <div className="sdd-chip-row">
                    {coverageStats.areaCounts.filter((a) => a.count === 0).length === 0 ? (
                      <span className="sdd-chip is-good">Every taxonomy area has at least one requirement</span>
                    ) : (
                      coverageStats.areaCounts
                        .filter((a) => a.count === 0)
                        .map((a) => (
                          <span key={a.area} className="sdd-chip is-bad" title="No requirement covers this area">
                            {a.area}
                          </span>
                        ))
                    )}
                  </div>
                  <div className="sdd-chip-row">
                    {coverageStats.areaCounts
                      .filter((a) => a.count > 0)
                      .map((a) => (
                        <span key={a.area} className="sdd-chip">
                          {a.area} · {a.count}
                        </span>
                      ))}
                  </div>
                </section>

                <section className="sdd-coverage-card">
                  <h4>Programme coverage</h4>
                  <div className="sdd-chip-row">
                    {coverageStats.programmeCounts.map((p) => (
                      <span
                        key={p.programme}
                        className={`sdd-chip ${p.count === 0 ? 'is-bad' : ''}`}
                        title={p.count === 0 ? 'No requirement mentions this programme' : `${p.count} requirements`}
                      >
                        {p.programme} · {p.count}
                      </span>
                    ))}
                  </div>
                </section>

                <section className="sdd-coverage-card">
                  <h4>Tags (phase / release / stream)</h4>
                  <div className="sdd-chip-row">
                    {coverageStats.tagCounts.length === 0 ? (
                      <span className="sdd-chip is-bad">No tags assigned yet</span>
                    ) : (
                      coverageStats.tagCounts.map((t) => (
                        <span key={t.tag} className="sdd-chip">
                          {t.tag} · {t.count}
                        </span>
                      ))
                    )}
                    {coverageStats.untagged > 0 && (
                      <span className="sdd-chip is-bad">{coverageStats.untagged} untagged</span>
                    )}
                  </div>
                  <p className="sdd-muted sdd-coverage-note">
                    Tags replace the old single Phase field. A requirement can carry several: one phase,
                    one release, plus any stream such as MVP or Compliance.
                  </p>
                </section>

                <section className="sdd-coverage-card">
                  <h4>Why the score is not 100</h4>
                  <ul className="sdd-gap-list">
                    {coverageStats.liftPerFix.length === 0 ? (
                      <li className="is-good">No shared warnings left</li>
                    ) : (
                      coverageStats.liftPerFix.map((fix) => (
                        <li key={fix.key}>
                          <span>{fix.label}</span>
                          <strong>
                            {fix.count} spec{fix.count === 1 ? '' : 's'} · +{fix.points} pts
                          </strong>
                        </li>
                      ))
                    )}
                  </ul>
                  <p className="sdd-muted sdd-coverage-note">
                    Errors block approval ({coverageStats.blockers.brokenLinks} spec
                    {coverageStats.blockers.brokenLinks === 1 ? '' : 's'} with errors). Warnings only
                    reduce the score.
                  </p>
                </section>

                <section className="sdd-coverage-card">
                  <h4>Traceability</h4>
                  <ul className="sdd-gap-list">
                    <li>
                      <span>Mermaid diagrams with no requirement</span>
                      <strong className={coverageStats.orphanMermaid.length ? 'is-warn' : 'is-good'}>
                        {coverageStats.orphanMermaid.length}
                      </strong>
                    </li>
                    <li>
                      <span>Canvas diagrams with no requirement</span>
                      <strong className={coverageStats.orphanCanvas.length ? 'is-warn' : 'is-good'}>
                        {coverageStats.orphanCanvas.length}
                      </strong>
                    </li>
                  </ul>
                  {coverageStats.orphanMermaid.length > 0 && (
                    <details className="sdd-coverage-details">
                      <summary>Unreferenced Mermaid diagrams</summary>
                      <ul>
                        {coverageStats.orphanMermaid.map((name) => (
                          <li key={name}>{name}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </section>
              </div>
            </div>
          </div>
        ) : activeSpec ? (
          <div className="sdd-body-3pane">
            <div className="sdd-editor">
              <div className="sdd-editor-inner">
                {gateNotice && (
                  <div className="sdd-gate-alert">
                    <AlertTriangle size={14} />
                    <span>{gateNotice}</span>
                  </div>
                )}

                {!showRelPanel && (
                  <div className="sdd-hier-nav" aria-label="Parent and child navigation">
                    <div className="sdd-hier-group">
                      <span className="sdd-hier-label">Parent:</span>
                      {activeSpec.parentId && specsById.has(activeSpec.parentId) ? (
                        <button
                          type="button"
                          className="sdd-hier-pill is-parent"
                          title={`Jump up to parent ${activeSpec.parentId}`}
                          onClick={() => setActiveId(activeSpec.parentId)}
                        >
                          ↑ {specsById.get(activeSpec.parentId).level || 'L1'}: {activeSpec.parentId} —{' '}
                          {specsById.get(activeSpec.parentId).title}
                        </button>
                      ) : (
                        <span className="sdd-hier-none">Top-Level ({activeSpec.level || 'L1'})</span>
                      )}
                    </div>
                    <div className="sdd-hier-group">
                      <span className="sdd-hier-label">Children ({activeChildren.length}):</span>
                      {activeChildren.length > 0 ? (
                        activeChildren.map((ch) => (
                          <button
                            key={ch.id}
                            type="button"
                            className="sdd-hier-pill is-child"
                            title={`Jump down to child ${ch.id}`}
                            onClick={() => setActiveId(ch.id)}
                          >
                            ↓ {ch.level || 'L2'}: {ch.id}
                          </button>
                        ))
                      ) : (
                        <span className="sdd-hier-none">None</span>
                      )}
                    </div>
                  </div>
                )}

                <div className="sdd-title-row">
                  <label className="sdd-field sdd-id-compact">
                    <span>ID</span>
                    <input
                      type="text"
                      value={activeSpec.id}
                      onChange={(e) => {
                        const oldId = activeSpec.id;
                        const nextId = e.target.value;
                        setSpecs((prev) =>
                          prev.map((s) => {
                            const updatedDeps = Array.isArray(s.dependsOn)
                              ? s.dependsOn.map((d) => (d === oldId ? nextId : d))
                              : s.dependsOn;
                            if (s.id === oldId) {
                              return { ...s, id: nextId, dependsOn: updatedDeps };
                            }
                            return {
                              ...s,
                              parentId: s.parentId === oldId ? nextId : s.parentId,
                              dependsOn: updatedDeps,
                            };
                          })
                        );
                        setActiveId(nextId);
                      }}
                    />
                  </label>
                  <label className="sdd-field sdd-title-main">
                    <span>Title</span>
                    <input
                      type="text"
                      value={activeSpec.title || ''}
                      onChange={(e) => updateActive({ title: e.target.value })}
                    />
                  </label>
                  {activeQuality && (
                    <div className="sdd-field" style={{ flex: '0 0 auto' }}>
                      <span>Quality</span>
                      <span
                        className={`sdd-q-pill ${
                          activeQuality.score >= 85
                            ? 'is-good'
                            : activeQuality.score >= 60
                              ? 'is-warn'
                              : 'is-bad'
                        }`}
                        style={{ height: 34, display: 'inline-flex', alignItems: 'center', padding: '0 10px' }}
                      >
                        {activeQuality.score >= 85 ? (
                          <CheckCircle2 size={12} />
                        ) : (
                          <AlertTriangle size={12} />
                        )}
                        {activeQuality.score}%
                      </span>
                    </div>
                  )}
                </div>

                {activeQuality && (activeQuality.errors.length > 0 || activeQuality.warnings.length > 0) && (
                  <div className="sdd-health-issues" style={{ marginTop: -4, marginBottom: 8 }}>
                    {activeQuality.errors.map((err, i) => (
                      <span key={`e-${i}`} className="sdd-issue-chip is-err">
                        {err}
                      </span>
                    ))}
                    {activeQuality.warnings.map((w, i) => (
                      <span key={`w-${i}`} className="sdd-issue-chip is-warn">
                        {w}
                      </span>
                    ))}
                  </div>
                )}

                <div className="sdd-meta-strip">
                  <label className="sdd-meta-chip sdd-meta-area">
                    <span>Area</span>
                    <select
                      value={activeSpec.area || MANAGEMENT_AREAS[0]}
                      onChange={(e) => updateActive({ area: e.target.value })}
                    >
                      {MANAGEMENT_AREAS.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sdd-meta-chip">
                    <span>Level</span>
                    <select
                      value={activeSpec.level || 'L1'}
                      onChange={(e) => updateActive({ level: e.target.value })}
                    >
                      {LEVEL_OPTIONS.map((lv) => (
                        <option key={lv} value={lv}>
                          {lv}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sdd-meta-chip">
                    <span>Type</span>
                    <select
                      value={activeSpec.reqType || 'Functional'}
                      onChange={(e) => updateActive({ reqType: e.target.value })}
                    >
                      {REQ_TYPE_OPTIONS.map((tp) => (
                        <option key={tp} value={tp}>
                          {tp}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sdd-meta-chip">
                    <span>Status</span>
                    <select
                      value={activeSpec.status || 'Draft'}
                      onChange={(e) => updateActive({ status: e.target.value })}
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sdd-meta-chip">
                    <span>Priority</span>
                    <select
                      value={activeSpec.priority || 'P0 Must'}
                      onChange={(e) => updateActive({ priority: e.target.value })}
                    >
                      {PRIORITY_OPTIONS.map((pr) => (
                        <option key={pr} value={pr}>
                          {pr}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

              <label className="sdd-field">
                <span>Specification</span>
                <AutoResizeTextarea
                  rows={2}
                  placeholder="Describe what the system must do..."
                  value={activeSpec.story || ''}
                  onChange={(e) => updateActive({ story: e.target.value })}
                />
              </label>

              <label className="sdd-field">
                <span>Assumptions (Clarify &amp; Confirm)</span>
                <AutoResizeTextarea
                  rows={2}
                  placeholder="- Assumption 1 (e.g., One user has one primary phone/email)"
                  value={activeSpec.assumptions || ''}
                  onChange={(e) => updateActive({ assumptions: e.target.value })}
                />
              </label>

              <label className="sdd-field">
                <span>Business Rules</span>
                <AutoResizeTextarea
                  className="sdd-rules-textarea"
                  rows={4}
                  placeholder="- Rule 1&#10;- Rule 2"
                  value={activeSpec.rules || ''}
                  onChange={(e) => updateActive({ rules: e.target.value })}
                />
              </label>

              <div className="sdd-ac-block">
                <div className="sdd-ac-head">
                  <span>Acceptance Criteria (Given / When / Then)</span>
                  <button
                    type="button"
                    className="exp-btn"
                    onClick={() =>
                      updateActive({
                        acceptanceCriteria: [
                          ...(activeSpec.acceptanceCriteria || []),
                          { given: '', when: '', then: '' },
                        ],
                      })
                    }
                  >
                    <Plus size={12} /> Add Criterion
                  </button>
                </div>
                {(activeSpec.acceptanceCriteria || []).map((ac, idx) => (
                  <div key={idx} className="sdd-ac-card">
                    <div className="sdd-ac-inputs">
                      <label className="sdd-ac-field">
                        <span className="sdd-ac-pill">GIVEN</span>
                        <input
                          type="text"
                          placeholder="Initial state or precondition..."
                          value={ac.given || ''}
                          onChange={(e) => {
                            const next = [...(activeSpec.acceptanceCriteria || [])];
                            next[idx] = { ...next[idx], given: e.target.value };
                            updateActive({ acceptanceCriteria: next });
                          }}
                        />
                      </label>
                      <label className="sdd-ac-field">
                        <span className="sdd-ac-pill">WHEN</span>
                        <input
                          type="text"
                          placeholder="User action or event..."
                          value={ac.when || ''}
                          onChange={(e) => {
                            const next = [...(activeSpec.acceptanceCriteria || [])];
                            next[idx] = { ...next[idx], when: e.target.value };
                            updateActive({ acceptanceCriteria: next });
                          }}
                        />
                      </label>
                      <label className="sdd-ac-field">
                        <span className="sdd-ac-pill">THEN</span>
                        <input
                          type="text"
                          placeholder="Expected outcome..."
                          value={ac.then || ''}
                          onChange={(e) => {
                            const next = [...(activeSpec.acceptanceCriteria || [])];
                            next[idx] = { ...next[idx], then: e.target.value };
                            updateActive({ acceptanceCriteria: next });
                          }}
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      className="ce-icon-btn is-danger"
                      title="Remove criterion"
                      onClick={() => {
                        const next = (activeSpec.acceptanceCriteria || []).filter(
                          (_, i) => i !== idx
                        );
                        updateActive({ acceptanceCriteria: next });
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="sdd-field">
                <span>Tags (phase / release / stream)</span>
                <div className="sdd-comp-pills">
                  {[
                    ...new Set([
                      ...TAG_OPTIONS,
                      ...(Array.isArray(activeSpec.tags) ? activeSpec.tags : []),
                    ]),
                  ].map((tag) => {
                    const activeTags = Array.isArray(activeSpec.tags) ? activeSpec.tags : [];
                    const isOn = activeTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        className={`sdd-comp-pill ${isOn ? 'is-on' : ''}`}
                        onClick={() =>
                          updateActive({
                            tags: isOn
                              ? activeTags.filter((t) => t !== tag)
                              : [...activeTags, tag],
                          })
                        }
                      >
                        {tag}
                      </button>
                    );
                  })}
                  <input
                    type="text"
                    className="sdd-tag-input"
                    placeholder="+ custom tag"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return;
                      e.preventDefault();
                      const next = tagDraft.trim();
                      if (!next) return;
                      const activeTags = Array.isArray(activeSpec.tags) ? activeSpec.tags : [];
                      if (!activeTags.includes(next)) updateActive({ tags: [...activeTags, next] });
                      setTagDraft('');
                    }}
                  />
                </div>
              </div>

              <div className="sdd-vv-row">
                <label className="sdd-field">
                  <span>Owner / Author</span>
                  <select
                    value={activeSpec.owner || ''}
                    onChange={(e) => updateActive({ owner: e.target.value })}
                  >
                    <option value="">Unassigned</option>
                    {[...new Set([...PEOPLE_OPTIONS, activeSpec.owner].filter(Boolean))].map((person) => (
                      <option key={person} value={person}>
                        {person}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="sdd-field">
                  <span>Approver / Sign-off</span>
                  <select
                    value={activeSpec.approver || ''}
                    onChange={(e) => updateActive({ approver: e.target.value })}
                  >
                    <option value="">Not yet approved</option>
                    {[...new Set([...PEOPLE_OPTIONS, activeSpec.approver].filter(Boolean))].map((person) => (
                      <option key={person} value={person}>
                        {person}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="sdd-vv-row">
                <label className="sdd-field">
                  <span>Verification Ref (Test ID / PR)</span>
                  <input
                    type="text"
                    placeholder="e.g., tests/test_auth.py#L45 or PR #12"
                    value={activeSpec.verificationRef || ''}
                    onChange={(e) => updateActive({ verificationRef: e.target.value })}
                  />
                </label>
              </div>

              <div className="sdd-field">
                <span>Allocated System Components (System → Software Boundary)</span>
                <div className="sdd-comp-pills">
                  {SYSTEM_COMPONENTS.map((comp) => {
                    const activeComps = Array.isArray(activeSpec.allocatedComponents)
                      ? activeSpec.allocatedComponents
                      : [];
                    const isOn = activeComps.includes(comp);
                    return (
                      <button
                        key={comp}
                        type="button"
                        className={`sdd-comp-pill ${isOn ? 'is-active' : ''}`}
                        onClick={() => {
                          const next = isOn
                            ? activeComps.filter((c) => c !== comp)
                            : [...activeComps, comp];
                          updateActive({ allocatedComponents: next });
                        }}
                      >
                        {comp}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sdd-docs-box">
                <div className="sdd-ac-head">
                  <span>
                    <Paperclip size={12} className="sdd-inline-icon" /> Supporting Documents &amp;
                    Evidence ({(activeSpec.supportingDocs || []).length})
                  </span>
                </div>
                {(activeSpec.supportingDocs || []).length > 0 && (
                  <div className="sdd-docs-list">
                    {(activeSpec.supportingDocs || []).map((doc, idx) => (
                      <div key={idx} className="sdd-doc-row">
                        <span className="sdd-ver-pill">{doc.docType || 'Doc'}</span>
                        <span className="sdd-doc-title">{doc.title}</span>
                        {doc.url && <span className="sdd-doc-url">{doc.url}</span>}
                        <button
                          type="button"
                          className="ce-icon-btn is-danger"
                          title="Remove document link"
                          onClick={() => {
                            const next = (activeSpec.supportingDocs || []).filter(
                              (_, i) => i !== idx
                            );
                            updateActive({ supportingDocs: next });
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="sdd-doc-add-row">
                  <select
                    value={newDocType}
                    onChange={(e) => setNewDocType(e.target.value)}
                  >
                    {DOC_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Document title (e.g., Keycloak OIDC ADR-02)"
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="URL / repo path (e.g., docs/adr/002.md)"
                    value={newDocUrl}
                    onChange={(e) => setNewDocUrl(e.target.value)}
                  />
                  <button
                    type="button"
                    className="exp-btn"
                    onClick={() => {
                      const title = newDocTitle.trim();
                      if (!title) return;
                      const next = [
                        ...(activeSpec.supportingDocs || []),
                        { docType: newDocType, title, url: newDocUrl.trim() },
                      ];
                      updateActive({ supportingDocs: next });
                      setNewDocTitle('');
                      setNewDocUrl('');
                    }}
                  >
                    <Plus size={12} /> Attach
                  </button>
                </div>
              </div>

              <label className="sdd-field">
                <span className="sdd-field-head-row">
                  <span>Data Fields &amp; Technical Notes (for AI Agents)</span>
                  <button
                    type="button"
                    className="sdd-inline-template-btn"
                    onClick={() => {
                      const tpl = [
                        'Actors/Roles: ',
                        'Entities/Fields: ',
                        'API Endpoints: ',
                        'Edge Cases / Errors: ',
                      ].join('\n');
                      const next = activeSpec.techNotes?.trim()
                        ? `${activeSpec.techNotes.trim()}\n${tpl}`
                        : tpl;
                      updateActive({ techNotes: next });
                    }}
                  >
                    + AI Contract Template
                  </button>
                </span>
                <AutoResizeTextarea
                  rows={2}
                  placeholder="Actors/Roles, Entities, API endpoints, permissions, edge cases..."
                  value={activeSpec.techNotes || ''}
                  onChange={(e) => updateActive({ techNotes: e.target.value })}
                />
              </label>
            </div>
          </div>

          {showRelPanel && (
            <>
              <div
                className={`sdd-resizer ${resizingSide === 'right' ? 'is-active' : ''}`}
                role="separator"
                aria-orientation="vertical"
                title="Drag to resize · Double-click to reset"
                onPointerDown={(e) => startResize('right', e)}
                onDoubleClick={() => resetWidth('right')}
              />
              <aside className="sdd-rel-panel" style={{ width: `${paneWidths.right}px` }}>
              <div className="sdd-rel-panel-head">
                <span>Relationships & Traceability</span>
                <button
                  type="button"
                  className="sdd-rel-close"
                  title="Hide panel"
                  onClick={() => setShowRelPanel(false)}
                >
                  <X size={13} />
                </button>
              </div>

              <div className="sdd-rel-section">
                <div className="sdd-rel-sec-title">Hierarchy Path</div>
                <div className="sdd-breadcrumb">
                  {breadcrumbChain.map((node, idx) => (
                    <span key={node.id} className="sdd-crumb-wrap">
                      {idx > 0 && <span className="sdd-crumb-sep">›</span>}
                      <button
                        type="button"
                        className={`sdd-crumb ${node.id === activeSpec.id ? 'is-current' : ''}`}
                        onClick={() => setActiveId(node.id)}
                      >
                        {node.level || 'L1'}: {node.id}
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="sdd-rel-section">
                <div className="sdd-rel-sec-title">
                  <span>
                    <GitBranch size={12} className="sdd-inline-icon" /> Parent Requirement
                  </span>
                  <button
                    type="button"
                    className="exp-btn"
                    title="Create a child sub-requirement under this requirement"
                    onClick={() => addNewSpec(activeSpec)}
                  >
                    <Plus size={12} /> Child (
                    {(activeSpec.level || 'L1') === 'L1' ? 'L2' : 'L3'})
                  </button>
                </div>
                <div className="sdd-rel-row">
                  <select
                    value={activeSpec.parentId || ''}
                    onChange={(e) => updateActive({ parentId: e.target.value })}
                  >
                    <option value="">None (Top-Level L1)</option>
                    {validParentOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.id} — {opt.title}
                      </option>
                    ))}
                  </select>
                  {activeSpec.parentId && specsById.has(activeSpec.parentId) && (
                    <button
                      type="button"
                      className="exp-btn"
                      title={`Jump to ${activeSpec.parentId}`}
                      onClick={() => setActiveId(activeSpec.parentId)}
                    >
                      <ArrowUpRight size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div className="sdd-rel-section">
                <div className="sdd-rel-sec-title">
                  <span>Child Requirements ({activeChildren.length})</span>
                  {activeChildren.length > 0 && (
                    <span className="sdd-rel-progress">
                      {
                        activeChildren.filter(
                          (c) => c.status === 'Approved' || c.status === 'Implemented'
                        ).length
                      }
                      /{activeChildren.length} ready
                    </span>
                  )}
                </div>
                {activeChildren.length > 0 && (
                  <div className="sdd-rel-stack">
                    {activeChildren.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        className="sdd-child-pill"
                        onClick={() => setActiveId(ch.id)}
                      >
                        <CornerDownRight size={11} />
                        <span className={`sdd-level-badge is-${(ch.level || 'L2').toLowerCase()}`}>
                          {ch.level || 'L2'}
                        </span>
                        <span className="sdd-child-pill-id">{ch.id}</span>
                        <span className="sdd-child-pill-title">{ch.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="sdd-rel-section">
                <div className="sdd-rel-sec-title">
                  <span>
                    <Link2 size={12} className="sdd-inline-icon" /> Depends On ({activeDependsOn.length})
                  </span>
                </div>
                <select
                  value=""
                  onChange={(e) => {
                    const targetId = e.target.value;
                    if (!targetId || activeDependsOn.includes(targetId)) return;
                    updateActive({ dependsOn: [...activeDependsOn, targetId] });
                  }}
                >
                  <option value="">+ Link dependency...</option>
                  {specs
                    .filter(
                      (opt) => opt.id !== activeSpec.id && !activeDependsOn.includes(opt.id)
                    )
                    .map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.id} — {opt.title}
                      </option>
                    ))}
                </select>
                {activeDependsOn.length > 0 && (
                  <div className="sdd-rel-pills">
                    {activeDependsOn.map((depId) => {
                      const dep = specsById.get(depId);
                      return (
                        <span key={depId} className="sdd-rel-pill">
                          <button
                            type="button"
                            className="sdd-rel-pill-jump"
                            title={dep ? `${dep.id}: ${dep.title}` : depId}
                            onClick={() => dep && setActiveId(dep.id)}
                          >
                            {depId}
                            {dep ? ` · ${dep.title}` : ''}
                          </button>
                          <button
                            type="button"
                            className="sdd-rel-pill-remove"
                            title={`Unlink ${depId}`}
                            onClick={() =>
                              updateActive({
                                dependsOn: activeDependsOn.filter((id) => id !== depId),
                              })
                            }
                          >
                            <X size={11} />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="sdd-rel-section">
                <div className="sdd-rel-sec-title">
                  <span>Used By ({activeUsedBy.length})</span>
                </div>
                {activeUsedBy.length > 0 && (
                  <div className="sdd-rel-stack">
                    {activeUsedBy.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        className="sdd-child-pill"
                        onClick={() => setActiveId(u.id)}
                      >
                        <span className={`sdd-level-badge is-${(u.level || 'L1').toLowerCase()}`}>
                          {u.level || 'L1'}
                        </span>
                        <span className="sdd-child-pill-id">{u.id}</span>
                        <span className="sdd-child-pill-title">{u.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="sdd-rel-section">
                <div className="sdd-rel-sec-title">
                  <span>Visual Diagram Links</span>
                  <button
                    type="button"
                    className="sdd-diag-add-btn"
                    title="Link Mermaid or Canvas diagram"
                    onClick={() => setShowLinkPicker(true)}
                  >
                    <Plus size={12} /> Link
                  </button>
                </div>

                {activeSpec.linkedMermaid && (() => {
                  const mObj = mermaidItems.find((m) => m.name === activeSpec.linkedMermaid);
                  return (
                    <div className="sdd-diag-link-row">
                      <div className="sdd-diag-link-info">
                        <span className="sdd-diag-badge">MERMAID</span>
                        <span className="sdd-diag-title">{activeSpec.linkedMermaid}</span>
                      </div>
                      <div className="sdd-diag-link-actions">
                        <button
                          type="button"
                          className="sdd-diag-view-btn"
                          onClick={() =>
                            setPreviewModal({
                              kind: 'mermaid',
                              title: activeSpec.linkedMermaid,
                              item: mObj || null,
                            })
                          }
                        >
                          <Eye size={12} /> View
                        </button>
                        <button
                          type="button"
                          className="sdd-rel-close"
                          title="Remove Mermaid link"
                          onClick={() => updateActive({ linkedMermaid: '' })}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {activeSpec.linkedDiagram && (() => {
                  const cObj = diagrams.find((d) => d.name === activeSpec.linkedDiagram);
                  return (
                    <div className="sdd-diag-link-row">
                      <div className="sdd-diag-link-info">
                        <span className="sdd-diag-badge is-canvas">CANVAS</span>
                        <span className="sdd-diag-title">{activeSpec.linkedDiagram}</span>
                      </div>
                      <div className="sdd-diag-link-actions">
                        <button
                          type="button"
                          className="sdd-diag-view-btn"
                          onClick={() =>
                            setPreviewModal({
                              kind: 'canvas',
                              title: activeSpec.linkedDiagram,
                              item: cObj || null,
                            })
                          }
                        >
                          <Eye size={12} /> View
                        </button>
                        <button
                          type="button"
                          className="sdd-rel-close"
                          title="Remove Canvas link"
                          onClick={() => updateActive({ linkedDiagram: '' })}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {!activeSpec.linkedMermaid && !activeSpec.linkedDiagram && (
                  <p className="sdd-muted">No diagrams linked yet. Click <strong>+ Link</strong> to attach one.</p>
                )}
              </div>
            </aside>
            </>
          )}
        </div>
        ) : (
          <div className="sdd-empty-main">
            <h3>Spec-Driven Development Studio</h3>
            <p>
              Create requirements from scratch or click <strong>From Canvas</strong> to turn your
              visual diagrams into structured specs with Given/When/Then acceptance criteria, then
              export a complete <code>.md</code> file for AI coding agents.
            </p>
            <div className="sdd-empty-btns">
              <button type="button" className="exp-btn is-primary" onClick={() => addNewSpec()}>
                <Plus size={14} /> New Requirement
              </button>
              <button type="button" className="exp-btn" onClick={importSpecsFromCanvas}>
                <Sparkles size={14} /> Import From Canvas
              </button>
            </div>
          </div>
        )}
      </section>

      {previewModal && (
        <div
          className="sdd-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Diagram Preview"
          onClick={() => setPreviewModal(null)}
        >
          <div className="sdd-modal sdd-modal-xl" onClick={(e) => e.stopPropagation()}>
            <div className="sdd-modal-head">
              <h3>
                {previewModal.kind === 'mermaid' ? 'Mermaid Preview' : 'Canvas Preview'} — {previewModal.title}
              </h3>
              <button type="button" className="sdd-rel-close" onClick={() => setPreviewModal(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="sdd-modal-body sdd-preview-modal-stage sdd-preview-modal-full">
              {previewModal.kind === 'mermaid' ? (
                previewModal.item ? (
                  <MermaidPanZoomPreview code={previewModal.item.code} />
                ) : (
                  <p className="sdd-muted">Mermaid diagram &ldquo;{previewModal.title}&rdquo; was not found in Mermaid Studio.</p>
                )
              ) : previewModal.item ? (
                <CanvasReadOnlyPreview diagram={previewModal.item} />
              ) : (
                <p className="sdd-muted">Canvas diagram &ldquo;{previewModal.title}&rdquo; was not found in Canvas Editor.</p>
              )}
            </div>
            <div className="sdd-modal-foot">
              <span className="sdd-muted" style={{ marginRight: 'auto' }}>
                Drag to pan · Scroll or use buttons to zoom
              </span>
              {previewModal.kind === 'mermaid' && previewModal.item && (
                <button type="button" className="exp-btn" onClick={openPreviewInNewTab}>
                  <ArrowUpRight size={13} /> Open in New Tab
                </button>
              )}
              <button type="button" className="exp-btn is-primary" onClick={() => setPreviewModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showLinkPicker && (
        <div
          className="sdd-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Link Diagram"
          onClick={() => setShowLinkPicker(false)}
        >
          <div className="sdd-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sdd-modal-head">
              <h3>Link Diagram to {activeSpec?.id}</h3>
              <button type="button" className="sdd-rel-close" onClick={() => setShowLinkPicker(false)}>
                <X size={14} />
              </button>
            </div>
            <div className="sdd-modal-body">
              <div className="sdd-diff-group">
                <strong>Mermaid Diagrams</strong>
                <div className="sdd-picker-list">
                  {mermaidItems.map((m) => {
                    const selected = activeSpec?.linkedMermaid === m.name;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className={`sdd-picker-row ${selected ? 'is-selected' : ''}`}
                        onClick={() => {
                          updateActive({ linkedMermaid: m.name });
                          setShowLinkPicker(false);
                        }}
                      >
                        <span className="sdd-diag-badge">MERMAID</span>
                        <span className="sdd-picker-name">{m.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="sdd-diff-group">
                <strong>Canvas Diagrams</strong>
                <div className="sdd-picker-list">
                  {diagrams.map((d) => {
                    const selected = activeSpec?.linkedDiagram === d.name;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        className={`sdd-picker-row ${selected ? 'is-selected' : ''}`}
                        onClick={() => {
                          updateActive({ linkedDiagram: d.name });
                          setShowLinkPicker(false);
                        }}
                      >
                        <span className="sdd-diag-badge is-canvas">CANVAS</span>
                        <span className="sdd-picker-name">{d.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="sdd-modal-foot">
              <button type="button" className="exp-btn" onClick={() => setShowLinkPicker(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingImport && (
        <div className="sdd-modal-backdrop" role="dialog" aria-modal="true" aria-label="Markdown Import Diff Preview">
          <div className="sdd-modal">
            <div className="sdd-modal-head">
              <h3>Import Diff Preview — {pendingImport.fileName}</h3>
              <button type="button" className="sdd-rel-close" onClick={() => setPendingImport(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="sdd-modal-body">
              <div className="sdd-diff-summary">
                <span className="sdd-q-pill is-good">+{pendingImport.diff.added.length} Added</span>
                <span className="sdd-q-pill is-warn">~{pendingImport.diff.updated.length} Updated</span>
                <span className="sdd-ver-pill">{pendingImport.diff.unchanged.length} Unchanged</span>
              </div>
              {pendingImport.diff.added.length > 0 && (
                <div className="sdd-diff-group">
                  <strong>New Requirements</strong>
                  {pendingImport.diff.added.map((a) => (
                    <div key={a.id} className="sdd-diff-row">
                      <code>{a.id}</code> {a.title}
                    </div>
                  ))}
                </div>
              )}
              {pendingImport.diff.updated.length > 0 && (
                <div className="sdd-diff-group">
                  <strong>Modified Requirements</strong>
                  {pendingImport.diff.updated.map((u) => (
                    <div key={u.spec.id} className="sdd-diff-row">
                      <code>{u.spec.id}</code> {u.spec.title}{' '}
                      <span className="sdd-diff-fields">({u.changedFields.join(', ')})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="sdd-modal-foot">
              <button type="button" className="exp-btn" onClick={() => setPendingImport(null)}>
                Cancel
              </button>
              <button type="button" className="exp-btn is-primary" onClick={applyPendingImport}>
                Apply Merge
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
