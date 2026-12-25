export const MERMAID_EXAMPLES = [
  {
    id: 'tpl-core-stack',
    level: 'L1',
    parentId: null,
    name: 'SUCT Core Technology Stack & Architecture (Flowchart)',
    code: `flowchart LR
  subgraph Clients["1. Clients"]
    WEB["Web SPA (React + Vite)\\nsuct.in · portal.suct.in\\nadmin.suct.in · donate.suct.in"]
    MOB["Mobile / Tablet PWA\\nMembers & Staff"]
  end

  subgraph Core["2. Identity & API"]
    KC["Keycloak IAM\\nOIDC/PKCE · OTP · TOTP MFA"]
    API["FastAPI Backend\\nRS256 JWKS · RBAC · Maker-Checker"]
  end

  subgraph Services["3. Queue & Shared Services"]
    QUEUE["Async Queue & Worker\\nPython Background Jobs"]
    NOTIF["NotificationService\\nIn-App · Email · SMS · WhatsApp"]
  end

  subgraph Store["4. Data & Gateways"]
    DB[("MariaDB\\nsuct DB + keycloak DB")]
    S3[("AWS S3 (ap-south-1)\\nPrivate Encrypted Docs")]
    GW["External Gateways\\nSMTP · SMS · WhatsApp\\nICICI Eazypay · Zoom · YouTube"]
  end

  WEB -->|PKCE Login| KC
  MOB -->|PKCE Login| KC
  WEB -->|Bearer JWT| API
  MOB -->|Bearer JWT| API

  KC <-->|JWKS & Admin API| API
  KC -->|Persist| DB
  API -->|Read / Write| DB
  API -->|Encrypted Attachments| S3
  API -->|Enqueue| QUEUE
  QUEUE -->|Dispatch| NOTIF
  KC -->|Auth OTP| GW
  NOTIF -->|Send| GW
  API <-->|Payments & Sessions| GW`,
  },
  {
    id: 'tpl-auth-flow',
    level: 'L1',
    parentId: null,
    name: 'Authentication & Recovery Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor U as User (Member / Staff / Trustee)
  participant SPA as React SPA (suct-auth frontend)
  participant API as FastAPI SUCT Identity Service
  participant DB as Database (members, sessions, audit_logs)
  participant NOTIF as NotificationService (Email / SMS / WA)

  Note over U,SPA: Public Thulir routes (/thulir/apply, /thulir/status) bypass login completely
  U->>SPA: Open protected route (/app, /admin, /thulir)
  SPA->>API: POST /auth/sso (HttpOnly suct_sso cookie)
  alt No active SSO session (204)
    SPA->>SPA: Redirect to /login (PKCE S256)
    alt Password Sign-In
      U->>API: POST /auth/login (bcrypt + timing-oracle guard, 5 fails -> 300s lock)
    else Passwordless OTP Sign-In (SMS / verified Email)
      U->>API: POST /auth/otp/request (3/10m, 60s cooldown, uniform 202)
      U->>API: POST /auth/otp/verify
    else Registration / Reset / Recovery
      U->>API: POST /auth/register | /password/forgot | /recovery/request
    end
    opt Privileged Role (HEAD_TRUSTEE / TRUSTEE / SYSTEM_ADMIN / FINANCE_ADMIN / AUDITOR)
      API-->>SPA: Require TOTP MFA (or 8-char backup recovery code)
      U->>API: POST /auth/login/mfa (single-use 30s step check)
    end
    API-->>SPA: Auth Code (120s TTL) -> POST /auth/token (PKCE verify)
    API-->>SPA: RS256 Access (600s) + Rotating Refresh (12h abs / 30m idle) + suct_sso cookie
  end
  SPA->>SPA: Keep tokens in JS memory only (BroadcastChannel sync across tabs)
  SPA->>API: API Request (Bearer RS256 JWT)
  API->>API: Validate RS256, iss, aud=suct-api, sub, sid
  API->>DB: Verify is_active, tv, iat >= token_valid_after & session active (0s cutoff)
  opt Critical Action (Step-Up Required)
    API-->>SPA: HTTP 403 step_up_required (auth_time > 300s or missing totp amr)
    SPA->>API: POST /auth/step-up (password + TOTP via StepUpModal)
    API-->>SPA: Fresh Access Token (new auth_time)
  end
  API->>NOTIF: Enqueue security alerts (lockout, MFA, reset, contact change)
  API-->>SPA: Return authorized response`,
  },
  {
    id: 'tpl-config-er',
    level: 'L2',
    parentId: 'tpl-core-stack',
    name: 'System Configuration & Notification Templates Schema (ER Diagram)',
    code: `erDiagram
  MASTER_LOCATIONS ||--o{ MASTER_LOCATIONS : "parent_id (Country -> State -> District -> City)"
  MASTER_LOCATIONS ||--o{ MEMBERS : "standardized geo lookup"
  MASTER_LOCATIONS ||--o{ THULIR_APPLICATIONS : "Indian State & District"
  MASTER_LOCATIONS ||--o{ THULIR_ALUMNI_EMPLOYMENT : "global Country/State/City"

  MEMBERS ||--o{ APP_SETTINGS : "updated_by"
  MEMBERS ||--o{ NOTIFICATION_TEMPLATES : "updated_by"
  APP_SETTINGS ||--o{ AUDIT_LOGS : "logs before/after change"
  NOTIFICATION_TEMPLATES ||--o{ NOTIFICATION_LOGS : "renders template_key + channel"

  MASTER_LOCATIONS {
    bigint(20) id PK
    bigint(20) parent_id FK "Nullable self-FK (Country->State->District->City)"
    enum location_type "COUNTRY | STATE | DISTRICT | CITY"
    varchar(20) code UK "e.g. IN, IN-TN, IN-TN-CHE"
    varchar(100) name "Canonical name (prevents spelling drift)"
    varchar(8) phone_dial_code "Optional e.g. +91"
    boolean is_active "1=Selectable in UI"
  }
  APP_SETTINGS {
    bigint(20) id PK
    enum scope "GLOBAL | THULIR | GURUKULAM | SPIRITUAL | AMUTHA_BHOJANAM | KOSALAI | FINANCE | MAGARAGAM | NOTIFICATIONS"
    varchar(80) config_key UK "e.g. thulir.intake_cycle, thulir.sla_rules, notif.quiet_hours"
    json value_json "Runtime policies, dropdown arrays, EN+TA consent text"
    boolean is_sensitive "Mask in UI & audit logs"
    varchar(255) description
    bigint(20) updated_by FK "-> MEMBERS.id"
    timestamp updated_at
  }
  NOTIFICATION_TEMPLATES {
    bigint(20) id PK
    varchar(80) template_key "e.g. thulir_app_submitted, thulir_sla_reminder, donation_80g"
    varchar(50) management_area "e.g. 3.3 Thulir, 3.4 Finance, 5. Shared"
    enum channel "IN_APP | PUSH | EMAIL | SMS | WHATSAPP"
    enum language "EN | TA"
    varchar(160) subject_template "Email / Push title with {{vars}}"
    text body_template "Bilingual body with {{vars}}"
    varchar(64) dlt_template_id "India TRAI DLT Template ID for SMS"
    varchar(80) whatsapp_template_name "Meta approved WA template name"
    boolean is_transactional_mandatory "1=Bypass marketing opt-out (REQ-NOTIF-04)"
    boolean is_active "1=Enabled"
    bigint(20) updated_by FK "-> MEMBERS.id"
    timestamp updated_at
  }
  MEMBERS {
    bigint(20) id PK
    varchar(24) member_code UK
    varchar(15) primary_phone UK
  }
  THULIR_APPLICATIONS {
    bigint(20) id PK
    varchar(32) application_no UK
    varchar(60) res_state
    varchar(60) res_district
  }
  THULIR_ALUMNI_EMPLOYMENT {
    bigint(20) id PK
    varchar(24) thulir_id FK
    varchar(60) country
    varchar(60) state
    varchar(60) city
  }
  NOTIFICATION_LOGS {
    bigint(20) id PK
    bigint(20) member_id FK
    varchar(80) template_key
    enum channel "IN_APP | PUSH | EMAIL | SMS | WHATSAPP"
    enum status "queued | sent | delivered | failed"
  }
  AUDIT_LOGS {
    bigint(20) id PK
    bigint(20) actor_member_id FK
    varchar(80) action "CONFIG_UPDATED | TEMPLATE_UPDATED"
    varchar(50) entity_type
    varchar(64) entity_id
  }`,
  },
  {
    id: 'tpl-authz-flow',
    level: 'L1',
    parentId: null,
    name: 'Authorization & Maker-Checker Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor M as Maker (<PROG>_LEAD / FINANCE_ADMIN / MAGARAGAM_MANAGER / CONTENT_COMMS / SYSTEM_ADMIN)
  actor C as Checker (HEAD_TRUSTEE / TRUSTEE)
  participant API as FastAPI RBAC & Approval API
  participant DB as MariaDB (members, approval_requests, audit_logs)
  participant KC as Keycloak IAM
  participant QUEUE as Async Queue & Worker
  participant NOTIF as NotificationService

  M->>API: Call protected endpoint (Bearer RS256 JWT)
  API->>API: Validate RS256 JWT & read realm_access.roles (incl. <PROG>_LEAD / <PROG>_COORDINATOR)
  API->>DB: Verify members.is_active=true & jwt.iat >= token_valid_after (0s cutoff)
  alt Unauthorized role or programme_scope mismatch
    API->>DB: Append 403 denial to immutable audit_logs
    API-->>M: HTTP 403 Forbidden
  else Standard authorized action (within role & scope)
    API->>DB: Execute domain action & append audit_logs
    API-->>M: HTTP 200 OK
  else Sensitive action (Role Grant/Revoke / Payout / Enrolment / Merge / Trustee Deactivate)
    API->>API: Guard target_member_id != actor_member_id (no self-escalation)
    API->>DB: Insert approval_requests (status=PENDING, maker_id)
    API->>QUEUE: Enqueue Checker notification
    QUEUE->>NOTIF: Notify Checker(s) of pending approval
    API-->>M: HTTP 202 Pending Approval
    C->>API: Submit Approval (Step-Up auth_time <= 300s & TOTP acr)
    API->>API: Enforce maker_id != checker_id (no self-approval)
    API->>DB: Update approval_requests + append immutable audit_logs
    opt Role Grant / Revoke / Trustee Deprovisioning
      API->>DB: Commit token_valid_after=now() (and is_active=false if suspended)
      API->>KC: Assign/remove realm role or disable user + revoke sessions
      API->>QUEUE: Enqueue Role-Change / Deactivation Security Notice
      QUEUE->>NOTIF: Notify affected user & Maker
    end
    API-->>C: Action finalized & audited (HTTP 200 OK)
  end`,
  },
  {
    id: 'tpl-domain-map',
    level: 'L2',
    parentId: 'tpl-core-stack',
    name: 'SUCT Domain & Portal Map',
    code: `flowchart LR
  PUB["Public Visitors\\nNo Login Needed"] --> WEB1["suct.in\\nTrust & 5 Programme Pages"]
  PUB --> WEB2["sathyaunarsabha.org\\nSabha Public Website"]
  PUB --> DON["donate.suct.in\\ndonate.sathyaunarsabha.org"]

  MEM["Members & Students\\nPhone OTP / Password"] --> PORTAL["portal.suct.in\\nOwn Donations, 80G & Programme Tabs"]
  STAFF["Staff, Leads & Trustees\\nLogin + TOTP MFA"] --> ADM["admin.suct.in\\nRole-Based Operations & Approvals"]

  PORTAL -->|OIDC + PKCE| KC["auth.suct.in\\nKeycloak SSO"]
  ADM -->|OIDC + PKCE| KC
  DON -->|Optional Login| KC
  WEB2 -.->|Login Redirect| PORTAL

  WEB1 -->|Public API| API["FastAPI Backend\\nCORS Allowlist + RS256 JWKS"]
  DON -->|Eazypay / API| API
  PORTAL -->|Bearer JWT| API
  ADM -->|Bearer JWT| API`,
  },
  {
    id: 'tpl-role-hierarchy',
    level: 'L2',
    parentId: 'tpl-authz-flow',
    name: 'SUCT Roles & Responsibilities',
    code: `flowchart LR
  ROOT["SUCT Roles & Responsibilities"]

  ROOT --> GOV["Governance & Audit\\n(MFA Required)"]
  GOV --> HT["Head Trustee\\nFinal Approver & Full Read"]
  GOV --> TR["Trustee\\nBoard Approver & Full Read"]
  GOV --> SA["System Admin\\nLogins, Backups & Tech Only"]
  GOV --> AUD["Auditor\\nRead-Only Finance & Audit Logs"]

  ROOT --> FIN["Finance"]
  FIN --> FA["Finance Admin\\nDonations, 80G & Payout Maker"]
  FIN --> FASS["Finance Assistant\\nManual Cash / UPI Receipts"]

  ROOT --> OPS["Campus & Website"]
  OPS --> MM["Magaragam Manager\\nFront Desk, Rooms, Stock, Members"]
  OPS --> CC["Content & Comms\\nsuct.in, Archive & Alerts"]

  ROOT --> PRG["5 Programmes\\nThulir · Gurukulam · Spiritual\\nAmutha Bhojanam · Kosalai"]
  PRG --> PL["Programme Lead\\nFull Programme & Approval Maker"]
  PRG --> PC["Programme Coordinator\\nAssigned Students / Tasks Only"]
  PRG --> PFV["Thulir Field Visitor\\nScoped 1-Time Visit Evaluation"]
  PRG --> PS["Student / Participant\\nOwn Portal & Certificates"]

  ROOT --> PUB["Members & Volunteers"]
  PUB --> MEM["Member / Donor\\nOnline Donations, 80G & Events"]
  PUB --> VOL["Volunteer (No Login)\\nGeneral WhatsApp / SMS Alerts Only"]`,
  },
  {
    id: 'tpl-member-lifecycle',
    level: 'BA',
    parentId: null,
    name: 'SUCT Member & Role Lifecycle (BA State Diagram)',
    code: `stateDiagram-v2
  [*] --> OfflineMember: Walk-in / Cash Donor / Volunteer / Young Child
  [*] --> Applicant: Submits on suct.in/thulir (No Keycloak or Member ID)
  [*] --> PortalMember: Donor / Member Self-Registers (Phone OTP)

  OfflineMember --> PortalMember: First Login (Same Member ID Linked)
  PortalMember --> Applicant: Existing Member Applies for Thulir / Gurukulam
  Applicant --> ProgrammeStudent: Enrolled (Creates/Links Member ID + Keycloak Role + Programme ID)
  Applicant --> [*]: Rejected (Stays in Applications Only, members & Keycloak clean)
  ProgrammeStudent --> PortalMember: Thulir / Gurukulam Completed
  ProgrammeStudent --> StaffOrTrustee: Grows Up & Takes Staff / Trustee Role
  PortalMember --> StaffOrTrustee: Staff / Coordinator / Lead / Trustee Role Granted

  StaffOrTrustee --> PortalMember: Staff Role Offboarded (Keeps Member Access)
  StaffOrTrustee --> Suspended: Full Account Suspension (Audit Kept)
  PortalMember --> Deactivated: Member Closes Account (80G & Audit Kept)

  Deactivated --> [*]
  Suspended --> [*]`,
  },
  {
    id: 'tpl-member-er',
    level: 'L2',
    parentId: 'tpl-member-lifecycle',
    name: 'Member, Roles & Cross-Programme Schema (ER Diagram)',
    code: `erDiagram
  MEMBERS ||--o| KEYCLOAK_IAM_ROLES : "links keycloak_sub (0..1)"
  MEMBERS ||--o{ MEMBER_RELATIONSHIPS : "Member-to-Member graph"
  MEMBERS ||--o{ MEMBER_ASSOCIATIONS : "Member-to-Any-Area composite link"
  MEMBERS ||--o{ MEMBER_VOLUNTEER_ACTIVITIES : "seva & volunteering tags"
  MEMBERS ||--o{ DONATIONS : "3.4 Finance & 80G"
  MEMBERS ||--o| THULIR_STUDENTS : "3.3 Thulir scholar (0..1)"
  MEMBERS ||--o{ GURUKULAM_ENROLLMENTS : "3.3 Gurukulam"
  MEMBERS ||--o{ SPIRITUAL_PARTICIPATIONS : "3.3 Spiritual"
  MEMBERS ||--o{ AMUTHA_BHOJANAM_PARTICIPATIONS : "3.3 Amutha Bhojanam"
  MEMBERS ||--o{ KOSALAI_SEVA_LOGS : "3.3 Kosalai"
  MEMBERS ||--o{ MAGARAGAM_VISITS_BOOKINGS : "3.5-3.6 Campus & Rooms"
  MEMBERS ||--o{ APPROVAL_REQUESTS : "3.1 Maker-Checker"
  MEMBERS ||--o{ NOTIFICATION_LOGS : "5. NotificationService"
  MEMBERS ||--o{ USER_PUSH_TOKENS : "5. Push Devices"
  MEMBERS ||--o{ AUDIT_LOGS : "3.14 Compliance & Audit"

  MEMBERS {
    bigint(20) id PK "Single Source of Truth (1 Human = 1 ID)"
    varchar(24) member_code UK "SUCT-MEM-YYYY-NNNN"
    char(36) unique_uuid UK "UUIDv4 external ref"
    varchar(64) keycloak_sub UK "NULL for offline/non-login"
    varchar(50) first_name "1-50 chars"
    varchar(50) last_name "1-50 chars"
    enum gender "Male | Female | Transgender"
    date dob "YYYY-MM-DD"
    varchar(15) primary_phone UK "E.164 +91XXXXXXXXXX"
    varchar(15) alternate_phone "Optional E.164 +91"
    varchar(100) email UK "NULL if omitted"
    text res_address_enc "AES-256-GCM encrypted"
    varchar(60) res_state "Indian State/UT"
    varchar(60) res_district "Indian District"
    char(6) res_pincode "6-digit PIN"
    varchar(16) aadhaar_masked "XXXX-XXXX-1234"
    char(64) aadhaar_hmac UK "HMAC-SHA256 blind index"
    boolean is_volunteer "1=Eligible for seva alerts"
    json communication_preferences "Channel opt-in/out"
    boolean is_active "0s revocation cutoff"
    datetime token_valid_after "UTC JWT iat cutoff"
    timestamp created_at
    timestamp updated_at
  }
  KEYCLOAK_IAM_ROLES {
    varchar(64) keycloak_sub PK "External Keycloak OIDC sub (No MariaDB table)"
    json realm_access_roles "Composite multi-role: TRUSTEE, FINANCE_ADMIN, THULIR_*, KOSALAI_*, MEMBER"
    boolean totp_mfa_enabled "Required for privileged roles"
  }
  MEMBER_RELATIONSHIPS {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    bigint(20) related_member_id FK "-> MEMBERS.id"
    enum relationship_type "PARENT_OF | CHILD_OF | SPOUSE_OF | SIBLING_OF | GUARDIAN_OF | MENTOR_OF | REFEREE_OF | EMERGENCY_CONTACT"
    varchar(40) scope_area "Optional: TRUST | THULIR | GURUKULAM | KOSALAI | NULL"
    boolean is_active "1=Active relationship"
    varchar(255) notes "Optional context"
    bigint(20) created_by FK "-> MEMBERS.id"
    timestamp created_at
  }
  MEMBER_ASSOCIATIONS {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    varchar(50) management_area "Any of 14 Areas (e.g. 3.1 Trust, 3.3 Thulir, 3.3 Kosalai, 3.4 Finance)"
    enum association_type "TRUSTEE | STAFF | LEAD | COORDINATOR | VOLUNTEER | STUDENT | PARTICIPANT | DONOR | VISITOR | GUEST | MENTOR"
    varchar(40) entity_type "Optional target table (e.g. THULIR_STUDENTS, DONATIONS)"
    varchar(64) entity_id "Optional target record ID"
    boolean is_active "1=Active association"
    datetime started_at
    datetime ended_at "NULL if ongoing"
  }
  MEMBER_VOLUNTEER_ACTIVITIES {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    enum activity_code "THULIR_FIELD_VISIT | KOSALAI_SEVA | SPIRITUAL_SEVA | AMUTHA_BHOJANAM_SEVA | GURUKULAM_SUPPORT | EVENT_SUPPORT"
    boolean is_active "1=Active volunteer"
    bigint(20) assigned_by FK "-> MEMBERS.id"
    datetime assigned_at
  }
  DONATIONS {
    bigint(20) id PK
    varchar(32) receipt_no UK "80G Receipt No"
    bigint(20) member_id FK "-> MEMBERS.id"
    decimal_12_2 amount_inr "INR > 0"
    enum payment_mode "EAZYPAY | UPI | BANK | CASH"
    boolean is_80g_eligible
    varchar(16) pan_masked "Masked PAN if 80G"
    enum status "PENDING | VERIFIED | REFUNDED"
    datetime donated_at
  }
  THULIR_STUDENTS {
    varchar(24) thulir_id PK
    bigint(20) member_id UK "1:1 FK -> MEMBERS.id"
    bigint(20) application_id UK
    enum status "7-state ThulirStudentStatus"
    date enrolled_date
  }
  GURUKULAM_ENROLLMENTS {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    varchar(30) batch_code
    enum role_type "STUDENT | COORDINATOR | LEAD"
    enum status "ACTIVE | COMPLETED | WITHDRAWN"
    datetime enrolled_at
  }
  SPIRITUAL_PARTICIPATIONS {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    varchar(40) program_code
    enum participation_type "ATTENDEE | SPEAKER | COORDINATOR"
    datetime attended_at
  }
  AMUTHA_BHOJANAM_PARTICIPATIONS {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    varchar(40) drive_code
    enum role_type "DONOR | VOLUNTEER | COORDINATOR"
    datetime served_at
  }
  KOSALAI_SEVA_LOGS {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    varchar(40) seva_type "GAUSHALA_SEVA | FEEDING | MAINTENANCE"
    date seva_date
  }
  MAGARAGAM_VISITS_BOOKINGS {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    varchar(60) visit_purpose
    varchar(30) room_code "Optional room booking"
    datetime check_in_at
  }
  APPROVAL_REQUESTS {
    bigint(20) id PK
    varchar(40) action_type "ROLE_GRANT | MEMBER_MERGE | PAYOUT | ENROLMENT"
    bigint(20) maker_member_id FK "-> MEMBERS.id"
    bigint(20) checker_member_id FK "!= maker_member_id"
    enum status "PENDING | APPROVED | REJECTED"
    datetime decided_at
  }
  NOTIFICATION_LOGS {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    enum channel "IN_APP | PUSH | EMAIL | SMS | WHATSAPP"
    varchar(80) template_key
    enum status "queued | sent | delivered | failed"
    timestamp created_at
  }
  USER_PUSH_TOKENS {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    varchar(255) device_token
    enum platform "ANDROID | IOS | WEB"
    boolean is_active
  }
  AUDIT_LOGS {
    bigint(20) id PK
    bigint(20) actor_member_id FK "-> MEMBERS.id"
    varchar(80) action
    varchar(50) entity_type
    varchar(64) entity_id
    timestamp created_at
  }`,
  },
  {
    id: 'tpl-ba-approvals',
    level: 'BA',
    parentId: 'tpl-authz-flow',
    name: 'SUCT Maker-Checker Business Approvals (BA View)',
    code: `flowchart LR
  M1["Finance Admin\\nExpense Payouts"] --> REQ["Pending Approval\\n(Maker cannot self-approve)"]
  M2["Programme Lead\\nEnrolments & Scholarships"] --> REQ
  M3["Magaragam Manager\\nPurchase Orders & Member Merges"] --> REQ
  M4["Content & Comms\\nsuct.in Website Publishing"] --> REQ
  M5["System Admin\\nPrivileged Role Changes"] --> REQ

  REQ --> CHK["Head Trustee or Designated Trustee\\nReviews & Approves / Rejects"]
  CHK --> DONE["Action Finalized\\nAudit Log Recorded + Alert Sent"]`,
  },
  {
    id: 'tpl-thulir-l1-overview',
    level: 'L1',
    parentId: null,
    name: 'Thulir Scholarship End-to-End Overview (L1)',
    code: `flowchart TD
  subgraph S1["1. Public Application (/thulir/apply — No Login)"]
    APP["Applicant verifies Mobile/Email OTP\\nFills 4-Step Wizard + Uploads Docs (30-day Saved draft)\\nPreview + Bilingual Terms -> Submits"]
  end

  subgraph S2["2. Tracking & Recruitment Review (/thulir/status & /thulir)"]
    TRK["Coordinator Screens & Verifies Docs (return for correction loop)\\nTHULIR_FIELD_VISITOR Submits Evaluation (1-Time Link)\\nInterview Scheduled & Notes Recorded\\nLead Final Decision: Accept / Waitlist / Not Accepted"]
  end

  subgraph S3["3. Accepted Scholar & Fee Disbursement"]
    ACC["Accepted -> Member ID + thulir_id + THULIR_STUDENT\\nColleges, Fee Schedule & Disbursements"]
  end

  subgraph S4["4. Graduation & Alumni Network"]
    ALM["Completed -> JobSearch -> Working\\nCountry / State / City / Skills & Mentorship"]
  end

  S1 -->|"Status: Submitted (trackerToken handoff)"| S2
  S2 -->|"Lead Decision: Accepted"| S3
  S3 -->|"Course Completed"| S4`,
  },
  {
    id: 'tpl-thulir-roles',
    level: 'L2',
    parentId: 'tpl-thulir-l1-overview',
    name: 'Thulir & Programme Roles & Responsibilities (L2)',
    code: `flowchart LR
  ROOT["Thulir Programme Roles"]

  ROOT --> PRG["Portal Thulir Roles\\n(DB-backed RBAC)"]
  PRG --> TL["THULIR_LEAD\\nFull Thulir Ops, Screening, Field Visit, Interview\\nWaitlist & Final Decision (Accept / Not Accepted)"]
  PRG --> TC["THULIR_COORDINATOR\\nScreen, Shortlist, Return for Correction\\nSchedule Visit, Assign Visitors & Proxy Updates"]
  PRG --> FV["THULIR_FIELD_VISITOR\\nScoped to Assigned FieldVisitScheduled Apps\\n1-Time Link Evaluation -> 410 Gone"]
  PRG --> TS["THULIR_STUDENT\\nUnlocked After Accepted\\nOwn Record, Colleges, Fees, Receipts & Alumni"]

  ROOT --> PUB["Public Applicant (No Member Login)"]
  PUB --> APP["Applicant (/thulir/apply & /thulir/status)\\nOTP Gate -> 4-Step Wizard + Docs\\nTracks, Re-uploads, Edits & Withdraws (Withdrawn)"]

  ROOT --> CROSS["Cross-Cutting Governance & Finance\\n(MFA Required)"]
  CROSS --> FA["FINANCE_ADMIN\\nFee Disbursements & Reconciliation"]
  CROSS --> AUD["AUDITOR (Read-Only)\\nAudits Ledgers, Receipts & Logs"]
  CROSS --> SA["SYSTEM_ADMIN\\nAccount Deactivation, RBAC & Legacy Import"]`,
  },
  {
    id: 'tpl-thulir-app-state',
    level: 'L2',
    parentId: 'tpl-thulir-l1-overview',
    name: 'Thulir Application Process (Recruitment State Flow)',
    code: `stateDiagram-v2
  [*] --> Draft: OTP verified on /thulir/apply (30-day Saved draft)
  Draft --> Submitted: 4-step wizard + Aadhaar + Terms submitted (trackerToken issued)
  Submitted --> Shortlisted: Coordinator/Lead screens & verifies documents
  Shortlisted --> FieldVisitScheduled: Coordinator assigns THULIR_FIELD_VISITOR (1-time link)
  FieldVisitScheduled --> FieldVisited: Visitor evaluation submitted or Coordinator proxy log
  FieldVisited --> InterviewScheduled: Coordinator/Lead sets panel, slot & mode
  InterviewScheduled --> Interviewed: Interview completed with structured notes
  Interviewed --> Waitlisted: Lead waitlists (ranked)
  Interviewed --> Accepted: Lead accepts -> member, thulir_id + THULIR_STUDENT provisioned
  Waitlisted --> Accepted: Seat opens -> Lead accepts

  Submitted --> NotAccepted: Staff rejects (no Trustee confirmation)
  Shortlisted --> NotAccepted: Staff rejects
  FieldVisitScheduled --> NotAccepted: Staff rejects
  FieldVisited --> NotAccepted: Staff rejects
  InterviewScheduled --> NotAccepted: Staff rejects
  Interviewed --> NotAccepted: Lead rejects
  Waitlisted --> NotAccepted: Lead rejects

  Submitted --> Withdrawn: Applicant withdraws via /thulir/status
  Shortlisted --> Withdrawn: Applicant withdraws
  FieldVisitScheduled --> Withdrawn: Applicant withdraws
  FieldVisited --> Withdrawn: Applicant withdraws
  InterviewScheduled --> Withdrawn: Applicant withdraws
  Interviewed --> Withdrawn: Applicant withdraws
  Waitlisted --> Withdrawn: Applicant withdraws

  Accepted --> [*]: Terminal — Accepted
  NotAccepted --> [*]: Terminal — Not Accepted (we reject)
  Withdrawn --> [*]: Terminal — Withdrawn (applicant withdraws)
  note right of Accepted
    Simplified flow: no Recommendation, Trustee approval, or Offer Acceptance steps
  end note`,
  },
  {
    id: 'tpl-thulir-app-notif',
    level: 'L3',
    parentId: 'tpl-thulir-app-state',
    name: 'Thulir Application End-to-End Notification Flow (L3 Sequence)',
    code: `sequenceDiagram
  autonumber
  actor APP as Applicant (suct.in/thulir & /status)
  actor TC as THULIR_COORDINATOR
  actor FV as THULIR_FIELD_VISITOR (Keycloak Role)
  actor TL as THULIR_LEAD / HEAD_TRUSTEE
  participant API as FastAPI + SLA Worker
  participant NOTIF as NotificationService (Push/WA/SMS/Email/In-App)

  APP->>API: Fill 5 Tabs + Docs + Verify Phone OTP at Submit (Submitted)
  API->>NOTIF: Enqueue application_received + Application No + /thulir/status link
  NOTIF-->>APP: WA / SMS / Email with Application No & Tracker link
  NOTIF-->>TC: Alert new verified application ready for screening

  opt Stalled on Applicant (Missing Docs Past SLA)
    API->>API: Re-verify status == Submitted & check cooldown
    API->>NOTIF: Enqueue applicant_docs_reminder (/thulir/status + App No + OTP)
    NOTIF-->>APP: Remind to upload pending documents
  end

  TC->>API: ShortList & Assign THULIR_FIELD_VISITOR (FieldVisitScheduled)
  API->>API: Mint 1-time token per assigned_member_id (state == FieldVisitScheduled)
  API->>NOTIF: Enqueue field_visit_assigned
  NOTIF-->>APP: Notify home visit scheduled (Tracker shows In Progress)
  NOTIF-->>FV: Send unique 1-time URL via WhatsApp / SMS / Push

  opt THULIR_FIELD_VISITOR Evaluates via Unique URL
    FV->>API: Open URL -> Keycloak Login (THULIR_FIELD_VISITOR, member_id match)
    API-->>FV: Show single application (read-only) + Evaluation Form
    FV->>API: Submit Field Visit Evaluation
    API->>API: Burn token (used_at = now) & save evaluation
    Note over FV,API: Link returns 410 Gone after submit or stage exit
  end

  opt Stalled on Field Visitor or Coordinator (Past SLA)
    API->>API: Re-verify live stage & reminder_count < max
    API->>NOTIF: Enqueue pending_action_reminder
    NOTIF-->>FV: Remind THULIR_FIELD_VISITOR
    NOTIF-->>TC: Remind Coordinator (escalate to THULIR_LEAD if max reached)
  end

  TC->>API: Log FieldVisited -> Schedule Interview -> Interviewed / Waitlisted
  API->>NOTIF: Enqueue interview_or_waitlist_update
  NOTIF-->>APP: Interview invite / Waitlist notice (In Progress)
  NOTIF-->>TL: Notify candidate ready for final decision

  alt Recommended -> Approved -> Enrolled (THULIR_LEAD Maker + HEAD_TRUSTEE Checker)
    TL->>API: Approve Recommendation -> Finalize Enrollment (thulir_id + THULIR_STUDENT)
    API->>NOTIF: Enqueue thulir_approved (portal.suct.in unlocked)
    NOTIF-->>APP: Congratulation + thulir_id + portal.suct.in access
  else Rejected (Any pre-Enrolled stage)
    TL->>API: Reject with mandatory rejection_reason
    API->>NOTIF: Enqueue thulir_rejected
    NOTIF-->>APP: Polite decision notice + Tracker shows Rejected
  end`,
  },
  {
    id: 'tpl-thulir-student-state',
    level: 'L2',
    parentId: 'tpl-thulir-l1-overview',
    name: 'Thulir Student Lifecycle (Studying to Working)',
    code: `stateDiagram-v2
  [*] --> Studying: Enrolled (Receives SUCT Scholarship Payouts)
  Studying --> StudyingSelfFunded: Student funds own study (No SUCT Payout)
  StudyingSelfFunded --> Studying: Scholarship resumed
  Studying --> OnHold: Temporary pause
  OnHold --> Studying: Resumed
  Studying --> Discontinued: Dropped out
  StudyingSelfFunded --> Discontinued: Dropped out
  Studying --> Completed: Course / Degree finished
  StudyingSelfFunded --> Completed: Course / Degree finished
  Completed --> JobSearch: Seeking employment
  JobSearch --> Working: Employed (Alumni Donor / Volunteer / Trustee)
  Completed --> Working: Directly employed
  Discontinued --> [*]
  Working --> [*]`,
  },
  {
    id: 'tpl-thulir-fee-flow',
    level: 'L2',
    parentId: 'tpl-thulir-l1-overview',
    name: 'Thulir College, Fee Forecast & Payout Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor S as THULIR_STUDENT (portal.suct.in)
  actor TC as THULIR_COORDINATOR / LEAD
  actor FA as FINANCE_ADMIN (Maker)
  actor HT as HEAD_TRUSTEE / TRUSTEE (Checker)
  participant API as FastAPI + Forecast Engine
  participant DB as MariaDB (enrollments, semesters, fee_items)
  participant NOTIF as NotificationService

  S->>API: Add College/Degree (or TC Proxy) & expected semester fees
  API->>DB: Save enrollment + fee_items & recalculate Trust Forecast
  S->>API: Upload Semester N fee demand + prior receipt (or TC Proxy)
  TC->>API: Verify Semester N docs & receipt (unlocks payout)
  FA->>API: Initiate Payout (payee = STUDENT or COLLEGE)
  HT->>API: Approve Payout (Step-Up MFA, maker != checker)
  API->>DB: Record payout & update Forecast (Committed vs Disbursed)
  API->>NOTIF: Notify Student of fee release
  opt Missing Receipt / Semester Update Past Deadline
    API->>DB: Pause payouts (OnHold) + create Termination Review
    API->>NOTIF: Alert THULIR_COORDINATOR (never auto-Discontinued)
    alt Coordinator cancels termination
      TC->>API: Cancel termination & resume Studying
    else Confirmed non-compliance
      TC->>HT: Recommend Discontinued -> Checker approves
    end
  end`,
  },
  {
    id: 'tpl-thulir-student-notif',
    level: 'L3',
    parentId: 'tpl-thulir-fee-flow',
    name: 'Thulir Student, Fee & Alumni Notification Flow (L3 Sequence)',
    code: `sequenceDiagram
  autonumber
  actor STU as THULIR_STUDENT / Alumni (portal.suct.in)
  actor TC as THULIR_COORDINATOR / LEAD
  actor FA as FINANCE_ADMIN (Maker)
  actor HT as HEAD_TRUSTEE / TRUSTEE (Checker)
  participant API as FastAPI + SLA Worker
  participant NOTIF as NotificationService (Push/WA/SMS/Email/In-App)

  API->>NOTIF: Enqueue thulir_welcome (thulir_id + portal link)
  NOTIF-->>STU: Welcome notice + prompt to add College & Fees

  STU->>API: Upload Semester N fee demand & prior receipt
  API->>NOTIF: Enqueue semester_docs_submitted
  NOTIF-->>TC: Alert Coordinator to verify Semester N docs

  TC->>API: Verify Semester N docs (unlocks payout)
  API->>NOTIF: Enqueue payout_ready_for_maker
  NOTIF-->>FA: Notify Finance Admin to initiate payout

  FA->>API: Initiate Payout (STUDENT or COLLEGE)
  API->>NOTIF: Enqueue payout_pending_checker
  NOTIF-->>HT: Alert Checker for Step-Up MFA approval

  HT->>API: Approve Payout
  API->>NOTIF: Enqueue fee_disbursed_notice
  NOTIF-->>STU: Confirm fee release + receipt upload reminder

  opt Overdue Receipt / Semester Update Past SLA
    API->>API: Re-verify live status & reminder cooldown
    API->>NOTIF: Enqueue overdue_receipt_reminder
    NOTIF-->>STU: Remind Student via configured channels
    opt Max reminders exceeded
      API->>API: Pause payouts (OnHold) + create Termination Review
      API->>NOTIF: Enqueue termination_review_alert
      NOTIF-->>TC: Alert Coordinator to cancel or escalate (no auto-stop)
    end
  end

  opt Status -> Completed / JobSearch / Working (or Stale Alumni Profile)
    API->>NOTIF: Enqueue alumni_employment_prompt
    NOTIF-->>STU: Prompt to update job, location, skills & mentorship
    NOTIF-->>TC: Notify Coordinator (configurable recipient target)
  end`,
  },
  {
    id: 'tpl-thulir-er',
    level: 'L2',
    parentId: 'tpl-thulir-l1-overview',
    name: 'Thulir & Member Database Schema (ER Diagram)',
    code: `erDiagram
  MEMBERS ||--o{ MEMBER_VOLUNTEER_ACTIVITIES : volunteers_for
  MEMBERS ||--o| THULIR_STUDENTS : enrolled_as
  MEMBERS ||--o{ THULIR_APPLICATIONS : submits_or_links
  MEMBERS ||--o{ THULIR_FIELD_VISIT_TOKENS : assigned_to
  MEMBERS ||--o{ THULIR_APPLICATION_REMARKS : authors
  MEMBERS ||--o{ THULIR_BANK_ACCOUNTS : owns
  MEMBERS ||--o{ APPROVAL_REQUESTS : maker_or_checker
  MEMBERS ||--o{ AUDIT_LOGS : actor
  MEMBERS ||--o{ NOTIFICATION_LOGS : receives
  MEMBERS ||--o{ USER_PUSH_TOKENS : registers

  THULIR_APPLICATIONS ||--o{ THULIR_APPLICATION_SIBLINGS : lists
  THULIR_APPLICATIONS ||--o{ THULIR_APPLICATION_DOCUMENTS : attaches
  THULIR_APPLICATIONS ||--o{ THULIR_APPLICATION_REMARKS : logs
  THULIR_APPLICATIONS ||--o{ THULIR_FIELD_VISIT_TOKENS : issues
  THULIR_APPLICATIONS ||--o| THULIR_STUDENTS : promotes_to

  THULIR_STUDENTS ||--o{ THULIR_ACADEMIC_ENROLLMENTS : enrolls_in
  THULIR_STUDENTS ||--o| THULIR_ALUMNI_EMPLOYMENT : updates
  THULIR_STUDENTS ||--o{ THULIR_BANK_ACCOUNTS : payout_bank
  THULIR_ACADEMIC_ENROLLMENTS ||--o{ THULIR_SEMESTERS : contains
  THULIR_SEMESTERS ||--o{ THULIR_FEE_ITEMS : tracks
  THULIR_BANK_ACCOUNTS ||--o{ THULIR_FEE_ITEMS : paid_to

  MEMBERS {
    bigint(20) id PK "Auto-increment Member ID"
    varchar(64) keycloak_sub UK "OIDC sub UUID (NULL until 1st login)"
    char(36) unique_uuid UK "UUIDv4 external ref"
    varchar(50) first_name "1-50 chars letters/spaces/."
    varchar(50) last_name "1-50 chars letters/spaces/."
    enum gender "Male | Female | Transgender"
    date dob "YYYY-MM-DD (< today)"
    varchar(15) primary_phone UK "E.164 +91XXXXXXXXXX"
    varchar(15) alternate_phone "Optional E.164 +91"
    varchar(100) email UK "Optional RFC email (NULL if omitted)"
    text res_address_enc "AES-256-GCM encrypted address"
    varchar(60) res_state "Indian State/UT"
    varchar(60) res_district "Indian District"
    char(6) res_pincode "6-digit Indian PIN ^[1-9]d{5}$"
    varchar(16) aadhaar_masked "XXXX-XXXX-1234 only"
    char(64) aadhaar_hmac UK "HMAC-SHA256 blind index"
    varchar(255) photo_storage_key "Private S3 key (<=1.5MB JPG)"
    varchar(5) blood_group "A+/O+/B+ etc."
    varchar(50) referred_by "Optional referrer"
    json communication_preferences "Cleared on self-deactivation"
    boolean is_active "0s cutoff with token_valid_after"
    datetime token_valid_after "UTC JWT iat cutoff"
    timestamp created_at "utf8mb4 UTC"
    timestamp updated_at "utf8mb4 UTC"
  }
  MEMBER_VOLUNTEER_ACTIVITIES {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    varchar(40) activity_code "THULIR_FIELD_VISIT etc."
    boolean is_active "1=Active volunteer"
    datetime assigned_at
  }
  THULIR_APPLICATIONS {
    bigint(20) id PK
    char(36) unique_uuid UK "UUIDv4"
    bigint(20) member_id FK "NULL until Enrolled (unless existing member)"
    varchar(16) intake_cycle "e.g. 2026-2027 (1 active/phone/cycle)"
    varchar(32) application_no UK "Public ref e.g. TLR-APP-2026-0042"
    enum status "recruitment state flow ending in Enrolled / Rejected / Withdrawn"
    tinyint draft_step "1..5 wizard draft tab"
    boolean is_legacy_import "1=Bypass new UI checks on migration"
    varchar(50) first_name "1-50 chars"
    varchar(50) last_name "1-50 chars"
    enum gender "Male | Female | Transgender"
    date dob "Age 15-30 UG eligibility"
    varchar(15) primary_phone "E.164 +91XXXXXXXXXX"
    varchar(15) alternate_phone "Optional +91"
    varchar(100) email "Optional RFC email"
    text res_address_enc "AES-256-GCM encrypted"
    varchar(60) res_state
    varchar(60) res_district
    char(6) res_pincode "6-digit PIN"
    text parent_address_enc "AES-256-GCM encrypted"
    varchar(60) parent_state
    varchar(60) parent_district
    char(6) parent_pincode "6-digit PIN"
    varchar(100) sslc_school_name "2-100 chars"
    decimal_5_2 sslc_marks_pct "0.00-100.00"
    varchar(100) hsc_school_name "2-100 chars"
    decimal_5_2 hsc_marks_pct "0.00-100.00"
    varchar(100) current_college_name "Optional if waiting counselling"
    decimal_5_2 current_college_pct "Optional 0.00-100.00"
    varchar(20) year_of_study "1st-5th Year"
    varchar(8) completion_mmm_yyyy "MMM-YYYY"
    enum college_type "Government | Aided | Private"
    varchar(50) father_name "1-50 chars"
    enum father_status "Alive | Deceased | Separated"
    varchar(50) father_occupation "2-50 chars"
    enum father_living_with_family "Yes | No"
    decimal_10_2 father_annual_income "INR >=0 (max 7 digits)"
    varchar(50) mother_name "1-50 chars"
    enum mother_status "Alive | Deceased | Separated"
    varchar(50) mother_occupation "2-50 chars"
    enum mother_living_with_family "Yes | No"
    decimal_10_2 mother_annual_income "INR >=0 (max 7 digits)"
    varchar(50) guardian_first_name "1-50 chars"
    varchar(50) guardian_last_name "1-50 chars"
    varchar(100) preferred_college_name "2-100 chars"
    varchar(100) preferred_course "UG only (2-100 chars)"
    decimal_10_2 fee_expected_per_annum "INR >0 (max 7 digits)"
    varchar(40) course_category "B.E./B.Sc/B.A/B.Com etc."
    boolean waiting_for_counselling
    boolean got_college_admission
    boolean is_first_graduate
    boolean has_first_grad_cert
    boolean is_7_5_reservation "TN 7.5% Govt school quota"
    boolean has_7_5_cert
    boolean own_house
    boolean own_vehicle
    boolean own_land
    varchar(40) referral_source
    varchar(40) referee_type "Member | Alumni | Teacher | Volunteer"
    varchar(50) referee_first_name
    varchar(50) referee_last_name
    varchar(15) referee_phone "Optional +91"
    varchar(500) why_this_course "Max 500 chars"
    varchar(500) special_skill "Max 500 chars"
    varchar(500) achievements "Max 500 chars"
    boolean volunteered_social_cause
    boolean working_part_time
    varchar(500) part_time_details "Max 500 chars"
    text rejection_reason "Mandatory when status=Rejected"
    varchar(20) terms_version "Bilingual EN+TA version"
    datetime terms_accepted_at "DPDP consent timestamp"
    boolean info_sharing_consent "Media & basic info consent"
    datetime last_reminded_at "Anti-spam SLA cooldown"
    int reminder_count "Reset to 0 on status change"
    datetime escalated_at "Escalated to THULIR_LEAD"
    datetime submitted_at
    timestamp updated_at
  }
  THULIR_APPLICATION_SIBLINGS {
    bigint(20) id PK
    bigint(20) application_id FK "-> THULIR_APPLICATIONS.id"
    varchar(50) sibling_name "1-50 chars"
    varchar(50) occupation "Max 50 chars"
    boolean living_with_family
    boolean supported_by_suct "Flags existing SUCT sibling"
    decimal_10_2 annual_income "INR >=0"
  }
  THULIR_APPLICATION_DOCUMENTS {
    bigint(20) id PK
    bigint(20) application_id FK
    enum doc_type "Photo(<=1.5MB) | Aadhaar | Nativity | Community | Income | Ration(<5MB)"
    varchar(255) storage_key "Private S3 object key"
    varchar(80) mime_type "Verified via magic bytes"
    bigint(20) size_bytes
    char(64) checksum_sha256
    datetime purged_at "12-mo DPDP purge if Rejected"
    datetime uploaded_at
  }
  THULIR_APPLICATION_REMARKS {
    bigint(20) id PK
    bigint(20) application_id FK
    bigint(20) author_member_id FK
    varchar(40) author_role "Coordinator | Lead | Trustee"
    varchar(30) stage_at_time "Snapshot of stage"
    text remark_text "Append-only note"
    boolean is_internal "1=Hidden from applicant portal"
    timestamp created_at
  }
  THULIR_FIELD_VISIT_TOKENS {
    bigint(20) id PK
    char(64) token_hash UK "SHA-256 of 1-time URL token"
    bigint(20) application_id FK
    bigint(20) assigned_member_id FK "Must match logged-in member_id"
    boolean expire_on_submit "Default 1 (burn on submit)"
    datetime used_at "410 Gone once set or stage exits"
    datetime expires_at "Safety backstop TTL"
    text evaluation_json "Submitted home-visit evaluation"
  }
  THULIR_STUDENTS {
    varchar(24) thulir_id PK "Issued on Enrolled"
    bigint(20) member_id UK "1:1 FK -> MEMBERS.id"
    bigint(20) application_id UK "1:1 FK -> THULIR_APPLICATIONS.id"
    char(36) unique_uuid UK
    enum status "7-state ThulirStudentStatus"
    date enrolled_date
    enum termination_review_status "NONE | PENDING | CANCELLED | ESCALATED"
    bigint(20) termination_reviewed_by FK
    datetime termination_reviewed_at
    bigint(20) updated_by FK
    timestamp updated_at
  }
  THULIR_ACADEMIC_ENROLLMENTS {
    bigint(20) id PK
    varchar(24) thulir_id FK "Supports multiple degrees (B.E.+M.E.)"
    varchar(100) college_name
    enum college_type "Government | Aided | Private"
    varchar(100) discipline
    varchar(100) degree_course
    varchar(50) roll_number
    decimal_10_2 approved_sem_amt "Forecast baseline per semester"
    tinyint start_semester
    tinyint total_semesters
    date start_date
    date end_date
    varchar(15) college_contact_phone
    boolean is_suct_funded "0 when Self-Funded"
    enum status "Active | Completed | Discontinued"
  }
  THULIR_SEMESTERS {
    bigint(20) id PK
    bigint(20) enrollment_id FK
    tinyint semester_no "1..N"
    decimal_5_2 marks_pct "0.00-100.00"
    decimal_5_2 attendance_pct "0.00-100.00"
    tinyint backlog_count
    varchar(255) pass_proof_storage_key "Gates Semester N+1 payout"
    bigint(20) verified_by FK "Coordinator/Lead"
    datetime verified_at
  }
  THULIR_BANK_ACCOUNTS {
    bigint(20) id PK
    bigint(20) member_id FK
    varchar(24) thulir_id FK
    enum payee_type "STUDENT | COLLEGE"
    varchar(100) acc_holder_name
    varchar(100) bank_name
    varchar(100) branch_name
    text acc_no_enc "AES-256-GCM encrypted account no"
    varchar(12) acc_no_masked "Last 4 digits only"
    varchar(11) ifsc_code "11-char Indian IFSC"
    varchar(15) branch_phone
    boolean is_verified
  }
  THULIR_FEE_ITEMS {
    bigint(20) id PK
    bigint(20) semester_id FK
    varchar(50) fee_type "Tuition | Hostel | Mess | Exam | Books"
    varchar(40) fee_category "Semester | Half-yearly | Annual"
    decimal_10_2 expected_amount "Used in Trust forecast"
    decimal_10_2 paid_amount
    enum payee_type "STUDENT | COLLEGE"
    bigint(20) bank_account_id FK "-> THULIR_BANK_ACCOUNTS.id"
    enum payout_status "Unpaid | PendingChecker | Paid | OnHold"
    date due_date
    date paid_suct_date
    date paid_college_date
    varchar(100) transaction_id
    varchar(80) receipt_ref UK "Unique receipt reference"
    varchar(255) receipt_storage_key "Private S3 receipt PDF/image"
    bigint(20) entered_by FK "Must differ from approved_by"
    bigint(20) approved_by FK "Maker-Checker enforced"
    varchar(250) comments
  }
  THULIR_ALUMNI_EMPLOYMENT {
    bigint(20) id PK
    varchar(24) thulir_id UK
    enum employment_status "Completed | JobSearch | Working | SelfEmployed | HigherStudies"
    varchar(50) emp_type "Full-time | Business | Freelance"
    varchar(80) industry_domain
    varchar(80) sub_domain
    varchar(100) company_or_business
    varchar(80) job_title
    date start_date
    varchar(60) country "Filterable in REQ-RPT-02"
    varchar(60) state "Filterable in REQ-RPT-02"
    varchar(60) city "Filterable in REQ-RPT-02"
    json skills_json "Searchable skill proficiency tags"
    boolean willing_to_mentor "1=Mentor for Studying/JobSearch"
    varchar(250) mentorship_areas
    boolean can_refer_jobs
    bigint(20) updated_by FK "Student self-service or Coordinator"
    timestamp updated_at
  }
  APPROVAL_REQUESTS {
    bigint(20) id PK
    varchar(40) domain "THULIR_ENROLMENT | PAYOUT | ROLE etc."
    varchar(64) ref_id
    bigint(20) maker_id FK
    bigint(20) checker_id FK "Enforced maker_id != checker_id"
    enum status "PENDING | APPROVED | REJECTED"
    text remarks
    datetime decided_at
  }
  AUDIT_LOGS {
    bigint(20) id PK
    bigint(20) actor_member_id FK
    varchar(80) action "Immutable append-only"
    varchar(50) entity_type
    varchar(64) entity_id
    json metadata_json "Masked PII / no OTPs or secrets"
    varchar(45) ip_address "IPv4/IPv6"
    timestamp created_at
  }
  NOTIFICATION_LOGS {
    bigint(20) id PK
    bigint(20) member_id FK
    enum channel "IN_APP | PUSH | EMAIL | SMS | WHATSAPP"
    varchar(80) template_key
    enum status "queued | sent | delivered | failed"
    varchar(100) provider_msg_id
    timestamp created_at
  }
  USER_PUSH_TOKENS {
    bigint(20) id PK
    bigint(20) member_id FK
    varchar(255) device_token "FCM/APNs/Web Push token"
    enum platform "ANDROID | IOS | WEB"
    boolean is_active "Revoked on logout/reset/deactivate"
    timestamp updated_at
  }`,
  },
  {
    id: 'tpl-session-lifecycle',
    level: 'L2',
    parentId: 'tpl-auth-flow',
    name: 'Session Lifecycle, Token Rotation & Contact Change (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor U as Authenticated User
  participant SPA as React SPA (tokenStore in JS memory)
  participant BC as BroadcastChannel (suct.auth.tokens)
  participant API as FastAPI Backend
  participant DB as Database (auth_sessions, members, audit_logs)
  participant NOTIF as NotificationService

  alt Silent Refresh (~60s before exp) - REQ-AUTH-03
    SPA->>API: POST /auth/token (grant_type=refresh_token)
    API->>DB: Atomic rotation (15s grace window for same UA)
    API-->>SPA: New Access (600s) + Refresh Token
    SPA->>BC: Broadcast fresh tokens to sibling tabs
  else Page Reload (F5) or Refresh 401 - REQ-AUTH-03
    SPA->>API: POST /auth/sso (HttpOnly suct_sso cookie, origin-checked)
    API-->>SPA: Fresh Access + Refresh Token (or 204 if signed out)
  else Single Sign-Out - REQ-AUTH-03
    SPA->>API: POST /auth/logout
    API->>DB: Revoke session + clear suct_sso cookie
    SPA->>SPA: Clear tokenStore + clearThulirLocalState()
  else Primary Phone / Email Change - REQ-AUTH-10
    U->>SPA: Request change (requires Step-Up auth_time <= 300s)
    SPA->>API: POST /auth/me/contact/request (uniqueness check + OTP to NEW contact)
    U->>API: POST /auth/me/contact/verify
    API->>DB: Update contact + verified flag (re-check uniqueness)
    API->>NOTIF: Send contact_changed_alert to OLD contact
  end`,
  },
  {
    id: 'tpl-notif-flow',
    level: 'L1',
    parentId: null,
    name: 'Notification Service & Async Worker Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  participant API as FastAPI / Scheduler
  participant DB as MariaDB (members, notification_logs)
  participant WRK as Python Background Worker
  participant ADP as NotificationAdapter (SMTP / SMS / WA / Push / In-App)
  participant EXT as External Provider + Webhook

  API->>DB: Insert notification_logs (status=queued, masked secrets)
  API-->>API: Return HTTP response immediately (non-blocking)
  loop Poll queued jobs
    WRK->>DB: Fetch queued jobs & check communication_preferences
    alt Transactional Security Alert (REQ-NOTIF-04)
      Note over WRK: Bypass marketing opt-out
    end
    WRK->>ADP: Dispatch via configured adapter (env credentials)
    ADP->>EXT: Send Email / SMS / WhatsApp / In-App
    EXT-->>WRK: Provider message ID
    WRK->>DB: Update notification_logs (status=sent)
  end
  opt Provider Delivery Webhook
    EXT->>API: POST delivery status callback
    API->>API: Verify provider HMAC signature (REQ-AUTHZ-08)
    API->>DB: Update notification_logs (delivered / failed)
  end`,
  },
  {
    id: 'tpl-member-linking',
    level: 'L2',
    parentId: 'tpl-auth-flow',
    name: 'First-Login Member ID Linking & Collision Guard (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor U as User (Verified Keycloak Login)
  participant API as FastAPI Auth Dependency
  participant DB as MariaDB (members, approval_requests)

  U->>API: First API call with RS256 JWT (sub, phone, email)
  API->>DB: SELECT * FROM members WHERE keycloak_sub = jwt.sub
  alt Existing linked member found
    API->>DB: Verify is_active=true & jwt.iat >= token_valid_after
  else First login (not yet linked)
    API->>API: Verify jwt.phone_number_verified == true
    API->>DB: SELECT * FROM members WHERE phone = jwt.phone AND keycloak_sub IS NULL
    alt Clean 1:1 offline match (non-staff)
      API->>DB: UPDATE members SET keycloak_sub = jwt.sub
    else Staff pre-assigned OR (phone, email) 2-row collision
      API->>DB: Insert Maker-Checker merge/verify in approval_requests
      API-->>U: HTTP 409 Pending Staff Verification
    else No match found
      API->>DB: INSERT members (keycloak_sub, phone, email=NULL if omitted)
    end
  end`,
  },
  {
    id: 'tpl-auth-login-mfa',
    level: 'L2',
    parentId: 'tpl-auth-flow',
    name: 'Multi-Method Login & Conditional TOTP MFA (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor U as User (Member / Staff / Trustee)
  participant SPA as React SPA (Login.tsx)
  participant API as FastAPI Identity Service
  participant GW as Email / SMS Provider

  alt Password Sign-In
    U->>API: POST /auth/login (identifier, password, PKCE code_challenge)
    API-->>API: bcrypt verify + dummy-hash timing guard (5 fails -> 300s lock)
  else Passwordless OTP Sign-In
    U->>API: POST /auth/otp/request (3/10m, 60s cooldown, uniform 202)
    API->>GW: Send 6-digit OTP (SMS or verified Email)
    U->>API: POST /auth/otp/verify (challenge_id, code, code_challenge)
  end
  opt Role has mfa_required=true (or MFA enabled)
    alt TOTP not yet enrolled
      API-->>SPA: mfa_setup_required (900s setup_ticket)
    else TOTP enrolled
      U->>API: POST /auth/login/mfa (6-digit TOTP or 8-char recovery code)
      API-->>API: Reject replayed 30s step (totp_last_step)
    end
  end
  API-->>SPA: Auth Code (120s) -> POST /auth/token -> RS256 Access + Refresh`,
  },
  {
    id: 'tpl-auth-registration',
    level: 'L2',
    parentId: 'tpl-auth-flow',
    name: 'Self-Service Registration & Phone Verification (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor V as New Member / Donor
  participant SPA as React SPA (Register.tsx)
  participant API as FastAPI Identity Service
  participant GW as SMS / Email Provider
  participant DB as Database (members, approval_requests)

  V->>SPA: Fill name, phone, optional email, password & Terms
  SPA->>API: POST /auth/register (throttle checked before bcrypt)
  API->>GW: Send SMS OTP (purpose=register, 300s TTL)
  API-->>SPA: HTTP 202 uniform non-enumerating response
  V->>API: POST /auth/register/verify (challenge_id, code, code_challenge)
  API->>DB: Check phone/email match
  alt Phone & email collide on 2 records OR staff role matched
    API->>DB: Raise PENDING member_link ApprovalRequest
    API-->>SPA: HTTP 409 Manual Verification Required
  else Clean offline member match (non-staff)
    API->>DB: Link credentials & preserve member_code (MEMBER_ID_LINKED)
  else New member
    API->>DB: Create member + MEMBER role + terms_version (MEMBER_REGISTERED)
  end
  opt Optional email provided & unverified
    API->>GW: Dispatch email_verify OTP (returns email_challenge_id)
  end
  API-->>SPA: Auth Code -> Tokens`,
  },
  {
    id: 'tpl-auth-pwd-reset',
    level: 'L2',
    parentId: 'tpl-auth-flow',
    name: 'Forgot Password, Reset & Session Revocation (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor U as User
  participant SPA as React SPA (ForgotPassword.tsx)
  participant API as FastAPI Identity Service
  participant GW as SMS / Email Provider
  participant DB as Database (members, sessions, audit_logs)

  U->>SPA: Request password reset
  SPA->>API: POST /auth/password/forgot (uniform 202, 10 req/min/IP)
  API->>GW: Send 6-digit OTP (600s TTL) to verified contact
  U->>API: POST /auth/otp/verify (optional: returns single-use ResetTicket)
  U->>API: POST /auth/password/reset (OTP or ResetTicket + new password)
  API->>DB: Update bcrypt hash, clear lockouts, bump token_valid_after
  API->>DB: Revoke all sessions + clear suct_sso + audit PASSWORD_RESET
  API->>GW: Send password_reset_alert`,
  },
  {
    id: 'tpl-auth-stepup',
    level: 'L2',
    parentId: 'tpl-auth-flow',
    name: 'Step-Up Re-Auth & Active Session Control (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor U as Privileged User / Member
  participant SPA as React SPA (AuthContext + StepUpModal)
  participant API as FastAPI Backend
  participant DB as Database (auth_sessions, members)

  U->>SPA: Trigger Critical Action
  SPA->>API: POST critical endpoint (Bearer RS256 JWT)
  API->>API: ensure_step_up (auth_time <= 300s + totp amr for privileged)
  alt Step-up required
    API-->>SPA: HTTP 403 step_up_required
    SPA->>SPA: Open StepUpModal (shared promise across concurrent callers)
    U->>API: POST /auth/step-up (password + TOTP)
    API->>DB: Update session auth_time & amr + audit STEP_UP_SUCCESS
    API-->>SPA: Fresh RS256 Access Token
    SPA->>API: Retry Critical Action
  end
  API-->>SPA: HTTP 200 Action Accepted

  Note over SPA,DB: Active Session Control
  U->>API: GET /auth/sessions | DELETE /auth/sessions/{id}
  U->>API: POST /auth/sessions/revoke-others | POST /auth/logout-all`,
  },
  {
    id: 'tpl-auth-deactivation',
    level: 'L2',
    parentId: 'tpl-auth-flow',
    name: 'Account Deactivation (System Admin Only) & DPDP Retention (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor SA as SYSTEM_ADMIN
  participant SPA as Governance Console (/admin)
  participant API as FastAPI Admin API
  participant DB as Database (members, sessions, audit_logs)

  Note over SPA,API: Self-deactivation (DangerZoneSection & POST /auth/me/deactivate) is REMOVED (404)
  SA->>SPA: Open member record in Governance Console
  SPA->>API: Deactivate account (requires Step-Up auth_time <= 300s + TOTP)
  API->>DB: Set is_active=false, bump token_valid_after, revoke all sessions
  Note over DB: Donation, 80G, and audit_logs records retained under DPDP Act
  API-->>SPA: Member deactivated (login blocked immediately)`,
  },
  {
    id: 'tpl-authz-maker-checker',
    level: 'L2',
    parentId: 'tpl-authz-flow',
    name: 'Maker-Checker State & Guard Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor M as Maker (Lead / Finance Admin / Manager / SysAdmin)
  actor C as Checker (HEAD_TRUSTEE / TRUSTEE)
  participant API as FastAPI Approval API
  participant DB as MariaDB (approval_requests, audit_logs)
  participant NOTIF as NotificationService

  M->>API: Submit sensitive request (Payout / Role / Enrolment / Merge)
  API->>API: Guard target_member_id != actor_member_id
  API->>DB: Insert approval_requests (status=PENDING, maker_id)
  API->>DB: Append audit_logs (REQUEST_CREATED)
  API->>NOTIF: Notify eligible Checkers
  API-->>M: HTTP 202 Pending Approval

  C->>API: Submit Decision (APPROVE or REJECT) + Step-Up auth_time <= 300s
  API->>API: Enforce maker_id != checker_id (403 if same member_id)
  API->>DB: Update approval_requests (checker_id, decided_at, remarks)
  alt Approved
    API->>DB: Execute domain mutation + append audit_logs (APPROVED)
    API->>NOTIF: Notify Maker & affected user
  else Rejected
    API->>DB: Append audit_logs (REJECTED)
    API->>NOTIF: Notify Maker with rejection remarks
  end
  API-->>C: HTTP 200 Decision Recorded`,
  },
  {
    id: 'tpl-authz-deprovision',
    level: 'L2',
    parentId: 'tpl-authz-flow',
    name: 'Staff Deprovisioning & Zero-Second Revocation (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor A as SYSTEM_ADMIN / HEAD_TRUSTEE
  participant API as FastAPI Deprovision API
  participant DB as MariaDB (members, audit_logs)
  participant KC as Keycloak Admin API
  participant NOTIF as NotificationService
  actor S as Offboarded Staff

  A->>API: Request staff role removal or full suspension
  opt Target holds privileged role (Trustee / Finance Admin / SysAdmin / Auditor)
    API->>API: Require Maker-Checker dual approval (REQ-AUTHZ-03)
  end
  API->>DB: Commit token_valid_after=now() FIRST (is_active=false if suspended)
  API->>KC: Remove staff realm roles (or disable user) & revoke all sessions
  API->>DB: Append immutable audit_logs (STAFF_DEPROVISIONED)
  API->>NOTIF: Send security notice to offboarded staff
  S->>API: In-flight API call with old Bearer JWT
  API->>DB: Check jwt.iat >= token_valid_after -> FAILS
  API-->>S: HTTP 401 Unauthorized (0s revocation cutoff)`,
  },
  {
    id: 'tpl-authz-role-assign',
    level: 'L2',
    parentId: 'tpl-authz-flow',
    name: 'Role Assignment & Privilege Escalation Guard (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor A as Actor (SYSTEM_ADMIN / HEAD_TRUSTEE)
  participant API as FastAPI Role Admin API
  participant DB as MariaDB (members, approval_requests, audit_logs)
  participant KC as Keycloak Admin API
  participant NOTIF as NotificationService

  A->>API: Request Role Grant or Revoke for target_member_id
  API->>API: Guard: reject 403 if target_member_id == actor_member_id
  alt Privileged role (Trustee / Finance Admin / SysAdmin / Auditor)
    API->>DB: Create PENDING approval_requests (REQ-AUTHZ-03)
    Note over API: Wait for distinct Checker with Step-Up MFA
  end
  API->>DB: Update token_valid_after = now() on revoke / narrowing
  API->>KC: Assign or remove realm role via Keycloak Admin REST API
  opt Role revoked or narrowed
    API->>KC: Revoke target active sessions
  end
  API->>DB: Append immutable audit_logs (ROLE_CHANGED)
  API->>NOTIF: Notify target user of role change (REQ-NOTIF-04)
  API-->>A: HTTP 200 Role Updated`,
  },
  {
    id: 'tpl-authz-breakglass',
    level: 'L2',
    parentId: 'tpl-authz-flow',
    name: 'Day-0 Bootstrap & Break-Glass Recovery (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor OP as Trust Tech Lead (SSH Host Access)
  participant CLI as FastAPI Server CLI
  participant KC as Keycloak Admin API
  participant DB as MariaDB (members, audit_logs)
  participant NOTIF as NotificationService

  alt Day-0 Bootstrap (python -m app.cli bootstrap-iam)
    CLI->>KC: Check if any HEAD_TRUSTEE user exists
    alt Fresh empty system
      CLI->>KC: Seed HEAD_TRUSTEE & SYSTEM_ADMIN (force CONFIGURE_TOTP)
      CLI->>DB: Upsert members & append audit_logs (BOOTSTRAP_IAM)
    else HEAD_TRUSTEE already exists
      CLI-->>OP: No-op exit (idempotent guard)
    end
  else Break-Glass Emergency Recovery (all admins locked out)
    OP->>CLI: Run break-glass recovery CLI on host
    CLI->>KC: Create/unlock emergency account + force TOTP + 24h expiry
    CLI->>DB: Upsert members + write HIGH severity audit_logs
    CLI->>NOTIF: Alert all Trustees for mandatory 24h review
    Note over CLI,NOTIF: Fallback to local stderr log if NotificationService degraded
  end`,
  },
  {
    id: 'tpl-blackbox',
    name: 'System Black Box (Flowchart)',
    code: `flowchart LR
  A([suct.in & sathyaunarsabha.org]) -->|Apply / Register| CORE[SUCT Digital Trust System]
  B([donate.suct.in & Cash]) -->|Donate / Pay| CORE
  C[Reception, Staff & Trustees] -->|Check-in / Manage| CORE
  D[/Existing Member Lists/] -->|Import Members| CORE

  CORE -->|Issue PDFs| E[/Receipts & Certificates/]
  CORE -->|Notify Members| F[WhatsApp, SMS & Email]
  CORE -->|Host Sessions| G[Zoom & YouTube Live]
  CORE -->|Report & Publish| H[/Trustee Reports & suct.in/]`,
  },
  {
    id: 'tpl-thulir-seq',
    name: 'Thulir Application (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor S as Student (suct.in)
  participant M as Member Directory
  participant T as Thulir Coordinator
  participant H as Head of Trustee
  participant F as Finance Team
  participant N as WhatsApp / Email

  S->>M: Submit Thulir Application
  M-->>T: Match or Create Member ID
  T->>T: Verify Eligibility & Documents
  T->>H: Recommend Scholarship Approval
  H-->>M: Approve & Issue Thulir ID
  H->>F: Authorize Tuition / Hostel Payout
  F-->>N: Record Fee Expense
  N-->>S: Send Approval & Payout Confirmation`,
  },
  {
    id: 'tpl-donation-seq',
    name: 'Donation & 80G Receipt (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor D as Donor
  participant W as donate.suct.in / Cash
  participant M as Member Directory
  participant F as Finance Team
  participant C as Certificate Desk
  participant N as WhatsApp / Email

  D->>W: Submit Donation + Cause
  W->>M: Match or Create Member ID
  W->>F: Record Pending Payment
  F->>F: Verify Settlement & Eligibility
  F->>C: Trigger PDF Receipt / 80G Certificate
  C-->>M: Save Document Reference
  C->>N: Deliver PDF to Donor`,
  },
  {
    id: 'tpl-er',
    name: 'Member Data Model (ER Diagram)',
    code: `erDiagram
  MEMBER ||--o{ PROGRAMME_ENROLMENT : holds
  MEMBER ||--o{ DONATION : makes
  MEMBER ||--o{ ATTENDANCE : attends
  MEMBER ||--o{ ROOM_BOOKING : stays
  MEMBER ||--o{ CERTIFICATE : receives
  MEMBER ||--o{ MEMBER_LINK : relates_to

  MEMBER {
    string member_id PK
    string full_name
    string phone
    string email
    date date_of_birth
    string roles
  }
  PROGRAMME_ENROLMENT {
    string programme_id PK
    string programme_name
    string status
  }
  DONATION {
    string receipt_no PK
    number amount
    string cause
    string mode
  }`,
  },
  {
    id: 'tpl-state',
    name: 'Application Approval (State)',
    code: `stateDiagram-v2
  [*] --> Submitted: Applicant submits on suct.in
  Submitted --> UnderReview: Coordinator picks up
  UnderReview --> ChangesNeeded: Missing documents
  ChangesNeeded --> UnderReview: Applicant re-uploads
  UnderReview --> Approved: Head of Trustee signs off
  UnderReview --> Declined: Ineligible
  Approved --> ActiveMemberID: Programme ID issued
  ActiveMemberID --> [*]
  Declined --> [*]`,
  },
];
