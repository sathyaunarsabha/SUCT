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
      '- Single Authoritative Role Store: Maintain ONE writable source of truth for RBAC roles — never two parallel writable role stores. In the current `suct-auth` Phase 1 implementation, that store is MariaDB DB-backed RBAC (`roles`, `permissions`, `role_permissions`, `member_roles` managed via `/auth/roles` and `admin.roles`); if Keycloak is enabled as external IdP, Keycloak realm roles become authoritative instead (mirroring `HEAD_TRUSTEE`, `TRUSTEE`, `SYSTEM_ADMIN`, `FINANCE_ADMIN`, `FINANCE_ASSISTANT`, `MAGARAGAM_MANAGER`, `CONTENT_COMMS`, `AUDITOR`, `MEMBER`, plus 3-tier programme roles `<PROG>_LEAD` / `<PROG>_COORDINATOR` / `<PROG>_STUDENT|_PARTICIPANT` and `THULIR_FIELD_VISITOR`).\n- Built-In Over Custom: Use built-in SMTP, TOTP, recovery codes, and brute-force protection rather than custom Java Email SPIs.\n- No Premature Infrastructure: No Redis required in single-node Phase 1; the Python worker shares `app` DB models directly over the Docker network without OAuth2 `client_credentials`.\n- Keep High-ROI Security: Retain OIDC+PKCE, `InMemoryWebStorage` + `auth.suct.in`, `PyJWT[crypto]` + `aud=suct-api`, `0s` `token_valid_after`, `Maker != Checker`, immutable `audit_logs`, and production `AUTH_MOCK_MODE` guard.',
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
    dependsOn: ['REQ-PLAT-01'],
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
    dependsOn: [],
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
    dependsOn: [],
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
    dependsOn: [],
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
    dependsOn: [],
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
    dependsOn: [],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'SUCT Roles & Responsibilities',
    story:
      'Define clear, unambiguous Can and Cannot boundaries for every SUCT role so staff, Trustees, volunteers, and members know their exact permissions.',
    rules:
      '- `HEAD_TRUSTEE` / `TRUSTEE`: CAN read all 14 areas, approve/reject Maker-Checker requests (payouts, POs, enrolments, merges, content, privileged roles), and view `audit_logs`; CANNOT self-approve own Maker requests (`maker_id != checker_id`).\n- `SYSTEM_ADMIN`: CAN manage Keycloak IAM, backups, integrations, initiate staff role grants, and offboard non-privileged staff; CANNOT silently edit financial records, approve payouts, or unilaterally deactivate Trustees.\n- `AUDITOR`: CAN read Financial records, 80G receipts, Certificates, and `audit_logs`; CANNOT create, edit, delete, or approve any record.\n- `FINANCE_ADMIN`: CAN manage donations, verify Eazypay/offline payments, issue 80G receipts, and initiate payouts (Maker); CANNOT self-approve payouts.\n- `FINANCE_ASSISTANT`: CAN enter manual offline receipts (cash/UPI/bank); CANNOT initiate payouts, issue refunds, or edit/delete verified ledger records.\n- `MAGARAGAM_MANAGER`: CAN manage Front Desk visitors/attendance/meals, Rooms/Bookings, Inventory/PO requests (Maker), and Member records/merges (Maker); CANNOT approve payouts or grant privileged roles.\n- `CONTENT_COMMS`: CAN manage digital archive, draft `suct.in` content (Maker), and send approved broadcasts; CANNOT publish without approval or access Finance.\n- `<PROG>_LEAD` (`THULIR`, `GURUKULAM`, `SPIRITUAL`, `AMUTHA_BHOJANAM`, `KOSALAI`): CAN manage all programme applications, assign coordinators, issue programme certificates, and initiate enrolments (Maker; `SPIRITUAL_LEAD` also manages Zoom/YouTube Live); CANNOT self-approve enrolments or access other programmes.\n- `<PROG>_COORDINATOR`: CAN view/update only their assigned students/participants (filtered in MariaDB); CANNOT view unassigned records, other programmes, or financial payouts.\n- `THULIR_FIELD_VISITOR` (Thulir Keycloak Role): CAN view only assigned `FieldVisitScheduled` application(s) via 1-time link and submit evaluation; CANNOT access other applications, admin menus, or expired/post-visit links (`410 Gone`).\n- `<PROG>_STUDENT` / `<PROG>_PARTICIPANT` & `MEMBER`: CAN manage own profile, own donations/80G PDFs, and own event/programme portal (account deactivation is admin-only via Governance Console per `REQ-AUTH-13`; self-deactivation is removed); CANNOT access staff views or other members.\n- `Volunteer` (`keycloak_sub = NULL`, `is_volunteer = true`): CAN receive WhatsApp/SMS/Email general volunteering task alerts via `NotificationService`; CANNOT log into the portal unless granted a scoped Keycloak role (such as `THULIR_FIELD_VISITOR`).',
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
    dependsOn: [],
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
      '- No user may grant or escalate their own role (`target_member_id != actor_member_id`).\n- Assigning or revoking privileged roles (`HEAD_TRUSTEE`, `TRUSTEE`, `FINANCE_ADMIN`, `SYSTEM_ADMIN`, `AUDITOR`) requires Maker-Checker approval.\n- One authoritative role store (`REQ-PLAT-02`): on approval, FastAPI updates the single authoritative RBAC store (MariaDB `member_roles` in current `suct-auth`, or Keycloak Admin REST API if Keycloak IdP mode is active), bumps `members.token_valid_after = now()` and revokes active sessions on revocation/narrowing, logs to `audit_logs`, and notifies the affected user (`REQ-NOTIF-04`).',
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
    dependsOn: [],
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
    dependsOn: ['REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'First-Login Member ID Linking & Collision Guard (Sequence)',
    story:
      'Link a user’s first login/registration to their existing offline SUCT Member record by verified phone number so offline donors/visitors never get duplicate Member IDs.',
    rules:
      '- During `POST /auth/register/verify`, after Phone OTP verification, FastAPI looks up `members` by `primary_phone` and (if provided) by `email`.\n- **Collision guard:** if verified phone and email match two *different* member records, FastAPI blocks auto-linking, creates a `PENDING` `ApprovalRequest` (`domain="member_link"`, `action="resolve_identity_collision"`), notifies checkers, logs `MEMBER_LINK_COLLISION`, and returns HTTP `409`.\n- **Staff guard:** if the matched phone record holds any non-`MEMBER` role, auto-linking is blocked, an `ApprovalRequest` (`verify_staff_first_login`) is raised, `STAFF_LINK_REVIEW_REQUIRED` is logged, and HTTP `409` is returned.\n- If the phone is new but the email already belongs to an existing account, registration returns HTTP `409 account_exists` (`REGISTRATION_BLOCKED_EXISTING_EMAIL`) without exposing a DB error.\n- If cleanly matched to a non-staff offline member without credentials, sets `keycloak_sub` (UUID), `password_hash`, `phone_verified = true`, preserves `member_code`, records `terms_version`/`terms_accepted_at`, and logs `MEMBER_ID_LINKED`.',
    assumptions:
      '- Every self-login adult Member has a unique nullable `primary_phone`; minors/dependents without personal SIMs link via `guardian_member_id` and share a non-unique `contact_phone` (`REQ-MEM-12`).',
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
    parentId: 'REQ-AUTH-01',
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
    level: 'L2',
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
    linkedMermaid: 'Member Management End-to-End Overview (L1)',
    story:
      'Establish `MEMBERS` as the Single Source of Truth across all 14 Management Areas so every Trustee, Staff member, Donor, Volunteer, Campus Visitor, and Programme Participant shares one unified `member_id` and can hold any combination of roles and activities.',
    rules:
      '- Universal Person Rule (`1 Human = 1 member_id`): Every individual interacting with SUCT across Trust Governance (`3.1`), Programmes (`3.3`), Financial Management & Donations (`3.7`), Facility/Resource (`3.5`) and Front Desk (`3.6`), and Activity & Event Management (`3.4`) resolves to a single `MEMBERS` row (`SUCT-MEM-YYYY-NNNN`).\n- Composite Multi-Area Participation: One `MEMBERS` record may simultaneously hold multiple login roles (`TRUSTEE`, `FINANCE_ADMIN`, `<PROG>_LEAD`, etc.) AND multiple cross-area associations/volunteer activities without creating duplicate profiles.\n- Pre-Approval Applicant Boundary: Unapproved Thulir applicants remain solely in `THULIR_APPLICATIONS` (`member_id = NULL` unless already a member) until final `Accepted` (`REQ-THULIR-02`), keeping `MEMBERS` clean of unaccepted applications.\n- Single Authoritative Role Store (`REQ-PLAT-02`): Portal login permissions live in ONE authoritative store (MariaDB DB-backed RBAC in current `suct-auth`, or Keycloak realm roles when Keycloak IdP mode is active)—never two writable stores in parallel.',
    assumptions:
      '- Login-capable adult members hold a unique nullable `primary_phone` (E.164 `+91`); minors/dependents without personal phones use `is_minor = true`, `guardian_member_id`, and non-unique `contact_phone` (`REQ-MEM-12`). Offline walk-ins/donors/volunteers exist in `MEMBERS` with `keycloak_sub = NULL` until their first verified portal login.',
    acceptanceCriteria: [
      {
        given:
          'An individual is already a Donor and Kosalai volunteer in `MEMBERS`',
        when:
          'They are later granted `TRUSTEE` or `THULIR_COORDINATOR` in Keycloak and participate in Spiritual events',
        then:
          'All donations, volunteer activity logs, roles, and event attendances link to their single existing `member_id` without creating a second profile'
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
    title: 'Member Relationships, Cross-Area Associations & Volunteer Tags',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-MEM-01',
    dependsOn: ['REQ-AUTHZ-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Member, Roles & Cross-Programme Schema (ER Diagram)',
    story:
      'Model universal Member-to-Member relationships, Member-to-Management-Area composite associations, and non-login volunteering/support tags in MariaDB so any cross-programme or interpersonal relationship is cleanly tracked.',
    rules:
      '- Core Schema (3 MariaDB Tables in `3.2`):\n  1. `MEMBERS`: Core identity, contact (`primary_phone`, `alternate_phone`, `email`), `AES-256-GCM` encrypted address, masked Aadhaar (`XXXX-XXXX-1234`) + `aadhaar_hmac` blind index, `is_volunteer`, `communication_preferences`, `is_active`, and `token_valid_after`.\n  2. `MEMBER_RELATIONSHIPS`: Links `member_id` ↔ `related_member_id` with `relationship_type` (`PARENT_OF | CHILD_OF | SPOUSE_OF | SIBLING_OF | GUARDIAN_OF | MENTOR_OF | REFEREE_OF | EMERGENCY_CONTACT`), optional `scope_area` (`TRUST | THULIR | GURUKULAM | KOSALAI | NULL`), `is_active`, and `notes`.\n  3. `MEMBER_ASSOCIATIONS`: Composite link connecting `member_id` to any of the 14 `management_area`s with `association_type` (`TRUSTEE | STAFF | LEAD | COORDINATOR | VOLUNTEER | STUDENT | PARTICIPANT | DONOR | VISITOR | GUEST | MENTOR`), optional `entity_type`/`entity_id`, `is_active`, `started_at`, and `ended_at`.\n  4. `MEMBER_VOLUNTEER_ACTIVITIES`: Non-login volunteer/support tags (`THULIR_FIELD_VISIT | KOSALAI_VOLUNTEER | SPIRITUAL_VOLUNTEER | AMUTHA_BHOJANAM_VOLUNTEER | GURUKULAM_SUPPORT | EVENT_SUPPORT`) for task routing via `NotificationService`.\n- Cross-Programme FK Integrity: All domain tables (`DONATIONS`, `THULIR_STUDENTS`, `GURUKULAM_ENROLLMENTS`, `SPIRITUAL_PARTICIPATIONS`, `AMUTHA_BHOJANAM_PARTICIPATIONS`, `KOSALAI_VOLUNTEER_LOGS`, `MAGARAGAM_VISITS_BOOKINGS`, `APPROVAL_REQUESTS`, `NOTIFICATION_LOGS`, `USER_PUSH_TOKENS`, `AUDIT_LOGS`) reference `MEMBERS.id`.',
    assumptions:
      '- Member-to-Member links and cross-area associations are not limited to Thulir and apply uniformly across all SUCT programmes and Trust operations.',
    acceptanceCriteria: [
      {
        given:
          'Member A is a Thulir Alumnus (`THULIR_STUDENTS`), a Donor (`DONATIONS`), and a Kosalai volunteer (`KOSALAI_VOLUNTEER`)',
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
    dependsOn: ['REQ-AUTHZ-03', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Member 360 Projection & Maker-Checker Duplicate Merge (Sequence)',
    story:
      'Provide authorized staff a unified Member 360° profile aggregating cross-area history, relationships, and notifications, plus a Maker-Checker duplicate-member merge workflow when offline records collide.',
    rules:
      '- Member 360° Read View (`admin.suct.in` / self-view in `portal.suct.in`): Aggregate a single `member_id`’s profile, `MEMBER_ASSOCIATIONS` across all 14 areas, `MEMBER_RELATIONSHIPS`, Donations & 80G receipts, Programme enrolments/volunteer activities, Event & workshop participations (`3.4`), Campus visits, and `NOTIFICATION_LOGS` / wish history (filtered by caller’s RBAC visibility, e.g., Coordinators see only their assigned programme scope).\n- Maker-Checker Duplicate Merge: When an offline walk-in/cash-donor record collides with an existing `MEMBERS` row (`REQ-AUTH-06`), `MAGARAGAM_MANAGER` (Maker) submits a merge request in `APPROVAL_REQUESTS` (`action_type = MEMBER_MERGE`); `HEAD_TRUSTEE` or `TRUSTEE` (Checker, `maker != checker`) approves.\n- Transactional Re-Pointing: On approval, FastAPI atomically re-points all child FKs (`DONATIONS`, `MEMBER_RELATIONSHIPS`, `MEMBER_ASSOCIATIONS`, `MEMBER_VOLUNTEER_ACTIVITIES`, `NOTIFICATION_LOGS`, programme tables) to the surviving `member_id`, deactivates the merged duplicate, logs `MEMBER_MERGED` to `audit_logs`, and notifies the member.',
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
          'The UI renders Donations, Relationships, Volunteer tags, Event participations, and Programme participations in one unified timeline without exposing restricted PII to unauthorized roles'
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
      '- Roles under Thulir (4 Roles — simplified `Accepted` / `NotAccepted` / `Withdrawn` flow per `REQ-THULIR-01` & `REQ-THULIR-02`):\n  - `THULIR_LEAD`: Full Thulir operations, screening, field visits, interview/waitlist, final decision (`Accepted` / `NotAccepted` — no separate Trustee recommendation/offer-acceptance step required), fee verification, and alumni mentorship matching. Cannot disburse finance payouts directly. Confirms each Field Visitor holds an active scoped `THULIR_FIELD_VISITOR` account before assignment.\n  - `THULIR_COORDINATOR`: Screening/shortlisting, Field Visit scheduling & `THULIR_FIELD_VISITOR` assignment, proxy entry (`FieldVisited`, colleges/fees/alumni), overdue Termination Review (cancel or escalate), and Thulir operational dashboards.\n  - `THULIR_FIELD_VISITOR`: Scoped strictly to assigned `FieldVisitScheduled` application(s) via 1-time link; views single application and submits evaluation (`410 Gone` on submit/stage exit).\n  - `THULIR_STUDENT` (`portal.suct.in`): Unlocked after `Accepted`; scholar/alumni self-service for colleges, expected/paid fee receipts, `Events & Workshops` participations (`REQ-THULIR-18`), status tracking, and alumni employment/location/skills/mentorship updates.\n- Non-Login Participant:\n  - `Applicant` (`/thulir/apply` & `/thulir/status`): Completes OTP gate + 4-step wizard + docs, receives `application_no` and `trackerToken`, tracks status or withdraws (`Withdrawn`) with no portal login until `Accepted`.\n- Cross-Cutting Trust & Finance Roles (`MFA Required`):\n  - `HEAD_TRUSTEE` / `TRUSTEE` (Checker): Oversight, `Discontinued` reviews, and fee payouts (`maker_id != checker_id`).\n  - `FINANCE_ADMIN` (Maker): Initiates verified fee payouts (`STUDENT` or `COLLEGE`) and views fund forecasts.\n  - `AUDITOR` (Read-Only): Audits Thulir fee ledger, receipts, and `audit_logs`.\n  - `SYSTEM_ADMIN` (Tech Only): Role provisioning (including scoped `THULIR_FIELD_VISITOR` accounts) and one-time legacy bulk import CLI (`REQ-THULIR-14`).',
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
    dependsOn: ['REQ-PLAT-04'],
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
    dependsOn: [],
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
    dependsOn: ['REQ-THULIR-17'],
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
    dependsOn: [],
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
    dependsOn: ['REQ-NOTIF-01', 'REQ-NOTIF-02'],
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
      '- 7 Student Statuses: `Studying`, `Studying (Self-Funded)`, `OnHold`, `Discontinued`, `Completed`, `JobSearch`, `Working`.\n- **Quick Scan Lookup (`REQ-MEM-14`):** Staff open/load any Thulir student record (academic profile, fee payouts, attendance, or `Events & Workshops` tab) directly by scanning their `Member ID` (`SUCT-MEM-*`), QR code, or RFID/NFC card.\n- Only students in `Studying` status are eligible for SUCT tuition/hostel fee payout requests (`THULIR_LEAD` / `FINANCE_ADMIN` Maker → `HEAD_TRUSTEE` Checker).\n- `THULIR_LEAD` (or assigned `THULIR_COORDINATOR`) updates status transitions (`Studying` ↔ `Studying (Self-Funded)` / `OnHold`, `Completed` → `JobSearch` → `Working`, or `Discontinued`) with `audit_logs` entry.\n- Reaching `Completed` or `Working` retains their `MEMBER` portal access so alumni can seamlessly become donors, Volunteers, or Trustees on the same `member_id`.',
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
    dependsOn: ['REQ-THULIR-03'],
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
    dependsOn: ['REQ-THULIR-10'],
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
  {
    id: 'REQ-FIN-01',
    title: 'Donation Collection, Payment Gateway & 80G Receipt Management',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: '',
    dependsOn: ['REQ-AUTHZ-02', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Finance & Donation End-to-End Overview (L1)',
    story:
      'Provide a single, auditable donation and payment-gateway platform covering public online donations (ICICI Eazypay), direct staff offline recording (no approval workflow in Phase 1 — matching legacy operations), atomic 80G/non-80G receipts, timeout reconciliation, donor maintenance, ledger search/export, and manual refund tracking.',
    rules:
      '- **No Approval Flow in Phase 1 (Legacy Parity):** Public online donations confirm directly from verified ICICI Eazypay callbacks/verification, and staff offline donation entries record directly as `Success` with immediate receipt issuance. Optional Maker-Checker approval for offline entries is explicitly deferred to a future phase if governance policy requires it.\n- **Exact Money Storage:** Every amount is validated as `Decimal` (2 decimal places max) and persisted as integer paise (`BIGINT`); floating-point storage is prohibited.\n- **Universal Person Rule & Security:** Transactions optionally link to `members.id`; donor ID numbers (`aadhaar`, `driving_license`, `voter_id`) are encrypted with `SecretBox` and returned masked. All mutations and exports write immutable `audit_logs` records.\n- **Environment Kill Switch:** `EAZYPAY_PROVIDER` switches between `dev` (local simulator; refused in production), `live` (ICICI Eazypay), and `disabled`.',
    assumptions:
      '- Replaces the legacy PHP `website/paymentgateway/*` and root finance pages (`make-cash-payment.php`, `maintain-payment.php`, `search-payment.php`, `verify-payment.php`) while fixing confirmed security and data-integrity defects.\n- Role access covers `FINANCE_ADMIN` / `FINANCE_ASSISTANT` (`finance.manage`), `HEAD_TRUSTEE` / `TRUSTEE` (`finance.approve` for ledger refunds), and planned read-only `AUDITOR` (`finance.view`).',
    acceptanceCriteria: [
      {
        given: 'An anonymous donor or authorized finance staff member submits a valid donation',
        when: 'Payment confirmation arrives from ICICI Eazypay (online) or staff submits an offline entry',
        then: 'The transaction reaches `Success` directly without an approval gate, allocates a sequential receipt number, and queues the receipt email when a usable donor email is present',
      },
      {
        given: 'An unauthenticated user or non-finance `MEMBER` requests `/finance/summary`, `/finance/transactions`, or `/finance/receipts`',
        when: 'FastAPI evaluates authentication and RBAC',
        then: 'Unauthenticated calls return HTTP 401 and unauthorized roles return HTTP 403 while public `/donate` endpoints continue working without login',
      },
    ],
    techNotes:
      'Implemented in `suct-auth/backend/app/finance/` (`models.py`, `schemas.py`, `service.py`, `router.py`, `receipt_pdf.py`, `exports.py`), `app/integrations/eazypay.py`, `app/worker.py`, `suct-auth/frontend/src/features/finance/`, and `src/shared/components/NotificationBell.tsx`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FIN-02',
    title: 'Public Online Donation Portal & ICICI Eazypay Checkout',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FIN-01',
    dependsOn: ['REQ-PLAT-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Online Donation & ICICI Eazypay Checkout Flow (Sequence)',
    story:
      'Allow any public donor on `/donate` (no login required) to split a gift across four trust funds, pay securely through ICICI Eazypay, and land on a privacy-safe `/donate/status` page to view or download their receipt.',
    rules:
      '- **Public & Rate-Limited:** `/donate` and `/donate/status` never redirect to `/login` and never attach staff tokens; `POST /finance/donations/initiate` enforces IP rate limiting (`ip_rate_limit_donate_max`).\n- **Legacy Defaults & Modes:** Online form defaults to `need80g = true` and `paymentMode = UPI` across the 5 online modes (`UPI`, `Netbanking`, `Debitcard`, `Creditcard`, `NEFTorRTGS`).\n- **No Orphan Rows:** Gateway redirect URL is constructed via `adapter.initiate()` before inserting the `Initiated` row in `finance_transactions`; misconfigured/disabled providers return HTTP 503 with zero DB writes.\n- **Donor Privacy at Gateway:** Dummy Aadhaar (`111122223333`) and PAN (`AAABB0000C`) are forwarded to ICICI. Donor email is masked via configurable `EAZYPAY_DONOR_EMAIL_OVERRIDE` (default `info@sathyaunarsabha.org`; empty string forwards donor email or `noemail@gmail.com`).\n- **Ticket-Gated Status Page:** Returning `303` redirects carry a scoped 30-minute `finance_donation_status` ticket (and issue a `finance_receipt` ticket for PDF preview/download). Status responses expose zero donor PII (no email, mobile, address, PAN, or ID). Includes View Receipt, Download PDF, a privacy-safe generic receipt-emailed confirmation notice (does not expose `emailSentAt` publicly), clickable `tel:`/`mailto:` trust support links on footer/expired states, and a prefilled `mailto:` support link on waiting/failed/cancelled/timed-out states.',
    assumptions:
      '- ICICI merchant enrolment must confirm whether `NEFTorRTGS` is enabled alongside `UPI`, `Netbanking`, `Creditcard`, and `Debitcard`.',
    acceptanceCriteria: [
      {
        given: 'A donor opens `/donate` and submits a valid online donation',
        when: 'The backend handles `POST /finance/donations/initiate`',
        then: 'A unique `DON...` reference (<=30 chars) is created, the AES-128-ECB gateway URL is built before DB insert with `EAZYPAY_DONOR_EMAIL_OVERRIDE` encrypted in `optional fields`, and the browser redirects to the gateway (or dev simulator in development)',
      },
      {
        given: 'A donor opens `/donate/status?ref=DON...&ticket=...` after payment',
        when: 'The status endpoint validates the scoped ticket',
        then: 'Only non-PII status fields and a fresh `receiptTicket` are returned; missing, expired, wrong-scope, or cross-reference tickets return HTTP 403 `invalid_ticket`',
      },
    ],
    techNotes:
      'Frontend: `DonatePublic.tsx`, `FinanceForm.tsx`, `validation.ts` (`DEFAULT_ONLINE_DONATION_FORM`). Backend: `create_online_transaction`, `build_status_response`, `get_donor_receipt_pdf`, `eazypay.py`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FIN-07',
    title: 'Donation Input Validation Rules (Online Strict vs Offline Optional)',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FIN-02',
    dependsOn: [],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Online Donation & ICICI Eazypay Checkout Flow (Sequence)',
    story:
      'Enforce identical client-side and server-side validation rules across online and offline donation forms while fixing all legacy validation defects (`B-01` through `B-09`).',
    rules:
      '- **Names:** Online requires `firstName` (`^[A-Za-z ]+$`, max 50) and `lastName` (`^[A-Za-z ]+$`, max 48); offline makes both optional with the same format/length rules when supplied (fixes legacy server max-98 mismatch).\n- **Contact & Text:** Mobile requires `^[6-9][0-9]{9}$` (required online, optional offline; fixes legacy `^[0-9]{10}$`). Email optional (max 50, RFC-like regex; blank stored as SQL `NULL`). Address max 98 (required online). Address and description use compact auto-growing `<textarea rows="1">` (`min-height: 35px; height: auto`, max 98) on `/donate` and `/finance?tab=record`; transaction-detail edit form uses `<textarea rows="2">`.\n- **80G & PAN:** `pan` (`^[A-Z]{5}[0-9]{4}[A-Z]$`, auto-uppercased) is required whenever `need80g` is true, and validated if non-empty even when unchecked.\n- **ID Proof:** Required online, optional offline (`aadhaar` = 12 digits, `driving_license` = `^[A-Za-z0-9 -]{1,18}$`, `voter_id` = `^[A-Za-z0-9 -]{1,10}$`; fixes legacy exact `{18}`/`{10}` UI bug). UI disables `idNumber` until `idCardType` is chosen and clears `idNumber` whenever `idCardType` changes; server requires `idCardType` if `idNumber` is supplied.\n- **Amounts & Modes:** Four fund inputs (`education`, `amuthaBhojanam`, `disasterRelief`, `others`) strip `₹`/commas, reject negative values and >2 decimal places, and enforce `0 < total <= 9999999.00` (fixes legacy `strlen` max-cap bug). Online accepts only 5 online modes (rejecting `Cash` / `DirectAccountTransfer`); offline accepts all 8 modes.\n- **UX Errors:** Invalid submissions preserve all entered values, return structured `422` field error lists, focus the error summary, and disable submit while in flight. Mobile (`<= 760px`) keeps `16px` control typography to prevent iOS Safari zoom and `>= 40px` touch targets on coarse pointers.',
    assumptions:
      '- Server-side validation in `service.py` is authoritative even if a client bypasses `validation.ts`.',
    acceptanceCriteria: [
      {
        given: 'An online donation POST supplies `mobile="1234567890"`, `education="-5"`, `education="10.555"`, `education="9999999.01"`, or `paymentMode="Cash"`',
        when: '`validate_donation(..., online=True)` executes',
        then: 'The request is rejected with HTTP 422 and specific per-field errors without inserting a database row',
      },
      {
        given: 'A donor selects Aadhaar and enters 12 digits, then changes `idCardType` to Driving License',
        when: 'The `FinanceForm` change handler runs',
        then: '`idNumber` is cleared immediately, length/pattern rules switch to DL (`1..18` chars), and clearing `idCardType` disables `idNumber` again',
      },
    ],
    techNotes:
      'Mirrored in `backend/app/finance/service.py` (`validate_donation`) and `frontend/src/features/finance/validation.ts` (`validateDonationForm`, `clearFieldError`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FIN-08',
    title: 'ICICI Eazypay Encryption, Callback Signature & Legacy /txreponse.php Compatibility',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FIN-02',
    dependsOn: ['REQ-FIN-07'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'ICICI Eazypay Callback Verification & Fallback Flow (Sequence)',
    story:
      'Maintain wire-level compatibility with ICICI Eazypay AES-128-ECB requests, 15-part SHA-512 callbacks, all 109 bank response codes, and the legacy whitelisted `/txreponse.php` return URL while eliminating tampering, overflow, and fee-mismatch failures.',
    rules:
      '- **AES-128-ECB Request:** Exact 16-character encryption key, PKCS7 padding, Base64, 12 mandatory + 4 optional pipe-delimited fields (`mandatory fields`, `optional fields`, `returnurl`, `Reference No`, `submerchantid`, `transaction amount`, `paymode`). `pg_transaction_id` stored as `String(64)` (fixes legacy integer overflow).\n- **Constant-Time Signature & Merchant Check:** Compute SHA-512 over the exact 14 callback fields + encryption key and verify with `hmac.compare_digest`. Verify `ID` and `SubMerchantId` match configured merchant credentials; never overwrite DB rows on invalid signature.\n- **Fee-Aware & Non-Success Amount Check:** On `Success` (`E000`, `E006`), `Transaction_Amount` must equal `tx.total_amt` and `Total_Amount` must equal either `tx.total_amt` or `tx.total_amt + service_tax_amt + processing_fee_amt`. On non-`Success` signed callbacks, blank or `"0"`/`"0.00"` amounts are accepted so declined/aborted bank redirects still record and redirect `303`.\n- **Unsigned Non-Success Fallback:** If `RS` is omitted and `Response_Code` is not in `{E000, E006}` on an active online transaction with a live adapter, confirm server-to-server via `EazyPGVerify` (never trusting unsigned fields directly) and redirect `303`.\n- **Catalogue & Legacy Return URL:** Maps all 109 Eazypay codes (`E000`–`E0864`), records accurate status history, replies with `303 See Other` (never cached `301`), and exposes Nginx `location = /txreponse.php` proxying to `http://suct_api/finance/donations/callback` (HTTPS required).',
    assumptions:
      '- `EAZYPAY_RETURN_URL` uses `https://` so bank POST callbacks are not downgraded to GET by HTTP-to-HTTPS 301 redirects.',
    acceptanceCriteria: [
      {
        given: 'ICICI posts a signed `E000` callback with `Transaction_Amount="1000.50"`, `Service_Tax_Amount="5.00"`, `Processing_Fee_Amount="15.00"`, and `Total_Amount="1020.50"`',
        when: '`POST /finance/donations/callback` processes the form payload',
        then: 'The transaction moves to `Success`, saves fees separately from `total_amt`, issues one receipt, writes `FINANCE_CALLBACK_PROCESSED`, and returns HTTP `303` to `/donate/status`; a wrong total returns HTTP `400 amount_mismatch`',
      },
      {
        given: 'ICICI posts a signed `E007` callback with `"0.00"` amounts, or omits `RS` on `E007` in live mode',
        when: 'The callback handler runs',
        then: 'Signed `0.00` marks `Failed` and redirects `303`; unsigned non-success verifies server-to-server via `EazyPGVerify` without trusting the unsigned POST body',
      },
    ],
    techNotes:
      'Implemented in `backend/app/integrations/eazypay.py`, `backend/app/finance/service.py` (`process_callback`), and `deploy/nginx/default.conf` (`location = /txreponse.php`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FIN-03',
    title: 'Direct Offline / Manual Donation Entry (No Approval Flow)',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FIN-01',
    dependsOn: ['REQ-AUTHZ-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Offline Donation Direct Recording Flow (Sequence)',
    story:
      'Enable authorized finance staff (`finance.manage`) to record cash, cheque, direct bank transfer, or externally settled donations directly as received—with no approval queue—and immediately generate and email the receipt, matching legacy operational simplicity.',
    rules:
      '- **No Approval Flow (Explicit Decision):** Offline donations record directly to `Success` and issue their receipt immediately without waiting for a second approver. Optional Maker-Checker approval is intentionally disabled/omitted for donations in Phase 1 and deferred to a future phase only if Trust governance requests it.\n- **Legacy Offline Defaults:** Form defaults to `need80g = false` and `paymentMode = Cash`. All donor identity fields are optional, validated whenever provided. All 8 payment modes are supported on the server/UI.\n- **Donor Quick-Scan Prefill (`REQ-MEM-14`):** Staff can scan a donor’s `Member ID`, QR code, or RFID/NFC card to prefill name, mobile, email, encrypted address reference, and PAN/ID-on-file status instantly in `RecordTab` without re-typing or creating duplicates.\n- **Immediate Receipt & Audit:** On save, allocates the next sequential receipt number, computes `eligible_80g` (Cash > ₹2,000 never eligible even with PAN), queues receipt email when a usable donor email is present, and logs `FINANCE_MANUAL_ENTRY` with `actor_member_id` and IP.',
    assumptions:
      '- Matches legacy `make-cash-payment.php` / `make-cash-payment-action.php` (confirmed zero approval flow in legacy PHP). `maker_member_id` / `checker_member_id` / `approval_status` columns remain reserved on `finance_transactions` for potential future use.',
    acceptanceCriteria: [
      {
        given: 'A staff member holding `finance.manage` submits a valid Cash donation of ₹1,500 with PAN and `need80g=true`',
        when: '`POST /finance/transactions/manual-entry` executes',
        then: 'The row is saved directly as `Success` (no `Pending` approval state), receipt `SUCT/{FY}/{seq}` is issued immediately with `eligible_80g = true`, and `FINANCE_MANUAL_ENTRY` is audited',
      },
      {
        given: 'A staff member submits a Cash donation of ₹2,500 with a valid PAN and `need80g=true`',
        when: 'The offline entry is recorded',
        then: 'The donation saves directly as `Success`, a non-80G receipt is issued (`eligible_80g = false`), and the `finance_donation_receipt_non_80g` email template is queued',
      },
    ],
    techNotes:
      'Implemented in `RecordTab.tsx` (`DEFAULT_OFFLINE_DONATION_FORM`) and `service.py` (`create_manual_entry`). Approval endpoint (`POST /finance/transactions/{id}/approval`) and Maker-Checker UI have been removed from `suct-auth`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FIN-09',
    title: 'Offline External Reference, Backdating & Idempotency Rules',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FIN-03',
    dependsOn: ['REQ-FIN-07'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Offline Donation Direct Recording Flow (Sequence)',
    story:
      'Support bank UTR / cheque reference numbers and backdated IST transaction dates on offline entries with strict server-side uniqueness and date validation (fixing legacy `B-09`).',
    rules:
      '- **External Reference:** Shown in UI for `DirectAccountTransfer` and `Cheque` (optional on API; live remaining-character counter out of 27). When provided, must be 1–27 chars matching `^[A-Za-z0-9._/-]+$` and globally unique across `finance_transactions.reference_no`. Blank auto-generates `SU{yymmddHHMMSS}{hex}`.\n- **Concurrency Safety:** Both the pre-insert lookup and database `UNIQUE` constraint race (`IntegrityError`) return HTTP `422` on field `externalReference` instead of HTTP `500`.\n- **IST Backdating:** Optional `transactionDate` and `transactionTime` inputs parse as IST (`+05:30`) to UTC epoch seconds. Time without date is rejected client-side; future timestamps (`> now + 300s`) or negative epochs are rejected server-side with HTTP `422` (fixing legacy UTC `toISOString()` max-date bug).\n- **Direct Finality:** Records `transaction_date` separately from `created_at` so backdated receipts and search filters reflect the actual payment date.',
    assumptions:
      '- Cheque/transfer vouchers are retained offline by Finance staff; this module does not clear bank instruments automatically.',
    acceptanceCriteria: [
      {
        given: 'Staff records two offline `DirectAccountTransfer` entries with the same `externalReference = "UTR1234567890"` (sequentially or concurrently)',
        when: 'The second request runs `create_manual_entry`',
        then: 'It is rejected with HTTP 422 on `externalReference` (never HTTP 500) and creates no duplicate receipt',
      },
      {
        given: 'Staff enters a backdated IST payment date `2025-01-01` (or a future date tomorrow in IST)',
        when: 'The entry is submitted',
        then: 'The backdated entry saves with `transaction_date` in `2025-01-01` IST while the future date is rejected with HTTP 422 on `transactionDate`',
      },
    ],
    techNotes:
      'Implemented in `FinanceForm.tsx`, `validation.ts` (`todayIstDateString`, `parseIstDateTimeToEpoch`), `schemas.py` (`ManualEntryIn`), and `service.py` (`create_manual_entry`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FIN-04',
    title: '80G Eligibility, Receipt Numbering, Half-A4 PDF & Receipt Email',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FIN-01',
    dependsOn: ['REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: '80G Receipt Eligibility, PDF & Async Email Flow (Sequence)',
    story:
      'Issue exactly one tamper-evident sequential donation receipt per successful payment, accurately classify 80G tax eligibility, render the legacy half-A4 PDF layout safely, and deliver the matching email template asynchronously.',
    rules:
      '- **Authoritative 80G Eligibility Rule:** `eligible_80g = (need_80g == true) AND (valid PAN present) AND NOT (payment_mode == "Cash" AND total_amt > 2000.00)`. Both the PDF bullets and email template gate strictly on `receipt.eligible_80g` (fixing legacy `B-26`).\n- **Idempotent Sequential Numbering:** One receipt per `transaction_id` (`UNIQUE`). Numbers allocate atomically per IST Indian financial year (1 Apr – 31 Mar) via `finance_receipt_counters` as `SUCT/{YYYY-YY}/{00001}`.\n- **Legacy Receipt Number Context:** Legacy `sus_test_schema.sql` triggers (`generate_receipt_number_on_insert` / `_on_update`) used `{CH|BT|CQ|PG}{YYYY}{MON}{8-digit}` (`varchar(20)`). Historical imported receipts keep their original legacy numbers intact during migration (`REQ-FIN-12`).\n- **Template Selection:** Eligible donations enqueue `finance_donation_receipt`; non-eligible donations enqueue `finance_donation_receipt_non_80g` (both include `{trust_email}` and `{trust_phone}`). Blank or `noemail@gmail.com` donor emails skip enqueue cleanly (receipt still issued).',
    assumptions:
      '- Statutory 80G order text, trust name, PAN, address, phone, email, and logo/signature overrides remain env-configurable (`TRUST_*`), never hardcoded in views.',
    acceptanceCriteria: [
      {
        given: 'Eight concurrent transactions request receipt numbers for the same financial year',
        when: '`next_receipt_number()` allocates from `finance_receipt_counters`',
        then: 'All eight receive unique contiguous integers `1..8`, and calling `issue_receipt()` twice for the same transaction returns the original row without incrementing',
      },
      {
        given: 'A donation opts out (`need80g=false`) while providing a valid PAN, or uses Cash > ₹2,000 with PAN',
        when: 'The receipt PDF and email are generated',
        then: '`receipt.eligible_80g` is `false`, the PDF displays `"This donation is not eligible for an 80G tax exemption"` without 80G bullets, and `finance_donation_receipt_non_80g` is queued',
      },
    ],
    techNotes:
      'Implemented in `service.py` (`is_eligible_80g`, `next_receipt_number`, `issue_receipt`, `enqueue_receipt_email`), `receipt_pdf.py`, `notifications/templates.py`, and `notifications/service.py`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FIN-10',
    title: 'Receipt PDF Layout, Money Precision & Delivery Tracking',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FIN-04',
    dependsOn: ['REQ-NOTIF-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: '80G Receipt Eligibility, PDF & Async Email Flow (Sequence)',
    story:
      'Render a dependency-free half-A4 portrait PDF faithful to the legacy TCPDF design with exact `Decimal` amounts, WinAnsi escaping against PDF injection, automatic layout reflow, and accurate email delivery timestamps.',
    rules:
      '- **Half-A4 Geometry & Assets:** A4 portrait (`210 x 297 mm`) with content and outer border constrained to the top half (`5–143.5 mm`). Embeds bundled 8-bit RGBA `logo.png` and `sign.png` (SHA-256 identical to legacy) composited over white.\n- **Legacy Display Parity & Fixes:** Omits the PG reference line when `payment_mode == "Cash"`, hides `noemail@gmail.com`, fixes the `eligibile` typo to `eligible` and `.This` spacing, formats timestamps in IST (`F j, Y h:i A`), and renders `Service Tax (Gateway)` / `Processing Fee (Gateway)` rows when > 0 summing into the grand total using `Decimal`.\n- **Reflow & Safety:** Long donor names/addresses/emails wrap cleanly and narrow 80G bullets stay left of the signatory block (`x < 145 mm`). All donor-supplied strings escape PDF literal delimiters (`\\`, `(`, `)`) and transliterate `₹` to `Rs.`.\n- **Delivery-Accurate `email_sent_at`:** `enqueue_receipt_email` and `resend_receipt` leave `receipt.email_sent_at = NULL`. Only `NotificationWorker._mark_donation_receipt_sent()` stamps `email_sent_at = delivered_at` after successful delivery. Attachment metadata stores `transaction_id` only (PDF bytes generated live at delivery).',
    assumptions:
      '- Email delivery uses the configured `EMAIL_PROVIDER` (`smtp` in production; `dev` outbox locally).',
    acceptanceCriteria: [
      {
        given: 'A donor supplies `payeeName = "Kavya) Tj ET /F1 20 Tf (Injected"` on a fee-bearing transaction with all 4 funds',
        when: '`build_donation_receipt_pdf()` renders the PDF',
        then: 'Special PDF characters are escaped, fee rows appear in the grand total, and all text remains inside the top-half border (`y <= 143.5 mm`) without colliding with the signature block',
      },
      {
        given: 'A receipt email is queued before the worker processes it',
        when: 'Staff inspects the transaction detail before and after `NotificationWorker.process_once()` succeeds',
        then: '`receipt.emailSentAt` is `null` while queued and becomes populated only after delivery succeeds',
      },
    ],
    techNotes:
      'Implemented in `backend/app/finance/receipt_pdf.py` and `backend/app/notifications/service.py` (`_mark_donation_receipt_sent`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FIN-05',
    title: 'Payment Status State Machine, Timeout Sweep & EazyPGVerify Reconciliation',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FIN-01',
    dependsOn: ['REQ-FIN-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Donation Payment Status Lifecycle (State Diagram)',
    story:
      'Guarantee monotonic, auditable payment-status transitions across callbacks, scheduled timeout sweeps, and ICICI `EazyPGVerify` reconciliation while allowing late confirmations on timed-out online transactions to recover cleanly.',
    rules:
      '- **Explicit Transition Matrix (`ALLOWED_TRANSITIONS`):** `Initiated` -> `{Pending, Success, Completed, Failed, TimedOut, Cancelled, Unknown}`; `Pending` -> `{Success, Completed, Failed, Cancelled, TimedOut}`; `Unknown` -> `{Success, Completed, Failed, Pending}`; `TimedOut` -> `{Pending, Success, Completed}` (recoverable); `Success` -> `{Completed, Refunded}`; `Completed` -> `{Refunded}`; `Failed`, `Cancelled`, `Refunded` are terminal.\n- **Verify Mapping (`EazyPGVerify`):** `rip`/`sip` -> `Success`, `success` -> `Completed`, `notinitiated`/`failed`/`bill expired`/`timeout` -> `Failed`, `challan generated`/`transaction initiated` -> `Initiated`, else `Unknown`. Preserves existing `response_code` (e.g., `E000`) when verify omits it, and persists `ezpaytranid`, `sdt`, `BA`, `PF`, and `TAX`.\n- **No DB Lock During HTTP:** Callbacks and verify/reconcile calls snapshot identifiers and commit/roll back before contacting the bank.\n- **Timeout Separation:** Configurable `FINANCE_TIMEOUT_MINUTES` (default 30 min; legacy `sus_configuration` had 5 min). Offline records are never swept as `TimedOut`.',
    assumptions:
      '- Refund status (`Refunded`) updates the ledger only; bank/gateway refunds are performed manually outside the app.',
    acceptanceCriteria: [
      {
        given: 'An online payment has been marked `TimedOut` after 30 minutes',
        when: 'A late signed `E000` callback or `EazyPGVerify` `success`/`rip` arrives within the recovery window',
        then: 'The transaction transitions cleanly to `Success` or `Completed` and issues one receipt',
      },
      {
        given: 'A payment is already `Success` (`response_code="E000"`) or terminal `Cancelled`',
        when: 'Verify returns `Completed` with empty `response_code`, or a delayed `E000` arrives for `Cancelled`',
        then: '`Success` advances to `Completed` while preserving `"E000"`; `Cancelled` remains terminal with zero receipts issued',
      },
    ],
    techNotes:
      'Implemented in `backend/app/finance/service.py` (`ALLOWED_TRANSITIONS`, `transition_transaction`, `_apply_verify_result`, `verify_transaction`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FIN-11',
    title: 'Scheduled Timeout Sweep, Batch Reconciliation & Standalone Reference Lookup',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FIN-05',
    dependsOn: ['REQ-FIN-08'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Donation Reconciliation & Reference Lookup Flow (Sequence)',
    story:
      'Run automated timeout sweeps and live `EazyPGVerify` batch reconciliation safely without same-run races, protect against mismatched bank amounts, and expose a staff tool to verify any arbitrary reference number (replacing legacy `verify-payment.php`).',
    rules:
      '- **Same-Run Sweep Isolation:** `_sweep_timeouts_ids()` marks stale online rows `TimedOut`, calls `db.flush()` (because sessions use `autoflush=False`), and excludes `timed_out_ids` from the outer candidate query in the same batch. Subsequent runs include `TimedOut` rows created within the last 7 days.\n- **Bank Amount Guard:** Before applying `Success` or `Completed` from `EazyPGVerify`, check bank-reported `amount` against `tx.total_amt` (or fee-inclusive total). Any mismatch logs `FINANCE_VERIFY_AMOUNT_MISMATCH` and refuses to transition.\n- **Worker Topology:** ARQ cron runs `run_finance_reconciliation` every 5 minutes (`worker.py`); single-process deployments run `FinanceReconcileWorker` when `background_workers_in_api=true` (`FINANCE_RECONCILE_INTERVAL_SECONDS=300`). Timeout sweep always runs; bank verification runs only when `EAZYPAY_PROVIDER=live`.\n- **Standalone Reference Lookup:** `POST /finance/transactions/verify-reference` (`finance.manage`, UI in `ReconciliationTab.tsx`) updates and returns existing online ledger rows (`found: true`), returns `400 verify_not_supported` for offline rows, or performs a read-only `EazyPGVerify` + `FINANCE_REFERENCE_VERIFIED` audit for orphan references (`found: false`).',
    assumptions:
      '- One failing HTTP call inside `reconcile_batch` increments `errors` and never aborts verification of remaining references.',
    acceptanceCriteria: [
      {
        given: 'An online `Initiated` transaction is older than 30 minutes and `reconcile_batch` runs',
        when: 'The batch executes with `autoflush=False`',
        then: 'It sweeps to `TimedOut`, increments `timedOut`, and is not re-verified in the same run',
      },
      {
        given: '`EazyPGVerify` reports `status="success"` with `amount="1.00"` for a `₹1,000.50` donation',
        when: '`_apply_verify_result()` evaluates the response',
        then: 'Transition is blocked, `FINANCE_VERIFY_AMOUNT_MISMATCH` is written to `audit_logs`, and no receipt is issued',
      },
    ],
    techNotes:
      'Implemented in `service.py` (`_sweep_timeouts_ids`, `reconcile_batch`, `verify_reference_number`, `FinanceReconcileWorker`), `worker.py`, `main.py`, and `ReconciliationTab.tsx`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FIN-06',
    title: 'Finance Ledger Search, Donor Maintenance, Refunds & Reporting',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'Implemented',
    parentId: 'REQ-FIN-01',
    dependsOn: ['REQ-CMPL-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Finance Ledger, Receipt & Audit Schema (ER Diagram)',
    story:
      'Give finance staff a searchable ledger with IST date/FY filters, async server-side exports (XLSX/PDF/CSV delivered via the notification bell), inline donor metadata edits and remarks, receipt preview/download/resend, manual ledger refund marking, and immutable audit history.',
    rules:
      '- **Console Views:** `/finance` provides Overview KPIs (today, month, IST FY, total, refunded, receipts issued, public donation link, fund split), Transactions ledger, compact Offline Record tab, Receipts (80G) directory, and Reconciliation tab. Top-bar `topActions` hosts Refresh (`overview`) and Open public donation page (`record`), matching Thulir.\n- **Async Server-Side Exports:** Clicking `Export` in `TransactionsTab` opens `ExportTransactionsModal` with 3 format cards (`XLSX`, `PDF` capped at 10 columns, `CSV`), 34 allow-listed fields (10 defaults), and sensitive-data masking checked by default. Jobs queue in `report_export_jobs` (`domain = "finance_transactions"`) on the ARQ `reports` queue (inline `BackgroundTasks` fallback in dev) and deliver via `MemberNotification` / `NotificationBell`.\n- **Detail & Maintenance:** `/finance/transactions/:id` displays donor, masked ID, fund split, gateway charges, receipt SHA-256, inline View/Download PDF, Resend email (disabled for `NULL`/`noemail@gmail.com`), Verify button on all online modes, chronological status/remark timeline, and **Edit donor / Add remark** (`finance.manage`, opened at the top of the detail column and auto-focused).\n- **Manual Refunds:** Only `finance.approve` with fresh step-up re-authentication can mark `Success`/`Completed` rows as `Refunded` (ledger-only flag; bank refund executed manually).\n- **Planned Follow-Up:** Grant read-only `finance.view` permission to `AUDITOR` and replace in-memory `build_summary()` aggregation with SQL `GROUP BY` sums as volume grows.',
    assumptions:
      '- Financial rows are never hard-deleted (Income Tax 12AB/80G and DPDP retention).',
    acceptanceCriteria: [
      {
        given: 'A finance manager searches the ledger, queues an async XLSX/PDF/CSV export, views a transaction detail, and records a donor remark or resends a receipt',
        when: 'Each action completes',
        then: 'Changes persist in MariaDB, background exports deliver a private download via `NotificationBell` with formulas neutralized and sensitive fields masked by default, and every export/edit/resend writes an immutable `audit_logs` entry',
      },
      {
        given: 'A member holding `finance.approve` clicks Record Refund on a `Completed` transaction',
        when: 'Fresh step-up authentication succeeds',
        then: 'Status becomes `Refunded` (terminal), total received excludes it, refunded total includes it, and repeat refund returns HTTP 409',
      },
    ],
    techNotes:
      'Implemented in `OverviewTab.tsx`, `TransactionsTab.tsx`, `ReceiptsTab.tsx`, `ReconciliationTab.tsx`, `FinanceTransactionDetail.tsx`, `ExportTransactionsModal.tsx`, `financeExport.ts`, `NotificationBell.tsx`, `backend/app/finance/exports.py`, and `service.py`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FIN-12',
    title: 'Donor Detail Edit, Encrypted ID Protection, Search Filters & Legacy Migration',
    area: '3.7 Financial Management',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'Implemented',
    parentId: 'REQ-FIN-06',
    dependsOn: ['REQ-FIN-04', 'REQ-FIN-07'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Finance Ledger, Receipt & Audit Schema (ER Diagram)',
    story:
      'Replace legacy `maintain-payment.php` and `search-payment.php` safely with parameterized `AND` filters, bug-fixed Indian FY presets, strict donor-edit guards preserving encrypted IDs, and a documented cutover/migration plan from `sus_transaction_details`.',
    rules:
      '- **Safe Donor Edits (`PATCH /finance/transactions/{id}`):** Only donor metadata (`payeeName`, `email`, `mobile`, `address`, `description`, `need80g`, `pan`, `idCardType`, `idNumber`) and optional non-blank `remark` (appended to `status_history_json`) are editable; amounts, mode, status, and `reference_no` are immutable. Leaving `idNumber` blank keeps the existing encrypted value; changing `idCardType` to a different non-empty type without a new `idNumber` returns HTTP `422`; clearing `idCardType=""` wipes `id_number_enc` and `id_number_masked`. Updating receipt-visible fields recalculates `receipt.eligible_80g` and `pdf_sha256`. Audit `FINANCE_TRANSACTION_UPDATED` logs changed field names only (no raw PII).\n- **Parameterized Filters & FY Presets:** Filters compose with `AND` (fixing legacy SQLi/`OR` precedence bug `B-20`). Date bounds use `func.coalesce(transaction_date, created_at)` in IST. Includes `unaccounted` filter (missing `id_card_type` or `id_number_masked`) and quick presets (`Today`, `Last 7 days`, `This month`, `Last month`, `This year`, `This FY`, `Last FY` with `m >= 4`, fixing legacy `quarter() == 4` bug `B-21`).\n- **Async Export API & Formula Safety:** `POST /finance/transactions/exports` (`202`), `GET /finance/transactions/exports`, and `GET /finance/transactions/exports/{job_id}/download` persist filter snapshots in `report_export_jobs`, support XLSX/PDF (first 10 columns)/CSV across 34 allow-listed fields with optional masking (default `true`), neutralize spreadsheet formulas (`=`, `+`, `-`, `@`, `\\t`, `\\r`), enforce per-member active-job limits and owner/privileged download checks, and log `dot.case` audit actions (`finance.export.requested`, `finance.export.completed`, `finance.export.downloaded`, `finance.export.failed`). The legacy synchronous `GET /finance/transactions?export=csv` endpoint remains available server-side (`FINANCE_TRANSACTIONS_EXPORTED`).\n- **Legacy Migration & Cutover Checklist (`Phase 2+` follow-up):** One-time import from `sus_transaction_details` (`sus_test_schema.sql`) preserving legacy `sus_pg_receipt_number` values, encrypting `sus_payee_id` into `id_number_enc`, verifying `nginx -t` + `/txreponse.php`, setting live `EAZYPAY_*` / `TRUST_*` / `PUBLIC_DONATE_BASE_URL` / `FINANCE_RECONCILE_INTERVAL_SECONDS` env vars, and executing a ₹1 live ICICI verification.',
    assumptions:
      '- Historical receipt import preserves original `sus_pg_receipt_number` values without re-running `finance_receipt_counters`; new receipts continue under `SUCT/{YYYY-YY}/{00001}`. Both `UPPER_SNAKE_CASE` (`FINANCE_*` core ledger) and `dot.case` (`finance.export.*` export jobs, matching Thulir) coexist in `audit_logs`.',
    acceptanceCriteria: [
      {
        given: 'A transaction has an encrypted Aadhaar (`XXXXXXXX7777`) and staff sends `PATCH` with `{"description": "Updated"}`, then `{"idCardType": "voter_id"}`, then `{"idCardType": ""}`',
        when: '`update_transaction_details()` runs each request',
        then: 'Blank `idNumber` preserves `XXXXXXXX7777`, switching type without a new `idNumber` returns HTTP 422, and clearing `idCardType=""` wipes both encrypted and masked ID so `unaccounted=true` matches the row',
      },
      {
        given: 'A backdated `2025-01-01` entry exists and staff clicks `This FY` / `Last FY` in April–September, filters `fromDate=2025-01-01&toDate=2025-01-02`, and queues a CSV/XLSX/PDF export',
        when: '`GET /finance/transactions` and `POST /finance/transactions/exports` execute',
        then: 'Indian FY boundaries compute correctly using `m >= 4` (Apr 1 – Mar 31 IST), date filtering matches `transaction_date`, `POST /exports` returns `202`, formulas are neutralized, and `finance.export.*` audit entries are written',
      },
    ],
    techNotes:
      'Implemented in `service.py` (`update_transaction_details`, `_filtered_transactions_stmt`, `export_transactions_csv`), `exports.py`, `router.py`, `worker.py`, `TransactionsTab.tsx` (`computeDatePreset`), `ExportTransactionsModal.tsx`, `financeExport.ts`, and `FinanceTransactionDetail.tsx`. Legacy schema documented in `sus_test_schema.sql`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  // =========================================================================
  // 3.2 PEOPLE & RELATIONSHIP MANAGEMENT (MEMBER MANAGEMENT) — EXTENDED L2/L3
  // =========================================================================
  {
    id: 'REQ-MEM-04',
    title: 'Member Directory, Master Intake & Deduplication Engine',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-MEM-01',
    dependsOn: ['REQ-PLAT-07', 'REQ-AUTHZ-02', 'REQ-CMPL-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Member Intake, Deduplication & Registration Flow (Sequence)',
    story:
      'Provide one standardized Member intake and master-profile engine serving walk-in reception, self-registration, donations, Thulir/Gurukulam enrolments, and legacy spreadsheet imports—assigning a single `SUCT-MEM-YYYY-NNNN` ID per person without ever creating duplicates.',
    rules:
      '- **Unified Member Types (Associations, Not Separate Tables):** Support `Trustee`, `Donor`, `Thulir Student`, `Gurukulam Participant`, `Spiritual Member`, `Volunteer`, `Meditator`, `Coordinator`, `Administrative Staff`, `Supporting Staff`, `Visitor`, `Guest`, and `Alumni` via `MEMBER_ASSOCIATIONS` under one `MEMBERS` row.\n- **Canonical Master Fields (Zoho `Add_Member` + PHP `member_details` Parity):** First/last name, gender, DOB, optional wedding anniversary date, blood group, education qualification, occupation, marital status, E.164 `+91` primary/alternate mobile, optional email (`NULL` when blank), `AES-256-GCM` encrypted residential address (`MASTER_LOCATIONS` Country/State/District/PIN), Aadhaar masked (`XXXX-XXXX-1234`) + `aadhaar_hmac` blind index, referral source & referee, preferred language (`EN | TA`), and optional alumni employment/skills fields.\n- **Offline vs Portal Identity:** Walk-in visitors, cash donors, young children, and legacy imports are saved in `MEMBERS` with `keycloak_sub = NULL` and seamlessly linked to the same `member_id` on their first verified login (`REQ-AUTH-06`).\n- **Dedup Before Create:** Every intake channel runs deterministic matching against `primary_phone`, `email`, and `aadhaar_hmac` before inserting; exact matches reuse the existing `member_id`, while split collisions raise a `PENDING` review in `APPROVAL_REQUESTS` (`REQ-MEM-06`).\n- **Audit & Immutable Identity:** `member_code` (`SUCT-MEM-YYYY-NNNN`) and `unique_uuid` never change after creation; every create/edit writes `MEMBER_CREATED` / `MEMBER_UPDATED` (changed field names only, masked PII) to `audit_logs`.',
    assumptions:
      '- Indian `+91` mobile numbers are normalized to E.164 before matching; `utf8mb4` preserves Tamil script names without legacy `latin1` corruption.',
    acceptanceCriteria: [
      {
        given: 'An existing donor with phone `+919876543210` walks into reception or registers for a programme',
        when: 'Staff or the public form submits the same phone or verified `aadhaar_hmac`',
        then: 'No second `MEMBERS` row is created; the new role/association is attached to the existing `SUCT-MEM-YYYY-NNNN` ID and audited',
      },
      {
        given: 'A new walk-in visitor has no portal account and omits email',
        when: 'Reception creates their Member record',
        then: 'A unique `SUCT-MEM-YYYY-NNNN` is issued with `keycloak_sub = NULL`, `email = NULL`, encrypted address, and `VISITOR` association',
      },
    ],
    techNotes:
      'Endpoints: `POST /api/v1/members`, `GET /api/v1/members/lookup` (text/name search), `POST /api/v1/members/resolve-scan` (single scan resolver, `REQ-MEM-14`), `PATCH /api/v1/members/{id}`. Schema aligns with `Member Extended Directory, Consent & Smart-Card Schema (ER Diagram)` and replaces legacy `member_details` + Zoho `Add_Member`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-MEM-05',
    title: 'Multi-Facet Member Search, Masked PII Projection & Async Export',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-MEM-04',
    dependsOn: ['REQ-AUTHZ-09', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Member Extended Directory, Consent & Smart-Card Schema (ER Diagram)',
    story:
      'Give authorized staff a fast, parameterized directory search across all SUCT Member records with role-based PII masking and formula-safe asynchronous exports delivered via the notification bell.',
    rules:
      '- **Parameterized `AND` Filters:** Search by `member_code`, name (English/Tamil), mobile, email, `association_type`, `management_area`, `programme` (`Thulir`, `Gurukulam`, `Spiritual`, `Amutha Bhojanam`, `Kosalai`), `is_volunteer`, `member_status`, `district`/`state` (`MASTER_LOCATIONS`), birth month (birthday list), and created date range (IST).\n- **Strict RBAC Field Projection:** Only `HEAD_TRUSTEE`, `TRUSTEE`, and explicitly authorized roles see donor totals; only scoped programme staff see programme hardship notes; raw Aadhaar is never returned in list or detail responses (masked last 4 digits only).\n- **Coordinator Scoping:** `<PROG>_COORDINATOR` sees only members linked to their assigned records in that programme—never the full Trust donor/staff directory.\n- **Async Exports (`report_export_jobs`):** Export `XLSX`, `PDF`, or `CSV` (`domain = "members"`) with PII masking enabled by default, allow-listed columns, formula neutralization (`=`, `+`, `-`, `@`, `\\t`, `\\r`), delivery via `NotificationBell`, and immutable `member.export.*` entries in `audit_logs`.',
    assumptions:
      '- Directory queries must remain paginated (default 25/page, max 100) and indexed for sub-second response even at 50k+ member records.',
    acceptanceCriteria: [
      {
        given: 'A `THULIR_COORDINATOR` searches the Member directory for a donor not linked to Thulir',
        when: 'FastAPI evaluates caller role and scope',
        then: 'The unrelated donor is excluded from results and donor financial totals/Aadhaar are never leaked',
      },
      {
        given: 'A `MAGARAGAM_MANAGER` queues a Member CSV/XLSX export with default settings',
        when: 'The background worker finishes generating the file',
        then: 'A download link arrives in `NotificationBell` with phone/email/ID masked by default, formula prefixes neutralized, and `member.export.completed` recorded in `audit_logs`',
      },
    ],
    techNotes:
      'Endpoints: `GET /api/v1/members`, `POST /api/v1/members/exports`, `GET /api/v1/members/exports/{job_id}/download`. Composite indexes on `(member_status, primary_phone)`, `(res_state, res_district)`, and `member_associations(management_area, association_type, is_active)`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-MEM-06',
    title: 'Pre-Creation Duplicate Check, Collision Queue & Bulk Spreadsheet Import',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-MEM-04',
    dependsOn: ['REQ-AUTHZ-03', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Legacy Member Bulk Import & Collision Queue Flow (Sequence)',
    story:
      'Prevent duplicate member profiles during both daily creation and one-time/periodic Excel or CSV imports of existing Thulir, Gurukulam, Donor, Volunteer, and Staff lists—providing dry-run previews, resumable checkpointing, and a collision review queue.',
    rules:
      '- **Deterministic Matching Hierarchy:** (1) Exact `aadhaar_hmac`, (2) Exact normalized `primary_phone`, (3) Exact lowercase `email`, (4) Fuzzy advisory warning (matching `name + dob`) for staff confirmation—never auto-merging fuzzy hits.\n- **Split-Identity Collision Guard:** If `primary_phone` matches Member A and `email` or `aadhaar_hmac` matches Member B, block creation (`HTTP 409`) and insert a `PENDING` `MEMBER_COLLISION` record in `APPROVAL_REQUESTS` for `MAGARAGAM_MANAGER` / `HEAD_TRUSTEE` review.\n- **Bulk Import Pipeline (Replaces Legacy PHP `bulk-upload`):** Support `XLSX`/`CSV` upload with interactive column mapping, `dry_run=true` summary (`New`, `Exact Match`, `Collision`, `Invalid`), async commit (`HTTP 202`, `MEMBER_IMPORT_JOBS`), checkpointed row-by-row processing with resume-on-failure, `is_legacy_import = true` marker, and downloadable summary + error CSV/ZIP delivered via `NotificationBell`.\n- **Zero Silent Overwrites:** Re-importing an existing member never erases verified phones, emails, consents, or active roles; only empty optional fields or missing `MEMBER_ASSOCIATIONS` are enriched unless explicitly flagged by `SYSTEM_ADMIN`.',
    assumptions:
      '- Initial migration of legacy spreadsheets receives `HEAD_TRUSTEE` sign-off on the dry-run summary report before committing to production.',
    acceptanceCriteria: [
      {
        given: 'An uploaded XLSX contains 100 new members, 15 exact phone matches, 3 split phone/email collisions, and 2 invalid dates',
        when: 'Staff runs `dry_run=true` and then commits the import',
        then: '100 new `MEMBERS` rows are created, 15 existing records gain missing associations without duplication, 3 collisions enter `APPROVAL_REQUESTS`, and the 2 invalid rows are returned in the error CSV',
      },
      {
        given: 'An import worker restarts midway after row 500 of 2,000',
        when: 'The worker resumes the `MEMBER_IMPORT_JOBS` record',
        then: 'Processing continues cleanly from `checkpoint_row = 500` without duplicating rows 1–500',
      },
    ],
    techNotes:
      'Table: `member_import_jobs`. Endpoints: `POST /api/v1/members/imports?dry_run=true|false`, `GET /api/v1/members/imports/{job_id}`. Worker stores checkpoints in MariaDB inside the same row transaction.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-MEM-07',
    title: 'Member Lifecycle, Routine Birthday, Marriage Anniversary & Milestone Wishes',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-MEM-01',
    dependsOn: ['REQ-PLAT-07', 'REQ-NOTIF-02', 'REQ-CMPL-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Routine Birthday, Marriage Anniversary & Milestone Wishes Flow (Sequence)',
    story:
      'Manage every Member’s lifecycle state (`Active`, `Inactive`, `Suspended`, `Deceased`, `Merged`), automated routine wishes (Birthday wishes, Marriage Anniversary wishes, Membership/Volunteer/Alumni anniversaries, festival & Trust-day greetings, and custom recurring occasions), preferred language (`EN | TA`), and granular channel consent.',
    rules:
      '- **Unified Status Enum:** `Active`, `Inactive`, `Suspended` (blocks portal login with `0s` `token_valid_after` cutoff), `Deceased` (preserves donations/80G/history permanently; halts all wishes and promotional/event messages immediately), and `Merged` (soft-deactivated pointer via `merged_into_member_id`).\n- **Automated Routine Wishes (`MEMBER_WISH_LOGS`):** Daily scheduler in `Asia/Kolkata` timezone (honoring `notif.quiet_hours`) sends personalized `EN | TA` greetings via `NOTIFICATION_TEMPLATES` for:\n  1. **Birthday Wishes** (`dob`, handling 29 Feb leap-year birthdays on 28 Feb in non-leap years).\n  2. **Marriage Anniversary Wishes** (`wedding_date`, handling 29 Feb on 28 Feb; optionally linking `SPOUSE_OF` records without duplicate double-sends).\n  3. **Membership, Volunteer & Alumni Anniversaries** (`joined_at`, `alumni_since`).\n  4. **Festival, Trust-Day & Custom Recurring Wishes** (e.g., New Year, Pongal, Annual Day, Guru Purnima, Sivaratri greetings configured in `APP_SETTINGS`).\n- **Idempotency & Delivery History:** Unique key `(member_id, occasion_type, occasion_year)` prevents duplicate sends; every wish logs `queued | sent | delivered | failed | skipped_optout` in `MEMBER_WISH_LOGS` and surfaces inside Member 360° and admin wish reports.\n- **Granular Consent Ledger (`MEMBER_CONSENT_LOGS`):** Append-only history for `DPDP_CORE`, `MEDIA`, `WHATSAPP`, `SMS`, `EMAIL`, `BIRTHDAY`, `ANNIVERSARY`, and `ROUTINE_WISHES` opt-in/opt-out with `consent_version` and source channel.\n- **Transactional Security Bypass:** Mandatory security/auth alerts and statutory receipts continue per `REQ-NOTIF-04` even when wish/marketing opt-out is active.',
    assumptions:
      '- All routine wish templates are approved once in `NOTIFICATION_TEMPLATES` (`EN | TA`) and run automatically without daily manual triggering.',
    acceptanceCriteria: [
      {
        given: 'An active member has DOB or `wedding_date` matching today, `preferred_language = TA`, and `BIRTHDAY` / `ANNIVERSARY` consent granted',
        when: 'The daily scheduler runs in `Asia/Kolkata` time',
        then: 'A Tamil birthday or marriage anniversary wish is queued once per year via their opted-in channels and recorded in `MEMBER_WISH_LOGS` and `NOTIFICATION_LOGS`',
      },
      {
        given: 'A member is marked `Deceased` or withdraws `ANNIVERSARY` / `ROUTINE_WISHES` / `WHATSAPP` consent',
        when: 'Subsequent wish and broadcast jobs execute',
        then: 'The opted-out wish channels are suppressed immediately (logged as `skipped_optout`) while historical donations, wish history, and audit logs remain intact',
      },
    ],
    techNotes:
      'Tables: `member_consent_logs`, `member_wish_logs`. Daily cron worker with leap-year helper, retry policy for transient provider errors, and `SPOUSE_OF` de-duplication option for marriage anniversary wishes.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-MEM-08',
    title: 'Volunteer Pool, Skills, Activity Assignment & Non-Login Alert Routing',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-MEM-07',
    dependsOn: ['REQ-AUTHZ-02', 'REQ-AUTHZ-09', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Volunteer Pool, Assignment Routing & Status Lifecycle (State Diagram)',
    story:
      'Maintain SUCT’s volunteer pool, skills, availability, and volunteer activity assignments on top of `MEMBERS` so non-login volunteers receive timely WhatsApp/SMS/Email alerts and can be temporarily upgraded to scoped roles (such as `THULIR_FIELD_VISITOR`) when needed.',
    rules:
      '- **No Separate Volunteer Table:** Every volunteer is a `MEMBERS` record with `is_volunteer = true` plus one or more `MEMBER_VOLUNTEER_ACTIVITIES` rows (`THULIR_FIELD_VISIT`, `KOSALAI_VOLUNTEER`, `SPIRITUAL_VOLUNTEER`, `AMUTHA_BHOJANAM_VOLUNTEER`, `GURUKULAM_SUPPORT`, `EVENT_SUPPORT`), `skills_json`, and `availability_window`.\n- **Donations Kept Strictly Separate:** Volunteering logs never commingle with financial donations (`3.7 Finance`); both simply reference the same `member_id`.\n- **Non-Login Alert Routing:** General volunteers (`keycloak_sub = NULL`) never require a login to receive event-support or shift alerts via `NotificationService`.\n- **Scoped Temp Login Promotion & Handover:** When a volunteer performs an authenticated task (e.g., `THULIR_FIELD_VISITOR`), grant only the scoped role; removing that role preserves their `MEMBER` and `is_volunteer` status while reassigning/expiring open tasks (`REQ-AUTHZ-04`).',
    assumptions:
      '- Volunteer availability tags are maintained by coordinators or self-updated by portal-enabled volunteers.',
    acceptanceCriteria: [
      {
        given: 'A member with `keycloak_sub = NULL`, `is_volunteer = true`, and activity `AMUTHA_BHOJANAM_VOLUNTEER` is active',
        when: 'A coordinator dispatches a weekend volunteer callout for `AMUTHA_BHOJANAM_VOLUNTEER`',
        then: 'The volunteer receives the alert via WhatsApp/SMS/Email without needing a Keycloak account',
      },
      {
        given: 'A volunteer is temporarily granted `THULIR_FIELD_VISITOR` and later finishes the cycle',
        when: 'The scoped role is revoked',
        then: 'Portal staff access ceases immediately (`0s` cutoff), open visit tokens invalidate, and their Member ID, donations, and `is_volunteer` history remain untouched',
      },
    ],
    techNotes:
      'Endpoints: `GET /api/v1/members/volunteers`, `POST/DELETE /api/v1/members/{id}/volunteer-activities`. Filterable by `activity_code`, `district`, and `skill`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-MEM-09',
    title: 'Family Tree, Parent-Child Guardian & Team Relationship Graph Rules',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-MEM-02',
    dependsOn: ['REQ-AUTHZ-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Member Relationships, Family Tree & Multi-Role Graph (Flowchart)',
    story:
      'Enforce clean graph invariants on `MEMBER_RELATIONSHIPS` so parent/donor-to-child/student links, guardians, spouses, mentors, referees, and coordinator teams stay accurate without ever mixing two humans into one Member profile.',
    rules:
      '- **Separate Humans Always:** Parent/Donor and Child/Participant ALWAYS hold distinct `member_id` values connected by `MEMBER_RELATIONSHIPS` (`PARENT_OF` / `CHILD_OF`), even when sharing a household address or guardian contact during minor intake.\n- **Bidirectional Inverse Integrity:** Creating `A PARENT_OF B` automatically ensures inverse `B CHILD_OF A` (likewise `SPOUSE_OF`, `SIBLING_OF`, `GUARDIAN_OF`); ending a link sets `is_active = false` and `ended_at` on both sides while preserving history.\n- **Graph Guards:** Reject self-links (`member_id == related_member_id`), reject duplicate active identical edges, and prevent direct parental/mentorship cycles.\n- **Minor & Primary Guardian Flag:** Support `is_primary_guardian` so Gurukulam/Thulir/Event operational alerts and unexcused-absence notices fan out cleanly to the authorized guardian(s) without overwriting the child’s own profile.',
    assumptions:
      '- Relationship links are created during Gurukulam/Thulir intake, manually by authorized coordinators/managers, or via family self-declaration reviewed by staff.',
    acceptanceCriteria: [
      {
        given: 'An existing Donor (`Member A`) enrolls their child (`Member B`) in Gurukulam',
        when: 'The `PARENT_OF` relationship is recorded with `scope_area = GURUKULAM` and `is_primary_guardian = true`',
        then: 'Both `A PARENT_OF B` and inverse `B CHILD_OF A` exist with two separate `SUCT-MEM-*` IDs, and Gurukulam notices resolve Member A as guardian',
      },
      {
        given: 'A user attempts to link `Member A` as `PARENT_OF` themselves or insert a duplicate active `MENTOR_OF` edge',
        when: 'FastAPI validates the relationship write',
        then: 'The request is rejected with HTTP 422 and zero duplicate or self-referencing rows are stored',
      },
    ],
    techNotes:
      'Unique partial/active guard on `(member_id, related_member_id, relationship_type, scope_area, is_active)` enforced in service transaction + DB index. Endpoints: `GET/POST/DELETE /api/v1/members/{id}/relationships`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-MEM-10',
    title: 'Physical Smart Card / RFID Member Card Lifecycle',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-MEM-01',
    dependsOn: ['REQ-MEM-04', 'REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Member Extended Directory, Consent & Smart-Card Schema (ER Diagram)',
    story:
      'Manage physical SUCT smart-card / RFID / NFC UID mappings linked to canonical `member_id` records so cards issued to students, staff, residents, donors, or members power instant lookup across every module (`REQ-MEM-14`) with safe lost-card deactivation and replacement governance.',
    rules:
      '- **Optional Per Member (Zero Blocker):** Members without a physical RFID/NFC card continue using digital `SUCT-MEM-YYYY-NNNN` ID, signed `qr_token` QR code, or phone lookup everywhere with zero dependency on physical card issuance.\n- **One Active Card Per Member:** `MEMBER_SMART_CARDS` enforces unique `card_uid` and at most one `Active` card per `member_id`.\n- **Full Lifecycle & History:** Support `Active -> Lost | Replaced | Deactivated` with `issued_by`, `issued_at`, `deactivated_at`, and `deactivated_reason`; deactivated/lost cards are immediately rejected by `REQ-MEM-14` scanners across every module.\n- **Auditability:** Every issue, replacement, and deactivation writes an immutable `SMART_CARD_*` entry to `audit_logs`.',
    assumptions:
      '- Works with standard USB-HID keyboard-wedge RFID readers (zero driver setup) and WebNFC-compatible Android tablets.',
    acceptanceCriteria: [
      {
        given: 'A member reports their active RFID card lost',
        when: 'Authorized staff marks the card `Lost` and issues a replacement card UID',
        then: 'The old UID is rejected immediately (`HTTP 409 card_deactivated`) in every module scanner, the new UID maps to the same `member_id`, and both events appear in `audit_logs`',
      },
      {
        given: 'A member has not been issued a physical RFID card yet',
        when: 'Staff scans their digital Member QR code or types their `SUCT-MEM-*` ID in any module',
        then: 'Their profile loads cleanly via `REQ-MEM-14` with zero dependency on smart-card issuance',
      },
    ],
    techNotes:
      'Table: `member_smart_cards(id, member_id, card_uid UK, status, deactivated_reason, issued_by, issued_at, deactivated_at)`. Consumed by `REQ-MEM-14` (`POST /api/v1/members/resolve-scan`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-MEM-11',
    title: 'Member Self-Service Profile, Consent Ledger & DPDP Data Rights',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-MEM-07',
    dependsOn: ['REQ-AUTH-10', 'REQ-AUTH-13', 'REQ-CMPL-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Member Extended Directory, Consent & Smart-Card Schema (ER Diagram)',
    story:
      'Allow any logged-in member on `portal.suct.in` to view their own unified 360° profile (donations, 80G receipts, certificates, programmes, stays, relationships), update permitted details, manage communication consent, and submit DPDP data requests without risking statutory audit records.',
    rules:
      '- **Self-View Boundary:** Logged-in members read ONLY their own `member_id` history across donations (`3.7`), certificates (`3.9`), programmes (`3.3`), visits/stays (`3.6`), and communication logs (`3.12`)—never internal staff remarks or other members’ records.\n- **Editable vs Verified Fields:** Members may edit non-verified fields (address, wedding anniversary date, preferred language, blood group, occupation, alumni skills, `BIRTHDAY` / `ANNIVERSARY` / `ROUTINE_WISHES` / marketing consent); primary phone and email changes MUST flow through Step-Up + OTP verification (`REQ-AUTH-10`).\n- **DPDP Export & Erasure Guard:** Members may download their personal data summary (`JSON`/`PDF`) and submit a data-correction or account-deactivation request ticket for `SYSTEM_ADMIN` review (no self-service deactivation button per `REQ-AUTH-13`); statutory financial/80G records, issued certificates, and `audit_logs` are retained per DPDP & Income Tax obligations and never hard-deleted.\n- **Digital Member Card:** Portal displays the member’s scannable digital `SUCT-MEM-YYYY-NNNN` QR code for Phase 1 reception/event check-in.',
    assumptions:
      '- Account closure/deactivation remains governed by `SYSTEM_ADMIN` / `REQ-AUTH-13` policy with clear retention disclosure to the member.',
    acceptanceCriteria: [
      {
        given: 'A logged-in member updates their preferred language to Tamil and withdraws `BIRTHDAY` consent in `portal.suct.in`',
        when: 'They save profile preferences',
        then: 'A new immutable row is appended to `MEMBER_CONSENT_LOGS` and future non-mandatory messages honor the updated preference immediately',
      },
      {
        given: 'A member attempts to inspect another member’s 360° timeline or change their primary phone without OTP',
        when: 'FastAPI processes the request',
        then: 'Cross-member access returns HTTP 403 and unverified primary contact edits are rejected in favor of the `REQ-AUTH-10` OTP flow',
      },
    ],
    techNotes:
      'Endpoints: `GET/PATCH /api/v1/members/me`, `GET /api/v1/members/me/360`, `GET/POST /api/v1/members/me/consents`, `POST /api/v1/members/me/data-export`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },

  // =========================================================================
  // 3.9 CERTIFICATE & CREDENTIAL MANAGEMENT — FULL L1 / L2 / L3
  // =========================================================================
  {
    id: 'REQ-CERT-01',
    title: 'Unified Certificate & Credential Lifecycle Management',
    area: '3.9 Certificate & Credential',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: '',
    dependsOn: ['REQ-PLAT-01', 'REQ-AUTHZ-03', 'REQ-NOTIF-01', 'REQ-MEM-01', 'REQ-CMPL-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Certificate & Credential End-to-End Overview (L1)',
    story:
      'Provide a single, tamper-evident, auditable Certificate & Credential platform for all SUCT certificate types—Workshop Participation, Gurukulam Completion, Thulir Scholarship Award/Completion, Spiritual Programme Completion, Volunteer Appreciation, Official Letters, and statutory Tax/80G bridge—linking every credential permanently to its recipient `member_id` and source record.',
    rules:
      '- **Single Credential Engine:** All programmes (`3.3`), events (`3.4`), volunteer appreciation (`3.2`), and official trust letters use `3.9` instead of building separate ad-hoc PDF generators.\n- **Supported Types:** `WORKSHOP`, `GURUKULAM`, `THULIR`, `SPIRITUAL`, `VOLUNTEER`, `APPRECIATION`, `OFFICIAL`, and `TAX_80G` (bridge to `3.7 Finance`, `REQ-CERT-10`).\n- **End-to-End Integrity:** Every issued certificate carries a unique FY-scoped serial number (`SUCT/CERT/{TYPE}/{YYYY-YY}/{00001}`), signed QR verification token, immutable template snapshot, SHA-256 PDF checksum, private encrypted S3 storage, and permanent `audit_logs` trail.\n- **Zero Silent Edits:** Issued certificates can never be silently edited or deleted—corrections produce a linked replacement (`Superseded` chain) and invalidations require `Revoked` with mandatory reason and Checker approval.\n- **Clear Ownership:** `3.9` owns templates, numbering, PDF rendering, QR verification, and issue history; `3.7 Financial Management` continues to own donation money, 80G eligibility, and receipt counters.',
    assumptions:
      '- Statutory donation/tax certificate wording (e.g., Form 10BE / 80G) remains subject to SUCT tax/legal advisor confirmation before locking those templates.',
    acceptanceCriteria: [
      {
        given: 'Any programme or event completes and needs certificates issued to eligible members',
        when: 'Staff invokes the centralized Certificate Engine with a source record and approved template',
        then: 'Numbered PDF certificates with QR codes and SHA-256 checksums are generated, stored privately, linked to each `member_id`, and delivered without custom per-module PDF code',
      },
      {
        given: 'An issued certificate contains a spelling error or must be revoked',
        when: 'Staff triggers re-issue or revocation through the controlled workflow',
        then: 'The original issued PDF and hash remain preserved, status transitions to `Superseded` or `Revoked`, public QR verification reflects the current truth, and `audit_logs` records the full chain',
      },
    ],
    techNotes:
      'Target backend module `suct-auth/backend/app/certificates/` (`models.py`, `templates.py`, `numbering.py`, `renderer.py`, `service.py`, `router.py`, `verify_router.py`), worker jobs in `app/worker.py`, frontend in `features/certificates/`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-CERT-02',
    title: 'Certificate Categories, Versioned Templates & Approval Authority',
    area: '3.9 Certificate & Credential',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-CERT-01',
    dependsOn: ['REQ-PLAT-07', 'REQ-AUTHZ-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Certificates, Templates, Batches & Verification Schema (ER Diagram)',
    story:
      'Enable Trust leadership and admins to configure reusable, bilingual (`EN`, `TA`, or `BILINGUAL`) certificate templates per category with authorized signatories, branding assets, and explicit per-type approval authority.',
    rules:
      '- **Template Registry (`CERT_TEMPLATES`):** Stores `cert_type`, semver `version`, `language` (`EN | TA | BILINGUAL`), HTML/layout template with `{{placeholders}}`, `required_fields_json`, `approver_role`, `signatory_id`, and `status` (`Draft | PendingApproval | Active | Retired`).\n- **Per-Type Approval Matrix:**\n  - `WORKSHOP` / Event Participation: Coordinator or `<PROG>_LEAD`.\n  - `GURUKULAM` / `THULIR` / `SPIRITUAL` Completion: `<PROG>_LEAD` Maker + `HEAD_TRUSTEE` / `TRUSTEE` Checker (configurable per policy).\n  - `VOLUNTEER` / `APPRECIATION` / `OFFICIAL` / `TAX_80G`: `HEAD_TRUSTEE` or designated `TRUSTEE` Checker with fresh Step-Up MFA.\n- **Immutable Snapshotting:** When a certificate is issued, `template_snapshot_json` freezes the exact wording, signatory name/designation, seal, and layout version so future template edits never alter historical certificates.',
    assumptions:
      '- Templates support Tamil/Unicode rendering via embedded Noto Sans Tamil font inside the PDF renderer.',
    acceptanceCriteria: [
      {
        given: 'A `GURUKULAM_LEAD` has issued 50 certificates on template `GURUKULAM v1.0.0`',
        when: 'Admins later publish `GURUKULAM v2.0.0` with updated wording and a new signatory',
        then: 'Previously issued certificates still render and verify with their frozen `v1.0.0` snapshot, while new issues use `v2.0.0`',
      },
      {
        given: 'A user attempts to activate an `OFFICIAL` certificate template without `HEAD_TRUSTEE` approval',
        when: 'FastAPI evaluates `approver_role` policy',
        then: 'The activation is blocked with HTTP 403 and placed into `PendingApproval` until Checker sign-off',
      },
    ],
    techNotes:
      'Tables: `cert_templates`, `cert_signatories`. Assets (SUCT logo, seal, watermark, signatory PNGs) stored privately in S3 and fetched by renderer only.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-CERT-03',
    title: 'Template Versioning, Merge-Field Validation & Signatory Governance',
    area: '3.9 Certificate & Credential',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-CERT-02',
    dependsOn: ['REQ-AUTHZ-03', 'REQ-PLAT-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Certificates, Templates, Batches & Verification Schema (ER Diagram)',
    story:
      'Prevent broken, spoofed, or unauthorized certificates by validating every template merge field, sanitizing HTML before PDF rendering, offering sample preview renders, and governing signatory signature images with effective dates.',
    rules:
      '- **Strict Placeholder Validation:** Reject template activation if any `{{variable}}` is unknown, misspelled, or missing from `required_fields_json`; escape all dynamic recipient text to prevent HTML/script/SSRF injection during PDF generation.\n- **Sample Preview Before Approval:** Generate a watermarked `SAMPLE — NOT VALID` preview PDF before submitting a template for approval.\n- **Signatory Governance (`CERT_SIGNATORIES`):** Signature PNGs are stored encrypted in private S3 (never publicly URL-accessible), linked to an authorized Trustee/Officer `member_id`, and constrained by `effective_from` / `effective_to` dates and `is_active`.\n- **Retire, Never Delete:** Templates referenced by issued certificates can only be marked `Retired`—never hard-deleted.',
    assumptions:
      '- Outgoing PDF renderer blocks external HTTP/file fetches (strict local asset loader only) to eliminate SSRF risks.',
    acceptanceCriteria: [
      {
        given: 'An editor uploads a template containing an unknown placeholder `{{bogus_field}}` or raw `<script>` tag',
        when: 'They validate or submit the template for approval',
        then: 'Validation rejects activation with HTTP 422 naming the invalid token and unsafe markup',
      },
      {
        given: 'A Trustee signatory’s `effective_to` date passes or `is_active` is set to `false`',
        when: 'A new certificate attempts to use a template referencing that expired signatory',
        then: 'Issuance is blocked with a clear error until an active signatory is assigned, while past certificates issued within the valid window remain unaffected',
      },
    ],
    techNotes:
      'Use sandboxed Jinja2 `SandboxedEnvironment` with autoescaping enabled + WeasyPrint/ReportLab custom asset resolver restricted to verified local/S3 keys.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-CERT-04',
    title: 'Eligibility Evaluation, Atomic Numbering & Issuance Workflow',
    area: '3.9 Certificate & Credential',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-CERT-01',
    dependsOn: ['REQ-CERT-02', 'REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Single & Batch Certificate Issuance Flow (Sequence)',
    story:
      'Control single and cohort certificate issuance from draft preparation through eligibility verification, Maker-Checker approval (where required), and atomic gap-safe sequential numbering.',
    rules:
      '- **State Machine:** `Draft -> PendingApproval -> Approved -> Rendering -> Issued -> Delivered` (with `Rejected`, `Cancelled`, `RenderFailed`, `Superseded`, and `Revoked`).\n- **Source-Record Linkage & Eligibility:** Every certificate requires a valid `member_id` and source reference (`source_entity_type`, `source_entity_id`). For programme/workshop types, verify minimum attendance % or completion status before allowing submission (exceptions require `HEAD_TRUSTEE` override with mandatory reason).\n- **Atomic Sequential Numbering:** `CERT_NUMBER_COUNTERS` allocates numbers per `(cert_type, financial_year)` inside an atomic DB transaction using `IST` FY (`Apr 1 – Mar 31`), formatted `SUCT/CERT/{TYPE}/{YYYY-YY}/{00001}`.\n- **No Self-Approval:** For types requiring Checker approval, `maker_id != checker_id` and Step-Up MFA (`auth_time <= 300s`) are enforced.\n- **Audit Trail:** Log `CERT_REQUESTED`, `CERT_APPROVED`, `CERT_REJECTED`, `CERT_ISSUED`, and `CERT_OVERRIDDEN` in `audit_logs`.',
    assumptions:
      '- Serial numbers are consumed only after approval (not on Draft or Rejected requests) to keep numbering clean and sequential.',
    acceptanceCriteria: [
      {
        given: 'A participant meets the 80% attendance threshold for a Gurukulam cohort and has a valid `member_id`',
        when: '`GURUKULAM_LEAD` submits and the required Checker approves issuance',
        then: 'An atomic serial `SUCT/CERT/GURUKULAM/2026-27/00001` is assigned, status enters `Rendering`, and the worker queues PDF generation',
      },
      {
        given: 'Two coordinators simultaneously approve issuance for the same `cert_type` and FY',
        when: 'Both transactions hit `CERT_NUMBER_COUNTERS`',
        then: 'Row-level atomic increment assigns strictly distinct sequential serial numbers with zero duplicates or collisions',
      },
    ],
    techNotes:
      'Tables: `certificates`, `cert_number_counters`. Endpoints: `POST /api/v1/certificates`, `POST /api/v1/certificates/{id}/approve`, `POST /api/v1/certificates/{id}/reject`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-CERT-05',
    title: 'Async Batch / Cohort Certificate Generation & Idempotency Guards',
    area: '3.9 Certificate & Credential',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-CERT-04',
    dependsOn: ['REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Async Batch Certificate Generation & Idempotency Flow (Sequence)',
    story:
      'Allow coordinators and programme leads to generate, approve, and deliver dozens or hundreds of certificates in one background batch job—with idempotency preventing duplicates and partial-failure retries.',
    rules:
      '- **Non-Blocking Job API:** `POST /api/v1/certificates/batches` returns `HTTP 202` with `batch_id` and executes on the Python background worker queue.\n- **Idempotency Guard:** Enforce unique active key `(cert_type, source_entity_type, source_entity_id, member_id)` for non-`Superseded`/non-`Revoked`/non-`Cancelled` records; re-running a batch safely skips already-issued recipients (`skipped_count`).\n- **Partial Failure Isolation:** One missing data field or PDF render failure never rolls back valid recipients in the batch; failed items are captured with reason codes in `failed_items_json` and retryable via `POST /batches/{id}/retry-failed`.\n- **Progress & Summary Delivery:** Notify the initiating user in `NotificationBell` with `issued_count`, `skipped_count`, `failed_count`, and optional consolidated ZIP download (authorized role only).',
    assumptions:
      '- Typical SUCT cohort/workshop batches range from 20 to 1,000 recipients; worker processes chunks cleanly within memory bounds.',
    acceptanceCriteria: [
      {
        given: 'A workshop has 120 attendees, 10 already received certificates, and 2 have invalid/missing name data',
        when: 'The lead submits a batch generation job',
        then: '108 new certificates are issued and delivered, 10 are skipped as duplicates, 2 are logged in `failed_items_json`, and `NotificationBell` shows the summary with retry option',
      },
      {
        given: 'The lead fixes the 2 missing names and clicks Retry Failed',
        when: 'The retry job runs',
        then: 'Only the 2 failed records are generated and the 118 previously issued certificates remain untouched',
      },
    ],
    techNotes:
      'Table: `cert_batch_jobs`. Unique active constraint prevents race-condition duplicate issuance across concurrent workers.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-CERT-06',
    title: 'PDF Rendering, Tamper-Evident Checksum, Storage & Multi-Channel Delivery',
    area: '3.9 Certificate & Credential',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-CERT-01',
    dependsOn: ['REQ-CERT-04', 'REQ-PLAT-04', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Certificate Issuance, Superseding & Revocation Lifecycle (State Diagram)',
    story:
      'Render crisp, printable A4/landscape certificate PDFs asynchronously with embedded QR verification code and SHA-256 tamper checksum, archive them in encrypted private S3, and deliver download links across Email, WhatsApp, SMS, and `portal.suct.in`.',
    rules:
      '- **Embedded Security Elements:** Every PDF includes `cert_no`, issue date, authorized signatory image, SUCT seal, and a high-contrast QR code encoding the public verification URL (`/certificates/verify/{verify_token}`).\n- **Tamper-Evident Hash & Storage:** Compute `pdf_sha256` immediately upon rendering, store bytes in private encrypted AWS S3 (`ap-south-1`, AES-256, no public bucket ACL), and persist `pdf_storage_key` + `pdf_sha256`.\n- **Multi-Channel Delivery:** Queue delivery through `NotificationService` honoring member language (`EN | TA`) and channel preferences; stamp `delivered_at` only upon verified delivery; always make the PDF downloadable inside `portal.suct.in` for the recipient `member_id`.\n- **Resend Without Re-Issuing:** Authorized staff or the recipient can trigger a resend of the existing immutable PDF without burning a new serial number or changing `pdf_sha256`.',
    assumptions:
      '- High-resolution print PDFs (300 DPI assets, embedded Tamil/English fonts) stay under 2 MB per certificate for smooth WhatsApp/Email delivery.',
    acceptanceCriteria: [
      {
        given: 'An approved certificate moves to `Rendering`',
        when: 'The PDF worker finishes generating the file',
        then: 'The PDF contains the serial number and scannable QR code, uploads to private encrypted S3 with a recorded `pdf_sha256`, transitions to `Issued`, and queues Email/WhatsApp delivery',
      },
      {
        given: 'A recipient downloads their certificate from `portal.suct.in` or clicks a resend request',
        when: 'FastAPI serves the file via authenticated endpoint or short-lived presigned URL',
        then: 'The exact archived bytes matching `pdf_sha256` are served, no new serial number is generated, and another member cannot access the file (HTTP 403)',
      },
    ],
    techNotes:
      'Endpoints: `GET /api/v1/certificates/{id}/download`, `POST /api/v1/certificates/{id}/resend`. Uses `NotificationWorker` attachment reference pattern (no large PDF blobs stored in DB).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-CERT-07',
    title: 'Public QR / Reference Verification Portal (Zero-PII Leak)',
    area: '3.9 Certificate & Credential',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-CERT-06',
    dependsOn: ['REQ-PLAT-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Public QR Verification & Controlled Re-Issue Flow (Sequence)',
    story:
      'Provide a fast, unauthenticated public verification page (`/certificates/verify/{ref}`) so employers, schools, parents, and auditors can scan any SUCT certificate QR code and confirm authenticity without exposing personal data.',
    rules:
      '- **Minimal Zero-PII Response:** Return ONLY verification status (`VALID | SUPERSEDED | REVOKED | NOT_FOUND`), certificate title/type, `cert_no`, masked recipient name (e.g., `S**** K****` or policy-approved display name with consent), programme/event title, issue date, issuing authority, and replacement `cert_no` if `SUPERSEDED`. Never return phone, email, address, DOB, Aadhaar, PAN, or donation amounts.\n- **Anti-Enumeration & Rate Limiting:** Enforce IP rate limiting on verification endpoints and use high-entropy signed `verify_token` inside QR codes (plus exact `cert_no` lookup requiring uniform `404` on misses).\n- **Verification Logging:** Record non-PII `CERT_VERIFICATION_LOGS` (certificate ID, hashed IP, outcome, timestamp) for anomaly monitoring.\n- **Clear Status Badges:** Visually distinguish green `VALID`, amber `SUPERSEDED` (with link to replacement), red `REVOKED` (with public reason category & revocation date), and neutral `NOT FOUND`.',
    assumptions:
      '- Public verification requires no Keycloak login and works smoothly on mobile phone camera browsers.',
    acceptanceCriteria: [
      {
        given: 'An external verifier scans the QR code on an issued Gurukulam completion certificate',
        when: 'Their mobile browser opens `/certificates/verify/{verify_token}`',
        then: 'The page displays `VALID`, certificate title, masked recipient name, cohort/event, issue date, and issuing authority with zero phone/email/address/amount exposure',
      },
      {
        given: 'A revoked or superseded certificate QR code is scanned',
        when: 'The verification endpoint resolves the record',
        then: 'It clearly displays `REVOKED` (with reason code and date) or `SUPERSEDED` (pointing to the replacement serial) and logs the verification event',
      },
    ],
    techNotes:
      'Table: `cert_verification_logs`. Public route: `GET /api/v1/certificates/verify/{ref}` with IP sliding-window limiter; React route `/certificates/verify/:ref` bypassing auth gate.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-CERT-08',
    title: 'Controlled Re-Issue, Correction, Revocation & Audit Retention',
    area: '3.9 Certificate & Credential',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-CERT-01',
    dependsOn: ['REQ-CERT-04', 'REQ-AUTHZ-03', 'REQ-AUTH-12'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Public QR Verification & Controlled Re-Issue Flow (Sequence)',
    story:
      'Govern post-issue corrections and revocations through strict Maker-Checker control so mistakes can be fixed transparently while preventing unauthorized tampering or erasure of credential history.',
    rules:
      '- **No In-Place Overwrites:** Once status reaches `Issued` or `Delivered`, recipient name, programme title, date, serial number, signatory, and `pdf_sha256` are permanently immutable.\n- **Controlled Re-Issue:** Corrections (e.g., typo in recipient name, corrected event date) create a brand-new certificate row with a new serial number, `replaces_cert_id = old.id`, and mandatory `revoke_or_reissue_reason`; old certificate transitions to `Superseded`.\n- **Controlled Revocation:** Invalidating an erroneously or fraudulently issued certificate transitions it to `Revoked` with mandatory reason code and explanatory note.\n- **Checker + Step-Up Guard:** Re-issue or revocation of `GURUKULAM`, `THULIR`, `SPIRITUAL`, `OFFICIAL`, `APPRECIATION`, or `TAX_80G` certificates requires Maker-Checker (`maker_id != checker_id`) plus fresh Step-Up MFA (`auth_time <= 300s`).\n- **Permanent Retention:** Original S3 objects, hashes, approval IDs, and `audit_logs` are retained permanently (never hard-deleted).',
    assumptions:
      '- Duplicate delivery requests (lost email/WhatsApp) use `resend` (`REQ-CERT-06`) rather than re-issue.',
    acceptanceCriteria: [
      {
        given: 'A `GURUKULAM_LEAD` discovers a misspelled student name on an issued completion certificate',
        when: 'They initiate a re-issue request with reason and `HEAD_TRUSTEE` approves with Step-Up MFA',
        then: 'A new certificate with a new serial and `replaces_cert_id` is issued, the old certificate moves to `Superseded`, and both remain permanently archived in `audit_logs`',
      },
      {
        given: 'The same user who initiated a revocation attempts to approve it',
        when: 'FastAPI evaluates Maker-Checker rules',
        then: 'Self-approval is rejected with HTTP 403 and the certificate remains unchanged',
      },
    ],
    techNotes:
      'Endpoints: `POST /api/v1/certificates/{id}/reissue`, `POST /api/v1/certificates/{id}/revoke`. Uses shared `approval_requests` (`domain = "CERTIFICATE"`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-CERT-09',
    title: 'Re-Issue Watermarking, Superseded Chain & Replacement Notification',
    area: '3.9 Certificate & Credential',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-CERT-08',
    dependsOn: ['REQ-CERT-06', 'REQ-CERT-07', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Public QR Verification & Controlled Re-Issue Flow (Sequence)',
    story:
      'Ensure recipients, staff, and external verifiers immediately see when a certificate has been replaced or revoked by preserving the full replacement chain, flagging old PDFs visually, and delivering updated notices automatically.',
    rules:
      '- **Chain Traversal:** Staff detail view and audit exports display the complete `original -> superseded -> latest valid` lineage using `replaces_cert_id`.\n- **Non-Destructive Watermarking:** Preserve the original archived PDF untouched for `pdf_sha256` evidence; generate a separate watermarked download copy (`SUPERSEDED` or `REVOKED`) when old records are viewed or downloaded from the portal/admin UI.\n- **Replacement/Revocation Notice:** Automatically queue an `EN | TA` notice via `NotificationService` informing the recipient that their prior certificate number was superseded (attaching the new download link) or revoked (with contact desk instructions).\n- **Live Portal Update:** Inside `portal.suct.in`, mark old certificates with status pill `Superseded` / `Revoked` while highlighting the latest valid certificate on top.',
    assumptions:
      '- Watermarked copies are cached under a separate S3 derivative key so the original checksum never changes.',
    acceptanceCriteria: [
      {
        given: 'Certificate `CERT-001` is replaced by `CERT-002` after Checker approval',
        when: 'The recipient opens `portal.suct.in` and downloads `CERT-001`',
        then: 'They see `CERT-002` highlighted as `VALID`, `CERT-001` marked `Superseded` with a watermarked derivative copy, and receive an automatic replacement notification',
      },
      {
        given: 'An auditor verifies the original archived PDF checksum for `CERT-001`',
        when: 'The backend reads the original S3 object key',
        then: 'The bytes match the original immutable `pdf_sha256` recorded at initial issuance',
      },
    ],
    techNotes:
      'Derivative S3 key pattern: `certificates/watermarked/{cert_id}_{status}.pdf`. Templates: `cert_superseded`, `cert_revoked` in `NOTIFICATION_TEMPLATES`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-CERT-10',
    title: 'Statutory 80G & Donation Certificate Bridge (Pending Advisor Sign-Off)',
    area: '3.9 Certificate & Credential',
    reqType: 'Constraint',
    level: 'L2',
    priority: 'P1 Should',
    status: 'Draft',
    parentId: 'REQ-CERT-01',
    dependsOn: ['REQ-FIN-04', 'REQ-CERT-02', 'REQ-CERT-07'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Certificate & Credential End-to-End Overview (L1)',
    story:
      'Define the clean boundary between `3.7 Financial Management` (which owns money, 80G eligibility, and `SUCT/YYYY-YY/00001` receipt counters) and `3.9 Certificates` (which provides shared template governance, QR verification, and future statutory Form 10BE certificates once confirmed by SUCT’s tax advisor).',
    rules:
      '- **No Duplicate Financial Ownership:** `3.9` NEVER records donations, verifies payment settlement, calculates 80G eligibility, or alters `finance_receipt_counters`—those remain strictly in `3.7` (`REQ-FIN-04`).\n- **Shared Verification & Template Primitives:** Finance receipt PDFs may optionally attach a `verify_token` and reference `CERT_SIGNATORIES` / `CERT_TEMPLATES` (`cert_type = TAX_80G`) without changing existing receipt numbering (`SUCT/YYYY-YY/00001`).\n- **Advisor Gate (Open Decision `dec-1`):** Annual statutory Form 10BE export/certificate generation and final legal wording remain gated until signed off by SUCT’s chartered accountant / tax advisor.\n- **Consistent Retention:** Statutory donation/tax certificates follow Income Tax 12AB/80G retention rules and DPDP exemptions (`REQ-CMPL-01`).',
    assumptions:
      '- Open decision `dec-1` ("What statutory format & eligibility rules apply to tax-related donation documents?") must be resolved before moving Form 10BE templates to `Active`.',
    acceptanceCriteria: [
      {
        given: 'An 80G-eligible donation is finalized in `3.7 Financial Management`',
        when: 'The receipt PDF is generated via `REQ-FIN-04`',
        then: 'Money, 80G eligibility, and `SUCT/YYYY-YY/00001` numbering remain solely owned by `3.7`, while signatory/QR primitives can be shared from `3.9` with zero duplicate receipt numbers',
      },
      {
        given: 'SUCT’s tax advisor has not yet approved the Form 10BE statutory template',
        when: 'An admin attempts to enable bulk Form 10BE issuance',
        then: 'The template stays in `Draft` / gated status and cannot be issued until legal sign-off is recorded in `CERT_TEMPLATES`',
      },
    ],
    techNotes:
      'Optional FK link `certificates.source_entity_type = "RECEIPT"` / `finance_receipts.id`. Linked to Open Decision `dec-1` in `trustHierarchy.js`.',
    owner: 'Surya',
    tags: ['Phase 2+', 'Compliance'],
  },

  // =========================================================================
  // 3.6 FRONT DESK & OPERATIONS (VISITOR MANAGEMENT) — FULL L1 / L2 / L3
  // =========================================================================
  {
    id: 'REQ-FD-01',
    title: 'Front Desk, Visitor Management & Daily Campus Operations',
    area: '3.6 Front Desk & Operations',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: '',
    dependsOn: ['REQ-PLAT-01', 'REQ-AUTHZ-02', 'REQ-MEM-04', 'REQ-NOTIF-01', 'REQ-CMPL-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Front Desk, Visitor Management & Operations Overview (L1)',
    story:
      'Coordinate daily on-site SUCT reception, visitor check-in/check-out, room/bed/dormitory allocation, session attendance capture, actual meal headcounts for Kitchen, shift handovers, and operational registers—using the central `MEMBERS` directory so no duplicate person records are created.',
    rules:
      '- **Already Implemented Baseline (Legacy Parity + Target Architecture):** Core visitor check-in/check-out, room lookup, and occupancy tracking are already implemented in legacy PHP (`website/visitor-management.php`, `visitor-management-action.php`, `sus_test_schema.sql` `visitor_details` & `sus_accommodation_details`) and Zoho (`Visitors_Entry`, `Room_Bookings`, `Dormitory_Booking`). This spec captures full end-to-end target requirements for migration onto FastAPI + React.\n- **Search Member First:** Reception MUST search `MEMBERS` (`REQ-MEM-04`) by Member ID, phone, QR, or name before creating any new visitor profile.\n- **Single Ownership Boundaries:** Front Desk (`3.6`) owns visitor movement, daily registers, and capture-point check-in; Facilities (`3.5`) owns room/bed master inventory & maintenance; Events/Programmes (`3.4`/`3.3`) own final attendance; Finance (`3.7`) owns stay charges/donations; Kitchen/Inventory (`3.8`) owns grocery stock & POs.\n- **Actual Attendance Drives Meals:** Daily meal counts derive from actual checked-in residents, visitors, and attendees—not advance registrations alone.\n- **Tablet-Friendly & Auditable:** Reception and kitchen actions stay simple (1–2 clicks on tablet/desktop), with every check-in, transfer, override, and checkout written to `audit_logs`.',
    assumptions:
      '- Replaces legacy `visitor-management.php` while fixing SQLi, `OR` search precedence, literal `\'UUID()\'` defaults, and `after_update_visitor_details` occupancy-overcounting trigger bugs.\n- Operated by `MAGARAGAM_MANAGER` and reception staff; `HEAD_TRUSTEE` / `TRUSTEE` have read/oversight access.',
    acceptanceCriteria: [
      {
        given: 'An existing Member, Donor, or Gurukulam student arrives at SUCT reception',
        when: 'Reception checks them in via Front Desk',
        then: 'Their existing `SUCT-MEM-YYYY-NNNN` profile is reused (no duplicate), visit status becomes `CheckedIn`, room/bed occupancy updates atomically if allocated, and meal counts reflect the arrival',
      },
      {
        given: 'An unauthenticated user or unauthorized `MEMBER` calls Front Desk admin endpoints',
        when: 'FastAPI checks authentication and RBAC',
        then: 'Unauthenticated calls return HTTP 401 and unauthorized roles return HTTP 403',
      },
    ],
    techNotes:
      'Existing legacy implementation: `website/visitor-management.php`, `visitor-management-action.php`, `maintain-visitor.php`, `view-visitor-action.php`, `sus_test_schema.sql`, Zoho `Visitors_Entry`/`Room_Bookings`/`Dormitory_Booking`. Target FastAPI module: `suct-auth/backend/app/front_desk/`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FD-02',
    title: 'Visitor Registration, Check-In / Check-Out & Member Linking',
    area: '3.6 Front Desk & Operations',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FD-01',
    dependsOn: ['REQ-MEM-04', 'REQ-PLAT-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Visitor Check-In, Stay & Checkout Lifecycle (State Diagram)',
    story:
      'Track every campus visitor through a clean, audited state machine from pre-registration or walk-in arrival through approval (if restricted), active check-in, overstay detection, and check-out—always linked to a canonical `member_id`.',
    rules:
      '- **Visitor Types:** `Member`, `Guest`, `GurukulamStudent`, `Volunteer`, `Staff`, `Vendor` (expanded cleanly from legacy `Member | Guest | Worker`).\n- **Lifecycle State Machine:** `PreRegistered` / `WalkIn` -> (`AwaitingApproval` if restricted/VIP) -> `CheckedIn` -> `Overstayed` (auto-flagged when `now > expected_checkout_at`) -> `CheckedOut` | `ForceCheckedOut` | `Cancelled`.\n- **Visit Record (`VISITS`):** Stores `visit_no` (`VIS-YYYYMMDD-NNNN`), `member_id`, `visitor_type`, `purpose_category` (`Event | Meeting | Gurukulam | General | Maintenance`), optional `source_event_id`, `host_name`, `accompanying_count`, encrypted ID proof (`id_card_type`, `id_number_enc`, `id_number_masked`), `check_in_at`, `expected_checkout_at`, `actual_checkout_at`, `key_or_pass_returned`, and `checkout_remarks`.\n- **Auto-Link Association:** First-time walk-ins automatically receive `MEMBER_ASSOCIATIONS` (`management_area = 3.6`, `association_type = VISITOR`) on their newly created offline `MEMBERS` record (`keycloak_sub = NULL`).',
    assumptions:
      '- Purpose dropdown pulls active events/meetings from `3.4`/`3.3` dynamically alongside `Meeting` and `Other`, matching legacy `sus_event_details` lookup.',
    acceptanceCriteria: [
      {
        given: 'A walk-in guest arrives with 2 accompanying family members for a scheduled event',
        when: 'Reception completes check-in and records their ID type/number',
        then: 'A `VIS-YYYYMMDD-NNNN` record is created with `status = CheckedIn`, ID number encrypted via `SecretBox`, accompanying guests logged, and `VISITOR_CHECKED_IN` written to `audit_logs`',
      },
      {
        given: 'A restricted visit requires host approval (`AwaitingApproval`)',
        when: 'The host or `MAGARAGAM_MANAGER` declines or the visitor leaves',
        then: 'Status transitions to `Cancelled` without allocating any bed or counting toward occupancy',
      },
    ],
    techNotes:
      'Tables: `visits`, `visit_accompanying_guests`. Legacy parity: `visitor_details` + Zoho `Visitors_Entry` (adds `PreRegistered`, `Overstayed`, `ForceCheckedOut`, `Cancelled`, encrypted ID proof).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FD-03',
    title: 'Fast Member Lookup, Walk-In Intake, Accompanying Guests & Gate Pass',
    area: '3.6 Front Desk & Operations',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FD-02',
    dependsOn: ['REQ-MEM-05', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Visitor Search, Member Link, Check-In & Gate Pass Flow (Sequence)',
    story:
      'Give receptionists a sub-second lookup bar to pull existing Member profiles (replacing legacy `P`/`NP` Pattarai ID lookups), capture accompanying group details, and issue a digital or printable Gate Pass.',
    rules:
      '- **Omni-Lookup Bar (`REQ-MEM-14`):** Search `MEMBERS` by `SUCT-MEM-*` code, legacy Pattarai/Member number (`P`/`NP` alias mapping during transition), 10-digit mobile, QR code scan, RFID/NFC card tap, or name; auto-prefill name, gender, mobile, email, and masked address on match.\n- **Rapid Offline Creation:** When no match exists, inline form creates an offline `MEMBERS` row inside the same check-in flow while still running `aadhaar_hmac` / phone dedup checks (`REQ-MEM-06`).\n- **Accompanying Guest Ledger:** Capture `accompanying_count` and per-guest name/gender/relation in `VISIT_ACCOMPANYING_GUESTS` so room capacities and meal counts reflect the real group size.\n- **Digital & Print Gate Pass:** Generate a compact pass containing `visit_no`, masked name, purpose, host name, allocated room/bed (if any), and expected checkout; send optionally via WhatsApp/SMS or thermal print.',
    assumptions:
      '- Email is optional for walk-in visitors (fixing legacy `visitor-management.php` bug where `vstr_email_id` was marked HTML `required` despite nullable DB column).',
    acceptanceCriteria: [
      {
        given: 'A returning visitor provides their mobile number or legacy `P123` ID at reception',
        when: 'Reception queries the lookup bar',
        then: 'Their canonical `SUCT-MEM-*` profile prefills immediately with zero duplicate creation',
      },
      {
        given: 'A walk-in visitor has no email address and brings 3 accompanying guests',
        when: 'Reception submits check-in',
        then: 'Check-in succeeds with `email = NULL`, all 3 guests are stored in `VISIT_ACCOMPANYING_GUESTS`, and a digital/printable Gate Pass is issued showing total headcount = 4',
      },
    ],
    techNotes:
      'Replaces legacy `visitor-management-action.php` (`action=fetch&type=getmbr` / `addvstr`). Endpoints: `GET /api/v1/front-desk/lookup` (thin alias delegating to `POST /api/v1/members/resolve-scan` in `REQ-MEM-14` and `GET /api/v1/members/lookup`—no duplicate lookup logic), `POST /api/v1/front-desk/visits/check-in`, `GET /api/v1/front-desk/visits/{id}/pass`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FD-04',
    title: 'Check-Out, Overstay Alerts, Force Check-Out & Shift Handover',
    area: '3.6 Front Desk & Operations',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'Implemented',
    parentId: 'REQ-FD-02',
    dependsOn: ['REQ-AUTHZ-02', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Visitor Check-In, Stay & Checkout Lifecycle (State Diagram)',
    story:
      'Ensure accurate visitor exits, proactive overstay alerting, controlled manager force-checkout overrides, and documented receptionist shift handovers.',
    rules:
      '- **Standard Check-Out:** Stamps server-side `actual_checkout_at` (`Asia/Kolkata` displayed, UTC stored), saves `checkout_remarks`, records `key_or_pass_returned` confirmation, triggers bed `Cleaning` state if room-linked (`REQ-FD-06`), and updates live occupancy.\n- **Overstay Detection Worker:** Scheduled job marks `CheckedIn` visits past `expected_checkout_at` as `Overstayed` and notifies Front Desk / `MAGARAGAM_MANAGER` (respecting cooldown to avoid spam).\n- **Force Check-Out Override:** Only `MAGARAGAM_MANAGER` (or Trustee) may close a forgotten/unresponsive stay as `ForceCheckedOut` with mandatory reason recorded in `audit_logs`.\n- **Shift Handover Log (`SHIFT_HANDOVERS`):** Morning/Evening/Night handovers capture outgoing/incoming receptionist IDs, active headcount snapshot, unreturned keys, pending check-ins, incidents, and incoming acknowledgement timestamp.',
    assumptions:
      '- Overstay reminders notify internal staff only—visitors are never sent harsh automated exit alerts without staff review.',
    acceptanceCriteria: [
      {
        given: 'A resident visitor’s `expected_checkout_at` passes without checkout',
        when: 'The scheduled overstay check runs',
        then: 'Their visit status becomes `Overstayed`, appears highlighted on the Front Desk board, and alerts `MAGARAGAM_MANAGER`',
      },
      {
        given: 'A morning receptionist finishes shift with 2 overdue keys and 3 pending arrivals',
        when: 'They submit the shift handover and the evening receptionist acknowledges it',
        then: 'The handover snapshot, pending items, and acknowledgement timestamp persist immutably in `SHIFT_HANDOVERS`',
      },
    ],
    techNotes:
      'Table: `shift_handovers`. Endpoints: `POST /api/v1/front-desk/visits/{id}/check-out`, `POST /api/v1/front-desk/visits/{id}/force-check-out`, `POST /api/v1/front-desk/handovers`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FD-05',
    title: 'Room, Bed & Dormitory Allocation Integration',
    area: '3.6 Front Desk & Operations',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FD-01',
    dependsOn: ['REQ-FD-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Room, Bed & Dormitory Allocation & Turnaround Flow (Sequence)',
    story:
      'Unify visitor room allotment, individual bed assignment, and Men/Women/Others dormitory bookings (Zoho `Rooms`, `Beds`, `Room_Bookings`, `Dormitory_Booking` + legacy `sus_accommodation_details`) directly inside Front Desk operations with accurate real-time occupancy.',
    rules:
      '- **Room & Bed Inventory Bridge (`3.5`):** Supports `Room`, `MenDorm`, `WomenDorm`, `OthersDorm`, and `Hall` categories with per-bed tracking (`FACILITY_BEDS`) and `charge_per_bed`.\n- **Exact Atomic Occupancy (Fixes Legacy Trigger Bug):** Compute and maintain occupied counts transactionally strictly from `status = CheckedIn` / `Occupied`—fixing the legacy `after_update_visitor_details` trigger bug that forgot `AND vstr_status = \'Checked-In\'` and overcounted checked-out guests!\n- **Maintenance & Block Guard:** Rooms/beds in `Maintenance`, `Cleaning`, `Blocked`, or `Inactive` status are automatically excluded from availability lists and rejected on booking APIs.\n- **Gender-Segregated Dormitories:** `MenDorm`, `WomenDorm`, and `OthersDorm` enforce gender compatibility warnings/rules during allotment.\n- **Finance Handoff:** Optional stay fee or accommodation donation is never collected separately in Front Desk—it creates a linked reference to `3.7 Financial Management` (`REQ-FIN-01`) for receipting.',
    assumptions:
      '- `3.5 Facility & Resource` owns master creation/decommissioning of buildings, rooms, and maintenance work orders; `3.6 Front Desk` executes daily allocation, transfers, and housekeeping turnaround.',
    acceptanceCriteria: [
      {
        given: 'Room 102 has 2 beds (`Active`) and Bed 1 is occupied while Bed 2 is marked `Maintenance`',
        when: 'Reception searches available beds for a walk-in stay',
        then: 'Neither bed appears as available, and a direct booking request for Bed 2 fails with HTTP 409',
      },
      {
        given: 'A guest transfers from Room 101 Bed 1 to Room 102 Bed 1 mid-stay',
        when: 'Reception submits the transfer',
        then: 'Inside one DB transaction, Room 101 occupancy decrements (moving Bed 1 to `Cleaning`), Room 102 occupancy increments, and both changes match the exact active booking count',
      },
    ],
    techNotes:
      'Tables: `facility_rooms`, `facility_beds`, `room_bookings`. Replaces legacy `sus_accommodation_details` trigger logic with service-layer transactions + invariant reconciliation test.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FD-06',
    title: 'Bed/Room Booking State Machine, Concurrency Locks & Housekeeping Turnaround',
    area: '3.6 Front Desk & Operations',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FD-05',
    dependsOn: ['REQ-AUTHZ-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Room & Bed Availability / Booking State Flow (State Diagram)',
    story:
      'Eliminate double-bookings across concurrent receptionists and Gurukulam cohort reservations using DB row-level locks, explicit bed turnaround states (`Cleaning`), and clean cancellation/transfer rules.',
    rules:
      '- **Booking States:** On-site/cohort states `Booked`, `CheckedIn`, `CheckedOut`, `Cancelled`, `NotAllotted` unified with `3.5` online booking states `AwaitingApproval`, `AwaitingPayment`, `Confirmed`, `Expired`, `NoShow`, `Rejected` (sources `OnlineSelfService`, `Visitor`, `GurukulamCohort`, `Event`, `Member`).\n- **Bed Operational States:** `Active` (Available) -> `Booked` -> `Occupied` -> `Cleaning` -> `Active`; plus `Maintenance`, `Blocked`, `Inactive`.\n- **Concurrency Lock (`SELECT ... FOR UPDATE`):** Allocating a bed acquires a transactional row lock and verifies zero overlapping date ranges (`[check_in_date, check_out_date)`) against active `AwaitingApproval`/`AwaitingPayment`/`Confirmed`/`Booked`/`CheckedIn` rows.\n- **Mandatory Housekeeping Turnaround:** Checking out or transferring away transitions the bed to `Cleaning` (NOT directly `Active`); housekeeping or manager marks it cleaned & inspected before the next guest can check in (override allowed only by `MAGARAGAM_MANAGER` with logged reason).\n- **Cohort Block Reservation:** Gurukulam (`REQ-GURUKULAM-09`) can reserve multiple dormitory/room beds atomically for a cohort window.',
    assumptions:
      '- Date-range bookings treat `check_out_date` as exclusive so a morning checkout and afternoon check-in on the same date remain valid once housekeeping clears `Cleaning`.',
    acceptanceCriteria: [
      {
        given: 'Two receptionists simultaneously submit bookings for Bed `R201-B1` for overlapping dates `2026-12-28` to `2026-12-30`',
        when: 'Both transactions execute concurrently',
        then: 'Row-level locking commits exactly one booking and rejects the second with HTTP 409 `bed_unavailable`',
      },
      {
        given: 'A guest checks out of `R201-B1`',
        when: 'Another guest tries to check into `R201-B1` immediately',
        then: 'The bed sits in `Cleaning` and cannot be allotted until housekeeping marks it `Active` (or manager logs an override)',
      },
    ],
    techNotes:
      'Endpoints: `GET /api/v1/facilities/availability`, `POST /api/v1/front-desk/bookings`, `POST /api/v1/front-desk/bookings/{id}/transfer`, `POST /api/v1/facilities/beds/{id}/status`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FD-07',
    title: 'On-Site Attendance Capture & Event / Session Check-In',
    area: '3.6 Front Desk & Operations',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-FD-01',
    dependsOn: ['REQ-MEM-04', 'REQ-AUTHZ-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'On-Site Attendance, Meal Count & Kitchen Handover Flow (Sequence)',
    story:
      'Use Front Desk as the single on-site capture point for standalone and programme-linked events (e.g., Annual Day, Thulir IT Council/AI/Spoken English/Anniversary, Gurukulam Refreshment Camp, Spiritual Sivaratri/Guru Purnima)—recording present/late/excused status cleanly against each `member_id` while letting `3.4`/`3.3` own final attendance records.',
    rules:
      '- **Capture Ownership Split:** Front Desk (`3.6`) captures physical check-ins on-site (`capture_mode = MANUAL | QR | RFID`); `3.4 Activity & Event` and `3.3 Programmes` remain authoritative owners of final session attendance, online `ZOOM`/`YOUTUBE` logs, and certificate eligibility.\n- **Fast Check-In UX:** Support roster checklist (1-tap Present toggle), shared `MemberQuickScanBar` (`REQ-MEM-14`: Member ID / QR / RFID / phone), and walk-in registration linked to `MEMBERS`.\n- **Idempotent Marking:** Unique guard `(member_id, source_type, source_id)` prevents double-counting when a member scans twice.\n- **Feeds Live Meals:** Checked-in on-site session attendees automatically feed today’s meal headcount calculation (`REQ-FD-08`).',
    assumptions:
      '- Live `MANUAL`, `QR`, and `RFID` lookup uses `REQ-MEM-14`; offline campus Wi-Fi kiosk queueing is tracked in `REQ-FD-11`.',
    acceptanceCriteria: [
      {
        given: 'A scheduled workshop has 60 registered Members',
        when: 'Reception marks 48 attendees present via Member QR/roster and registers 4 walk-ins',
        then: '52 unique `ATTENDANCE_LOGS` rows link cleanly to `member_id`s, duplicates are prevented, and today’s lunch headcount reflects 52 attendees',
      },
      {
        given: 'The same member scans their QR code twice for the same session',
        when: 'The second scan reaches the API',
        then: 'No duplicate attendance or meal count increment occurs and the UI displays `Already Checked In`',
      },
    ],
    techNotes:
      'Table: `attendance_logs`. Endpoints: `POST /api/v1/front-desk/attendance/check-in`, `GET /api/v1/front-desk/attendance/{source_type}/{source_id}`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FD-08',
    title: 'Daily Meal Headcount & Kitchen / Grocery Demand Handover',
    area: '3.6 Front Desk & Operations',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-FD-01',
    dependsOn: ['REQ-FD-02', 'REQ-FD-07'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'On-Site Attendance, Meal Count & Kitchen Handover Flow (Sequence)',
    story:
      'Replace guesswork food prep with a 1–2 click daily meal headcount dashboard driven by actual checked-in residents, visitors, accompanying guests, and session attendees—handed straight to Kitchen and `3.8 Inventory & Procurement`.',
    rules:
      '- **Actual-Count Formula:** `final_headcount = resident_count + visitor_count + attendee_count + adjustment_count` (per `meal_date` and `meal_slot`: `Breakfast | Lunch | Dinner | Snack`).\n- **1–2 Click Tablet Simplicity:** Reception confirms/adjusts slot count in 1–2 taps; Kitchen gets a large, high-contrast read-only daily card showing live count, locked cutoff snapshot, and dietary/fasting notes.\n- **Cutoff Snapshot & Audit:** Lock each meal slot at configurable cutoff time (`APP_SETTINGS`, `REQ-PLAT-07`); post-cutoff changes require a logged adjustment note so kitchen variance is explainable.\n- **Inventory & PO Feed:** Actual meal counts flow as read-only demand inputs to `3.8 Inventory & Procurement` to estimate grocery consumption and surface low-stock purchase requests.',
    assumptions:
      '- Kitchen staff require minimal typing—no complex ERP screens inside the meal count workflow.',
    acceptanceCriteria: [
      {
        given: '18 Gurukulam residents, 6 checked-in visitors (with 2 guests), and 30 workshop attendees are on campus',
        when: 'Reception opens the Lunch meal card',
        then: 'The system auto-computes 56 meals, allows an optional buffer adjustment + dietary note, and publishes the locked snapshot to the Kitchen tablet view',
      },
      {
        given: 'A cutoff snapshot for Dinner is already locked and 5 unexpected guests arrive',
        when: 'Reception adds a post-cutoff adjustment of +5 with reason',
        then: 'The revised count (with delta `+5` highlighted) notifies Kitchen immediately and writes the adjustment to `audit_logs`',
      },
    ],
    techNotes:
      'Table: `daily_meal_counts`. Endpoints: `GET /api/v1/front-desk/meals/today`, `POST /api/v1/front-desk/meals/{date}/{slot}/confirm`, `PATCH /api/v1/front-desk/meals/{date}/{slot}/adjust`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FD-09',
    title: 'Front Desk Dashboard, Daily Registers, Search & Async Exports',
    area: '3.6 Front Desk & Operations',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-FD-01',
    dependsOn: ['REQ-FD-02', 'REQ-FD-05', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Front Desk, Visitors, Rooms, Beds, Meals & Shift Logs Schema (ER Diagram)',
    story:
      'Provide a live operational console (`/front-desk`) with KPI cards, parameterized visitor/booking search (fixing legacy SQLi & `OR` precedence bugs), room occupancy board, daily registers, and async masked exports delivered via `NotificationBell`.',
    rules:
      '- **Live Console KPIs:** Currently Checked-In Visitors, Expected Arrivals Today, Expected Departures Today, Overstayed Alerts, Bed Occupancy (`Available / Booked / Occupied / Cleaning / Maintenance`), and Today’s Meal Headcounts.\n- **Parameterized `AND` Search (Fixes Legacy `visitor-management.php`):** Filter by `visit_no`, name, mobile, `visitor_type`, gender, `status`, `room`/`bed`, `purpose_category`, and IST check-in date range (`Today`, `Last 7 days`, `This month`, `This FY`, `Last FY` using `m >= 4`). Never interpolate query params or chain filters with `OR`.\n- **Daily Registers:** Dedicated printable/digital views for Daily Visitor Register, Active Occupancy Board, and Shift Handover Log.\n- **Async Exports (`report_export_jobs`):** Export `XLSX`, `PDF`, or `CSV` (`domain = "front_desk_visits"`) with sensitive fields (phone, email, ID proof) masked by default, formula neutralization, download via `NotificationBell`, and `front_desk.export.*` audit entries.',
    assumptions:
      '- Mirrors the visual workspace pattern established in `/thulir` and `/finance` across desktop, iPad, and mobile viewports.',
    acceptanceCriteria: [
      {
        given: 'Staff filters visitors by `status = CheckedIn` AND `visitor_type = Guest` AND `room = 101`',
        when: 'The parameterized search query executes',
        then: 'Only rows matching ALL three conditions return (fixing the legacy `OR` bug), with zero SQL injection risk and IST-accurate date filtering',
      },
      {
        given: 'A manager requests an XLSX export of last month’s visitor register',
        when: 'The async worker finishes',
        then: 'The masked, formula-safe file downloads privately via `NotificationBell` and logs `front_desk.export.completed` in `audit_logs`',
      },
    ],
    techNotes:
      'Legacy parity: `website/visitor-management.php` (replaces inline DataTables & broken SQL). Target React feature: `frontend/src/features/front-desk/`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FD-10',
    title: 'Legacy Visitor / Accommodation Data Migration, Bug Fixes & Audit Trail',
    area: '3.6 Front Desk & Operations',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-FD-09',
    dependsOn: ['REQ-MEM-06', 'REQ-PLAT-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Front Desk, Visitors, Rooms, Beds, Meals & Shift Logs Schema (ER Diagram)',
    story:
      'Safely migrate existing historical visitor and accommodation records from legacy PHP (`sus_test_schema.sql`) and Zoho Creator (`Visitors_Entry`, `Room_Bookings`, `Dormitory_Booking`) into the new `3.6` schema while eliminating known legacy defects.',
    rules:
      '- **Confirmed Legacy Defects to Fix:**\n  1. Legacy `visitor_details.unique_id` defaulted to literal string `\'UUID()\'`—generate true UUIDv4 on import.\n  2. Legacy `after_update_visitor_details` trigger omitted `AND vstr_status = \'Checked-In\'`—replace triggers with atomic service-layer occupancy calculation and run post-migration count reconciliation.\n  3. Legacy `view-visitor-action.php` contained copy-pasted Thulir SQL code (`tlr_scholarship_application`)—remove dead code completely on migration.\n  4. Legacy `visitor-management.php` allowed SQLi and `OR`-precedence leakage—replaced by parameterized SQLAlchemy queries.\n- **Member Linking on Migration:** Match historical visitors to canonical `MEMBERS` via normalized phone/email/name; create offline `MEMBERS` (`is_legacy_import = true`, `keycloak_sub = NULL`) for unmatched historical visitors; flag ambiguous pairs for manual review.\n- **Dry-Run & Audit Verification:** Execute migration with dry-run report, row-count parity, active-occupancy parity, and immutable `VISITOR_LEGACY_MIGRATED` audit entry.',
    assumptions:
      '- Historical ID proofs (Zoho `Guest_ID_Proof`) are re-encrypted into private S3 rather than stored in public folders or plaintext.',
    acceptanceCriteria: [
      {
        given: 'Legacy `visitor_details` rows contain literal `\'UUID()\'` strings and mismatched `accom_used_capacity` counts',
        when: 'The migration script imports them into `visits` and `facility_beds`',
        then: 'Every imported visit gets a unique UUIDv4, links to a canonical `member_id`, and occupancy counts match the exact count of `CheckedIn` stays',
      },
      {
        given: 'A post-migration reconciliation check runs',
        when: 'Row totals and room capacities are compared against source snapshots',
        then: '100% of historical visits are accounted for and zero duplicate `MEMBERS` rows are created for exact phone matches',
      },
    ],
    techNotes:
      'Migration CLI script validates legacy `sus_test_schema.sql` (`visitor_details`, `sus_accommodation_details`) and Zoho export CSVs.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FD-11',
    title: 'Offline Kiosk Check-In Queue & Wi-Fi Outage Sync Resilience (Phase 2+)',
    area: '3.6 Front Desk & Operations',
    reqType: 'Non-Functional',
    level: 'L3',
    priority: 'P2 Nice',
    status: 'Draft',
    parentId: 'REQ-FD-07',
    dependsOn: ['REQ-MEM-14'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'On-Site Attendance, Meal Count & Kitchen Handover Flow (Sequence)',
    story:
      'Extend Front Desk check-in and event attendance (`REQ-MEM-14` Member ID / QR / RFID scanning) to survive brief campus Wi-Fi outages via encrypted local browser queueing with automatic idempotent replay on reconnect.',
    rules:
      '- **Shared Live Scan Engine (`REQ-MEM-14`):** Online Member ID, QR, and RFID/NFC lookups run from Phase 1 via `POST /api/v1/members/resolve-scan` (`capture_mode = QR | RFID`).\n- **Phase 2+ Offline Queue Scope:** Only disconnected local queueing + conflict reconciliation is deferred to Phase 2+.\n- **Offline Queue & Conflict Sync:** Reception tablet buffers encrypted check-in events locally during brief network drops (max 24h), assigns client idempotency keys, and replays cleanly on reconnect with conflict flags surfaced to `MAGARAGAM_MANAGER`.',
    assumptions:
      '- Synced offline events validate card status against the latest `MEMBER_SMART_CARDS` state on replay.',
    acceptanceCriteria: [
      {
        given: 'A member taps an active RFID card while online',
        when: 'The kiosk calls `REQ-MEM-14`',
        then: 'Check-in / attendance logs in `< 500 ms` under `capture_mode = RFID`, while deactivated cards display an immediate denial alert',
      },
      {
        given: 'Campus internet drops for 20 minutes during event arrival',
        when: 'Reception continues scanning 40 attendees and connectivity returns',
        then: 'All 40 events sync idempotently with original timestamps and zero duplicates',
      },
    ],
    techNotes:
      'PWA IndexedDB encrypted queue + idempotency key header (`Idempotency-Key`).',
    owner: 'Surya',
    tags: ['Phase 2+', 'NFR'],
  },

  // =========================================================================
  // 3.3 PROGRAMME & OFFERING MANAGEMENT — GURUKULAM (LIKE THULIR)
  // =========================================================================
  {
    id: 'REQ-GURUKULAM-01',
    title: 'Gurukulam Programme Management End-to-End Lifecycle',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: '',
    dependsOn: ['REQ-AUTH-06', 'REQ-AUTHZ-02', 'REQ-MEM-04', 'REQ-NOTIF-01', 'REQ-FD-05', 'REQ-CERT-01', 'REQ-FIN-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Programme End-to-End Overview (L1)',
    story:
      'Manage the complete Gurukulam youth camp & course programme—structured like Thulir under `3.3 Programme & Offering Mgmt`—from Course/Batch/Cohort/Week setup and public self/parent application through screening, waitlist, one-time offer acceptance (`accept_or_reject`), optional contribution verification (`3.7`), `GKLM-YYYY-NNNN` enrolment, camp room/meal sync (`3.6`), weekly attendance & feedback, bulk certificate issuance (`3.9`), and Alumni progression.',
    rules:
      '- **Already Implemented Baseline (Legacy Parity + Thulir-Grade Architecture):** Gurukulam application intake, search, bulk upload, batch/cohort/week management, offer acceptance, attendance, and room booking already exist across legacy PHP (`website/search-gurukulam.php`, `bulk-upload-gurukulam.php`, `sus_test_schema.sql` `gurukulam_application`) and Zoho Creator (`Course_Masters`, `Batches`, `Cohort`, `Manage_Weeks`, `Course_Registration`, `accept_or_reject`, `Course_Student_Attendance`, `Room_Bookings`, `Dormitory_Booking`). This spec standardizes the full end-to-end module matching Thulir’s architecture in `3.3`.\n- **Public Apply Without Login:** Applicants (or Parents/Donors applying for children) apply and track at `/gurukulam/apply` and `/gurukulam/status` with OTP gate only (no Keycloak login required until enrolled).\n- **Separate Parent & Child Member IDs:** When a donor/parent applies for their child, both receive separate `MEMBERS` IDs linked by `MEMBER_RELATIONSHIPS` (`PARENT_OF` / `CHILD_OF`, `REQ-MEM-09`).\n- **Zero Duplicate Domain Ownership:** Contributions verify solely via `3.7 Finance`; camp rooms/beds/meals integrate via `3.6 Front Desk`; completion/workshop certificates issue via `3.9 Certificates`; `3.3` owns Gurukulam eligibility, batches, enrolment, attendance, feedback, and outcomes.\n- **Unified `GKLM-YYYY-NNNN` ID:** Issued upon `Enrolled`, linking permanently to `member_id` and unlocking `GURUKULAM_PARTICIPANT` portal access.',
    assumptions:
      '- Shares platform infrastructure, notification templates (`EN | TA`), async export jobs, and BPMN/state-machine engine patterns with Thulir (`REQ-THULIR-01`).',
    acceptanceCriteria: [
      {
        given: 'An open Gurukulam batch and cohort are published on `suct.in/gurukulam`',
        when: 'A parent applies for their child, confirms the one-time offer link, and any required contribution is verified in `3.7`',
        then: 'Child and Parent keep separate `SUCT-MEM-*` IDs linked via `PARENT_OF`/`CHILD_OF`, `GKLM-YYYY-NNNN` is issued, a cohort bed is reserved in `3.6`, and completion triggers bulk `3.9` certificates',
      },
      {
        given: 'An unauthorized user attempts to open `/gurukulam` staff endpoints',
        when: 'FastAPI evaluates authentication and programme scope',
        then: 'Unauthenticated calls return HTTP 401 and cross-programme or unauthorized roles return HTTP 403 while public `/gurukulam/apply` remains accessible',
      },
    ],
    techNotes:
      'Existing legacy assets: `website/search-gurukulam.php`, `bulk-upload-gurukulam-action.php`, `sus_test_schema.sql` (`gurukulam_application`), Zoho `Course_Registration` / `Batches` / `Cohort` / `Manage_Weeks` / `accept_or_reject` / `Course_Student_Attendance`. Target module mirrors Thulir: `suct-auth/backend/app/programmes/gurukulam/` + `frontend/src/features/gurukulam/`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-02',
    title: 'Gurukulam Role Matrix, Parent/Guardian Scope & Approval Boundaries',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-GURUKULAM-01',
    dependsOn: ['REQ-AUTHZ-02', 'REQ-AUTHZ-09', 'REQ-MEM-09'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Roles, Parent Links & Cross-Area Ownership (Flowchart)',
    story:
      'Define explicit Can and Cannot permissions for every Gurukulam role and cross-area collaborator so programme staff, parents/guardians, participants, finance, front desk, and Trustees operate safely within least privilege.',
    rules:
      '- **`GURUKULAM_LEAD`:** Manages Courses/Batches/Cohorts/Weeks, screens apps, manages Waitlist, decides Accept/Not Accepted, triggers bulk certificates (`3.9`), views cohort analytics, exports data; CANNOT access Thulir financial hardship files or approve finance payouts.\n- **`GURUKULAM_COORDINATOR`:** Screens assigned applications, records weekly attendance & mentor notes, sends guardian absence alerts, coordinates room roster with `3.6`; CANNOT delete records, waive fees, or alter batches.\n- **`GURUKULAM_PARTICIPANT`:** Views own cohort schedule, attendance %, stay details, certificates, and updates own alumni profile on `portal.suct.in`; CANNOT view other participants.\n- **`PARENT / GUARDIAN` (`MEMBER` via `PARENT_OF`):** Applies for child, confirms offer link, views ONLY linked child’s status/attendance/notices/certificates—never unrelated students.\n- **Cross-Cutting:** `MAGARAGAM_MANAGER` allocates beds/meals (`3.6`); `FINANCE_ADMIN` verifies contributions (`3.7`); `HEAD_TRUSTEE` / `TRUSTEE` approves fee waivers/exceptions & batch launches; `AUDITOR` is strictly read-only.',
    assumptions:
      '- One `member_id` may be both a `DONOR` and a `PARENT_OF` a Gurukulam participant without role conflict.',
    acceptanceCriteria: [
      {
        given: 'A `GURUKULAM_COORDINATOR` calls a Thulir application endpoint or tries to waive a Gurukulam contribution',
        when: 'FastAPI evaluates RBAC permission scope',
        then: 'Both actions are rejected with HTTP 403 and logged in `audit_logs`',
      },
      {
        given: 'A logged-in parent has a `PARENT_OF` relationship to Child B',
        when: 'They open `portal.suct.in` Gurukulam tab',
        then: 'They see Child B’s cohort schedule, attendance, and certificate link, while requests for Child C return HTTP 403',
      },
    ],
    techNotes:
      'Permission keys follow Thulir pattern: `gurukulam.view`, `gurukulam.manage`, `gurukulam.approve`, `gurukulam.import`, `gurukulam.export_unmasked`, `gurukulam.participant.self`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-03',
    title: 'Course Master, Batches, Cohorts & Weekly Schedule Management',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-GURUKULAM-01',
    dependsOn: ['REQ-GURUKULAM-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Programme, Batch, Cohort, Attendance & Stay Schema (ER Diagram)',
    story:
      'Model the real 4-level Gurukulam hierarchy (`Course Master -> Batch -> Cohort -> Weeks & Sessions`) matching Zoho `Course_Masters`, `Batches`, `Cohort`, `Manage_Weeks`, and `Event_Schedule` so camps and multi-week workshops run reproducibly.',
    rules:
      '- **`GURUKULAM_COURSES`:** `course_code` (UK), `course_name`, description, age bounds (`min_age`/`max_age`), `default_contribution_inr` (`0` = free), `min_attendance_pct_for_cert`, `is_active`.\n- **`GURUKULAM_BATCHES`:** `batch_no` (UK), `course_id`, `intake_cycle`, `start_date`, `end_date`, `is_published_on_web`, `status` (`Draft | Open | Running | Completed | Archived`).\n- **`GURUKULAM_COHORTS`:** `cohort_name`, `batch_id`, `max_capacity`, `enrolled_count`, `start_date`, `end_date`, `lead_member_id`, assigned coordinators, optional gender/dorm rules.\n- **`GURUKULAM_WEEKS` & `GURUKULAM_SESSIONS`:** Week date bounds (`week_name`, `week_start_date`, `week_end_date`) strictly inside cohort dates; individual workshops/classes supporting `InPerson | Zoom | YouTubeLive | Hybrid`.\n- **Date Guards:** Reject overlapping invalid week ranges (`end < start`) and prohibit deleting a course/batch/cohort that has active applications or enrolments (archive only).',
    assumptions:
      '- Online Zoom / YouTube Live sessions reuse `3.4` platform adapters instead of storing separate credentials in Gurukulam.',
    acceptanceCriteria: [
      {
        given: '`GURUKULAM_LEAD` creates Course `GKLM-YOUTH`, Batch `B-2026-01`, Cohort `C1` (capacity 40), and 4 weekly modules',
        when: 'They add a session inside Week 1 and validate dates',
        then: 'All 4 levels save hierarchically and invalid out-of-range week dates are rejected with HTTP 422',
      },
      {
        given: 'Cohort `C1` has enrolled participants',
        when: 'Staff attempts to hard-delete its parent Course or Batch',
        then: 'Deletion is blocked with HTTP 409 instructing the user to mark it `Archived` instead',
      },
    ],
    techNotes:
      'Tables: `gurukulam_courses`, `gurukulam_batches`, `gurukulam_cohorts`, `gurukulam_weeks`, `gurukulam_sessions`. Mirrors Zoho `Course_Masters`, `Batches`, `Cohort`, `Manage_Weeks`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-04',
    title: 'Capacity Guards, Waitlist Ranking, Cohort Cloning & Website Publishing',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-GURUKULAM-03',
    dependsOn: ['REQ-PLAT-03', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Programme, Batch, Cohort, Attendance & Stay Schema (ER Diagram)',
    story:
      'Keep cohort fill counts accurate under concurrent enrolments, automate FIFO/ranked waitlist promotion when seats open, speed up new batch setup via template cloning, and publish open batches directly to `suct.in/gurukulam`.',
    rules:
      '- **Atomic Capacity Guard:** `enrolled_count <= max_capacity` enforced via row lock (`SELECT ... FOR UPDATE` on cohort); seats cannot over-book unless `HEAD_TRUSTEE` explicitly raises `max_capacity`.\n- **Waitlist Auto-Ranking:** When full, accepted/shortlisted candidates enter `Waitlisted` with `waitlist_rank`. When an offer expires (`OfferExpired`) or applicant withdraws (`Withdrawn`), the coordinator/lead sees the next ranked candidate flagged for one-click promotion.\n- **Clone Previous Batch/Cohort:** Duplicate structure (`weeks`, `sessions`, capacity, contribution rules, certificate template link) into a new `Draft` batch with shifted dates—never copying applicant PII.\n- **Unified Website Publishing:** Only `Open` batches with `is_published_on_web = true` appear on `suct.in/gurukulam` with live `Seats Available` / `Waitlist Open` indicator.',
    assumptions:
      '- No separate WordPress editing is required to announce new Gurukulam batches on `suct.in`.',
    acceptanceCriteria: [
      {
        given: 'Cohort `C1` has `max_capacity = 40` and `enrolled_count = 39`',
        when: 'Two candidates confirm enrolment simultaneously',
        then: 'Row locking enrolls exactly one candidate (`enrolled_count = 40`) and places or holds the second as `Waitlisted` with HTTP 409/waitlist prompt',
      },
      {
        given: 'Lead clicks Clone on completed Batch `B-2025-01`',
        when: 'They enter new start date `2026-06-01`',
        then: 'A `Draft` batch with matching cohorts, weeks, and sessions is created with zero copied participant records',
      },
    ],
    techNotes:
      'Endpoints: `POST /api/v1/gurukulam/batches/{id}/clone`, `POST /api/v1/gurukulam/cohorts/{id}/waitlist/promote`, `GET /api/v1/public/gurukulam/batches`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-05',
    title: 'Public Gurukulam Application Portal & Status Tracker (No Login)',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-GURUKULAM-01',
    dependsOn: ['REQ-GURUKULAM-03', 'REQ-PLAT-03', 'REQ-AUTH-05'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Application, Parent-Child Link & Enrolment Flow (Sequence)',
    story:
      'Provide a responsive, login-free public application wizard (`/gurukulam/apply`) and scoped status tracker (`/gurukulam/status`) modeled directly on Thulir—supporting both self-applicants and existing donors/parents applying for their child.',
    rules:
      '- **No Portal Login Required:** Public routes `/gurukulam/apply` and `/gurukulam/status` bypass Keycloak login using OTP-verified mobile/email gate (`SMS` / `Email` configurable; matches Thulir `otp-config.ts`).\n- **Self or Parent-for-Child Mode:** Applicant toggles `Applying for: Myself | My Child`; if a logged-in Parent/Donor opens the form, their `parent_member_id` links automatically without overwriting the child’s identity.\n- **30-Day Saved Draft:** Multi-step wizard saves progress via scoped draft token (`X-Gurukulam-Apply-Ticket`) with bilingual `EN | TA` labels.\n- **Scoped Status Tracker:** On submit, mint `GKLM-APP-YYYY-NNNN` and scoped `trackerToken` (`X-Gurukulam-Tracker-Token`) allowing applicants/parents to track status, re-upload corrected ID proofs, withdraw (`Withdrawn`), or download their submitted application PDF.\n- **Pre-Enrolment Isolation:** Unapproved applicants stay inside `GURUKULAM_APPLICATIONS` (`member_id = NULL` unless already an existing member), keeping `MEMBERS` clean of rejected applications.',
    assumptions:
      '- Reuses Thulir’s `AddressPicker`, `PincodePicker`, `DobInput`, `MobileInput`, `Stepper`, and low-network document upload UX.',
    acceptanceCriteria: [
      {
        given: 'An unauthenticated parent opens `/gurukulam/apply` on a mobile phone',
        when: 'They verify OTP, select `Applying for: My Child`, complete the form with ID proof, and submit',
        then: 'A `Submitted` application `GKLM-APP-YYYY-NNNN` and tracker link are issued without forcing `/login`, and no new `MEMBERS` row is created yet',
      },
      {
        given: 'An applicant saves a draft on step 2 and returns 5 days later',
        when: 'They reopen `/gurukulam/apply` with OTP verification',
        then: 'Their draft resumes cleanly from step 2 without losing previously entered values or uploaded files',
      },
    ],
    techNotes:
      'Public routes: `/gurukulam/apply`, `/gurukulam/status`. Reuses shared components from `frontend/src/features/thulir/`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-06',
    title: 'Form Validation, Bilingual Consent, Parent-Child Linking & Duplicate Guard',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-GURUKULAM-05',
    dependsOn: ['REQ-PLAT-07', 'REQ-PLAT-04', 'REQ-MEM-09'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Programme, Batch, Cohort, Attendance & Stay Schema (ER Diagram)',
    story:
      'Consolidate every Gurukulam field from legacy PHP (`gurukulam_application`) and Zoho (`Course_Registration`) with strict server-side validation, masked Aadhaar deduplication, minor guardian consent, and bilingual `EN | TA` DPDP consent records.',
    rules:
      '- **Consolidated Field Set:** Applicant name (English/Tamil `utf8mb4`), DOB + computed age check against course `min_age`/`max_age`, gender, blood group, father & mother names, occupation category (`Secondary School`, `High School`, `UG`, `PG`, `Working Professional`, `Other`), marital status, class studying & institution name, hobbies, Statement of Purpose (`sop_text`, <= 500 chars), communication address (`MASTER_LOCATIONS` State/District/PIN), primary/alternate `+91` mobile, optional email, referral method (`Social Media | Friend | Family | Previous GKLM Participant | SUCT Member`) & referee name.\n- **Document & Aadhaar Security:** ID proof & photo validated via magic bytes + size limits, uploaded to private encrypted S3 (`GURUKULAM_DOCUMENTS`, `checksum_sha256`); Aadhaar stored strictly masked (`XXXX-XXXX-1234`) + `aadhaar_hmac` blind index (never plaintext `gklm_aadhaar_number`!).\n- **Duplicate Guard:** Block more than one active application per `(aadhaar_hmac, batch_id)` (or `(primary_phone, first_name, dob, batch_id)` when Aadhaar not supplied for minors), while allowing different siblings sharing a parent’s phone to apply cleanly.\n- **DPDP & Minor Consent:** Capture bilingual `EN + TA` `consent_version`, timestamp, media/photo consent, and explicit guardian consent whenever applicant age < 18.',
    assumptions:
      '- Siblings in the same family legitimately share a parent’s phone number, so dedup uses child Aadhaar HMAC / child name+DOB rather than blocking by phone alone.',
    acceptanceCriteria: [
      {
        given: 'A parent applies for two children (`Child A` and `Child B`, ages 12 and 15) using the parent’s mobile number',
        when: 'Both applications are submitted for the same batch',
        then: 'Both applications are accepted cleanly without false duplicate blocking, each requiring explicit minor guardian consent',
      },
      {
        given: 'A user re-submits an identical active application with the same child `aadhaar_hmac` for the same batch',
        when: 'FastAPI validates the submission',
        then: 'The duplicate is rejected with HTTP 409 referencing the existing application number',
      },
    ],
    techNotes:
      'Fixes legacy `sus_test_schema.sql` defects: `latin1` charset -> `utf8mb4`, plain `gklm_aadhaar_number` -> masked + HMAC, `gklm_idproof` longtext blob -> private S3.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-07',
    title: 'Gurukulam Application Screening, Acceptance & Enrolment State Machine',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-GURUKULAM-01',
    dependsOn: ['REQ-GURUKULAM-05', 'REQ-GURUKULAM-04', 'REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Application & Participant Lifecycle (State Diagram)',
    story:
      'Replace Zoho’s loosely enforced status picklist with a deterministic, audited Gurukulam application state machine ending cleanly in `Enrolled`, `NotAccepted`, `Withdrawn`, or `OfferExpired`—promoting accepted candidates atomically into `MEMBERS` and `GURUKULAM_ENROLLMENTS`.',
    rules:
      '- **Deterministic Stages:** `Draft -> Submitted -> Shortlisted -> (Waitlisted) -> Accepted -> OfferSent -> OfferAccepted -> (PaymentPending if contribution > 0) -> Enrolled`.\n- **Terminal Outcomes:** `NotAccepted` (staff reject with mandatory reason), `Withdrawn` (applicant withdraws or declines offer), `OfferExpired` (offer SLA elapsed; frees seat for waitlist).\n- **Atomic Enrolment Transaction:** On `Enrolled`, atomically: (1) create/link Child `MEMBERS` row, (2) create/link Parent `MEMBERS` row + `PARENT_OF`/`CHILD_OF` if applicable, (3) issue unique `GKLM-YYYY-NNNN` ID, (4) record `MEMBER_ASSOCIATIONS` (`3.3`, `PARTICIPANT`) + grant `GURUKULAM_PARTICIPANT` role, (5) increment `cohort.enrolled_count`, and (6) log `GURUKULAM_ENROLLED` in `audit_logs`.\n- **Append-Only Remarks:** Internal coordinator/lead remarks never leak to the public tracker.',
    assumptions:
      '- Unlike Thulir’s home-visit scholarship pipeline, Gurukulam uses a streamlined screening + offer acceptance + optional contribution flow without home field visits.',
    acceptanceCriteria: [
      {
        given: 'A free Gurukulam batch candidate moves through `Submitted -> Shortlisted -> Accepted -> OfferSent`',
        when: 'The candidate confirms `Yes` via the offer link',
        then: 'Status transitions directly to `Enrolled` (skipping `PaymentPending`), assigns `GKLM-YYYY-NNNN`, links `MEMBERS`, and increments `enrolled_count` by 1',
      },
      {
        given: 'A candidate is rejected (`NotAccepted`) or their offer expires (`OfferExpired`)',
        when: 'The terminal transition commits',
        then: 'No `GKLM-*` ID, `GURUKULAM_PARTICIPANT` role, or new `MEMBERS` row is created, and the reason/expiry is logged in `audit_logs`',
      },
    ],
    techNotes:
      'Implemented cleanly as explicit transition table (or BPMN XML definition alongside `thulir-application-recruitment-fixed.bpmn`). Mirrors Zoho `Course_Registration` blueprint while adding `Withdrawn`, `OfferExpired`, and `Enrolled`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-08',
    title: 'One-Time Offer Link (`accept_or_reject`), Contribution Verification & Notifications',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-GURUKULAM-07',
    dependsOn: ['REQ-FIN-02', 'REQ-NOTIF-01', 'REQ-PLAT-07'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Application, Parent-Child Link & Enrolment Flow (Sequence)',
    story:
      'Modernize Zoho’s `accept_or_reject` form into a secure, single-use expiring offer acceptance link, delegate optional/paid course contributions strictly to `3.7 Finance`, and automate bilingual stage notifications & SLA reminders.',
    rules:
      '- **Single-Use Expiring Offer Link:** Moving to `OfferSent` mints a SHA-256-hashed one-time token (`accept_or_reject`) displaying Batch/Cohort name, dates, reporting location, and `Yes / No` decision; burns (`410 Gone`) after submission or SLA expiry (`APP_SETTINGS`, e.g., 72 hours).\n- **Finance-Owned Contribution Flow:** If course `default_contribution_inr > 0` (and not waived by `HEAD_TRUSTEE` approval), `OfferAccepted` moves to `PaymentPending` and shares a `3.7` payment link (`donate.suct.in` / ICICI Eazypay or manual bank transfer verified by Finance); `Enrolled` unlocks strictly upon Finance verification callback.\n- **Waiver Governance:** Full/partial fee waiver requires `GURUKULAM_LEAD` Maker + `HEAD_TRUSTEE`/`TRUSTEE` Checker (`approval_requests`).\n- **Multi-Channel Alerts & SLA:** Dispatch `EN | TA` WhatsApp/SMS/Email/In-App templates on `submitted`, `shortlisted`, `waitlisted`, `offer_sent`, `offer_reminder`, `payment_verified`, `enrolled`, `not_accepted`, and `offer_expired`.',
    assumptions:
      '- Reuses Thulir’s `ActionLink` token pattern (`action_links.py`) so no duplicate token infrastructure is introduced.',
    acceptanceCriteria: [
      {
        given: 'An accepted candidate opens their `OfferSent` one-time link and clicks `Yes`',
        when: 'The request submits successfully',
        then: 'The token is burned (subsequent opens return HTTP `410 Gone`) and status moves to `PaymentPending` (if paid) or `Enrolled` (if free)',
      },
      {
        given: 'A candidate does not respond before the configured offer expiry deadline',
        when: 'The expiry worker ticks',
        then: 'Status transitions to `OfferExpired`, the token invalidates, a polite notice is sent, and the seat returns to the cohort waitlist',
      },
    ],
    techNotes:
      'Reuses `ActionLink` (`suct-auth/backend/app/core/action_links.py`). Optional `finance_tx_ref` links to `finance_transactions` (`3.7`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-09',
    title: 'Camp Stay, Bed / Dormitory Allocation & Daily Meal Headcount Sync',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-GURUKULAM-01',
    dependsOn: ['REQ-GURUKULAM-07', 'REQ-FD-05', 'REQ-FD-06', 'REQ-FD-08'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Camp Stay, Weekly Attendance & Certificate Flow (Sequence)',
    story:
      'Automatically connect enrolled residential Gurukulam cohort participants to `3.6 Front Desk & Operations` room/dormitory allotment and daily Kitchen meal counts—replacing disconnected Zoho spreadsheets.',
    rules:
      '- **Cohort Block Pre-Booking:** On batch/cohort finalization or individual `Enrolled` event, reserve Rooms/Beds or gender-matched `MenDorm` / `WomenDorm` / `OthersDorm` in `3.6` (`booking_source = GurukulamCohort`, `cohort_or_event_ref = cohort_id`).\n- **Arrival Check-In Sync:** Reception checks in arriving students by `GKLM-YYYY-NNNN` or phone (`REQ-FD-03`), flipping bookings to `CheckedIn` and beds to `Occupied`.\n- **Zero Double-Entry Meals:** Checked-in cohort residents automatically feed daily Breakfast/Lunch/Dinner/Snack headcounts (`REQ-FD-08`) with any dietary notes captured at enrolment.\n- **Dropout/Defer Release:** Moving a participant to `Deferred` or `Discontinued` immediately cancels unconsumed future bed reservations and removes them from projected meal counts.',
    assumptions:
      '- Non-residential online-only Gurukulam cohorts skip bed allocation gracefully while still tracking online attendance.',
    acceptanceCriteria: [
      {
        given: '30 enrolled residential Gurukulam students arrive for Cohort `C1` (18 female, 12 male)',
        when: 'Coordinator assigns gender-segregated dorm beds via `3.6` and Front Desk checks them in',
        then: 'All 30 beds transition atomically to `Occupied` matching gender rules and daily meal headcount increases by 30 automatically',
      },
      {
        given: 'An enrolled student defers to the next batch before camp starts',
        when: 'Coordinator updates status to `Deferred`',
        then: 'Their reserved bed releases immediately back to `Active` for waitlisted replacements and drops from meal projections',
      },
    ],
    techNotes:
      'Reuses `room_bookings` (`3.5` master / `3.6` check-in) with `cohort_or_event_ref` FK/code. Eliminates duplicate Zoho `Room_Bookings` vs `Dormitory_Booking` silos.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-10',
    title: 'Session / Workshop Attendance, Mentor Feedback & Guardian Alerts',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-GURUKULAM-01',
    dependsOn: ['REQ-GURUKULAM-07', 'REQ-FD-07', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Camp Stay, Weekly Attendance & Certificate Flow (Sequence)',
    story:
      'Replace Zoho `Course_Student_Attendance` with unified in-person and online session attendance tracking (including Gurukulam Refreshment Camps and linked `3.4` workshops), mentor/participant reflections, and automatic parent/guardian alerts for unexcused absences.',
    rules:
      '- **Multi-Mode Attendance:** Supports `InPerson` (captured via `3.6` Front Desk or coordinator roster / `REQ-MEM-14` Member ID, QR, or RFID scan), `Zoom`, and `YouTubeLive` sessions (`GURUKULAM_ATTENDANCE`: `Present | Late | Excused | Absent`).\n- **Live Attendance %:** Automatically recompute `gurukulam_enrollments.attendance_pct` after every marked session and compare against `course.min_attendance_pct_for_cert`.\n- **Guardian Absence Alert:** Optional per-course toggle triggers an automatic `EN | TA` WhatsApp/SMS/Email alert (`guardian_notified = true`) to the linked `PARENT_OF` `member_id` on unexcused absence.\n- **Mentor & Participant Feedback (`GURUKULAM_FEEDBACK`):** Capture session/week ratings, participant reflections, and mentor discipline/progress observations (internal mentor notes hidden from public/student views).',
    assumptions:
      '- Coordinators can mark attendance in bulk for an entire cohort session in 1 screen on tablet or laptop.',
    acceptanceCriteria: [
      {
        given: 'Cohort `C1` completes Week 1 session with 27 Present, 2 Excused, and 1 Absent',
        when: 'Coordinator saves the attendance sheet',
        then: '`attendance_pct` recalculates across all 30 enrollments and the 1 unexcused student’s linked `PARENT_OF` guardian receives an alert with `guardian_notified = true`',
      },
      {
        given: 'A mentor logs a private observation note on a participant',
        when: 'The participant or parent views `portal.suct.in`',
        then: 'Only authorized Gurukulam staff see internal mentor notes; public/participant views remain clean',
      },
    ],
    techNotes:
      'Tables: `gurukulam_attendance`, `gurukulam_feedback`. Endpoints: `POST /api/v1/gurukulam/sessions/{id}/attendance`, `POST /api/v1/gurukulam/enrollments/{id}/feedback`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-11',
    title: 'Participant Completion, Certificate Issuance & Alumni Progression',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-GURUKULAM-01',
    dependsOn: ['REQ-GURUKULAM-10', 'REQ-CERT-05', 'REQ-MEM-07'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Camp Stay, Weekly Attendance & Certificate Flow (Sequence)',
    story:
      'Manage the post-enrolment Gurukulam participant lifecycle through completion, deferred/discontinued tracking, automated bulk certificate issuance via `3.9 Certificates`, and smooth transition into SUCT’s Alumni/Volunteer network.',
    rules:
      '- **Participant Lifecycle:** `Enrolled -> Attending -> Completed | Deferred | Discontinued -> Alumni` (mirrors Thulir student tracking discipline).\n- **Certificate Eligibility Gate:** At cohort close, list all participants with `attendance_pct >= min_attendance_pct_for_cert`; one-click triggers `POST /api/v1/certificates/batches` (`3.9`, `REQ-CERT-05`) for `GURUKULAM` Completion (or `WORKSHOP` Participation) certificates.\n- **Exception Override:** Issuing a completion certificate below the attendance threshold requires `HEAD_TRUSTEE` Checker override with logged reason.\n- **Alumni Sync on `MEMBERS`:** Completing a cohort marks `completed_date`, adds `ALUMNI` in `MEMBER_ASSOCIATIONS`, updates alumni profile fields on `MEMBERS` (never creating a duplicate account), enabling past participants to return as mentors, volunteers, Thulir referees, or donors.',
    assumptions:
      '- Re-enrolling an alumnus into an advanced Gurukulam course creates a new `GURUKULAM_ENROLLMENTS` row under the exact same `member_id`.',
    acceptanceCriteria: [
      {
        given: 'A cohort finishes with 26 students >= 80% attendance and 4 students < 80%',
        when: '`GURUKULAM_LEAD` runs Cohort Completion & triggers Bulk Certificates',
        then: '26 `GURUKULAM` completion certificates queue in `3.9`, the 4 below-threshold students are held for review/override, and completed students receive the `ALUMNI` association on their existing `member_id`',
      },
      {
        given: 'A Gurukulam alumnus later volunteers for a new camp or donates',
        when: 'Staff or `donate.suct.in` links their action',
        then: 'Everything resolves to the single existing `SUCT-MEM-*` ID with complete Gurukulam, volunteer, and donor history visible in Member 360°',
      },
    ],
    techNotes:
      'Consumes `3.9` `POST /api/v1/certificates/batches` (`source_entity_type = "GURUKULAM_COHORT"`). Writes `MEMBER_ASSOCIATIONS` (`ALUMNI`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-12',
    title: 'Gurukulam Staff Workspace, Bulk Upload & Async Exports',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'Implemented',
    parentId: 'REQ-GURUKULAM-01',
    dependsOn: ['REQ-GURUKULAM-03', 'REQ-GURUKULAM-07', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Bulk Import & Legacy Data Migration Flow (Sequence)',
    story:
      'Deliver a unified `/gurukulam` staff workspace matching Thulir’s tabs and UX (`Overview`, `Batches & Cohorts`, `Applications`, `Participants`, `Attendance & Stay`, `Bulk Operations`, `Reports`)—replacing legacy `search-gurukulam.php` and `bulk-upload-gurukulam.php`.',
    rules:
      '- **Workspace Tabs:** Overview KPIs (active batches, open seats, pending review, waitlist, enrolled, avg attendance, certificates issued), Batches/Cohorts tree, Applications list + detail drawer, Participants directory, Attendance/Stay roster, Bulk Upload, and Exports.\n- **Parameterized `AND` Search (Fixes Legacy `search-gurukulam.php`):** Filter by `application_no`, name, mobile, `status`, `batch_id`/`cohort_id`, district, referral method, and IST date range (`This FY`/`Last FY` using `m >= 4`, fixing legacy `quarter() == 4` bug!).\n- **Safe Bulk Upload Pipeline (Replaces File-Checkpoint PHP):** Accept `XLSX`/`CSV` with `dry_run=true` preview, column validation, async `HTTP 202` worker job, DB checkpointing, partial-error CSV/ZIP delivery via `NotificationBell`—removing legacy `chmod 0775` temp file handling and hardcoded `gklm_batch.xlsx` filename restrictions.\n- **Async Exports (`report_export_jobs`):** Export `XLSX`, `PDF`, or `CSV` (`domain = "gurukulam"`) with PII masked by default, formula neutralization, and `gurukulam.export.*` audit entries.',
    assumptions:
      '- Responsive across desktop, tablet, and mobile viewports matching Thulir’s design system.',
    acceptanceCriteria: [
      {
        given: 'Staff searches applications by `status = Shortlisted` AND `mobile = 9876543210` AND `This FY` in May',
        when: 'The parameterized query executes',
        then: 'Only records matching ALL criteria within `Apr 1 – Mar 31 IST` are returned (fixing legacy SQLi, `OR` precedence, and FY bugs)',
      },
      {
        given: 'Lead uploads a 250-row Gurukulam Excel sheet with 4 malformed dates',
        when: 'Dry-run finishes and Lead commits the import',
        then: '246 valid rows import cleanly inside DB checkpoints, 4 error rows return inside the downloadable error ZIP via `NotificationBell`, and `GURUKULAM_BULK_IMPORTED` is logged',
      },
    ],
    techNotes:
      'Replaces `website/search-gurukulam.php` and `bulk-upload-gurukulam-action.php`. Target React feature: `frontend/src/features/gurukulam/`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-13',
    title: 'Legacy Gurukulam Bug Fixes, Encrypted S3 Migration & Audit Trail',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-GURUKULAM-12',
    dependsOn: ['REQ-PLAT-04', 'REQ-MEM-06'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Bulk Import & Legacy Data Migration Flow (Sequence)',
    story:
      'Migrate historical records from legacy PHP (`gurukulam_application`) and Zoho (`Course_Registration`, `Course_Student_Attendance`) cleanly into the new schema while fixing encoding, document storage, Aadhaar exposure, and audit gaps.',
    rules:
      '- **Encoding Fix:** Convert legacy `latin1_swedish_ci` `gurukulam_application` table data to `utf8mb4` so Tamil names/addresses migrate without corruption.\n- **Document & Aadhaar Remediation:** Move files from legacy `/opt/bitnami/uploads/gurukulam-uploads/` and `gklm_idproof` `longtext` blobs into private encrypted S3 (`checksum_sha256`); replace plain `gklm_aadhaar_number` with masked last-4 + `aadhaar_hmac` blind index.\n- **Historical ID Preservation:** Tag migrated rows `is_legacy_import = true`, preserve historical `Gurukulam_ID` values, suppress spammy retroactive welcome notifications, and link matched existing members (or create offline `MEMBERS` with `keycloak_sub = NULL`).\n- **Complete Audit Coverage:** Every legacy migration batch and post-cutover state transition, edit, waiver, export, and certificate action writes immutably to `audit_logs`.',
    assumptions:
      '- Legacy plaintext source exports are purged/restricted after checksum-verified S3 migration sign-off.',
    acceptanceCriteria: [
      {
        given: 'Legacy `gurukulam_application` contains plaintext Aadhaar numbers and filesystem/longtext ID proofs',
        when: 'The migration CLI runs with verification',
        then: 'All files land in private encrypted S3 with matching SHA-256, plaintext Aadhaar is never copied into the new table (only masked + HMAC), and zero spam notifications are sent',
      },
      {
        given: 'A migrated historical participant has Tamil characters in their name and an existing `Gurukulam_ID`',
        when: 'Staff opens their record in `/gurukulam`',
        then: 'Tamil text renders cleanly in `utf8mb4` and their original `Gurukulam_ID` is preserved and searchable',
      },
    ],
    techNotes:
      'Source schemas inspected in `sus_test_schema.sql` (`gurukulam_application`) and `SUCT_Apps-production.ds` (`Course_Registration`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-14',
    title: 'Gurukulam Cohort Analytics, Parent Overlap & Outcome Reporting',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-GURUKULAM-11',
    dependsOn: ['REQ-RPT-01', 'REQ-FD-08'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Gurukulam Programme End-to-End Overview (L1)',
    story:
      'Feed Trustees and Gurukulam Leads real-time cohort analytics—covering application funnel conversion, seat fill rate, attendance distribution, dropout reasons, demographics, donor-parent overlap, stay/meal costs, and certificates issued.',
    rules:
      '- **Core KPIs:** Funnel (`Submitted -> Shortlisted -> Waitlisted -> Accepted -> OfferAccepted -> Enrolled -> Completed`), fill rate (`enrolled_count / max_capacity`), dropout/deferral reasons, average attendance %, certificates issued vs pending, and repeat-participant alumni count.\n- **Demographics & Reach:** District/State distribution (`MASTER_LOCATIONS`), age band, gender mix, school/institution count, and referral source effectiveness.\n- **Cross-Area Trustee Insights:** Count of enrolled participants whose `PARENT_OF` member is also an active SUCT `DONOR` (respecting privacy: aggregate count for leads, financial amounts strictly for Trustee/Finance roles!) plus cohort meal & stay utilization from `3.6`.\n- **Drill-Down & Export:** Every KPI drills down to filtered participant lists matching caller RBAC and exports cleanly via `report_export_jobs`.',
    assumptions:
      '- Dashboard queries aggregate in SQL (`GROUP BY`) with IST date/FY filters rather than loading full tables into Python memory.',
    acceptanceCriteria: [
      {
        given: 'A `HEAD_TRUSTEE` opens Gurukulam Analytics for FY `2026-27`',
        when: 'They filter by Course `GKLM-YOUTH` and District `Chennai`',
        then: 'Accurate funnel conversion, fill rate, attendance %, certificates issued, and donor-parent overlap count render with drill-down links',
      },
      {
        given: 'A `GURUKULAM_COORDINATOR` views cohort stats',
        when: 'FastAPI projects analytics fields',
        then: 'Aggregate attendance and fill metrics display cleanly while individual parent donation amounts remain hidden',
      },
    ],
    techNotes:
      'Feeds `3.13 Reporting & Analytics` (`REQ-RPT-01`). Endpoint: `GET /api/v1/gurukulam/analytics`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },

  // =========================================================================
  // 3.4 ACTIVITY & EVENT MANAGEMENT — STANDALONE, PROGRAMME-LINKED, PAID/FREE
  // =========================================================================
  {
    id: 'REQ-EVT-01',
    title: 'Standalone & Programme-Linked Event, Workshop & Session Management',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: '',
    dependsOn: ['REQ-PLAT-01', 'REQ-AUTHZ-02', 'REQ-MEM-04', 'REQ-FIN-01', 'REQ-FD-07', 'REQ-CERT-01', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Events, Workshops & Paid/Free Participation Overview (L1)',
    story:
      'Provide one unified Event & Activity Management module covering both standalone Trust events (e.g., Annual Day, public gatherings) and programme-linked events/workshops/classes under any SUCT programme—including Thulir (IT Council Workshop, AI Workshop, Spoken English Class online/offline, Thulir Anniversary), Gurukulam (Refreshment Camp), and Spiritual (Sivaratri, Guru Purnima, Zoom Meditations)—with clear Free vs Paid tracking, online/offline/hybrid attendance, and cross-page participation visibility.',
    rules:
      '- **Standalone OR Programme-Linked:** Every event sets `scope_type = STANDALONE | PROGRAMME` and optional `programme_code` (`THULIR`, `GURUKULAM`, `SPIRITUAL`, `AMUTHA_BHOJANAM`, `KOSALAI`), so new events/workshops/camps attach cleanly without building separate modules.\n- **Delivery Modes:** Support `OFFLINE` (in-person hall via `3.5`), `ONLINE` (Zoom / YouTube Live), and `HYBRID` (both tracks linked to one event).\n- **Clear Free vs Paid / Contribution Tracking:** Every event and programme offering explicitly declares `pricing_type = FREE | PAID | OPTIONAL_CONTRIBUTION`; all money, verification, and receipts stay exclusively owned by `3.7 Financial Management`.\n- **Unified Attendance & Participation:** Attendance links every participant to `member_id` (plus `thulir_id` / `gurukulam_id` where applicable) and rolls up automatically into Member 360° (`3.2`), the **Thulir Student Page (`REQ-THULIR-18`)**, Gurukulam participant views, `3.9` Certificates, `3.6` Meals, and `3.13` Analytics.',
    assumptions:
      '- Single-session events (e.g., Annual Day, Sivaratri, Guru Purnima) and multi-session recurring series (e.g., Spoken English Class, weekly Zoom Meditations) share the same `EVENTS -> EVENT_SESSIONS` model.',
    acceptanceCriteria: [
      {
        given: 'Staff creates a standalone `Annual Day` event, a Thulir `AI Workshop` (Paid, Hybrid), a `Spoken English Class` (Online series), a Gurukulam `Refreshment Camp`, and a Spiritual `Sivaratri` / `Guru Purnima` / `Zoom Meditation` event',
        when: 'Each event is published and participants register and attend',
        then: 'All events run on the single `3.4` engine with accurate Free/Paid payment status, Zoom/venue gating, attendance %, certificates, and participation roll-up across Member 360° and Programme pages',
      },
      {
        given: 'A paid Spiritual or Thulir event registrant has not completed payment verification in `3.7`',
        when: 'They attempt to receive or access the gated Zoom link / confirmed seat',
        then: 'Access remains blocked in `AwaitingPayment` until `3.7 Finance` verifies payment or an authorized fee waiver is approved',
      },
    ],
    techNotes:
      'Target backend module: `suct-auth/backend/app/events/` (`models.py`, `schemas.py`, `service.py`, `router.py`, `attendance.py`), frontend `features/events/`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-EVT-02',
    title: 'Event Taxonomy, Programme Scope, Delivery Modes & Scheduling',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-EVT-01',
    dependsOn: ['REQ-PLAT-03', 'REQ-PLAT-07'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Events, Pricing, Registrations, Attendance & Participation Schema (ER Diagram)',
    story:
      'Allow Event and Programme Leads to define standalone or programme-linked events, single or multi-session series (e.g., Spoken English classes or weekly Zoom meditations), delivery mode, hall/venue reservations, and direct publishing to `suct.in`.',
    rules:
      '- **Taxonomy (`EVENT_CATEGORY`):** `WORKSHOP` (e.g., IT Council Workshop, AI Workshop), `CLASS` (e.g., Spoken English Class online/offline), `CAMP` (e.g., Gurukulam Refreshment Camp), `FESTIVAL` (e.g., Sivaratri, Guru Purnima), `MEDITATION` (e.g., Zoom Meditations), `ANNIVERSARY` (e.g., Thulir Anniversary), `ANNUAL_DAY` (Standalone Trust Annual Day), and `MEETING`.\n- **Multi-Session Series (`EVENT_SESSIONS`):** Support 1..N sessions under one parent event (`session_no`, title, mode, start/end timestamps in UTC displayed as `Asia/Kolkata`), avoiding duplicate event cards for recurring classes/meditations.\n- **Venue & Online Adapters:** `OFFLINE`/`HYBRID` events link a hall/room from `3.5 Facilities` (conflict checked); `ONLINE`/`HYBRID` events attach Zoom / YouTube Live references via existing adapters (`app/integrations/zoom.py`).\n- **Unified Website Publishing:** Approved events with `is_published_on_web = true` appear automatically on `suct.in` / `portal.suct.in` with mode badge, date/time, fee badge (`Free` / `₹ amount`), and Register CTA.',
    assumptions:
      '- Zoom and YouTube Live are external integration services—never separate management areas.',
    acceptanceCriteria: [
      {
        given: '`THULIR_LEAD` creates a 10-session `Spoken English Class` (`scope_type = PROGRAMME`, `programme_code = THULIR`, `delivery_mode = ONLINE`)',
        when: 'They publish the event with `is_published_on_web = true`',
        then: 'One parent event card with 10 scheduled sessions displays on `suct.in` and `portal.suct.in` tagged `Thulir · Online`',
      },
      {
        given: 'An organizer tries to schedule an `OFFLINE` `Annual Day` in a hall already booked or in `Maintenance`',
        when: 'FastAPI validates the `3.5` venue reference',
        then: 'The booking conflict is rejected with HTTP 409',
      },
    ],
    techNotes:
      'Tables: `events`, `event_sessions`. Reuses `app/integrations/zoom.py` and existing YouTube Live configuration.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-EVT-03',
    title: 'Paid vs Free Event & Programme Pricing, Payment Verification & Fee Waivers',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-EVT-01',
    dependsOn: ['REQ-FIN-02', 'REQ-FIN-03', 'REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Paid & Free Event Registration, Payment Gate & Waiver Flow (Sequence)',
    story:
      'Clearly classify and track whether every Trust event or programme session (including Spiritual paid events/subscriptions and paid Thulir workshops/classes) is Free, Paid, or Optional Contribution—using `3.7 Financial Management` as the sole owner of payment collection and verification.',
    rules:
      '- **Explicit Pricing Classification:** Every event and programme offering stores `pricing_type = FREE | PAID | OPTIONAL_CONTRIBUTION`, `fee_amount_inr` (`0` when `FREE`), optional `allow_scholarship_waiver`, and seat-hold expiry window.\n- **Programme-Specific Reality:**\n  - **Spiritual:** Some events/meditations/annual programmes (e.g., Sivaratri / Guru Purnima / subscriptions) are `PAID` or `OPTIONAL_CONTRIBUTION` and require clear per-member paid status tracking.\n  - **Thulir:** While scholarships are funded by SUCT, certain Thulir workshops/classes (e.g., AI Workshop, IT Council Workshop, Spoken English Class) may be `FREE` OR `PAID` with optional fee waiver for eligible scholars.\n- **Strict Single Money Owner (`3.7`):** `3.4` and `3.3` NEVER accept gateway callbacks directly or issue duplicate receipts—every payment flows through `3.7 Finance` (`finance_transactions`) and stores only `finance_tx_ref` + synced `payment_status` (`NotRequired | Pending | Verified | Waived | Refunded`).\n- **Payment Gate:** Paid events mark unverified registrations `AwaitingPayment` and block online joining-link release and final seat confirmation until `payment_status` is `Verified` or `Waived`.',
    assumptions:
      '- Free events skip payment entirely (`payment_status = NotRequired`, immediately `Confirmed`).',
    acceptanceCriteria: [
      {
        given: 'A Spiritual `Guru Purnima` event is configured as `PAID` (₹500) and a Thulir `AI Workshop` is configured as `PAID` (₹300) with `allow_scholarship_waiver = true`',
        when: 'Participants register and one pays online while a Thulir scholar receives an approved waiver',
        then: 'The paying registrant transitions to `Verified` via `3.7` callback with linked receipt ref, the scholar transitions to `Waived` with approver ID, and unpaid registrants stay blocked in `AwaitingPayment`',
      },
      {
        given: 'A `FREE` `Zoom Meditation` or `Thulir Anniversary` opens registration',
        when: 'A member registers',
        then: 'Registration moves straight to `Confirmed` with `payment_status = NotRequired` and zero payment step',
      },
    ],
    techNotes:
      'Fields on `events` (`pricing_type`, `fee_amount_inr`, `allow_scholarship_waiver`) and `event_registrations` (`payment_status`, `amount_due_inr`, `finance_tx_ref`, `waiver_approved_by`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-EVT-04',
    title: 'Paid Registration Checkout, Receipt Linking & Waiver Governance',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-EVT-03',
    dependsOn: ['REQ-AUTH-12', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Paid & Free Event Registration, Payment Gate & Waiver Flow (Sequence)',
    story:
      'Provide reliable checkout handoff, offline cash/UPI recording parity, automatic seat-hold expiry, refund status sync, and audited fee waivers for paid events and programme sessions.',
    rules:
      '- **Online & Offline Parity:** Registrants pay online via `donate.suct.in` / ICICI Eazypay (`REQ-FIN-02`) OR staff records cash/UPI/bank in `3.7` (`REQ-FIN-03`); both link `finance_tx_ref` and receipt number back to `EVENT_REGISTRATIONS`.\n- **Seat-Hold Expiry Worker:** Unpaid `AwaitingPayment` holds expire automatically after the configured SLA window (`APP_SETTINGS`, e.g., 24h), moving registration to `Expired` and freeing the seat for the waitlist.\n- **Audited Waiver Workflow:** Fee waivers on paid Thulir/Spiritual/Gurukulam events record `waiver_reason`, `maker_id`, and `checker_id` (`HEAD_TRUSTEE`/`TRUSTEE` or policy-authorized `<PROG>_LEAD` where allowed), never silently zeroing out `fee_amount_inr`.\n- **Refund Sync:** Event cancellations or manual `3.7` ledger refunds (`Refunded` with Step-Up MFA) sync `payment_status = Refunded` onto the registration and notify the member.',
    assumptions:
      '- Historical receipts and payment links stay immutable even if an event is cancelled or rescheduled.',
    acceptanceCriteria: [
      {
        given: 'A registrant reserves a seat for a paid `AI Workshop` and fails to pay before `hold_expires_at`',
        when: 'The expiry worker executes',
        then: 'Registration moves to `Expired`, the seat releases back to the waitlist, and an expiry notice is sent',
      },
      {
        given: '`THULIR_LEAD` submits a fee waiver for an eligible student on a paid workshop and `HEAD_TRUSTEE` approves',
        when: 'The approval commits',
        then: '`amount_due_inr` remains visible for reporting, `payment_status` becomes `Waived`, `waiver_approved_by` and `audit_logs` record the decision, and joining details release automatically',
      },
    ],
    techNotes:
      'Consumes `3.7` webhook/service hook `on_finance_tx_verified(tx_ref)` and `on_finance_tx_refunded(tx_ref)`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-EVT-05',
    title: 'Event Registration, Capacity, Eligibility & Online Joining-Link Gating',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-EVT-01',
    dependsOn: ['REQ-EVT-02', 'REQ-EVT-03', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Event & Registration / Attendance Lifecycle (State Diagram)',
    story:
      'Control event eligibility, capacity limits, waitlist auto-promotion, duplicate-registration guards, and gated delivery of Zoom / YouTube Live joining links or in-person venue passes.',
    rules:
      '- **Eligibility Modes:** Support `PUBLIC` (anyone, auto-matches/creates offline `MEMBERS`), `MEMBERS_ONLY`, `PROGRAMME_ENROLLED` (e.g., active Thulir students for `IT Council Workshop`, Gurukulam alumni/students for `Refreshment Camp`, active Spiritual subscribers for weekly `Zoom Meditations`), or `INVITE_ONLY`.\n- **Registration States:** `Waitlisted`, `AwaitingPayment`, `Confirmed`, `Cancelled`, `Expired` (unique active `(event_id, member_id)` guard).\n- **Concurrency-Safe Capacity:** Enforce `confirmed + held <= max_capacity` using DB row locking; full events route registrants to ranked `Waitlisted`.\n- **Strict Link Gating:** Send Zoom / YouTube Live joining details (or offline QR venue pass) via `EN | TA` `NotificationService` templates ONLY to `Confirmed` registrations (`payment_status` in `NotRequired | Verified | Waived`). Mark `join_link_sent = true` and schedule pre-event reminders (e.g., 24h & 1h before start).',
    assumptions:
      '- Re-sending a reminder never duplicates registration or leaks online links to unpaid/cancelled users.',
    acceptanceCriteria: [
      {
        given: 'A `THULIR`-only `IT Council Workshop` has 50 seats and `Confirmed` eligibility checks active `THULIR_STUDENTS`',
        when: 'An enrolled Thulir student registers while a non-Thulir public visitor tries to register',
        then: 'The Thulir student confirms immediately while the ineligible visitor receives a clear HTTP 403 eligibility message',
      },
      {
        given: 'A paid `Sivaratri` Zoom event schedules a 1-hour reminder job',
        when: 'The reminder dispatches',
        then: 'Only `Confirmed` (`Verified` / `Waived`) registrants receive the Zoom link; `AwaitingPayment` and `Cancelled` rows receive zero link exposure',
      },
    ],
    techNotes:
      'Table: `event_registrations`. Endpoints: `POST /api/v1/events/{id}/register`, `POST /api/v1/events/{id}/registrations/{reg_id}/cancel`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-EVT-06',
    title: 'Unified Event & Session Attendance Tracking & Participation History',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-EVT-01',
    dependsOn: ['REQ-EVT-05', 'REQ-FD-07'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Event Attendance Capture & Cross-Page Participation Roll-Up (Sequence)',
    story:
      'Own authoritative attendance across offline halls, online Zoom/YouTube Live sessions, and hybrid events—rolling up per-session marks into event/series participation percentages used for Thulir student tracking, Gurukulam refresh camps, Spiritual events, and `3.9` certificates.',
    rules:
      '- **Single Source of Event Participation:** Every attendance row records `event_id`, `session_id`, `member_id`, `capture_mode` (`MANUAL | QR | RFID | ZOOM | YOUTUBE`), `status` (`Present | Late | Excused | Absent | WalkIn`), and optional `duration_minutes` / `joined_at` / `left_at` (`REQ-MEM-14` powers instant Member ID / QR / RFID scan check-in).\n- **Front Desk Capture Split:** Offline/hybrid on-site check-ins captured at `3.6 Front Desk` (`REQ-FD-07`) write straight into the shared `ATTENDANCE_LOGS` model—`3.4` owns final locking, editing, excused flags, and overall status.\n- **Series Attendance Roll-Up:** For multi-session series (e.g., 10-class `Spoken English Class`), auto-recompute `event_registrations.attendance_pct` and `overall_attendance` (`Registered | Attended | Partial | Absent`) after every session save.\n- **Walk-In Auto-Link:** Unregistered walk-ins at standalone or open events search/create canonical `MEMBERS` (`REQ-MEM-04`) and add a `WalkIn` attendance row so no attendee is lost.',
    assumptions:
      '- Attendance sheets remain editable by authorized coordinators/leads until the event moves to `Closed`, after which adjustments require logged reason in `audit_logs`.',
    acceptanceCriteria: [
      {
        given: 'A 10-session `Spoken English Class` records a Thulir student as `Present` for 8 sessions, `Late` for 1, and `Absent` for 1',
        when: 'The final session attendance is saved',
        then: '`attendance_pct` computes `90.0%`, `overall_attendance` marks `Attended`, and certificate eligibility (`3.9`) unlocks automatically',
      },
      {
        given: 'An unregistered member attends `Annual Day` in person',
        when: 'Front Desk checks them in via phone/Member QR lookup',
        then: 'A `WalkIn` attendance record links to their existing `member_id` and updates both `3.6` meal counts and Member 360° history',
      },
    ],
    techNotes:
      'Shares `attendance_logs` table with `3.6` (`REQ-FD-07`). Unique guard on `(session_id, member_id)` prevents double counting.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-EVT-07',
    title: 'Online (Zoom / YouTube Live) Attendance Capture & Reconciliation',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-EVT-06',
    dependsOn: ['REQ-MEM-05'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Event Attendance Capture & Cross-Page Participation Roll-Up (Sequence)',
    story:
      'Capture accurate participation logs for online Zoom workshops/meditations and YouTube Live sessions (including duration rules) while safely reconciling unmatched display names without creating duplicate Member records.',
    rules:
      '- **Zoom Log Ingestion:** Accept Zoom attendance webhooks or uploaded Zoom CSV exports (`email`, `display_name`, `join_time`, `leave_time`, `duration_minutes`); aggregate multiple reconnects per participant inside the same session.\n- **YouTube Live Check-In:** Provide an optional session-scoped check-in button/code link inside `portal.suct.in` for YouTube Live viewers since YouTube does not expose individual viewer emails.\n- **Duration Threshold:** Configurable minimum presence (e.g., `>= 50%` of session duration) marks `Present`; shorter visits record `Partial`/`Late` for coordinator review.\n- **Unmatched Online Reconciliation Queue:** Unmatched Zoom emails/display names NEVER auto-create duplicate `MEMBERS`; they enter a reconciliation list for the coordinator to map to an existing `member_id` or confirm as a new offline guest.',
    assumptions:
      '- Online webhook payloads are HMAC-verified per `REQ-AUTHZ-08`.',
    acceptanceCriteria: [
      {
        given: 'A Zoom CSV for `Zoom Meditation` shows a member rejoined twice (25 min + 30 min in a 60-min session) and one unknown display name `Ramesh K`',
        when: 'Coordinator imports the CSV',
        then: 'The member’s total duration sums to `55 min` (`Present`) while `Ramesh K` enters the reconciliation queue with zero duplicate `MEMBERS` created',
      },
      {
        given: 'A viewer attends a `Spoken English` YouTube Live session and submits the live check-in link while logged in',
        when: 'FastAPI verifies the session window is active',
        then: 'An idempotent `YOUTUBE` attendance row saves against their `member_id`',
      },
    ],
    techNotes:
      'Endpoints: `POST /api/v1/events/{id}/sessions/{sid}/zoom-import`, `POST /api/v1/events/{id}/sessions/{sid}/youtube-checkin`, `POST /api/v1/events/attendance/reconcile`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-EVT-08',
    title: 'Cross-Page Participation Roll-Up, Certificates & Event Analytics',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-EVT-01',
    dependsOn: ['REQ-EVT-06', 'REQ-CERT-05', 'REQ-RPT-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Events, Workshops & Paid/Free Participation Overview (L1)',
    story:
      'Expose every member’s event and workshop participation consistently across Member 360°, Programme detail pages (including the Thulir Student page `REQ-THULIR-18`), bulk Certificate generation (`3.9`), and Trustee Event Analytics (`3.13`).',
    rules:
      '- **Cross-Page Projections:** One query API serves filtered participation timelines for: (1) **Member 360° (`3.2`)**, (2) **Thulir Student Page (`REQ-THULIR-18`)**, (3) **Gurukulam Participant Page**, and (4) **Spiritual Subscriber Page**—showing event name, scope (`Standalone` / Programme), mode (`Online` / `Offline` / `Hybrid`), attendance %, pricing/payment status (`Free | Paid | Optional`, `Verified | Waived | Pending`), receipt ref, and certificate download link.\n- **One-Click Certificates (`3.9`):** On event `Completed` / `Closed`, trigger `POST /api/v1/certificates/batches` for eligible attendees (`attendance_pct >= min_attendance_pct_for_cert`, `WORKSHOP` / `APPRECIATION` / `GURUKULAM` / `SPIRITUAL`).\n- **Event Analytics (`3.13`):** Track Registered vs Confirmed vs Actually Attended (no-show rate), Online vs Offline vs Hybrid split, Paid vs Free vs Waived counts, collected revenue vs pending/waived (monetary totals restricted to Trustee/Finance roles), meal counts used (`3.6`), and certificates issued.\n- **Async Exports:** Export event rosters, attendance matrices, and summary reports via `report_export_jobs` with PII masked by default and formula neutralization.',
    assumptions:
      '- Programme leads see full participation and financial-collection aggregates ONLY for their scoped programme; standalone Trust events are managed by authorized Event/Trust roles.',
    acceptanceCriteria: [
      {
        given: 'A student attends a Thulir `AI Workshop` (`Paid`, `Verified`), a `Spoken English Class` (`Free`, 90% attendance), and standalone `Annual Day` (`Offline`)',
        when: 'Staff opens the student’s Thulir Student Page OR Member 360° profile',
        then: 'All three participations appear cleanly with delivery mode, attendance status/%, payment status, receipt link (if paid), and issued certificate link (when completed)',
      },
      {
        given: 'An organizer closes a completed `IT Council Workshop`',
        when: 'They click Issue Participation Certificates',
        then: 'Only attendees meeting the configured attendance threshold queue inside `3.9` batch generation and counts reflect in Event Analytics',
      },
    ],
    techNotes:
      'Endpoints: `GET /api/v1/members/{member_id}/event-participations`, `GET /api/v1/events/analytics`. Consumed by `REQ-THULIR-18` and `3.13 Reporting`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },

  // =========================================================================
  // 3.3 THULIR STUDENT PAGE — EVENT & WORKSHOP PARTICIPATION TAB
  // =========================================================================
  {
    id: 'REQ-THULIR-18',
    title: 'Thulir Student Page — Event & Workshop Participation, Attendance & Payment Tab',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Thulir',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-THULIR-03',
    dependsOn: ['REQ-EVT-08', 'REQ-EVT-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Event Attendance Capture & Cross-Page Participation Roll-Up (Sequence)',
    story:
      'Display every Thulir student’s complete event, workshop, class, and programme participation history—including IT Council Workshop, AI Workshop, Spoken English Class (online or offline), Thulir Anniversary, and standalone Trust events like Annual Day—directly inside the Thulir Student Detail page (`/thulir/students/:id`) and the student’s own `portal.suct.in` view.',
    rules:
      '- **Dedicated `Events & Workshops` Tab:** Add a tab on `/thulir/students/:id` (`ThulirStudentDetail.tsx`) and student self-service view listing all linked `EVENT_REGISTRATIONS` / `ATTENDANCE_LOGS` for that student’s `member_id` (zero duplicate entry inside Thulir!).\n- **Columns Shown Per Participation:** Event Title, Scope (`Thulir` / `Standalone` / other programme), Category (`Workshop | Class | Anniversary | Annual Day | Camp | Festival`), Mode (`Online | Offline | Hybrid`), Session Attendance (`e.g. 9/10 — 90%`, `Present | Late | Excused | Absent | WalkIn`), Pricing & Payment Status (`Free | Paid | Optional`, fee amount, `NotRequired | Pending | Verified | Waived | Refunded`, receipt link if permitted), and Certificate Status / Download link (`3.9`).\n- **Summary KPI Strip:** Show Total Registered, Total Attended, Overall Attendance %, Paid / Waived / Pending Workshop Count, and Certificates Earned.\n- **Quick Actions (Authorized Staff):** `THULIR_LEAD` / assigned `THULIR_COORDINATOR` can filter by year/mode/pricing/status, enroll the student into an upcoming Thulir workshop, jump to the event attendance sheet (`3.4`), or initiate a scholarship fee waiver request for a paid Thulir event.\n- **Privacy & Scope:** Students see ONLY their own participation rows; coordinators see ONLY their assigned students; exact donation records unrelated to event fees stay hidden from non-Finance roles.',
    assumptions:
      '- Consumes `REQ-EVT-08` (`GET /api/v1/members/{member_id}/event-participations`) directly so event/attendance data lives once in `3.4` with zero duplication in Thulir tables.',
    acceptanceCriteria: [
      {
        given: 'A Thulir student attended `IT Council Workshop` (Offline, Free), `AI Workshop` (Hybrid, Paid & Verified via `3.7`), `Spoken English Class` (Online, 9/10 sessions), and `Thulir Anniversary` (Offline, Free)',
        when: '`THULIR_LEAD` or assigned `THULIR_COORDINATOR` opens `/thulir/students/:id` -> `Events & Workshops` tab',
        then: 'All four rows display with exact mode, attendance %, Paid/Free/Waived badge, receipt ref for the AI Workshop, certificate link, and rolled-up KPI summary',
      },
      {
        given: 'A student is logged into `portal.suct.in`',
        when: 'They open their own Events & Workshops tab vs attempting another student’s endpoint',
        then: 'Their own participations, pending paid links, and earned certificates load cleanly while another student’s record returns HTTP 403',
      },
    ],
    techNotes:
      'Frontend target: new tab in `suct-auth/frontend/src/features/thulir/pages/ThulirStudentDetail.tsx`. Powered by `GET /api/v1/members/{member_id}/event-participations` (`REQ-EVT-08`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },

  // =========================================================================
  // DEEP PRODUCTION HARDENING SPECS (PASS 3–5): MINOR SAFETY, WISHES ADMIN,
  // CANCELLATION/REFUNDS, GROUP REG, RECURRENCE, 80G SEPARATION, MUSTER ROLL,
  // CERT NAME-LOCK & GURUKULAM SAFEGUARDING
  // =========================================================================
  {
    id: 'REQ-MEM-12',
    title: 'Minor, Dependent & Shared-Household Phone Identity Model',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-MEM-04',
    dependsOn: ['REQ-MEM-09', 'REQ-AUTH-06'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Member Extended Directory, Consent & Smart-Card Schema (ER Diagram)',
    story:
      'Resolve the real-world tension between unique login phone numbers and families with multiple children/dependents by supporting nullable-UNIQUE `primary_phone` for self-login adults alongside a non-unique guardian `contact_phone` for minors and dependents.',
    rules:
      '- **Nullable-UNIQUE `primary_phone`:** Only self-login adult/independent members populate `primary_phone` (enforced `UNIQUE` E.164 `+91` for OTP login and safe linking per `REQ-AUTH-06`).\n- **Minor & Dependent Profiles:** Set `is_minor = true` (derived from `dob < 18 yrs` or flagged dependent), `guardian_member_id` (FK → parent/guardian `MEMBERS.id`), and non-unique `contact_phone` (inherited from guardian). Multiple sibling children may share the same parent phone with zero DB unique-constraint errors while retaining distinct `SUCT-MEM-YYYY-NNNN` IDs.\n- **Age-18 Graduation Flow:** When a minor turns 18 and acquires their own mobile number, staff or the member verifies the new phone via OTP, attaches it to `primary_phone`, enables self-service `MEMBER` login, and preserves all historical Gurukulam/Thulir/Event records and `PARENT_OF`/`CHILD_OF` links.\n- **Consent & Communication Guard:** Notifications for minors route strictly to the active `is_primary_guardian` `member_id` unless explicit teen self-contact consent is recorded (Open Decision `dec-2`).',
    assumptions:
      '- Linked to Open Decision `dec-2` for final Trust policy on minor consent and age-18 transition.',
    acceptanceCriteria: [
      {
        given: 'A parent (`+919876543210`) enrolls two children (ages 10 and 14) who do not own phones',
        when: 'Both child profiles are created in `MEMBERS`',
        then: 'Each child gets a distinct `SUCT-MEM-*` ID with `primary_phone = NULL`, `is_minor = true`, `guardian_member_id = parent.id`, and `contact_phone = +919876543210` without any unique-key conflict',
      },
      {
        given: 'Child A turns 18 and verifies their own phone `+919111122222` via OTP',
        when: 'The profile transitions to self-login',
        then: '`primary_phone` updates to `+919111122222`, login is unlocked on the same `member_id`, and all prior camp/event/certificate history stays attached',
      },
    ],
    techNotes:
      'Columns on `MEMBERS`: `primary_phone` (nullable UK), `contact_phone` (indexed non-UK), `is_minor`, `guardian_member_id`. Resolves conflict between `REQ-AUTH-06` and `REQ-GURUKULAM-06`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-MEM-13',
    title: 'Routine Wishes Calendar Console, Bereavement Pause & Fallback Delivery',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-MEM-07',
    dependsOn: ['REQ-PLAT-07', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Routine Birthday, Marriage Anniversary & Milestone Wishes Flow (Sequence)',
    story:
      'Give Trust coordinators an operational Wishes & Milestones Calendar console to preview upcoming birthdays, marriage anniversaries, and recurring Trust/festival greetings, pause wishes sensitively during family bereavement, de-duplicate joint couple wishes, and fall back gracefully on failed WhatsApp/SMS deliveries.',
    rules:
      '- **Upcoming Occasions Calendar:** View today / next 7 days / month previews segmented by `BIRTHDAY`, `MARRIAGE_ANNIVERSARY`, `MEMBER_ANNIVERSARY`, `VOLUNTEER_ANNIVERSARY`, and `FESTIVAL` / `CUSTOM_MILESTONE` with template preview (`EN | TA`).\n- **Quick Scan Member Lookup (`REQ-MEM-14`):** Scan a `Member ID`, QR code, or RFID card inside the Wishes Console to jump straight to that member’s DOB, wedding anniversary date, wish consents, bereavement pause toggle, and wish delivery history.\n- **Bereavement / Sensitivity Pause (`bereavement_pause_until`):** Authorized staff can set a temporary pause date suppressing ALL non-mandatory birthday, anniversary, and festival wishes for a member/household immediately—logged in `audit_logs` and automatically resuming after expiry.\n- **Joint Couple Anniversary Mode:** For married members linked via `SPOUSE_OF`, configurable policy sends either 1 joint household message OR 2 individual messages—preventing awkward duplicate blasts.\n- **Channel Fallback & Daily Digest:** If a primary WhatsApp/SMS wish fails permanently, auto-fallback to verified Email (if opted in); send staff a morning digest of delivered vs failed wishes with manual retry action.',
    assumptions:
      '- Bereavement pause never suppresses critical security/OTP/statutory receipt messages (`REQ-NOTIF-04`).',
    acceptanceCriteria: [
      {
        given: 'Staff sets `bereavement_pause_until` for a member whose marriage anniversary falls next week',
        when: 'The daily wish scheduler runs on that anniversary date',
        then: 'No anniversary or festival wish is sent (logged as `skipped_paused` in `MEMBER_WISH_LOGS`), and mandatory receipts continue uninterrupted',
      },
      {
        given: 'A birthday WhatsApp message fails permanently due to invalid WhatsApp registration while the member has a verified Email opted in',
        when: 'The worker handles the failure callback',
        then: 'A fallback Tamil/English birthday email queues automatically and appears in the staff morning delivery digest',
      },
    ],
    techNotes:
      'Column `members.bereavement_pause_until`. Endpoints: `GET /api/v1/members/wishes/calendar`, `POST /api/v1/members/{id}/wishes/pause`, `GET /api/v1/members/wishes/report`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-EVT-09',
    title: 'Event Cancellation, Rescheduling, Refund / Conversion & Post-Event Feedback',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-EVT-01',
    dependsOn: ['REQ-EVT-03', 'REQ-EVT-05', 'REQ-AUTHZ-03', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Event Cancellation, Reschedule & Refund / Conversion Flow (Sequence)',
    story:
      'Handle real-world event cancellations and date changes transparently—protecting paid registrants via Maker-Checker approval, offering clear Refund / Seat Transfer / Convert-to-Donation options through `3.7 Finance`, and collecting structured post-event feedback.',
    rules:
      '- **Maker-Checker Gate for Paid Events:** Cancelling or rescheduling an event with `Verified` paid registrations requires Lead Maker + `HEAD_TRUSTEE` / `TRUSTEE` Checker approval with Step-Up MFA and mandatory reason.\n- **3 Clear Registrant Choices (`EN | TA` 1-time link / portal):**\n  1. **Refund (`Refunded`):** Queues manual bank refund request inside `3.7 Finance` (per `REQ-FIN-06` Step-Up MFA).\n  2. **Transfer Seat:** Moves the registration and existing `finance_tx_ref` cleanly to the rescheduled date.\n  3. **Convert to Voluntary Donation (`ConvertedToDonation`):** With explicit member consent, records an adjustment in `3.7` (80G eligibility governed by Open Decision `dec-3`).\n- **Post-Event Feedback Survey:** After `Completed`, optionally email/WhatsApp a short rating + comments survey (plus testimonial publication consent checkbox feeding `3.10 Content`).\n- **Immutable Audit & History:** Cancelled events remain archived (`status = Cancelled`) with full registration/resolution trail.',
    assumptions:
      '- Exact refund cutoff tiers and partial refund rules remain pending confirmation in Open Decision `dec-4`.',
    acceptanceCriteria: [
      {
        given: 'A paid `Guru Purnima` event with 40 verified registrants must be rescheduled due to venue unavailability',
        when: 'Lead initiates reschedule and `HEAD_TRUSTEE` approves',
        then: 'All 40 registrants receive an `EN | TA` notice offering Refund, Transfer Seat, or Convert to Donation, and every selected outcome syncs back with `3.7 Finance` and `audit_logs`',
      },
      {
        given: 'An event concludes and the feedback survey is enabled',
        when: 'An attendee submits a 5-star rating without checking testimonial consent',
        then: 'The feedback feeds event analytics (`3.13`) while public website testimonial reuse (`3.10`) remains blocked',
      },
    ],
    techNotes:
      'Table: `event_feedback`. Endpoints: `POST /api/v1/events/{id}/cancel`, `POST /api/v1/events/{id}/reschedule`, `POST /api/v1/events/{id}/registrations/{reg_id}/resolution`, `POST /api/v1/events/{id}/feedback`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-EVT-10',
    title: 'Group / Family Registration, Accompanying Guests & Minor Safety Consent',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-EVT-05',
    dependsOn: ['REQ-MEM-12', 'REQ-EVT-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Events, Pricing, Registrations, Attendance & Participation Schema (ER Diagram)',
    story:
      'Enable a parent or family member to register themselves, their spouse, and their children (or anonymous event guests for open Trust events like `Annual Day` or `Sivaratri`) in one unified transaction with minor guardian consent and per-person dietary notes.',
    rules:
      '- **Individual Person Integrity:** Each family member registered receives their own `EVENT_REGISTRATIONS` row linked to their distinct `member_id` (plus `registered_by_member_id` recording the booking parent/donor). Anonymous walk-in extras at open events stay in accompanying-guest counts.\n- **Consolidated Paid Checkout:** One `3.7 Finance` payment transaction covers the group (`amount_due_paise` summed across attendees in exact paise) and updates all linked registrations atomically upon verification.\n- **Mandatory Minor Safety Consent:** Any registrant with `is_minor = true` (age < 18) requires explicit `guardian_consent_recorded = true` and active emergency contact phone before confirming.\n- **Dietary & Meal Integration:** Per-attendee dietary notes aggregate cleanly into `3.6` Kitchen meal headcounts (`REQ-FD-08`).',
    assumptions:
      '- Capacity row-locking reserves all seats in the group atomically (all-or-waitlist; no partial silent drops).',
    acceptanceCriteria: [
      {
        given: 'A donor registers themselves, their spouse, and 2 minor children for `Annual Day` (or paid `Sivaratri`)',
        when: 'They check minor guardian consent, enter dietary preferences, and complete one checkout',
        then: '4 separate `EVENT_REGISTRATIONS` rows link to 4 distinct `member_id`s sharing `registered_by_member_id` and the single `finance_tx_ref`, and meal counts increment by 4',
      },
      {
        given: 'A group registration includes a 12-year-old without `guardian_consent_recorded`',
        when: 'The form submits',
        then: 'FastAPI rejects confirmation with HTTP 422 until guardian consent is explicitly checked',
      },
    ],
    techNotes:
      'Columns on `event_registrations`: `registered_by_member_id`, `registration_source = FAMILY_GROUP`, `guardian_consent_recorded`, `dietary_notes`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-EVT-11',
    title: 'Recurring Event Series, Single-Occurrence Edits & Calendar (.ics) Invites',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-EVT-02',
    dependsOn: [],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Events, Pricing, Registrations, Attendance & Participation Schema (ER Diagram)',
    story:
      'Support recurring schedules such as weekly `Zoom Meditations` (every Sunday 6 AM) and multi-week `Spoken English Class` series (Tue/Thu 7 PM) without manual session-by-session creation—allowing single-date skips/reschedules and downloadable `.ics` calendar invites.',
    rules:
      '- **Recurrence Generator:** Create `EVENT_SESSIONS` from weekly/bi-weekly/custom weekday rules + count or end date in `Asia/Kolkata` timezone.\n- **Single vs Future Occurrence Editing:** Skip or reschedule ONE date (e.g., public holiday) without rewriting prior completed sessions or disturbing recorded attendance.\n- **`.ics` Calendar Invite Attachment:** Attach valid RFC 5545 `.ics` file (`Asia/Kolkata` TZID, Zoom link included ONLY for `Confirmed` paid/free registrants) on confirmation emails and expose a 1-click `Add to Calendar` download inside `portal.suct.in`.\n- **Per-Session Reminders:** Automated reminders trigger per upcoming non-cancelled session rather than repeating completed ones.',
    assumptions:
      '- Modifying future recurring sessions never erases past `ATTENDANCE_LOGS`.',
    acceptanceCriteria: [
      {
        given: '`THULIR_LEAD` configures a 12-session `Spoken English Class` every Tue/Thu at 19:00 IST and later skips Session 5 for a festival holiday',
        when: 'They reschedule only Session 5 to Friday',
        then: 'Sessions 1–4 and 6–12 remain unchanged, Session 5 shifts with an updated `.ics` notice sent to confirmed registrants, and existing attendance stays intact',
      },
      {
        given: 'A paid registrant cancels before payment verification',
        when: 'They request an `.ics` download',
        then: 'No Zoom joining URL is embedded in any `.ics` file until `payment_status` is `Verified` or `Waived`',
      },
    ],
    techNotes:
      'Endpoint: `POST /api/v1/events/{id}/sessions/generate`, `PATCH /api/v1/events/{id}/sessions/{sid}`, `GET /api/v1/events/{id}/calendar.ics`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-EVT-12',
    title: 'Event Fee vs Donation Tax Separation (80G Guardrail) & Sponsorship Tracking',
    area: '3.4 Activity & Event Mgmt',
    reqType: 'Constraint',
    level: 'L3',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-EVT-03',
    dependsOn: ['REQ-FIN-04', 'REQ-CMPL-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Events, Pricing, Registrations, Attendance & Participation Schema (ER Diagram)',
    story:
      'Prevent statutory tax-compliance violations by strictly separating non-80G mandatory event/workshop/camp fees from voluntary 80G-eligible donations, while tracking event sponsors/underwriters cleanly for accurate Event P&L reporting.',
    rules:
      '- **Mandatory Fee ≠ 80G Donation:** Under Indian Income Tax rules, mandatory fees for services/workshops/tickets/stays (`finance_purpose_type = EVENT_FEE | CAMP_CONTRIBUTION | ACCOMMODATION_FEE`) default to `is_80g_allowed = false`, forcing `3.7 Finance` to issue a **non-80G receipt** regardless of user checkbox (Open Decision `dec-3`).\n- **Exact Money Parity (`BIGINT paise`):** All event fees, stay charges, and Gurukulam contributions store exact integer paise (`fee_amount_paise`, `amount_due_paise`) matching `3.7` `finance_transactions`—floating-point math is prohibited.\n- **Event Sponsorship Linkage:** Voluntary donor sponsorships underwriting `Annual Day`, `IT Council Workshop` meals, or `Sivaratri` arrangements remain `DONATION` rows inside `3.7` tagged with optional `linked_event_id` so Finance reports true Event Revenue vs Sponsorships vs Expenses without counting sponsors as ticket attendees.',
    assumptions:
      '- Final statutory interpretation of `OPTIONAL_CONTRIBUTION` events awaits SUCT tax advisor confirmation (`dec-3`).',
    acceptanceCriteria: [
      {
        given: 'A participant pays ₹300 mandatory fee for `AI Workshop` (`is_80g_allowed = false`)',
        when: '`3.7 Finance` issues the receipt',
        then: '`eligible_80g` is forcibly locked to `false` and the PDF omits 80G tax-exemption text while recording the payment cleanly',
      },
      {
        given: 'A donor sponsors ₹25,000 for `Annual Day` food (`finance_purpose_type = DONATION`, `linked_event_id = annual_day`)',
        when: 'Finance and Trustees open Event P&L',
        then: 'The ₹25,000 displays under Event Sponsorships (eligible for 80G per `3.7` rules) separately from ticket registrations and attendee counts',
      },
    ],
    techNotes:
      'Linked to Open Decision `dec-3`. Exact `BIGINT` paise columns enforced across `events`, `event_registrations`, `room_bookings`, and `gurukulam_courses`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Compliance'],
  },
  {
    id: 'REQ-FD-12',
    title: 'Minor Pickup Verification, Emergency Muster Roll & Incident / Lost-and-Found',
    area: '3.6 Front Desk & Operations',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-FD-01',
    dependsOn: ['REQ-FD-02', 'REQ-MEM-09', 'REQ-PLAT-04', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Campus Minor Pickup, Emergency Muster Roll & Incident Flow (Sequence)',
    story:
      'Protect visitors, minors, and Trust staff during busy campus days (`Annual Day`, `Gurukulam Refreshment Camp`, `Sivaratri`) with authorized minor pickup verification, a 1-tap live Emergency Muster Roll, and an incident / lost-and-found register.',
    rules:
      '- **Authorized Minor Pickup Gate:** Checking out a minor (`is_minor = true`) checks `MEMBER_RELATIONSHIPS` (`is_primary_guardian` / `EMERGENCY_CONTACT`) before releasing; unlisted persons trigger immediate block + call to primary guardian + escalation to `MAGARAGAM_MANAGER`.\n- **1-Tap Live Emergency Muster Roll:** Mobile/print roster unioning every active `CheckedIn` visitor + accompanying guest + resident cohort student + on-site event check-in with room/bed number and emergency phone for fire/medical evacuation.\n- **Incident & Lost-and-Found Log (`CAMPUS_INCIDENTS`):** Capture category (`MEDICAL | SAFETY | SECURITY | PROPERTY | LOST_FOUND`), severity (`LOW | MEDIUM | HIGH | CRITICAL`), description, optional private encrypted S3 photo, assigned owner, and resolution status; `HIGH`/`CRITICAL` immediately alerts `MAGARAGAM_MANAGER` and `HEAD_TRUSTEE`.',
    assumptions:
      '- Muster roll stays cached/fast (`< 2s`) for mobile reception tablets during peak festival crowds.',
    acceptanceCriteria: [
      {
        given: 'An unlisted acquaintance attempts to pick up a 13-year-old attending a Gurukulam camp',
        when: 'Reception runs pickup verification',
        then: 'Checkout is blocked, the authorized guardian list displays clearly, and escalation notifies the primary guardian and `MAGARAGAM_MANAGER`',
      },
      {
        given: 'A campus evacuation drill runs during `Annual Day` with 180 checked-in attendees and 22 residents',
        when: 'Reception taps `Emergency Muster Roll`',
        then: 'A single printable/mobile roster lists all 202 individuals with location/room and emergency contact within `< 2s`',
      },
    ],
    techNotes:
      'Endpoints: `GET /api/v1/front-desk/minors/{member_id}/authorized-pickups`, `GET /api/v1/front-desk/muster-roll`, `POST/PATCH /api/v1/front-desk/incidents`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-CERT-11',
    title: 'Certificate Name-Lock Check & External Guest Speaker Mapping',
    area: '3.9 Certificate & Credential',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-CERT-04',
    dependsOn: ['REQ-MEM-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Single & Batch Certificate Issuance Flow (Sequence)',
    story:
      'Eliminate avoidable spelling re-issues before serial numbers are burned by running pre-issue name validation/confirmation, and handle external guest speakers or trainers cleanly without creating orphan non-Member certificates.',
    rules:
      '- **Pre-Issue Name Quality Guard:** Flag recipient names that are blank, single-letter, contain stray punctuation/digits, or mix broken encoding prior to approval; optional 48h self-confirm link allows attendees/students to verify their exact certificate display name before batch generation.\n- **External Guest Speakers / Trainers:** Issuing an `APPRECIATION` or speaker certificate to a non-member external guest creates a lightweight offline `MEMBERS` record (`association_type = GUEST`, `keycloak_sub = NULL`) first—never issuing orphan certificates with `member_id = NULL`.\n- **Tamil / English Dual-Script Support:** Optionally store `display_name_override` (e.g., expanded initial `"Surya R."` → `"R. Surya Kumar"`) without overwriting legal profile fields.',
    assumptions:
      '- `display_name_override` changes are audited and approved alongside the certificate batch.',
    acceptanceCriteria: [
      {
        given: 'A batch of 60 Gurukulam certificates contains 2 names with stray digits/encoding errors',
        when: 'Lead runs pre-issue validation',
        then: 'Those 2 rows are flagged for correction before any serial number is consumed, avoiding unnecessary `Superseded` re-issues',
      },
      {
        given: 'An external AI trainer (not yet in SUCT) receives a speaker Appreciation certificate',
        when: 'Staff creates the certificate',
        then: 'An offline `GUEST` `MEMBERS` record is created/deduped first so the certificate links cleanly to a valid `member_id`',
      },
    ],
    techNotes:
      'Optional column `certificates.display_name_override`; validation runs inside batch preflight API before `cert_number_counters` increment.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-GURUKULAM-15',
    title: 'Minor Safeguarding, Authorized Pickup, Health/Allergy & Emergency Info',
    area: '3.3 Programme & Offering Mgmt',
    programme: 'Gurukulam',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-GURUKULAM-10',
    dependsOn: ['REQ-MEM-12', 'REQ-FD-12', 'REQ-PLAT-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Campus Minor Pickup, Emergency Muster Roll & Incident Flow (Sequence)',
    story:
      'Safeguard overnight residential Gurukulam minors by capturing encrypted medical/allergy notes, dietary restrictions, authorized pickup guardians, and emergency contacts—strictly time-scoped to active camp dates.',
    rules:
      '- **Encrypted Health & Allergy Profile:** Store optional allergies, chronic conditions, and current medications encrypted via `AES-256-GCM` (`SecretBox`).\n- **Time-Scoped Access:** Only assigned `GURUKULAM_COORDINATOR`, `GURUKULAM_LEAD`, camp medical contact, and `MAGARAGAM_MANAGER` can view unmasked medical notes—and ONLY during the active cohort date window (+24h buffer); records auto-mask outside camp dates and every view writes an `audit_logs` entry.\n- **Dietary Sync to Kitchen (`3.6`):** Non-sensitive allergy/dietary flags (e.g., `No Nuts`, `No Dairy`, `Jain`) surface on `3.6` Kitchen meal cards without exposing diagnoses.\n- **Authorized Departure Pickup:** Integrates directly with `REQ-FD-12` so camp check-out verifies authorized `PARENT_OF` / `GUARDIAN_OF` / `EMERGENCY_CONTACT` links.',
    assumptions:
      '- Parents explicitly consent to temporary camp medical-info storage under DPDP Act 2023 during application (`REQ-GURUKULAM-06`).',
    acceptanceCriteria: [
      {
        given: 'A parent records a nut allergy and two authorized pickup guardians for their minor child in Cohort `C1`',
        when: 'Camp runs (`start_date` to `end_date`)',
        then: 'Kitchen sees the `No Nuts` dietary flag, assigned coordinator sees the encrypted allergy note (view audited), and Front Desk enforces the authorized pickup list on departure',
      },
      {
        given: 'Cohort `C1` ended 3 days ago',
        when: 'A coordinator re-opens the participant record',
        then: 'Medical notes are auto-masked outside the active camp window',
      },
    ],
    techNotes:
      'Encrypted columns on `gurukulam_enrollments` (`medical_notes_enc`, `dietary_flags_json`, `emergency_contact_phone`). Access audited via `GURUKULAM_MEDICAL_VIEWED`.',
    owner: 'Surya',
    tags: ['Phase 1', 'Compliance'],
  },

  // =========================================================================
  // 3.5 FACILITY & RESOURCE MANAGEMENT + ONLINE ROOM BOOKING — L1 / L2 / L3
  // =========================================================================
  {
    id: 'REQ-FAC-01',
    title: 'Facility, Room, Hall, Resource & Online Room Booking Management',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Functional',
    level: 'L1',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: '',
    dependsOn: ['REQ-PLAT-01', 'REQ-AUTHZ-02', 'REQ-MEM-04', 'REQ-FIN-01', 'REQ-NOTIF-01', 'REQ-CMPL-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Facility, Room Management & Online Booking Overview (L1)',
    story:
      'Provide one unified Facility & Resource Management platform owning SUCT’s buildings, rooms, beds, gender-segregated dormitories, halls, reusable equipment, maintenance work orders, AND self-service **Online Room Booking** (`suct.in` / `portal.suct.in`)—feeding seamlessly into Front Desk (`3.6`), Events (`3.4`), Gurukulam (`3.3`), and Finance (`3.7`).',
    rules:
      '- **Master Ownership Boundary (`3.5` vs `3.6`):** `3.5` owns physical buildings, rooms, beds, halls, pricing tiers, blackout dates, reusable resources, maintenance work orders, and self-service online bookings; `3.6 Front Desk` owns on-site arrival check-in, room transfers, housekeeping `Cleaning` clearance, and daily meal counts.\n- **Unified Inventory Across All Channels:** Online bookings (`suct.in` / `portal.suct.in`), Front Desk walk-ins (`3.6`), Gurukulam cohort reservations (`3.3`), and Event hall reservations (`3.4`) ALL draw from the exact same `FACILITY_ROOMS` / `FACILITY_BEDS` tables with row-level locks preventing double-booking.\n- **Single Money Owner (`3.7`):** Stay fees, deposits, and refunds flow strictly through `3.7 Financial Management` in exact `BIGINT` paise with non-80G `ACCOMMODATION_FEE` guardrail (`dec-3`).\n- **Maintenance Auto-Block:** Any active safety/habitability work order immediately blocks that room/bed/hall from both online booking and Front Desk allotment.\n- **Full Auditability:** Every price change, blackout block, approval, booking, cancellation, equipment handover, and maintenance closure writes to `audit_logs`.',
    assumptions:
      '- Existing legacy Zoho `Rooms`, `Beds`, `Dormitory_Master`, `Room_Bookings`, and `sus_accommodation_details` records migrate into this unified schema (`REQ-FD-10`).',
    acceptanceCriteria: [
      {
        given: 'A campus room/bed is configured as `is_online_bookable = true` under a building and floor in `3.5`',
        when: 'An online guest books it on `suct.in` while Front Desk checks walk-in availability for the same dates',
        then: 'Both channels read the exact same live inventory with row-level locks preventing any double-booking',
      },
      {
        given: 'A maintenance work order is opened for Room 204 marking it `Maintenance`',
        when: 'Any online user, event coordinator, or receptionist queries availability for Room 204',
        then: 'Room 204 is excluded automatically across all channels until the repair closes and housekeeping clears `Cleaning`',
      },
    ],
    techNotes:
      'Target backend module: `suct-auth/backend/app/facilities/` (`models.py`, `availability.py`, `booking_service.py`, `maintenance.py`, `router.py`, `public_router.py`), frontend `features/facilities/` + public `/stay` booking route.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FAC-02',
    title: 'Buildings, Floors, Rooms, Dormitories, Halls & Bed Master Catalog',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-FAC-01',
    dependsOn: ['REQ-PLAT-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Facilities, Rooms, Beds, Online Bookings, Resources & Maintenance Schema (ER Diagram)',
    story:
      'Maintain SUCT’s complete physical hierarchy (`Building → Floor → Room / Dormitory / Hall → Bed`) with amenities, photos, accessibility flags, gender rules, occupancy limits, and exact `BIGINT` paise pricing.',
    rules:
      '- **Entity Hierarchy:** `FACILITY_BUILDINGS` (`building_code`, `name`, `campus_zone`, `floor_count`) → `FACILITY_ROOMS` (`room_code`, `floor_no`, `room_category = Room | MenDorm | WomenDorm | OthersDorm | Hall`, `total_beds`, `seating_capacity`, `is_online_bookable`, `requires_approval`, `is_accessible`, `amenities_json`, `photos_s3_keys_json`) → `FACILITY_BEDS` (`bed_no`, `operational_status`).\n- **Exact Money Storage:** `charge_per_bed_paise` and `charge_per_room_paise` stored as `BIGINT` paise (matching `3.7 Finance`).\n- **Unique Codes & Safe Retirement:** Enforce unique `building_code`, `room_code`, and `(room_id, bed_no)`; rooms/beds with booking history can only be set `Inactive`—never hard-deleted.\n- **Photo & Asset Validation:** Room preview photos validated for MIME/magic bytes and size limits prior to storage.',
    assumptions:
      '- Dining hall, auditorium, seminar rooms, and classrooms use `room_category = Hall` with `total_beds = 0` and `seating_capacity > 0`.',
    acceptanceCriteria: [
      {
        given: '`MAGARAGAM_MANAGER` creates Building `MAIN-A`, Room `A-101` (2 beds, AC, wheelchair accessible, online bookable, ₹400/bed), and `Auditorium-1` (capacity 250)',
        when: 'They save the catalog entries',
        then: 'Both rooms persist with exact `BIGINT` paise rates (`40000`), generated beds `B1`/`B2`, and appear cleanly in `3.5`/`3.6`/`3.4` pickers',
      },
      {
        given: 'Room `A-101` has historical bookings',
        when: 'Staff attempts to delete `A-101`',
        then: 'Hard delete is blocked with HTTP 409 instructing the user to mark it `Inactive`',
      },
    ],
    techNotes:
      'Tables: `facility_buildings`, `facility_rooms`, `facility_beds`. Endpoints: `GET/POST/PATCH /api/v1/facilities/buildings`, `/rooms`, `/beds`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FAC-03',
    title: 'Room Pricing Tiers, Event Blackout Blocks & Online Visibility Rules',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-FAC-02',
    dependsOn: ['REQ-PLAT-07'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Facilities, Rooms, Beds, Online Bookings, Resources & Maintenance Schema (ER Diagram)',
    story:
      'Let Trust managers configure Member vs Guest vs Student/Cohort rate tiers, free-stay eligibility rules, festival/event blackout blocks, stay-duration caps, and booking lead-time windows without code deployments.',
    rules:
      '- **Configurable Rate Tiers (`APP_SETTINGS` / tier JSON):** Support distinct exact-paise rates for `Member / Donor`, `General Guest`, `Gurukulam / Thulir Participant` (free or subsidized), and `Volunteer / Staff`.\n- **Blackout Blocks (`FACILITY_BLACKOUTS`):** Block specific rooms/dorms/halls across date ranges for `Annual Day`, `Guru Purnima`, `Sivaratri`, Gurukulam camps, VIP visits, or deep cleaning—immediately hiding them from public online search.\n- **Online Policy Guardrails:** Configure `min_lead_hours`, `max_advance_days` (e.g., 90 days), `max_stay_nights` (e.g., 14 nights), and per-room `requires_approval` (instant confirm vs manager approval queue).\n- **Conflict Alert on New Blackout:** Adding a blackout that overlaps existing `Confirmed` online bookings alerts `MAGARAGAM_MANAGER` immediately rather than silently cancelling stays.',
    assumptions:
      '- Final public vs Member rate tiers and approval defaults are confirmed in Open Decision `dec-5`.',
    acceptanceCriteria: [
      {
        given: '`MAGARAGAM_MANAGER` places a blackout on `WomenDorm-1` for `2026-05-10` to `2026-05-15` (`Gurukulam Refreshment Camp`)',
        when: 'A public guest searches online stay availability for `2026-05-12`',
        then: '`WomenDorm-1` is excluded from public online results while Gurukulam cohort block booking (`3.3`) proceeds normally',
      },
      {
        given: 'A public guest tries to book 30 nights or 180 days ahead when policy caps are `max_stay_nights = 14` and `max_advance_days = 90`',
        when: 'FastAPI validates the booking request',
        then: 'Request is rejected with HTTP 422 explaining the applicable stay-limit rule',
      },
    ],
    techNotes:
      'Table: `facility_blackouts`. Policy keys stored under `scope = MAGARAGAM` in `app_settings` (`REQ-PLAT-07`).',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FAC-04',
    title: 'Self-Service Online Room & Dormitory Booking Portal (suct.in / portal.suct.in)',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-FAC-01',
    dependsOn: ['REQ-FAC-02', 'REQ-PLAT-03', 'REQ-AUTH-05', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Online Room & Dormitory Booking, Payment & Check-In Flow (Sequence)',
    story:
      'Provide a mobile-friendly online room and dormitory booking portal on `suct.in/stay` (public guests via OTP gate) and `portal.suct.in` (logged-in Members/Donors) with live availability search, transparent pricing, optional manager approval, confirmation pass/QR, and direct handoff to `3.6 Front Desk` check-in.',
    rules:
      '- **Search Experience:** Filter by `check_in_date`, `check_out_date`, guest count, gender, category (`Room`, `MenDorm`, `WomenDorm`, `OthersDorm`), and `wheelchair accessible`; display live available bed/room counts, amenities, photos, exact ₹ rate, and approval badge (`Instant Confirm` vs `Approval Required`).\n- **Public Guest & Member Parity:** Logged-in Members auto-prefill profile and see Member rates + past/upcoming bookings under `portal.suct.in`; public guests verify mobile/email via OTP (`REQ-AUTH-05`) and match/create an offline `MEMBERS` record (`REQ-MEM-04`, zero duplicates!).\n- **Unique Booking Pass & QR:** Upon `Confirmed`, issue `RMB-YYYYMMDD-NNNN` with unique `qr_pass_token` delivered via `EN | TA` WhatsApp/SMS/Email (plus campus directions & check-in/out instructions).\n- **Seamless Front Desk Handoff (`REQ-MEM-14`):** Reception scans the booking `qr_pass_token`, OR the guest’s Member ID / QR code / RFID card via `<MemberQuickScanBar />`, to prefill walk-in room bookings OR convert `Confirmed → CheckedIn` in one tap without re-entering guest details.',
    assumptions:
      '- Online booking supports both full private rooms and individual beds inside shared gender-segregated dormitories.',
    acceptanceCriteria: [
      {
        given: 'An unauthenticated visitor opens `/stay` on mobile, searches 2 nights for 1 female guest, verifies OTP, and completes booking',
        when: 'The booking reaches `Confirmed`',
        then: 'Their profile matches/creates a single `MEMBERS` ID, a `RMB-YYYYMMDD-NNNN` booking pass + QR code is sent via WhatsApp/Email, and no portal password setup is forced',
      },
      {
        given: 'The guest arrives at campus reception with their QR pass',
        when: 'Reception scans it in `3.6 Front Desk`',
        then: 'All guest, room/bed, payment, and meal details prefill and check-in completes in 1 click (`Confirmed → CheckedIn`)',
      },
    ],
    techNotes:
      'Public route `/stay` and authenticated route `/portal/bookings`. Endpoints: `GET /api/v1/public/facilities/search`, `POST /api/v1/public/facilities/bookings`, `GET /api/v1/facilities/bookings/mine`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FAC-05',
    title: 'Online Availability Engine, Concurrency Holds & Race-Condition Protection',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Non-Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-FAC-04',
    dependsOn: ['REQ-FAC-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Online Room & Dormitory Booking, Payment & Check-In Flow (Sequence)',
    story:
      'Guarantee zero double-bookings across concurrent online guests, `3.6` Front Desk walk-ins, and `3.3` Gurukulam cohort reservations using exact interval math, DB row-level locking, and expiring payment holds.',
    rules:
      '- **Half-Open Date Interval Math:** Stay dates use `[check_in_date, check_out_date)` so morning checkout and afternoon check-in on the same date never falsely collide.\n- **Transactional Row Locking (`SELECT ... FOR UPDATE`):** Lock target `FACILITY_BEDS` row(s) before inserting `AwaitingApproval`, `AwaitingPayment`, `Confirmed`, or `Booked` bookings; check zero overlap against active bookings and `FACILITY_BLACKOUTS`.\n- **Payment Hold TTL:** Paid online bookings create a `20-minute` (`APP_SETTINGS`) hold (`hold_expires_at`). If `3.7 Finance` does not confirm payment before expiry, a background sweep marks the booking `Expired` and frees the bed automatically.\n- **Sub-Second Search SLA:** Availability search returns in `< 500 ms` p95 across 200+ beds using composite index `(bed_id, status, check_in_date, check_out_date)`.',
    assumptions:
      '- Same-day turnaround stays safe because `3.6` enforces housekeeping `Cleaning` clearance before actual check-in (`REQ-FD-06`).',
    acceptanceCriteria: [
      {
        given: 'An online guest and a Front Desk receptionist simultaneously try to book the last bed in `Room A-101` for `2026-12-28` to `2026-12-30`',
        when: 'Both transactions hit the DB concurrently',
        then: 'Exactly one commits and the other receives HTTP 409 `bed_unavailable` with alternative available options',
      },
      {
        given: 'An online guest starts payment checkout creating a 20-minute hold on `B1`, then closes the browser without paying',
        when: 'The hold expiry worker ticks after 20 minutes',
        then: 'The booking flips to `Expired` and `B1` immediately returns to public availability search',
      },
    ],
    techNotes:
      'Shared availability helper `facilities/availability.py` reused identically by `3.5` online API, `3.6` Front Desk check-in, and `3.3` Gurukulam block booking.',
    owner: 'Surya',
    tags: ['Phase 1', 'NFR'],
  },
  {
    id: 'REQ-FAC-06',
    title: 'Group / Family Stay Requests, Pre-Uploaded ID Proof & Minor Stay Consent',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-FAC-04',
    dependsOn: ['REQ-MEM-12', 'REQ-PLAT-04'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Online Room & Dormitory Booking, Payment & Check-In Flow (Sequence)',
    story:
      'Allow families or visiting groups to book multiple rooms/beds online under one transaction while keeping each occupant linked to their own `member_id`, enforcing gender rules in dormitories, protecting pre-uploaded ID proofs, and requiring guardian consent for minors.',
    rules:
      '- **Separate Occupant Profiles:** Each adult/child occupant keeps their own `ROOM_BOOKINGS` row linked to `member_id` (plus `booked_by_member_id` for the booking organizer), supporting `REQ-MEM-12` minor/shared-phone profiles seamlessly.\n- **Gender-Segregated Dorm Enforcement:** Automatically split mixed-gender family requests across private family rooms OR matching `MenDorm` / `WomenDorm` / `OthersDorm` beds (blocking invalid gender assignments).\n- **Pre-Arrival ID Proof (Encrypted Private S3):** Optional upload (`Aadhaar`, `Driving License`, `Voter ID`, `Passport`) verified via magic bytes & size limits, stored encrypted in private S3 (`pre_id_proof_s3_key`) with masked Aadhaar only—auto-purged after statutory retention if booking is `Rejected`/`Expired`.\n- **Minor Consent & Meal Plan Opt-In:** Any stay including a minor (`< 18`) requires accompanying guardian consent & emergency phone; optional `meal_plan_opt_in` feeds advance meal forecasts into `3.6` Kitchen (`REQ-FD-08`).',
    assumptions:
      '- Original physical ID verification may still be performed by `3.6` reception on arrival per local hospitality regulations.',
    acceptanceCriteria: [
      {
        given: 'A family books 1 male dorm bed and 2 female dorm beds online in one checkout with meal opt-in enabled',
        when: 'All 3 beds pass validation and payment verifies',
        then: '3 linked `ROOM_BOOKINGS` rows share `booked_by_member_id` and `finance_tx_ref`, gender matching succeeds, and Kitchen forecasts reflect 3 expected diners',
      },
      {
        given: 'A booking attempts to place a male adult into `WomenDorm` or upload a spoofed `.exe` renamed `.jpg` ID proof',
        when: 'FastAPI validates the request',
        then: 'Both are rejected with HTTP 422 and zero files persist to S3',
      },
    ],
    techNotes:
      'Columns on `room_bookings`: `booked_by_member_id`, `pre_id_proof_s3_key`, `meal_plan_opt_in`. Reuses magic-byte upload validator from `thulir/uploads`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FAC-07',
    title: 'Online Stay Deposit / Payment, Non-80G Receipt & Approval Gate',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Functional',
    level: 'L3',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-FAC-04',
    dependsOn: ['REQ-FIN-02', 'REQ-FIN-03', 'REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Online Room Booking & Stay Lifecycle (State Diagram)',
    story:
      'Route all online room deposits and stay charges through `3.7 Financial Management` (ICICI Eazypay online or cash/UPI offline) while enforcing non-80G tax compliance (`ACCOMMODATION_FEE`), optional manager approval, and audited free-stay waivers.',
    rules:
      '- **Single Money Owner (`3.7`):** `3.5` never handles gateway signatures or issues independent receipts; online checkout uses `donate.suct.in` / ICICI Eazypay (`REQ-FIN-02`) and records `finance_tx_ref` + synced `payment_status` (`NotRequired | Pending | Verified | Waived | Refunded`).\n- **Non-80G Accommodation Guardrail (`dec-3`):** Mandatory stay fees/deposits default to `is_80g_allowed = false` (`ACCOMMODATION_FEE`), instructing `3.7` to generate a **non-80G receipt**.\n- **Approval Gate First:** For rooms with `requires_approval = true`, request manager approval *before* redirecting the guest to pay—avoiding charging guests whose stay is later declined!\n- **Free / Waived Stays:** Sponsored, volunteer, or hardship stay waivers require `MAGARAGAM_MANAGER` Maker + `HEAD_TRUSTEE` / `TRUSTEE` Checker (`approval_requests`), preserving full `charge_amount_paise` visibility for reporting.',
    assumptions:
      '- Security deposit rules (if collected separately from stay charge) follow Open Decision `dec-5`.',
    acceptanceCriteria: [
      {
        given: 'A guest requests a `requires_approval = true` paid room online',
        when: 'They submit the booking request',
        then: 'Status enters `AwaitingApproval` with NO payment taken yet; payment link dispatches ONLY after `MAGARAGAM_MANAGER` approves, and confirmation QR pass sends once `3.7` verifies payment',
      },
      {
        given: 'A guest pays ₹800 online stay fee (`is_80g_allowed = false`)',
        when: '`3.7 Finance` processes the verified ICICI Eazypay callback',
        then: 'Booking flips to `Confirmed`, a non-80G receipt is issued (80G text omitted), and `finance_tx_ref` links immutably to `ROOM_BOOKINGS`',
      },
    ],
    techNotes:
      'Syncs with `3.7` hooks `on_finance_tx_verified(tx_ref)` and `on_finance_tx_refunded(tx_ref)`. Exact `BIGINT` paise throughout.',
    owner: 'Surya',
    tags: ['Phase 1', 'Compliance'],
  },
  {
    id: 'REQ-FAC-08',
    title: 'Booking Modifications, Cancellations, Reschedules, No-Show & Refund Policy',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-FAC-01',
    dependsOn: ['REQ-FAC-04', 'REQ-FAC-05', 'REQ-FAC-07', 'REQ-AUTHZ-03'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Online Room Booking & Stay Lifecycle (State Diagram)',
    story:
      'Support smooth date/bed modifications, guest self-cancellations, admin cancellations (e.g., maintenance clash), no-show auto-release, and policy-driven refunds/credits routed safely through `3.7 Finance`.',
    rules:
      '- **Modification & Bed Upgrade:** Guests or staff may modify dates/room subject to live `REQ-FAC-05` availability; rate deltas settle or flag refund review via `3.7`.\n- **Guest & Admin Cancellation:** Compute applicable refund tier per Open Decision `dec-5` (e.g., full refund before cutoff, partial inside window, optional convert-to-donation with explicit consent); queue manual refund execution in `3.7` (Step-Up MFA) and release bed immediately.\n- **No-Show Auto-Release:** If a `Confirmed` online guest does not check in past configurable cutoff hour (e.g., `22:00 IST` on `check_in_date`), alert Reception & Guest first, then transition to `NoShow` and free the bed for waitlisted/walk-in guests.\n- **Full Auditability:** Never hard-delete cancelled/no-show bookings; retain reason, actor, timestamp, and financial resolution in `audit_logs`.',
    assumptions:
      '- Specific cutoff hours and partial refund percentages are finalized under Open Decision `dec-5`.',
    acceptanceCriteria: [
      {
        given: 'A guest cancels a `Confirmed` paid online booking prior to the full-refund cutoff',
        when: 'Cancellation executes',
        then: 'Status becomes `Cancelled`, the bed returns immediately to live availability, a refund task queues in `3.7 Finance`, and an `EN | TA` confirmation sends to the guest',
      },
      {
        given: 'A `Confirmed` booking passes `22:00 IST` on arrival day without checking in',
        when: 'The no-show worker ticks',
        then: 'Reception and guest receive an alert before the bed releases as `NoShow` with full audit trail',
      },
    ],
    techNotes:
      'Endpoints: `PATCH /api/v1/facilities/bookings/{id}`, `POST /api/v1/facilities/bookings/{id}/cancel`, `POST /api/v1/facilities/bookings/{id}/no-show`. Linked to `dec-5`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FAC-09',
    title: 'Hall & Venue Reservation Calendar (Events, Meetings & Programmes)',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-FAC-01',
    dependsOn: ['REQ-FAC-02', 'REQ-AUTHZ-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Hall, Venue & Reusable Resource Reservation Flow (Sequence)',
    story:
      'Provide a conflict-free reservation calendar for SUCT halls, auditoriums, seminar rooms, and dining halls supporting `3.4` Events (`Annual Day`, `IT Council Workshop`, `AI Workshop`, `Sivaratri`), `3.3` Programmes (`Gurukulam Refreshment Camp`), and Trust meetings—including setup and teardown buffers.',
    rules:
      '- **Shared Calendar (`HALL_BOOKINGS`):** Displays hourly/daily/monthly timelines across all `room_category = Hall` spaces with color-coded status (`PendingApproval | Reserved | Completed | Cancelled`).\n- **Setup & Teardown Buffer Guard:** Conflict detection checks `[starts_at - setup_buffer_mins, ends_at + teardown_buffer_mins)` plus maintenance/blackout windows so back-to-back events always have turnaround time.\n- **Cross-Area Integration:** Links directly to `3.4` `EVENTS.venue_or_hall_ref` (`REQ-EVT-02`); moving/cancelling an event updates or releases its hall reservation automatically.\n- **Peak-Date Approval:** Reservations on Trust festival/peak dates route through `MAGARAGAM_MANAGER` / `HEAD_TRUSTEE` approval before locking `Reserved`.',
    assumptions:
      '- Outdoor lawn/mandapam spaces can be modeled as `Hall` records with `seating_capacity`.',
    acceptanceCriteria: [
      {
        given: '`Auditorium-1` is reserved for `IT Council Workshop` `10:00–13:00` with 30-min setup & teardown buffers',
        when: 'Another organizer tries to reserve `13:15–15:00`',
        then: 'FastAPI rejects the booking with HTTP 409 naming the conflicting event and teardown buffer ending at `13:30`',
      },
      {
        given: 'An event is cancelled in `3.4`',
        when: 'Cancellation commits',
        then: 'Its linked `HALL_BOOKINGS` slot releases automatically to `Cancelled` and becomes immediately bookable',
      },
    ],
    techNotes:
      'Table: `hall_bookings`. Endpoints: `GET /api/v1/facilities/halls/calendar`, `POST/PATCH /api/v1/facilities/halls/bookings`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FAC-10',
    title: 'Reusable Resources, Equipment & Asset Allocation',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-FAC-01',
    dependsOn: ['REQ-FAC-09'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Hall, Venue & Reusable Resource Reservation Flow (Sequence)',
    story:
      'Track and allocate reusable Trust assets—projectors, PA/audio systems, wireless microphones, folding chairs, tables, tents, and spare bedding sets—preventing double-bookings and capturing issue/return condition checklists.',
    rules:
      '- **Asset Register (`FACILITY_RESOURCES`):** Unique `asset_tag`, name, category, `home_room_id`, and operational status (`Available | Reserved | InUse | Damaged | Maintenance | Retired`).\n- **Conflict-Checked Allocation (`RESOURCE_ALLOCATIONS`):** Reserve equipment alongside `HALL_BOOKINGS` (or standalone programme requests); reject overlapping windows or `Damaged`/`Maintenance`/`Retired` items.\n- **Issue & Return Checklist:** Record `checked_out_by`, `returned_to`, and `return_condition` (`Good | Damaged | Missing`). Marking `Damaged` automatically opens a `MAINTENANCE_WORK_ORDERS` ticket (`REQ-FAC-11`) and blocks reuse until repaired.\n- **Boundary vs Inventory (`3.8`):** Reusable non-consumable assets live here in `3.5`; consumable groceries/stationery/cleaning liquids live in `3.8 Inventory & Procurement`.',
    assumptions:
      '- Bulk identical items (e.g., 200 plastic chairs) may be tracked as grouped quantity-pool records in future if serial tagging is impractical.',
    acceptanceCriteria: [
      {
        given: 'Projector `PRJ-02` is already allocated to `AI Workshop` on Saturday `09:00–13:00`',
        when: 'A Gurukulam coordinator requests `PRJ-02` for `11:00–14:00` on the same Saturday',
        then: 'Allocation fails with HTTP 409 naming the conflicting event and offers other `Available` projectors',
      },
      {
        given: 'A wireless microphone returns marked `Damaged` after `Annual Day`',
        when: 'Staff completes the return checklist',
        then: 'The mic flips to `Maintenance`, blocks future reservations, and auto-creates a work order ticket in `REQ-FAC-11`',
      },
    ],
    techNotes:
      'Tables: `facility_resources`, `resource_allocations`. Endpoints: `GET/POST /api/v1/facilities/resources`, `POST /api/v1/facilities/resources/allocations`, `/return`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FAC-11',
    title: 'Facility Maintenance Requests, Work Orders & Auto-Blocking',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-FAC-01',
    dependsOn: ['REQ-FAC-02', 'REQ-PLAT-04', 'REQ-NOTIF-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Facility Maintenance Work Order & Auto-Blocking Flow (Sequence)',
    story:
      'Enable staff and housekeeping to log plumbing, electrical, AC, furniture, or equipment defects with photos, route work orders to internal technicians or external vendors, auto-block affected rooms/beds/halls from booking, and link repair bills to `3.7 Finance`.',
    rules:
      '- **Work Order Lifecycle (`MAINTENANCE_WORK_ORDERS`):** `Open → InProgress → Completed → Closed`, unique `ticket_no`, `target_type` (`ROOM | BED | HALL | RESOURCE`), `severity` (`LOW | MEDIUM | HIGH | CRITICAL`), encrypted S3 photo, assigned staff/vendor, and completion notes.\n- **Safety Auto-Block:** Any `HIGH`/`CRITICAL` or habitability-impacting defect immediately sets the target room/bed/hall to `Maintenance` (blocking online `REQ-FAC-04` and `3.6` bookings) AND checks/flags any impacted future `Confirmed` bookings for relocation.\n- **Finance Expense Link (`3.7`):** External vendor repair invoices reference `3.7 Finance` expenses/payouts (Maker-Checker above spending limit) and store `cost_paise` for maintenance cost reporting.\n- **Safe Return-to-Service:** Closing a room/bed repair moves status from `Maintenance → Cleaning` (NOT directly `Active`); housekeeping verifies cleanliness before re-opening for guests.',
    assumptions:
      '- `CRITICAL` tickets (e.g., electrical hazard, water leak, fire equipment) alert `MAGARAGAM_MANAGER` and `HEAD_TRUSTEE` immediately.',
    acceptanceCriteria: [
      {
        given: 'Housekeeping logs a `HIGH` AC failure ticket with a photo on `Room A-102` (which has a `Confirmed` online booking in 2 days)',
        when: 'The ticket submits',
        then: '`Room A-102` switches immediately to `Maintenance`, disappears from online search, flags the upcoming booking for manager relocation, and alerts `MAGARAGAM_MANAGER`',
      },
      {
        given: 'The electrician finishes repairing `Room A-102` and manager closes the work order',
        when: 'Status transitions to `Closed`',
        then: 'The room moves to `Cleaning` (not yet bookable) until housekeeping clears it to `Active`',
      },
    ],
    techNotes:
      'Table: `maintenance_work_orders`. Endpoints: `GET/POST/PATCH /api/v1/facilities/maintenance`, `POST /api/v1/facilities/maintenance/{id}/close`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-FAC-12',
    title: 'Facility Utilization, Occupancy, Revenue & Maintenance Analytics',
    area: '3.5 Facility & Resource Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P1 Should',
    status: 'In Review',
    parentId: 'REQ-FAC-01',
    dependsOn: ['REQ-FAC-04', 'REQ-FAC-09', 'REQ-FAC-11', 'REQ-RPT-01'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Facility, Room Management & Online Booking Overview (L1)',
    story:
      'Provide Trust leadership and `MAGARAGAM_MANAGER` live visibility into room/bed occupancy, online vs walk-in vs cohort booking mix, hall/resource utilization, stay revenue vs maintenance cost (`3.7`), and repeat defect trends.',
    rules:
      '- **Core KPIs:** Room/bed occupancy % by building/category, booking source split (`OnlineSelfService | Visitor | GurukulamCohort | Event | Member`), avg length of stay, cancellation & no-show rate, hall hours booked vs idle, and maintenance MTTR + recurring defect hotspots.\n- **Financial Privacy Projection:** Stay fee totals & vendor maintenance spend (from `3.7`) display in exact ₹/paise ONLY to Trustee/Finance/authorized roles; operational managers see occupancy/utilization metrics.\n- **Async Exports:** Export occupancy ledgers, hall utilization, and maintenance logs via `report_export_jobs` with PII masked by default and formula neutralization.',
    assumptions:
      '- Computed via SQL `GROUP BY` aggregates with IST date / Indian FY (`Apr 1 – Mar 31`) presets.',
    acceptanceCriteria: [
      {
        given: '`HEAD_TRUSTEE` opens Facility Analytics for `This FY`',
        when: 'They filter by Building `MAIN-A` and `OnlineSelfService`',
        then: 'Accurate occupancy %, online share, cancellation/no-show rate, stay revenue vs maintenance spend, and drill-down links render',
      },
      {
        given: 'An event coordinator opens hall utilization stats',
        when: 'FastAPI applies RBAC field projection',
        then: 'Hall hours and conflict counts display cleanly while financial maintenance spend and guest PII stay hidden',
      },
    ],
    techNotes:
      'Feeds `3.13 Reporting & Analytics` (`REQ-RPT-01`). Endpoint: `GET /api/v1/facilities/analytics`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
  {
    id: 'REQ-MEM-14',
    title: 'Universal Quick Member Lookup & Scan-to-Load (Member ID / QR / RFID)',
    area: '3.2 People & Relationship Mgmt',
    reqType: 'Functional',
    level: 'L2',
    priority: 'P0 Must',
    status: 'In Review',
    parentId: 'REQ-MEM-01',
    dependsOn: ['REQ-MEM-04', 'REQ-MEM-10', 'REQ-AUTHZ-02'],
    linkedDiagram: 'Core Services vs Shared Services (v2.1)',
    linkedMermaid: 'Universal Member Quick Scan (Member ID / QR / RFID) Across Modules (Sequence)',
    story:
      'Provide ONE shared, ultra-fast Member Lookup & Scan-to-Load component (`Member ID` / `QR Code` / `RFID` / `NFC` / phone fallback) embedded across every operational screen—Thulir Student, Gurukulam, Programmes & Events, Birthday/Anniversary Wishes, Visitor Check-In, Room Booking, Donations, Certificates, and Member 360°—so staff can pull the right person record in under a second with zero duplicate entry.',
    rules:
      '- **Unified Backend Endpoint (`POST /api/v1/members/resolve-scan`):** Accepts `{ input, input_type?, context }` where `input_type` auto-detects `MEMBER_CODE` (`SUCT-MEM-YYYY-NNNN` + legacy `P`/`NP` alias), opaque signed `MEMBER_QR` (`members.qr_token`), `BOOKING_QR` (`room_bookings.qr_pass_token`), `EVENT_PASS_QR`, `RFID_UID` (`member_smart_cards.card_uid`), or `PHONE` fallback.\n- **Embedded Across ALL Key Modules (Shared `<MemberQuickScanBar />`):**\n  1. `THULIR` (`3.3`): Load student profile, status, fee payouts & Events tab (`REQ-THULIR-03`, `REQ-THULIR-18`).\n  2. `GURUKULAM` (`3.3`): Load participant enrolment, camp stay, attendance & guardian links (`REQ-GURUKULAM-10`).\n  3. `EVENT` (`3.3`/`3.4`): Register, mark attendance & view participation (`REQ-EVT-06`).\n  4. `WISHES` (`3.2`): Load DOB, wedding date, consent flags, bereavement pause & wish logs (`REQ-MEM-13`).\n  5. `VISITOR` (`3.6`): Prefill visitor check-in / check-out & gate pass (`REQ-FD-03`).\n  6. `ROOM_BOOKING` (`3.5`/`3.6`): Prefill walk-in booking OR convert `Confirmed` online stay via QR/Member/RFID (`REQ-FAC-04`).\n  7. `DONATION` (`3.7`): Prefill donor name, mobile, email, address ref & PAN/ID-on-file status in `RecordTab` (`REQ-FIN-03`, zero approval flow unchanged!).\n  8. `CERT` (`3.9`) & `MEMBER_360` (`3.2`): Load recipient for certificate issue or unified 360° timeline.\n- **Reader & Device Support:** Works seamlessly with USB-HID keyboard-wedge RFID/barcode scanners (burst-timing + `Enter` suffix detection), tablet/mobile camera QR scanning, WebNFC where supported, and manual keyboard typing.\n- **Security, Status Banners & RBAC Projection:** Opaque `qr_token` carries NO raw phone/Aadhaar; `Lost | Replaced | Deactivated` RFID cards fail immediately (`HTTP 409 card_deactivated` + `SCAN_CARD_REJECTED` audit); `Suspended`/`Deceased`/`is_minor` flags display prominent UI banners; response returns ONLY fields permitted by caller role + `context` (never raw Aadhaar or unauthorized donor totals); rate-limited + audited (`MEMBER_SCAN_RESOLVED`).\n- **Graceful Not-Found Fallback & Latency:** `< 300 ms` p95 DB lookup via indexed `member_code`, `qr_token`, and `card_uid`. If unassigned/not found, offers 1-click *Create Member* (`REQ-MEM-04`) or *Link RFID Card* (`REQ-MEM-10`, authorized roles only) without clearing screen context.',
    assumptions:
      '- Physical RFID cards are optional per member; any member without an RFID card resolves instantly via `SUCT-MEM-*`, digital Member QR (`portal.suct.in`), or phone lookup.',
    acceptanceCriteria: [
      {
        given: 'An authorized staff user opens Thulir Student, Gurukulam, Events, Birthday/Wishes, Visitor Check-In, Room Booking, or Offline Donation Entry',
        when: 'They scan a member’s `SUCT-MEM-*` code, signed Member QR, or active RFID card via `<MemberQuickScanBar />`',
        then: '`POST /api/v1/members/resolve-scan` resolves the person in `< 300 ms` p95, returns ONLY fields authorized for that module context, and prefills/opens the screen automatically with `MEMBER_SCAN_RESOLVED` audited',
      },
      {
        given: 'Someone scans a `Lost` or `Deactivated` RFID card at Reception or Donation desk',
        when: '`resolve-scan` checks `MEMBER_SMART_CARDS`',
        then: 'FastAPI rejects the scan with HTTP 409 `card_deactivated`, writes `SCAN_CARD_REJECTED` to `audit_logs`, displays a prominent alert banner, and blocks automatic form load',
      },
      {
        given: 'A `THULIR_COORDINATOR` scans a member who has unrelated Trust donation history',
        when: 'The scan resolves under `context = THULIR`',
        then: 'Thulir-permitted fields load cleanly while donor totals, raw Aadhaar, and unrelated private remarks stay strictly omitted',
      },
    ],
    techNotes:
      'Backend: `suct-auth/backend/app/members/scan_router.py` (`POST /api/v1/members/resolve-scan`), indexed on `members.member_code`, `members.qr_token`, `member_smart_cards.card_uid`, `room_bookings.qr_pass_token`. Frontend: shared `components/MemberQuickScanBar.tsx`.',
    owner: 'Surya',
    tags: ['Phase 1'],
  },
];

const SPEC_SEED_VERSION = 'suct-specs-reconciled-v70';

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
  "REQ-MEM-09",
  "REQ-MEM-04",
  "REQ-MEM-05",
  "REQ-MEM-06",
  "REQ-MEM-12",
  "REQ-MEM-07",
  "REQ-MEM-13",
  "REQ-MEM-08",
  "REQ-MEM-11",
  "REQ-MEM-10",
  "REQ-MEM-14",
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
  "REQ-THULIR-18",
  "REQ-THULIR-14",
  "REQ-THULIR-04",
  "REQ-THULIR-10",
  "REQ-THULIR-15",
  "REQ-GURUKULAM-01",
  "REQ-GURUKULAM-02",
  "REQ-GURUKULAM-03",
  "REQ-GURUKULAM-04",
  "REQ-GURUKULAM-05",
  "REQ-GURUKULAM-06",
  "REQ-GURUKULAM-07",
  "REQ-GURUKULAM-08",
  "REQ-GURUKULAM-09",
  "REQ-GURUKULAM-10",
  "REQ-GURUKULAM-15",
  "REQ-GURUKULAM-11",
  "REQ-GURUKULAM-14",
  "REQ-GURUKULAM-12",
  "REQ-GURUKULAM-13",
  "REQ-EVT-01",
  "REQ-EVT-02",
  "REQ-EVT-11",
  "REQ-EVT-03",
  "REQ-EVT-04",
  "REQ-EVT-12",
  "REQ-EVT-05",
  "REQ-EVT-10",
  "REQ-EVT-06",
  "REQ-EVT-07",
  "REQ-EVT-08",
  "REQ-EVT-09",
  "REQ-FAC-01",
  "REQ-FAC-02",
  "REQ-FAC-03",
  "REQ-FAC-04",
  "REQ-FAC-05",
  "REQ-FAC-06",
  "REQ-FAC-07",
  "REQ-FAC-08",
  "REQ-FAC-09",
  "REQ-FAC-10",
  "REQ-FAC-11",
  "REQ-FAC-12",
  "REQ-FD-01",
  "REQ-FD-02",
  "REQ-FD-03",
  "REQ-FD-04",
  "REQ-FD-05",
  "REQ-FD-06",
  "REQ-FD-07",
  "REQ-FD-11",
  "REQ-FD-08",
  "REQ-FD-12",
  "REQ-FD-09",
  "REQ-FD-10",
  "REQ-RPT-01",
  "REQ-RPT-03",
  "REQ-RPT-02",
  "REQ-RPT-04",
  "REQ-FIN-01",
  "REQ-FIN-02",
  "REQ-FIN-07",
  "REQ-FIN-08",
  "REQ-FIN-03",
  "REQ-FIN-09",
  "REQ-FIN-04",
  "REQ-FIN-10",
  "REQ-FIN-05",
  "REQ-FIN-11",
  "REQ-FIN-06",
  "REQ-FIN-12",
  "REQ-CERT-01",
  "REQ-CERT-02",
  "REQ-CERT-03",
  "REQ-CERT-04",
  "REQ-CERT-11",
  "REQ-CERT-05",
  "REQ-CERT-06",
  "REQ-CERT-07",
  "REQ-CERT-08",
  "REQ-CERT-09",
  "REQ-CERT-10"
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
