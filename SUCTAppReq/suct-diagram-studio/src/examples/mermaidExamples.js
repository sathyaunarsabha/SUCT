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
    varchar(50) management_area "e.g. 3.3 Thulir, 3.7 Finance, 5. Shared"
    enum channel "IN_APP | PUSH | EMAIL | SMS | WHATSAPP"
    enum language "EN | TA"
    varchar(160) subject_template "Email / Push title with vars"
    text body_template "Bilingual body with vars"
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
  Applicant --> ProgrammeStudent: Accepted (Creates/Links Member ID + THULIR_STUDENT + thulir_id)
  Applicant --> [*]: NotAccepted / Withdrawn (Stays in Applications Only, members & auth clean)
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
  MEMBERS ||--o{ MEMBER_VOLUNTEER_ACTIVITIES : "volunteer & support tags"
  MEMBERS ||--o{ FINANCE_TRANSACTIONS : "3.7 Finance & 80G"
  MEMBERS ||--o| THULIR_STUDENTS : "3.3 Thulir scholar (0..1)"
  MEMBERS ||--o{ GURUKULAM_ENROLLMENTS : "3.3 Gurukulam"
  MEMBERS ||--o{ SPIRITUAL_PARTICIPATIONS : "3.3 Spiritual"
  MEMBERS ||--o{ AMUTHA_BHOJANAM_PARTICIPATIONS : "3.3 Amutha Bhojanam"
  MEMBERS ||--o{ KOSALAI_VOLUNTEER_LOGS : "3.3 Kosalai"
  MEMBERS ||--o{ MAGARAGAM_VISITS_BOOKINGS : "3.5-3.6 Campus & Rooms"
  MEMBERS ||--o{ APPROVAL_REQUESTS : "3.1 Maker-Checker"
  MEMBERS ||--o{ NOTIFICATION_LOGS : "5. NotificationService"
  MEMBERS ||--o{ USER_PUSH_TOKENS : "5. Push Devices"
  MEMBERS ||--o{ AUDIT_LOGS : "3.14 Compliance & Audit"

  MEMBERS {
    bigint(20) id PK "Single Source of Truth (1 Human = 1 ID)"
    varchar(24) member_code UK "SUCT-MEM-YYYY-NNNN"
    varchar(64) qr_token UK "Opaque signed Member QR"
    char(36) unique_uuid UK "UUIDv4 external ref"
    varchar(64) keycloak_sub UK "NULL for offline/non-login"
    varchar(50) first_name "1-50 chars"
    varchar(50) last_name "1-50 chars"
    enum gender "Male | Female | Transgender"
    date dob "YYYY-MM-DD"
    varchar(15) primary_phone UK "Nullable E.164 +91 (self-login)"
    varchar(15) contact_phone "Non-unique guardian/household phone"
    boolean is_minor "1=Requires guardian_member_id"
    bigint(20) guardian_member_id FK "Nullable -> MEMBERS.id"
    varchar(15) alternate_phone "Optional E.164 +91"
    varchar(100) email UK "NULL if omitted"
    text res_address_enc "AES-256-GCM encrypted"
    varchar(60) res_state "Indian State/UT"
    varchar(60) res_district "Indian District"
    char(6) res_pincode "6-digit PIN"
    varchar(16) aadhaar_masked "XXXX-XXXX-1234"
    char(64) aadhaar_hmac UK "HMAC-SHA256 blind index"
    boolean is_volunteer "1=Eligible for volunteer alerts"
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
    varchar(50) management_area "Any of 14 Areas (e.g. 3.1 Trust, 3.3 Thulir, 3.3 Kosalai, 3.7 Finance)"
    enum association_type "TRUSTEE | STAFF | LEAD | COORDINATOR | VOLUNTEER | STUDENT | PARTICIPANT | DONOR | VISITOR | GUEST | MENTOR | ALUMNI"
    varchar(40) entity_type "Optional target table (e.g. THULIR_STUDENTS, DONATIONS)"
    varchar(64) entity_id "Optional target record ID"
    boolean is_active "1=Active association"
    datetime started_at
    datetime ended_at "NULL if ongoing"
  }
  MEMBER_VOLUNTEER_ACTIVITIES {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    enum activity_code "THULIR_FIELD_VISIT | KOSALAI_VOLUNTEER | SPIRITUAL_VOLUNTEER | AMUTHA_BHOJANAM_VOLUNTEER | GURUKULAM_SUPPORT | EVENT_SUPPORT"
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
  KOSALAI_VOLUNTEER_LOGS {
    bigint(20) id PK
    bigint(20) member_id FK "-> MEMBERS.id"
    varchar(40) volunteer_type "GAUSHALA_CARE | FEEDING | MAINTENANCE"
    date activity_date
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

  alt Lead Final Decision: Accepted (Simplified Flow — No Separate Trustee Approval)
    TL->>API: Accept Candidate -> Provision/Link Member ID + thulir_id + THULIR_STUDENT
    API->>NOTIF: Enqueue thulir_accepted (portal.suct.in unlocked)
    NOTIF-->>APP: Congratulations + thulir_id + portal.suct.in access
  else Staff Rejects (NotAccepted) or Applicant Withdraws (Withdrawn)
    TL->>API: Reject with mandatory rejection_reason (or Applicant withdraws)
    API->>NOTIF: Enqueue thulir_not_accepted (or withdrawn confirmation)
    NOTIF-->>APP: Decision notice + Tracker shows Not Accepted / Withdrawn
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
    varchar(15) primary_phone UK "Nullable E.164 +91 (self-login)"
    varchar(15) contact_phone "Non-unique guardian/household phone"
    boolean is_minor "1=Requires guardian_member_id"
    bigint(20) guardian_member_id FK "Nullable -> MEMBERS.id"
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
    json communication_preferences "Cleared on admin deactivation"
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
    bigint(20) member_id FK "NULL until Accepted (unless existing member)"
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

  Note over SPA,API: Self-deactivation (DangerZoneSection and POST /auth/me/deactivate) is REMOVED (404)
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
    id: 'tpl-fin-l1-overview',
    level: 'L1',
    parentId: null,
    name: 'Finance & Donation End-to-End Overview (L1)',
    code: `flowchart LR
  subgraph Channels["1. Donation Channels (No Approval Flow)"]
    DONOR["Public Donor\\n/donate (no login)"]
    STAFF["Finance Staff\\n/finance?tab=record"]
  end

  subgraph Gateway["2. Payment Gateway"]
    EAZY["ICICI Eazypay\\nAES-128-ECB + SHA-512\\n/txreponse.php callback"]
    VERIFY["EazyPGVerify\\nServer-to-Server Check"]
  end

  subgraph Core["3. Finance Service (FastAPI)"]
    VAL["Validation & Exact Money\\nDecimal -> BIGINT paise"]
    STATE["Status State Machine\\n(Direct Success on Offline)"]
    RCPT["Receipt Engine\\nSUCT/YYYY-YY/00001\\nHalf-A4 PDF"]
    RECON["Timeout Sweep & Recon\\nEvery 5 min (ARQ / Worker)"]
    LEDGER["Ledger Search, Edit,\\nRemarks & Async Exports"]
  end

  subgraph Data["4. Storage & Delivery"]
    DB[("MariaDB / SQLite\\nfinance_transactions\\nfinance_receipts\\nfinance_receipt_counters\\nreport_export_jobs")]
    NOTIF["NotificationWorker\\n80G / Non-80G Email\\nPDF Attached"]
    BELL["ARQ reports Queue\\nXLSX / PDF / CSV\\nNotificationBell"]
    AUDIT[("Immutable AuditLog")]
  end

  DONOR --> VAL
  STAFF --> VAL
  VAL -->|Build URL first| EAZY
  EAZY -->|Signed POST| STATE
  EAZY -.->|Unsigned non-success| VERIFY
  VERIFY --> STATE
  STAFF -->|Direct Success| STATE
  VAL --> DB
  STATE --> DB
  STATE -->|Success / Completed| RCPT
  RCPT --> DB
  RCPT -->|Enqueue| NOTIF
  NOTIF -.->|Stamp email_sent_at| DB
  RECON <-->|Live verify only| VERIFY
  RECON --> STATE
  LEDGER <--> DB
  LEDGER -->|POST /exports 202| BELL
  BELL -.->|Ready download| DB
  STATE --> AUDIT
  LEDGER --> AUDIT
  BELL --> AUDIT`,
  },
  {
    id: 'tpl-fin-online-checkout',
    level: 'L2',
    parentId: 'tpl-fin-l1-overview',
    name: 'Online Donation & ICICI Eazypay Checkout Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor D as Donor
  participant SPA as Public Donate UI (/donate)
  participant API as FastAPI Finance Router
  participant GW as ICICI Eazypay Adapter
  participant DB as Database (finance_transactions)

  Note over D,SPA: Defaults: need80g=true, paymentMode=UPI (no login required)
  D->>SPA: Fill donor details, 4 fund amounts, PAN, ID type/number, mode
  SPA->>SPA: Client validation (50/48 names, mobile 6-9, Decimal <= 99,99,999)
  SPA->>API: POST /finance/donations/initiate
  API->>API: IP rate limit + re-validate all fields
  API->>GW: Build AES-128-ECB URL BEFORE DB insert (no orphan rows)
  Note over GW: Masks donor email with EAZYPAY_DONOR_EMAIL_OVERRIDE
  alt Provider disabled or misconfigured
    GW-->>API: PaymentGatewayUnavailable
    API-->>SPA: HTTP 503 (no Initiated row created)
  else URL built (live or dev simulator)
    API->>DB: Insert Initiated row (DONyymmdd... ref, SecretBox ID) + AuditLog
    API-->>SPA: 200 referenceNo + redirectUrl
    SPA->>GW: Redirect donor to Eazypay (or /donate/status?dev=1)
    GW-->>API: POST /txreponse.php or /finance/donations/callback
    API-->>D: HTTP 303 /donate/status?ref=...&ticket=... (30-min TTL)
    D->>SPA: Load status page (no PII leaked)
    SPA->>API: GET /finance/donations/{ref}/status?ticket=...
    API-->>SPA: Status, receiptNo, fresh receiptTicket
    opt Receipt issued
      D->>API: View or Download receipt.pdf?ticket=...
    end
  end`,
  },
  {
    id: 'tpl-fin-callback',
    level: 'L3',
    parentId: 'tpl-fin-online-checkout',
    name: 'ICICI Eazypay Callback Verification & Fallback Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  participant BANK as ICICI Eazypay (or Dev Sim)
  participant NGX as Nginx (/txreponse.php)
  participant API as process_callback
  participant VERIFY as EazyPGVerify (Live)
  participant DB as Database

  BANK->>NGX: Cross-site POST form callback
  NGX->>API: Proxy POST /finance/donations/callback
  alt RS signature missing
    alt Response_Code not in E000,E006 and live adapter supports verify
      API->>DB: Lookup online tx by ReferenceNo, then rollback (no lock)
      API->>VERIFY: Server-to-server verify(reference_no)
      VERIFY-->>API: VerifyResult (status, fees, sdt, amount)
      API->>DB: _apply_verify_result (amount guard) + AuditLog + commit
      API-->>BANK: HTTP 303 /donate/status?ref=...&ticket=...
    else Missing RS on E000 / E006 or unknown ref
      API-->>BANK: HTTP 400 invalid_signature (DB untouched)
    end
  else RS signature present
    API->>API: Constant-time SHA-512 compare_digest across 14 fields + key
    alt Signature invalid or merchant/SubMerchantId mismatch
      API-->>BANK: HTTP 400 invalid_signature / merchant_mismatch
    else Signature and merchant valid
      API->>API: Check Transaction_Amount & Total_Amount (fee-aware, 0.00 allowed on non-Success)
      alt Amount mismatch
        API-->>BANK: HTTP 400 amount_mismatch
      else Valid idempotent transition (TimedOut recovers on E000)
        API->>DB: Update status, response_code, fees, pg_transaction_id, history
        opt Status in Success / Completed
          API->>DB: issue_receipt_and_notify (atomic FY counter)
        end
        API->>DB: Write FINANCE_CALLBACK_PROCESSED audit + commit
        API-->>BANK: HTTP 303 /donate/status?ref=...&ticket=...
      end
    end
  end`,
  },
  {
    id: 'tpl-fin-offline-entry',
    level: 'L2',
    parentId: 'tpl-fin-l1-overview',
    name: 'Offline Donation Direct Recording Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor S as Finance Staff (finance.manage)
  participant UI as Record Tab (/finance?tab=record)
  participant API as POST /finance/transactions/manual-entry
  participant DB as Database
  participant RCPT as Receipt Engine
  participant NOTIF as NotificationWorker

  Note over S,UI: Legacy parity: NO approval / Maker-Checker flow (deferred to future if needed)
  Note over S,UI: Defaults: need80g=false, paymentMode=Cash (all 8 modes accepted)
  S->>UI: Enter optional donor fields, amounts, mode
  opt DirectAccountTransfer or Cheque
    S->>UI: Optional bank/cheque externalReference (<=27 chars)
  end
  opt Backdated entry
    S->>UI: Optional IST transactionDate and transactionTime (not future)
  end
  UI->>API: Submit payload (direct record, no pending approval queue)
  API->>API: Validate optional donor fields, amounts, date <= now+300s, unique ref
  alt Duplicate externalReference (pre-check or IntegrityError race)
    API-->>UI: HTTP 422 externalReference already exists
  else Valid entry
    API->>DB: Insert row directly as Success (SU... or externalReference)
    API->>RCPT: Issue sequential receipt (SUCT/YYYY-YY/00001) + pdf_sha256
    RCPT->>DB: Check 80G (need80g AND PAN AND NOT Cash > Rs.2000)
    opt Donor email present and not noemail@gmail.com
      RCPT->>NOTIF: Enqueue 80G or non-80G receipt email with PDF ref
    end
    API->>DB: Audit FINANCE_MANUAL_ENTRY + commit
    API-->>UI: 200 transaction + receipt details
    UI-->>S: Show receipt number, View/Download PDF & link to detail page
  end`,
  },
  {
    id: 'tpl-fin-receipt-email',
    level: 'L2',
    parentId: 'tpl-fin-l1-overview',
    name: '80G Receipt Eligibility, PDF & Async Email Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  participant SVC as Finance Service
  participant CNT as finance_receipt_counters
  participant PDF as receipt_pdf.py (Half-A4)
  participant DB as finance_receipts
  participant Q as NotificationLog Queue
  participant W as NotificationWorker
  participant SMTP as Email Adapter / Donor

  SVC->>DB: Check existing receipt by unique transaction_id
  alt Already issued
    DB-->>SVC: Return existing receipt (idempotent)
  else Not issued yet
    SVC->>CNT: Atomic UPSERT increment for IST FY (Apr 1 - Mar 31)
    CNT-->>SVC: Next sequential number -> SUCT/YYYY-YY/00001
    SVC->>SVC: eligible_80g = need80g AND PAN present AND NOT (Cash and total > 2000)
    SVC->>PDF: Render half-A4 PDF (logo.png, sign.png, Decimal amounts, fee rows)
    Note over PDF: Escapes donor text, hides noemail@gmail.com, omits ref on Cash, gates 80G text on eligible_80g
    PDF-->>SVC: PDF bytes -> compute pdf_sha256
    SVC->>DB: Insert finance_receipts (email_sent_at = NULL) + update pg_receipt_no
  end
  opt Donor email present and not noemail@gmail.com
    SVC->>Q: Enqueue finance_donation_receipt or finance_donation_receipt_non_80g
    Note over Q: Attachment stores transaction_id ref only (no PDF blob in DB)
    W->>PDF: Build PDF live on worker tick using trust settings
    W->>SMTP: Deliver email with PDF + trust_phone + trust_email
    SMTP-->>W: status = delivered
    W->>DB: Stamp receipt.email_sent_at = delivered_at
  end`,
  },
  {
    id: 'tpl-fin-state',
    level: 'L2',
    parentId: 'tpl-fin-l1-overview',
    name: 'Donation Payment Status Lifecycle (State Diagram)',
    code: `stateDiagram-v2
  [*] --> Initiated: Online donation URL built
  [*] --> Success: Offline direct entry (no approval flow)

  Initiated --> Pending: E00327 / E00328 / E00329 / E00331
  Initiated --> Unknown: Unrecognized EazyPGVerify status
  Initiated --> Success: E000 / E006 or verify rip/sip
  Initiated --> Completed: EazyPGVerify success
  Initiated --> Cancelled: E00335
  Initiated --> Failed: Decline / error code
  Initiated --> TimedOut: Timeout sweep (30 min default)

  Pending --> Success: E000 / verify rip/sip
  Pending --> Completed: EazyPGVerify success
  Pending --> Failed: Decline / timeout
  Pending --> Cancelled: User cancelled
  Pending --> TimedOut: Timeout sweep

  Unknown --> Pending: Verify pending
  Unknown --> Success: Verify rip/sip
  Unknown --> Completed: Verify success
  Unknown --> Failed: Verify failed

  TimedOut --> Pending: Late verify pending (7-day window)
  TimedOut --> Success: Late E000 callback or verify rip/sip
  TimedOut --> Completed: Late EazyPGVerify success

  Success --> Completed: Bank settlement confirmed
  Success --> Refunded: Manual ledger refund (step-up)
  Completed --> Refunded: Manual ledger refund (step-up)

  Failed --> [*]
  Cancelled --> [*]
  Refunded --> [*]`,
  },
  {
    id: 'tpl-fin-reconcile',
    level: 'L3',
    parentId: 'tpl-fin-state',
    name: 'Donation Reconciliation & Reference Lookup Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  participant TRG as ARQ Cron / In-Process Worker / Staff UI
  participant SVC as Finance Reconcile Service
  participant DB as Database
  participant GW as EazyPGVerify (Live Adapter)

  TRG->>SVC: reconcile_batch(limit=50)
  SVC->>DB: _sweep_timeouts_ids (stale online Initiated/Pending/Unknown -> TimedOut)
  SVC->>DB: db.flush() (autoflush=False) + exclude timed_out_ids from this run
  SVC->>DB: Select online candidates + TimedOut within 7-day recovery window
  SVC->>DB: Snapshot (id, reference_no, total_amt) + db.commit() (no lock during HTTP)
  opt Provider is live (worker) or supports_verify (staff)
    loop Each snapshot
      SVC->>GW: GET EazyPGVerify?merchantid=...&pgreferenceno=... (timeout, HTTP 200)
      GW-->>SVC: status, ezpaytranid, amount, trandate, sdt, BA, PF, TAX, PaymentMode
    end
  end
  loop Each verify result
    SVC->>SVC: Check reported amount vs total_amt (+ fees), mismatch audits & skips
    SVC->>DB: Preserve existing response_code if verify omits it, save fees & sdt
    opt Newly Success / Completed
      SVC->>DB: issue_receipt_and_notify (idempotent)
    end
  end
  SVC->>DB: Audit FINANCE_BATCH_RECONCILED + commit
  Note over TRG,GW: Standalone verify-reference checks DB first, unknown refs do read-only EazyPGVerify`,
  },
  {
    id: 'tpl-fin-er',
    level: 'L2',
    parentId: 'tpl-fin-l1-overview',
    name: 'Finance Ledger, Receipt & Audit Schema (ER Diagram)',
    code: `erDiagram
  MEMBERS ||--o{ FINANCE_TRANSACTIONS : "optional member_id link"
  MEMBERS ||--o{ REPORT_EXPORT_JOBS : "requests async export"
  MEMBERS ||--o{ MEMBER_NOTIFICATIONS : "receives bell alerts"
  FINANCE_TRANSACTIONS ||--o| FINANCE_RECEIPTS : "issues 0..1 (unique tx_id)"
  FINANCE_RECEIPT_COUNTERS ||--o{ FINANCE_RECEIPTS : "financial_year sequence"
  FINANCE_TRANSACTIONS ||--o{ AUDIT_LOGS : "entity_id audit trail"

  FINANCE_TRANSACTIONS {
    int id PK
    varchar(30) reference_no UK "DON... / SU... / external ref <=27"
    varchar(64) pg_transaction_id "Text (avoids legacy int overflow)"
    varchar(40) pg_receipt_no
    int member_id FK "Nullable canonical member"
    varchar(160) payee_name
    varchar(20) payee_mobile
    varchar(120) payee_email "NULL when blank"
    varchar(30) id_card_type "aadhaar | driving_license | voter_id"
    text id_number_enc "SecretBox encrypted"
    varchar(40) id_number_masked "Returned to UI"
    varchar(20) pan "Nullable uppercase PAN"
    boolean need_80g
    bigint edu_amt "BIGINT paise (Money TypeDecorator)"
    bigint ab_amt "BIGINT paise"
    bigint dr_amt "BIGINT paise"
    bigint othr_amt "BIGINT paise"
    bigint total_amt "BIGINT paise"
    bigint service_tax_amt "Gateway tax in paise"
    bigint processing_fee_amt "Gateway fee in paise"
    varchar(30) payment_mode "8 modes (5 online, 3 offline)"
    varchar(20) payment_status "9-state matrix"
    varchar(20) response_code "E000..E0864 preserved"
    text status_history_json "Append-only JSON timeline + remarks"
    bigint transaction_date "UTC epoch (IST filtered)"
    bigint settlement_date "UTC epoch"
    varchar(20) approval_status "Empty (no approval flow in Phase 1)"
  }
  FINANCE_RECEIPTS {
    int id PK
    int transaction_id FK, UK
    varchar(7) financial_year "IST FY e.g. 2026-27"
    varchar(40) receipt_no UK "SUCT/2026-27/00001"
    boolean eligible_80g "need_80g & PAN & not Cash>2000"
    bigint issued_at "UTC epoch"
    bigint email_sent_at "Stamped on worker delivery only"
    varchar(64) pdf_sha256 "Refreshed on donor edits"
  }
  FINANCE_RECEIPT_COUNTERS {
    varchar(7) financial_year PK
    int last_number "Atomic counter per FY"
  }
  MEMBERS {
    int id PK
    varchar(24) member_code UK
  }
  REPORT_EXPORT_JOBS {
    varchar(36) id PK
    varchar(40) domain "finance_transactions"
    int requested_by_member_id FK
    varchar(10) format "xlsx | pdf | csv"
    boolean mask_sensitive "Default true"
    text filters_json "Sanitized filter snapshot"
    text fields_json "Allow-listed keys (34 max)"
    varchar(20) status "queued | processing | ready | failed | expired"
    bigint expires_at "Private artifact retention"
  }
  MEMBER_NOTIFICATIONS {
    varchar(36) id PK
    int member_id FK
    varchar(40) category "export_ready | export_failed"
    varchar(255) action_url "Authorized download URL"
    bigint read_at "Nullable UTC epoch"
  }
  AUDIT_LOGS {
    int id PK
    int actor_member_id FK
    varchar(80) action "FINANCE_* and finance.export.*"
    varchar(50) entity_type
    varchar(64) entity_id
  }`,
  },
  // =========================================================================
  // 3.2 PEOPLE & RELATIONSHIP MANAGEMENT (MEMBER MANAGEMENT) — L1 / L2 / L3
  // =========================================================================
  {
    id: 'tpl-mem-l1-overview',
    level: 'L1',
    parentId: null,
    name: 'Member Management End-to-End Overview (L1)',
    code: `flowchart LR
  subgraph Intake["1. Omni-Channel Intake"]
    I1["Walk-In / Front Desk\\n(3.6 Reception Lookup)"]
    I2["Self-Registration & OTP\\n(portal.suct.in / auth)"]
    I3["Online & Cash Donations\\n(donate.suct.in / 3.7)"]
    I4["Programme Enrolment\\n(Thulir / Gurukulam / Spiritual)"]
    I5["Legacy Spreadsheets\\n(Bulk XLSX/CSV Import)"]
  end

  subgraph Hub["2. Central People Hub (3.2 — Heart of Trust)"]
    DEDUP["Deduplication Engine\\nPhone + Email + Aadhaar HMAC\\nCollision -> Approval Queue"]
    CORE[("MEMBERS\\n1 Human = 1 member_id\\nSUCT-MEM-YYYY-NNNN")]
    REL["MEMBER_RELATIONSHIPS\\nParent-Child · Spouse · Mentor\\nGuardian · Referee · Emergency"]
    ASSOC["MEMBER_ASSOCIATIONS\\nComposite Multi-Area Roles\\n+ Volunteer Activity Tags"]
    CONS["Consent, DOB, Marriage Date\\nRoutine Wishes (EN/TA)\\nDPDP Audit History"]
  end

  subgraph Consumers["3. Cross-Area Consumers (All 14 Areas)"]
    C1["3.1 Trust & RBAC Roles\\n3.14 Compliance & Audit"]
    C2["3.3 Programmes\\nThulir · Gurukulam · Spiritual\\nAmutha Bhojanam · Kosalai"]
    C3["3.4 Events · 3.5 Rooms\\n3.6 Front Desk & Meals"]
    C4["3.7 Finance & 80G\\n3.9 Certificates & QR"]
    C5["3.12 Comms & Birthdays\\n3.13 Trustee Analytics"]
    C6["Member 360 Self-Service\\n(portal.suct.in) + Merge"]
  end

  I1 --> DEDUP
  I2 --> DEDUP
  I3 --> DEDUP
  I4 --> DEDUP
  I5 --> DEDUP
  DEDUP --> CORE
  CORE --> REL
  CORE --> ASSOC
  CORE --> CONS
  CORE --> C1
  CORE --> C2
  CORE --> C3
  CORE --> C4
  CORE --> C5
  CORE --> C6`,
  },
  {
    id: 'tpl-mem-intake-dedup',
    level: 'L2',
    parentId: 'tpl-mem-l1-overview',
    name: 'Member Intake, Deduplication & Registration Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor SRC as Reception / Staff / Self-Reg / Programme Enrol
  participant API as FastAPI Member Service
  participant DEDUP as Dedup & Identity Matcher
  participant DB as MariaDB (members, associations, approval_requests)
  participant NOTIF as NotificationService
  participant AUD as AuditLog

  SRC->>API: Submit person record (name, phone, optional email, DOB, Aadhaar, type)
  API->>API: Validate E.164 +91, RFC email, DOB < today, PIN & compute Aadhaar HMAC
  API->>DEDUP: Check existing MEMBERS (primary_phone, email, aadhaar_hmac)
  alt Exact 1:1 Match Found
    DEDUP-->>API: Return existing member_id (zero duplicate created)
    API->>DB: Upsert MEMBER_ASSOCIATIONS (e.g. VISITOR / DONOR / GURUKULAM)
    API->>AUD: Log MEMBER_ASSOCIATION_ADDED
    API-->>SRC: Return existing SUCT-MEM-YYYY-NNNN
  else Partial / Cross-Row Collision (phone matches A, email/Aadhaar matches B)
    DEDUP-->>API: Conflict detected
    API->>DB: Insert APPROVAL_REQUESTS (action=MEMBER_COLLISION, status=PENDING)
    API->>NOTIF: Alert MAGARAGAM_MANAGER / HEAD_TRUSTEE
    API-->>SRC: HTTP 409 Pending Duplicate Review (no silent overwrite)
  else No Existing Match
    API->>DB: INSERT MEMBERS (SUCT-MEM-YYYY-NNNN, keycloak_sub=NULL if offline)
    API->>DB: INSERT MEMBER_ASSOCIATIONS + MEMBER_CONSENT_LOGS
    API->>AUD: Log MEMBER_CREATED (masked PII only)
    opt Contact verified & opt-in allowed
      API->>NOTIF: Enqueue member_welcome (Member ID + EN/TA template)
    end
    API-->>SRC: HTTP 201 New SUCT-MEM-YYYY-NNNN
  end`,
  },
  {
    id: 'tpl-mem-bulk-import',
    level: 'L3',
    parentId: 'tpl-mem-intake-dedup',
    name: 'Legacy Member Bulk Import & Collision Queue Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor ADM as MAGARAGAM_MANAGER / SYSTEM_ADMIN
  participant UI as Member Import UI (/admin/members/import)
  participant API as FastAPI Import API
  participant WRK as Async Import Worker
  participant DB as MariaDB (member_import_jobs, members, approval_requests)
  participant BELL as NotificationBell

  ADM->>UI: Upload XLSX / CSV + select column mapping & source_module
  UI->>API: POST /members/imports?dry_run=true
  API->>API: Validate headers, UTF-8 Tamil names, file type & size
  API-->>UI: Preview stats (New, Exact Match, Collision, Invalid rows)
  ADM->>UI: Confirm Commit Import
  UI->>API: POST /members/imports (mode=commit) -> HTTP 202 job_id
  API->>DB: Insert member_import_jobs (status=queued, checkpoint_row=0)
  WRK->>DB: Poll job & process rows in atomic batches (resume from checkpoint)
  loop Each Row
    WRK->>DB: Match phone / email / aadhaar_hmac
    alt Valid New Row
      WRK->>DB: Insert MEMBERS (is_legacy_import=true, keycloak_sub=NULL) + ASSOCIATION
    else Exact Existing Match
      WRK->>DB: Link missing association / alumni fields (no duplicate)
    else Cross-Row Collision
      WRK->>DB: Queue APPROVAL_REQUESTS (MEMBER_MERGE / COLLISION)
    else Schema Error
      WRK->>WRK: Append row + error reason to error CSV
    end
    WRK->>DB: Advance checkpoint_row
  end
  WRK->>DB: Finalize job + write MEMBER_BULK_IMPORTED audit log
  WRK->>BELL: Notify importer with Summary & Error ZIP download link`,
  },
  {
    id: 'tpl-mem-rel-graph',
    level: 'L2',
    parentId: 'tpl-mem-l1-overview',
    name: 'Member Relationships, Family Tree & Multi-Role Graph (Flowchart)',
    code: `flowchart TD
  subgraph Family["Family & Guardian Links (Separate Member IDs)"]
    P1["Member A (SUCT-MEM-2024-0012)\\nRole: DONOR + TRUSTEE\\nVolunteer: KOSALAI_VOLUNTEER"]
    C1["Member B (SUCT-MEM-2026-0148)\\nProgramme: Gurukulam (GKLM-2026-0031)\\nAssociation: PARTICIPANT"]
    S1["Member C (SUCT-MEM-2024-0099)\\nRole: THULIR_STUDENT (Alumni)\\nAssociation: MENTOR"]
  end

  subgraph Governance["Trust, Staff & Programme Links"]
    ST1["Member D (SUCT-MEM-2023-0005)\\nRole: THULIR_COORDINATOR\\nStaff Dept: Education"]
    FV1["Member E (SUCT-MEM-2025-0210)\\nVolunteer: is_volunteer=true\\nScoped Login: THULIR_FIELD_VISITOR"]
    N1["Member F (SUCT-MEM-2026-0301)\\nRole: THULIR_STUDENT (Studying)\\nOffline Guardian Linked"]
  end

  P1 -->|"PARENT_OF / CHILD_OF\\n(scope=GURUKULAM)"| C1
  P1 -->|"EMERGENCY_CONTACT"| ST1
  S1 -->|"MENTOR_OF\\n(scope=THULIR)"| N1
  ST1 -->|"COORDINATES / STAFF_OF"| N1
  P1 -->|"REFEREE_OF"| N1
  FV1 -->|"VOLUNTEER: THULIR_FIELD_VISIT"| N1`,
  },
  {
    id: 'tpl-mem-merge-flow',
    level: 'L2',
    parentId: 'tpl-mem-l1-overview',
    name: 'Member 360 Projection & Maker-Checker Duplicate Merge (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor MM as MAGARAGAM_MANAGER (Maker)
  actor HT as HEAD_TRUSTEE / TRUSTEE (Checker)
  participant API as FastAPI Member Service
  participant DB as MariaDB (members & child FKs)
  participant AUD as AuditLog
  participant NOTIF as NotificationService

  Note over MM,API: Member 360 Unified Read
  MM->>API: GET /api/v1/members/{id}/360
  API->>DB: Query Profile + Relationships + Associations + Donations + Programmes + Visits + Certs + Comms
  API->>API: Apply RBAC field projection (mask Aadhaar/hardship/donor amounts if unauthorized)
  API-->>MM: Return unified 360 timeline

  Note over MM,NOTIF: Controlled Duplicate Merge (Maker != Checker)
  MM->>API: POST /api/v1/members/merges (surviving_id, duplicate_id, reason)
  API->>API: Guard surviving_id != duplicate_id & check conflicting login accounts
  API->>DB: Insert APPROVAL_REQUESTS (action=MEMBER_MERGE, status=PENDING)
  API->>NOTIF: Notify Checker(s) of pending merge
  HT->>API: POST /approvals/{id}/decide (APPROVE, Step-Up auth_time <= 300s)
  API->>API: Enforce maker_id != checker_id
  API->>DB: BEGIN TX -> Re-point DONATIONS, RELATIONSHIPS, ASSOCIATIONS, VOLUNTEER_TAGS, VISITS, ROOM_BOOKINGS, CERTIFICATES, PROGRAMMES, NOTIFICATION_LOGS
  API->>DB: Soft-deactivate duplicate_id (is_active=false, merged_into_id=surviving_id) -> COMMIT
  API->>AUD: Append immutable MEMBER_MERGED (before/after snapshot IDs)
  API->>NOTIF: Notify surviving member & Maker`,
  },
  {
    id: 'tpl-mem-volunteer-lifecycle',
    level: 'L3',
    parentId: 'tpl-mem-rel-graph',
    name: 'Volunteer Pool, Assignment Routing & Status Lifecycle (State Diagram)',
    code: `stateDiagram-v2
  [*] --> OfflineMember: Walk-in / Cash Donor / Legacy Import (keycloak_sub=NULL)
  [*] --> ActiveMember: Self-Reg / Programme Enrol (keycloak_sub linked)

  OfflineMember --> ActiveMember: First Verified Login (same member_id)
  OfflineMember --> ActiveVolunteer: Tagged is_volunteer=true + Skills
  ActiveMember --> ActiveVolunteer: Tagged is_volunteer=true + Skills

  ActiveVolunteer --> ScopedFieldLogin: Granted Temp Role (e.g. THULIR_FIELD_VISITOR)
  ScopedFieldLogin --> ActiveVolunteer: Task Closed / Role Revoked (keeps Member ID)

  ActiveMember --> Inactive: No Activity / Opt-Out
  ActiveVolunteer --> Inactive: Volunteer Paused
  Inactive --> ActiveMember: Re-engaged

  ActiveMember --> Suspended: Admin Security Suspension (0s token cutoff)
  Suspended --> ActiveMember: Reinstated (Maker-Checker)

  ActiveMember --> Deceased: Record Preserved (Birthday & Comms Stopped)
  OfflineMember --> Deceased: Record Preserved (Birthday & Comms Stopped)
  ActiveMember --> MergedDuplicate: Merged into Surviving member_id
  OfflineMember --> MergedDuplicate: Merged into Surviving member_id

  Deceased --> [*]
  MergedDuplicate --> [*]`,
  },
  {
    id: 'tpl-mem-extended-er',
    level: 'L2',
    parentId: 'tpl-mem-l1-overview',
    name: 'Member Extended Directory, Consent & Smart-Card Schema (ER Diagram)',
    code: `erDiagram
  MEMBERS ||--o{ MEMBER_RELATIONSHIPS : "member_id / related_member_id"
  MEMBERS ||--o{ MEMBER_ASSOCIATIONS : "multi-area roles"
  MEMBERS ||--o{ MEMBER_VOLUNTEER_ACTIVITIES : "volunteer tags & skills"
  MEMBERS ||--o{ MEMBER_CONSENT_LOGS : "DPDP & wish consent"
  MEMBERS ||--o{ MEMBER_WISH_LOGS : "birthday & anniversary wishes"
  MEMBERS ||--o{ MEMBER_SMART_CARDS : "Active RFID/NFC UID mapping"
  MEMBERS ||--o{ MEMBER_IMPORT_JOBS : "initiated_by"
  MEMBERS ||--o{ APPROVAL_REQUESTS : "merge / collision review"
  MEMBERS ||--o{ AUDIT_LOGS : "actor"

  MEMBERS {
    bigint(20) id PK "1 Human = 1 ID"
    varchar(24) member_code UK "SUCT-MEM-YYYY-NNNN"
    varchar(64) qr_token UK "Opaque signed Member QR"
    char(36) unique_uuid UK
    varchar(64) keycloak_sub UK "NULL if offline"
    varchar(50) first_name
    varchar(50) last_name
    enum gender "Male | Female | Transgender"
    date dob "Drives birthday wishes"
    date wedding_date "Optional milestone"
    varchar(5) blood_group
    varchar(100) education_qualification
    varchar(100) occupation
    varchar(20) marital_status
    varchar(15) primary_phone UK "Nullable E.164 +91 (self-login owners)"
    varchar(15) contact_phone "Non-unique guardian/household phone"
    boolean is_minor "1=Requires guardian_member_id"
    bigint(20) guardian_member_id FK "Nullable -> MEMBERS.id"
    varchar(100) email UK "Nullable"
    varchar(16) aadhaar_masked
    char(64) aadhaar_hmac UK "Blind dedup index"
    enum preferred_language "EN | TA"
    boolean is_volunteer
    date bereavement_pause_until "Suppresses wishes temporarily"
    varchar(100) alumni_company
    json alumni_skills_json
    enum member_status "Active | Inactive | Suspended | Deceased | Merged"
    bigint(20) merged_into_member_id FK "Nullable self-FK"
    boolean is_legacy_import
    boolean is_active
    datetime token_valid_after
  }
  MEMBER_RELATIONSHIPS {
    bigint(20) id PK
    bigint(20) member_id FK
    bigint(20) related_member_id FK "!= member_id"
    enum relationship_type "PARENT_OF | CHILD_OF | SPOUSE_OF | SIBLING_OF | GUARDIAN_OF | MENTOR_OF | REFEREE_OF | EMERGENCY_CONTACT"
    varchar(40) scope_area "TRUST | THULIR | GURUKULAM | KOSALAI | NULL"
    boolean is_primary_guardian
    boolean is_active
    datetime started_at
    datetime ended_at
  }
  MEMBER_ASSOCIATIONS {
    bigint(20) id PK
    bigint(20) member_id FK
    varchar(50) management_area "Any of 14 areas"
    enum association_type "TRUSTEE | STAFF | LEAD | COORDINATOR | VOLUNTEER | STUDENT | PARTICIPANT | DONOR | VISITOR | GUEST | MENTOR | ALUMNI"
    varchar(40) source_entity_type
    varchar(64) source_entity_id
    boolean is_active
    datetime started_at
    datetime ended_at
  }
  MEMBER_VOLUNTEER_ACTIVITIES {
    bigint(20) id PK
    bigint(20) member_id FK
    varchar(50) activity_code
    json skills_json
    varchar(80) availability_window
    boolean is_active
  }
  MEMBER_CONSENT_LOGS {
    bigint(20) id PK
    bigint(20) member_id FK
    enum purpose "DPDP_CORE | MEDIA | WHATSAPP | SMS | EMAIL | BIRTHDAY | ANNIVERSARY | ROUTINE_WISHES"
    varchar(20) consent_version
    boolean granted
    varchar(40) source_channel
    timestamp recorded_at
  }
  MEMBER_WISH_LOGS {
    bigint(20) id PK
    bigint(20) member_id FK
    enum occasion_type "BIRTHDAY | MARRIAGE_ANNIVERSARY | MEMBER_ANNIVERSARY | VOLUNTEER_ANNIVERSARY | FESTIVAL | CUSTOM_MILESTONE"
    date occasion_date
    int occasion_year
    enum channel "IN_APP | PUSH | EMAIL | SMS | WHATSAPP"
    varchar(80) template_key
    enum status "queued | sent | delivered | failed | skipped_optout"
    datetime sent_at
  }
  MEMBER_SMART_CARDS {
    bigint(20) id PK
    bigint(20) member_id FK
    varchar(64) card_uid UK
    enum status "Active | Lost | Replaced | Deactivated"
    varchar(120) deactivated_reason
    bigint(20) issued_by FK
    datetime issued_at
    datetime deactivated_at
  }
  MEMBER_IMPORT_JOBS {
    varchar(36) id PK
    bigint(20) initiated_by FK
    varchar(40) source_module
    int total_rows
    int checkpoint_row
    int created_count
    int matched_count
    int collision_count
    int error_count
    enum status "queued | processing | completed | failed"
  }
  APPROVAL_REQUESTS {
    bigint(20) id PK
    varchar(40) action_type "MEMBER_MERGE | MEMBER_COLLISION"
    bigint(20) maker_member_id FK
    bigint(20) checker_member_id FK
    enum status "PENDING | APPROVED | REJECTED"
  }
  AUDIT_LOGS {
    bigint(20) id PK
    bigint(20) actor_member_id FK
    varchar(80) action
    varchar(64) entity_id
  }`,
  },
  {
    id: 'tpl-mem-quick-scan-seq',
    level: 'L2',
    parentId: 'tpl-mem-l1-overview',
    name: 'Universal Member Quick Scan (Member ID / QR / RFID) Across Modules (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor STF as Staff / Coordinator / Cashier / Reception
  participant UI as Shared MemberQuickScanBar (Any Module)
  participant API as FastAPI POST /members/resolve-scan
  participant DB as MariaDB (members, smart_cards, bookings, roles)
  participant AUD as audit_logs

  Note over STF,UI: Context = THULIR | GURUKULAM | EVENT | WISHES | VISITOR | ROOM_BOOKING | DONATION | CERT | MEMBER_360
  STF->>UI: Scan RFID card (USB-HID/WebNFC), Camera QR, or enter SUCT-MEM / Booking QR
  UI->>UI: Auto-detect input type (RFID UID | Signed QR | Booking QR | Member Code | Phone)
  UI->>API: POST /api/v1/members/resolve-scan (input, input_type, context)
  API->>API: Validate JWT, rate limit & module permission for requested context
  alt Input is RFID / NFC UID
    API->>DB: Lookup MEMBER_SMART_CARDS by card_uid (indexed < 300ms p95)
    opt Card status is Lost | Replaced | Deactivated
      API->>AUD: Log SCAN_CARD_REJECTED (actor, card_uid masked, context)
      API-->>UI: HTTP 409 card_deactivated (show alert banner + replace option)
    end
  else Input is Signed Member QR or Booking/Event QR
    API->>DB: Verify opaque qr_token / qr_pass_token -> resolve member_id (+ linked booking/reg)
  else Input is Member Code or Phone fallback
    API->>DB: Indexed lookup on member_code / primary_phone / contact_phone
  end
  alt Member Not Found or Card Unassigned
    API-->>UI: HTTP 404 member_not_found (+ can_create / can_link_card flags)
    UI-->>STF: Offer 1-click Create Member (REQ-MEM-04) or Link RFID Card (REQ-MEM-10)
  else Member Resolved
    API->>DB: Check member_status (flag Suspended / Deceased / Minor guardian notice)
    API->>API: Apply RBAC + context field projection (no raw Aadhaar / unauthorized finance)
    API->>AUD: Log MEMBER_SCAN_RESOLVED (actor, member_id, input_type, context)
    API-->>UI: Prefill payload tailored to context
    UI-->>STF: Auto-load Thulir / Gurukulam / Event / Wishes / Visitor / Room / Donor form
  end`,
  },

  // =========================================================================
  // 3.2 MEMBER WISHES & 3.4 ACTIVITY & EVENT MANAGEMENT — L1 / L2 / L3
  // =========================================================================
  {
    id: 'tpl-mem-wishes-seq',
    level: 'L2',
    parentId: 'tpl-mem-l1-overview',
    name: 'Routine Birthday, Marriage Anniversary & Milestone Wishes Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  participant CRON as Daily Scheduler (Asia/Kolkata)
  participant SVC as Member Milestone & Wish Service
  participant DB as MariaDB (members, consent_logs, wish_logs, templates)
  participant WRK as NotificationWorker
  participant NOTIF as WA / SMS / Email / Push / In-App

  CRON->>SVC: Trigger daily run (honors notif.quiet_hours)
  SVC->>DB: Query Active non-deceased members matching today (leap-year 29 Feb -> 28 Feb)
  Note over SVC,DB: Matches DOB (Birthday), wedding_date (Marriage Anniversary), joined_at (Member/Volunteer/Alumni Anniversary), Festival/Trust Day
  loop Each Matched Member + Occasion
    SVC->>DB: Check MEMBER_CONSENT_LOGS (BIRTHDAY / ANNIVERSARY / ROUTINE_WISHES)
    SVC->>DB: Check idempotency key (member_id + occasion_type + occasion_year)
    alt Opted-Out or Deceased or Already Sent This Year
      SVC->>DB: Record skipped_optout (or skip silently)
    else Eligible
      SVC->>DB: Load active EN / TA template matching preferred_language
      SVC->>DB: Insert MEMBER_WISH_LOGS (status=queued) + NOTIFICATION_LOGS
      WRK->>NOTIF: Dispatch personalized greeting on opted-in channels
      NOTIF-->>WRK: Delivery status callback
      WRK->>DB: Stamp delivered / failed (retry transient failure)
    end
  end
  Note over DB: Visible in Member 360 timeline & admin wish delivery report`,
  },
  {
    id: 'tpl-evt-l1-overview',
    level: 'L1',
    parentId: null,
    name: 'Events, Workshops & Paid/Free Participation Overview (L1)',
    code: `flowchart LR
  subgraph Catalog["1. Event Types (Standalone or Programme-Linked)"]
    E1["Standalone Trust Events\\nAnnual Day · Open Gatherings"]
    E2["Thulir Events\\nIT Council · AI Workshop\\nSpoken English · Anniversary"]
    E3["Gurukulam Events\\nRefreshment Camp · Workshops"]
    E4["Spiritual Events\\nSivaratri · Guru Purnima\\nZoom Meditations · Sync-Ups"]
  end

  subgraph Core["2. Activity & Event Engine (3.4)"]
    CFG["Mode & Pricing Setup\\nOnline / Offline / Hybrid\\nFREE · PAID · OPTIONAL"]
    REG["Registration & Capacity\\nWaitlist · Eligibility Guard"]
    PAY["3.7 Finance Payment Gate\\nVerify Paid / Waiver Check\\n(3.7 owns money & receipts)"]
    GATE["Link & Pass Delivery\\nZoom / YouTube Link OR\\nHall/QR Pass (EN/TA)"]
    ATT["Unified Attendance Capture\\nOffline (3.6) · Zoom Log\\nYouTube Check-In · Series %"]
  end

  subgraph Rollup["3. Cross-Area Roll-Up & Outputs"]
    R1["Member 360 Profile (3.2)"]
    R2["Thulir Student Page\\nParticipations & Fee Tab"]
    R3["Gurukulam & Spiritual\\nParticipant Pages"]
    R4["Meals (3.6) & Certs (3.9)\\nAnalytics (3.13) & Audit"]
  end

  E1 --> CFG
  E2 --> CFG
  E3 --> CFG
  E4 --> CFG
  CFG --> REG
  REG --> PAY
  PAY --> GATE
  GATE --> ATT
  ATT --> R1
  ATT --> R2
  ATT --> R3
  ATT --> R4`,
  },
  {
    id: 'tpl-evt-paid-reg-seq',
    level: 'L2',
    parentId: 'tpl-evt-l1-overview',
    name: 'Paid & Free Event Registration, Payment Gate & Waiver Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor M as Member / Student / Public
  actor LEAD as Event / Programme Lead
  participant API as FastAPI Event API (3.4)
  participant FIN as 3.7 Finance Service
  participant DB as MariaDB (events, registrations, approval_requests)
  participant NOTIF as NotificationService

  M->>API: Register for event (e.g. AI Workshop, Spoken English, Sivaratri, Annual Day)
  API->>DB: Verify eligibility, capacity & no duplicate registration
  alt Event pricing_type == FREE
    API->>DB: Insert registration (status=Confirmed, payment_status=NotRequired)
    API->>NOTIF: Send venue pass or Zoom/YouTube joining link immediately
  else Event pricing_type == PAID (or Optional Contribution selected)
    alt Eligible Scholarship / Approved Waiver
      LEAD->>API: Request Fee Waiver (Maker) -> Trustee Checker approves (if required)
      API->>DB: Mark payment_status=Waived, status=Confirmed + AUDIT_LOGS
      API->>NOTIF: Send joining link / confirmed pass
    else Payment Required
      API->>DB: Hold seat (status=AwaitingPayment, payment_status=Pending, hold_expires_at)
      API->>FIN: Create linked checkout ref (donate.suct.in / Eazypay or offline cash/UPI)
      FIN-->>API: Payment Verified callback (finance_tx_ref + receipt_no)
      API->>DB: Flip status=Confirmed, payment_status=Verified (zero money stored outside 3.7)
      API->>NOTIF: Release Zoom/YouTube link OR Venue Pass + receipt notice
    end
  end
  opt Hold Expires Unpaid
    API->>DB: Mark Expired & release seat to next Waitlisted registrant
  end`,
  },
  {
    id: 'tpl-evt-state',
    level: 'L2',
    parentId: 'tpl-evt-l1-overview',
    name: 'Event & Registration / Attendance Lifecycle (State Diagram)',
    code: `stateDiagram-v2
  [*] --> Draft: Coordinator creates Standalone or Programme event
  Draft --> Published: Approved & live on suct.in / portal
  Published --> RegistrationOpen: Within registration window
  RegistrationOpen --> Ongoing: Event start time reached
  Ongoing --> Completed: All sessions concluded
  Completed --> Closed: Attendance locked & certs queued
  Draft --> Cancelled: Event cancelled
  Published --> Cancelled: Event cancelled (triggers notices/refund review)
  RegistrationOpen --> Cancelled: Event cancelled (triggers notices/refund review)
  Closed --> [*]
  Cancelled --> [*]

  note right of RegistrationOpen
    Registration states: Waitlisted, AwaitingPayment, Confirmed, Cancelled, Expired
  end note
  note right of Ongoing
    Attendance states: Present, Late, Excused, Absent, WalkIn
  end note`,
  },
  {
    id: 'tpl-evt-attendance-rollup',
    level: 'L2',
    parentId: 'tpl-evt-l1-overview',
    name: 'Event Attendance Capture & Cross-Page Participation Roll-Up (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor REC as Front Desk (3.6) / Event Coord
  actor ZOOM as Zoom / YouTube Live
  participant API as FastAPI Event Attendance API
  participant DB as MariaDB (event_registrations, attendance_logs, members)
  participant FD as 3.6 Meal Counts
  participant CERT as 3.9 Certificate Engine
  participant UI as Member 360 / Thulir Student Page / Gurukulam Page

  alt Offline / Hybrid On-Site Track
    REC->>API: Mark Present / WalkIn (Member ID, phone, QR or roster)
    API->>DB: Save ATTENDANCE_LOGS (capture_mode=MANUAL or QR)
    API->>FD: Update live on-site meal headcount
  else Online / Hybrid Virtual Track
    ZOOM-->>API: Webhook or CSV import (join_time, leave_time, duration_mins)
    API->>DB: Match email / member_code -> save ZOOM / YOUTUBE attendance
    opt Unmatched Online Display Name
      API->>DB: Queue coordinator reconciliation (never auto-create duplicate member)
    end
  end
  API->>DB: Recompute per-member event/series attendance_pct & status
  UI->>API: Open Thulir Student Page -> Events & Workshops Tab
  API-->>UI: Return IT Council / AI / Spoken English / Anniversary / Annual Day rows + Mode + Paid/Free/Waived + Receipt + Cert links
  opt Event Completed & Threshold Met
    API->>CERT: Trigger bulk participation certificates (3.9)
  end`,
  },
  {
    id: 'tpl-evt-er',
    level: 'L2',
    parentId: 'tpl-evt-l1-overview',
    name: 'Events, Pricing, Registrations, Attendance & Participation Schema (ER Diagram)',
    code: `erDiagram
  EVENTS ||--o{ EVENT_SESSIONS : "single or multi-session series"
  EVENTS ||--o{ EVENT_REGISTRATIONS : "registrations & payment gate"
  EVENT_SESSIONS ||--o{ ATTENDANCE_LOGS : "per-session attendance"
  MEMBERS ||--o{ EVENT_REGISTRATIONS : "member_id"
  MEMBERS ||--o{ ATTENDANCE_LOGS : "member_id"
  THULIR_STUDENTS ||--o{ EVENT_REGISTRATIONS : "visible on Thulir student page"
  FINANCE_TRANSACTIONS ||--o| EVENT_REGISTRATIONS : "3.7 payment ref (optional)"
  EVENTS ||--o{ CERTIFICATES : "3.9 participation certs"
  EVENTS ||--o{ AUDIT_LOGS : "immutable log"

  EVENTS {
    bigint(20) id PK
    varchar(32) event_code UK "EVT-YYYY-NNNN"
    varchar(160) title "e.g. AI Workshop, Spoken English, Sivaratri, Annual Day"
    enum scope_type "STANDALONE | PROGRAMME"
    varchar(30) programme_code "Nullable: THULIR | GURUKULAM | SPIRITUAL | AMUTHA_BHOJANAM | KOSALAI"
    enum event_category "WORKSHOP | CLASS | CAMP | FESTIVAL | MEDITATION | ANNIVERSARY | ANNUAL_DAY | MEETING"
    enum delivery_mode "OFFLINE | ONLINE | HYBRID"
    enum pricing_type "FREE | PAID | OPTIONAL_CONTRIBUTION"
    bigint fee_amount_paise "Exact paise, 0 when FREE"
    enum finance_purpose_type "EVENT_FEE | SUBSCRIPTION | OPTIONAL_DONATION"
    boolean is_80g_allowed "Default 0 for mandatory fees (dec-3)"
    boolean allow_scholarship_waiver
    decimal_5_2 min_attendance_pct_for_cert
    varchar(80) venue_or_hall_ref "3.5 Hall if Offline/Hybrid"
    varchar(255) online_join_ref "Zoom / YouTube adapter ref"
    int max_capacity
    boolean is_published_on_web
    enum status "Draft | Published | RegistrationOpen | Ongoing | Completed | Closed | Cancelled"
  }
  EVENT_SESSIONS {
    bigint(20) id PK
    bigint(20) event_id FK
    int session_no "1..N for Spoken English / camp series"
    varchar(120) session_title
    enum delivery_mode "OFFLINE | ONLINE | HYBRID"
    datetime starts_at
    datetime ends_at
  }
  EVENT_REGISTRATIONS {
    bigint(20) id PK
    bigint(20) event_id FK
    bigint(20) member_id FK "-> MEMBERS.id"
    bigint(20) registered_by_member_id FK "Self or parent/group booker"
    varchar(24) thulir_id FK "Nullable quick-link"
    varchar(24) gurukulam_id FK "Nullable quick-link"
    enum registration_source "SELF | FAMILY_GROUP | STAFF | BULK | WALKIN"
    enum status "Waitlisted | AwaitingPayment | Confirmed | Cancelled | Expired"
    enum payment_status "NotRequired | Pending | Verified | Waived | Refunded | ConvertedToDonation"
    bigint amount_due_paise "Exact paise"
    varchar(40) finance_tx_ref "3.7 Finance link"
    bigint(20) waiver_approved_by FK "Checker if Waived"
    boolean guardian_consent_recorded "Required if minor"
    text dietary_notes
    boolean join_link_sent
    decimal_5_2 attendance_pct "Rolled up across sessions"
    enum overall_attendance "Registered | Attended | Partial | Absent"
  }
  ATTENDANCE_LOGS {
    bigint(20) id PK
    bigint(20) event_id FK "Nullable if non-event"
    bigint(20) session_id FK "Nullable if single-entry"
    varchar(40) source_type "EVENT | GURUKULAM | SPIRITUAL | MEETING"
    varchar(64) source_id
    bigint(20) member_id FK
    enum capture_mode "MANUAL | QR | RFID | ZOOM | YOUTUBE"
    enum status "Present | Late | Excused | Absent | WalkIn"
    int duration_minutes "For Zoom/online logs"
    datetime joined_at
    datetime left_at
    datetime captured_at
    bigint(20) captured_by FK
    boolean guardian_notified
  }
  MEMBERS {
    bigint(20) id PK
    varchar(24) member_code UK
  }
  THULIR_STUDENTS {
    varchar(24) thulir_id PK
    bigint(20) member_id UK
  }
  FINANCE_TRANSACTIONS {
    int id PK
    varchar(30) reference_no UK
  }
  CERTIFICATES {
    bigint(20) id PK
    varchar(48) cert_no UK
  }
  AUDIT_LOGS {
    bigint(20) id PK
    bigint(20) actor_member_id FK
    varchar(80) action
  }`,
  },
  {
    id: 'tpl-evt-cancel-refund-seq',
    level: 'L2',
    parentId: 'tpl-evt-l1-overview',
    name: 'Event Cancellation, Reschedule & Refund / Conversion Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor LEAD as Event / Programme Lead (Maker)
  actor CHK as HEAD_TRUSTEE / TRUSTEE (Checker)
  actor REG as Confirmed Registrant
  participant API as FastAPI Event API (3.4)
  participant FIN as 3.7 Finance Service
  participant NOTIF as NotificationService
  participant AUD as AuditLog

  LEAD->>API: Request Cancel or Reschedule event (mandatory reason)
  opt Paid Event with Verified Registrations
    API->>CHK: Create APPROVAL_REQUESTS (Maker-Checker + Step-Up MFA)
    CHK->>API: Approve Cancellation / New Date
  end
  API->>NOTIF: Notify all Confirmed, AwaitingPayment & Waitlisted registrants (EN/TA)
  loop Each Paid Verified Registrant
    REG->>API: Select Option (1-time link or portal)
    alt Option A: Full / Policy Refund
      API->>FIN: Flag refund request in 3.7 (Step-Up MFA manual bank refund)
      FIN-->>API: payment_status = Refunded
    else Option B: Transfer Seat to Rescheduled Date
      API->>API: Move registration to new event date (keeps finance_tx_ref)
    else Option C: Convert Fee to Voluntary Trust Donation
      API->>FIN: Create voluntary donation adjustment (consent recorded, 80G per dec-3)
      FIN-->>API: payment_status = ConvertedToDonation
    end
  end
  API->>AUD: Append EVENT_CANCELLED or EVENT_RESCHEDULED + resolution summary`,
  },
  {
    id: 'tpl-fd-emergency-safety-seq',
    level: 'L2',
    parentId: 'tpl-fd-l1-overview',
    name: 'Campus Minor Pickup, Emergency Muster Roll & Incident Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor GUARD as Parent / Authorized Guardian
  actor REC as Front Desk / Camp Coordinator
  actor MM as MAGARAGAM_MANAGER / Trustee
  participant API as FastAPI Front Desk API (3.6)
  participant DB as MariaDB (visits, relationships, rooms, incidents)
  participant NOTIF as NotificationService

  alt Minor Camp / Event Pickup Verification
    GUARD->>REC: Requests pickup of minor participant
    REC->>API: GET /front-desk/minors/{member_id}/authorized-pickups
    API->>DB: Read active is_primary_guardian and EMERGENCY_CONTACT links
    alt Guardian Matches Authorized List + ID Check
      REC->>API: Confirm hand-over + stamp actual_checkout_at + pickup_verified_by
    else Unlisted Person
      API-->>REC: Block release! Call primary guardian and escalate to MM
    end
  else Emergency Evacuation Muster Roll
    REC->>API: GET /front-desk/muster-roll (1-tap live headcount)
    API->>DB: Union CheckedIn Visitors + Accompanying Guests + Residents + Event Check-Ins
    API-->>REC: Printable / mobile campus roster with room, cohort & guardian phone
  else Safety / Medical Incident or Lost-and-Found
    REC->>API: POST /front-desk/incidents (category, severity, encrypted S3 photo)
    opt High / Medical Severity
      API->>NOTIF: Immediate alert to MAGARAGAM_MANAGER & HEAD_TRUSTEE
    end
  end`,
  },

  // =========================================================================
  // 3.9 CERTIFICATE & CREDENTIAL MANAGEMENT — L1 / L2 / L3
  // =========================================================================
  {
    id: 'tpl-cert-l1-overview',
    level: 'L1',
    parentId: null,
    name: 'Certificate & Credential End-to-End Overview (L1)',
    code: `flowchart LR
  subgraph Sources["1. Source Records (All Linked to member_id)"]
    S1["Events & Workshops (3.4)\\nAttendance Threshold"]
    S2["Gurukulam Completion (3.3)\\nCohort + Attendance Check"]
    S3["Thulir Award / Completion (3.3)\\nScholar Milestones"]
    S4["Spiritual & Volunteer Support\\n(3.3 / 3.2 Appreciation)"]
    S5["Finance 80G Bridge (3.7)\\nReceipts & Form 10BE*"]
  end

  subgraph Engine["2. Certificate Engine (3.9)"]
    TPL["Versioned Templates\\nEN/TA · Signatories · Seal"]
    ELIG["Eligibility & Approval\\nCoordinator / Lead / Trustee"]
    CNT["Atomic Serial Counter\\nSUCT/CERT/TYPE/FY/00001"]
    PDF["Async PDF Worker\\nQR Code + SHA-256 Hash"]
  end

  subgraph Output["3. Storage, Delivery & Verification"]
    S3B[("Private Encrypted S3\\nImmutable Snapshot")]
    DEL["NotificationService\\nEmail · WA · SMS · Portal"]
    VER["Public QR Verify\\n/certificates/verify/{no}\\nZero-PII Status Badge"]
    REV["Re-Issue & Revocation\\nSuperseded Chain + Audit"]
  end

  S1 --> ELIG
  S2 --> ELIG
  S3 --> ELIG
  S4 --> ELIG
  S5 -.->|"Template/PDF primitives"| TPL
  TPL --> PDF
  ELIG --> CNT
  CNT --> PDF
  PDF --> S3B
  S3B --> DEL
  S3B --> VER
  REV --> S3B
  REV --> VER`,
  },
  {
    id: 'tpl-cert-state',
    level: 'L2',
    parentId: 'tpl-cert-l1-overview',
    name: 'Certificate Issuance, Superseding & Revocation Lifecycle (State Diagram)',
    code: `stateDiagram-v2
  [*] --> Draft: Coordinator / Lead / System prepares record
  Draft --> PendingApproval: Submitted for approval (per cert type)
  Draft --> Cancelled: Withdrawn before issue
  PendingApproval --> Rejected: Approver declines with reason
  PendingApproval --> Approved: Per-type approver / Checker signs off
  Approved --> Rendering: Serial allocated + queued to PDF worker
  Rendering --> Issued: PDF + QR + SHA-256 saved to encrypted S3
  Rendering --> RenderFailed: Worker error (retryable)
  RenderFailed --> Rendering: Retry failed item only
  Issued --> Delivered: Email / WhatsApp / Portal delivery confirmed
  Issued --> Superseded: Correction re-issue links replaces_cert_id
  Delivered --> Superseded: Correction re-issue links replaces_cert_id
  Issued --> Revoked: Checker approves invalidation with reason
  Delivered --> Revoked: Checker approves invalidation with reason
  Cancelled --> [*]
  Rejected --> [*]
  Superseded --> [*]
  Revoked --> [*]`,
  },
  {
    id: 'tpl-cert-issue-seq',
    level: 'L2',
    parentId: 'tpl-cert-l1-overview',
    name: 'Single & Batch Certificate Issuance Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor REQ as Coordinator / Programme Lead (Maker)
  actor APP as Per-Type Approver (Lead / HEAD_TRUSTEE Checker)
  participant API as FastAPI Certificate API
  participant DB as MariaDB (templates, counters, certificates)
  participant WRK as Async PDF Worker
  participant S3 as Private Encrypted S3
  participant NOTIF as NotificationService

  REQ->>API: Select active template_version + recipient(s) + source record
  API->>DB: Verify eligibility (attendance % / completion / verified volunteer activity)
  API->>DB: Check idempotency key (type + source_entity + member_id)
  API->>DB: Insert certificates (status=PendingApproval, template_snapshot_json)
  API->>NOTIF: Notify required Approver
  APP->>API: Approve issuance (Step-Up MFA for Completion / Official / Trustee letters)
  API->>DB: Atomic UPSERT cert_number_counters -> SUCT/CERT/{TYPE}/{YYYY-YY}/{00001}
  API->>DB: Move status=Rendering + commit
  WRK->>DB: Render PDF from frozen template_snapshot_json + signatory PNG + QR URL
  WRK->>WRK: Compute SHA-256 checksum
  WRK->>S3: Upload immutable private PDF
  WRK->>DB: Update status=Issued, storage_key, pdf_sha256 + append AUDIT_LOGS
  WRK->>NOTIF: Deliver PDF link via Email / WhatsApp / SMS / Portal Bell`,
  },
  {
    id: 'tpl-cert-batch-worker',
    level: 'L3',
    parentId: 'tpl-cert-issue-seq',
    name: 'Async Batch Certificate Generation & Idempotency Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor LEAD as Programme Lead / Event Coord
  participant API as FastAPI Certificate Batch API
  participant WRK as Python Background Worker
  participant DB as MariaDB (cert_batch_jobs, certificates)
  participant S3 as Private Encrypted S3
  participant BELL as NotificationBell

  LEAD->>API: POST /certificates/batches (template_id, source_cohort_id, member_ids)
  API->>DB: Create cert_batch_jobs (status=queued) + return HTTP 202 batch_id
  WRK->>DB: Fetch queued batch job
  loop Each Recipient in Cohort
    WRK->>DB: Check attendance/eligibility & unique idempotency key
    alt Already Issued
      WRK->>WRK: Increment skipped_duplicate_count
    else Ineligible
      WRK->>WRK: Record reason in failed_items_json
    else Eligible
      WRK->>DB: Allocate atomic serial number + snapshot template
      WRK->>S3: Generate & upload PDF with QR + SHA-256
      WRK->>DB: Mark Issued + enqueue recipient delivery
    end
  end
  WRK->>DB: Update batch summary (issued, skipped, failed) + AUDIT_LOGS
  WRK->>BELL: Push completion notice (with Retry Failed button)
  opt Partial Failures Exist
    LEAD->>API: POST /certificates/batches/{id}/retry-failed
  end`,
  },
  {
    id: 'tpl-cert-verify-reissue',
    level: 'L2',
    parentId: 'tpl-cert-l1-overview',
    name: 'Public QR Verification & Controlled Re-Issue Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor PUB as External Verifier (Public — No Login)
  actor MK as Certificate Desk / Lead (Maker)
  actor CK as HEAD_TRUSTEE / TRUSTEE (Checker)
  participant API as FastAPI Verification & Re-Issue API
  participant DB as MariaDB (certificates, verification_logs, audit_logs)
  participant NOTIF as NotificationService

  Note over PUB,DB: Public Zero-PII Verification Portal
  PUB->>API: GET /certificates/verify/{cert_no} (IP rate limited)
  API->>DB: Lookup certificate + log cert_verification_logs (no PII)
  alt Status = Issued / Delivered
    API-->>PUB: VALID badge + title + masked name + programme/event + date + authority
  else Status = Superseded
    API-->>PUB: SUPERSEDED badge + link/reference to replacement cert_no
  else Status = Revoked
    API-->>PUB: REVOKED badge + public reason code + revoked_at
  else Not Found
    API-->>PUB: NOT FOUND (uniform 404, no enumeration hint)
  end

  Note over MK,NOTIF: Controlled Re-Issue or Revocation (Zero Silent Edits)
  MK->>API: POST /certificates/{id}/reissue OR /revoke (mandatory reason)
  API->>DB: Insert APPROVAL_REQUESTS (Maker-Checker for official/completion)
  CK->>API: Approve with Step-Up MFA (maker_id != checker_id)
  API->>DB: Old cert -> SUPERSEDED (or REVOKED) + watermark metadata
  opt Re-Issue
    API->>DB: Mint new cert_no with replaces_cert_id = old.id + regenerate PDF
  end
  API->>DB: Append immutable AUDIT_LOGS
  API->>NOTIF: Notify recipient of replacement / revocation`,
  },
  {
    id: 'tpl-cert-er',
    level: 'L2',
    parentId: 'tpl-cert-l1-overview',
    name: 'Certificates, Templates, Batches & Verification Schema (ER Diagram)',
    code: `erDiagram
  CERT_TEMPLATES ||--o{ CERTIFICATES : "frozen snapshot"
  CERT_SIGNATORIES ||--o{ CERT_TEMPLATES : "authorized signer"
  CERT_NUMBER_COUNTERS ||--o{ CERTIFICATES : "atomic FY serial"
  CERT_BATCH_JOBS ||--o{ CERTIFICATES : "batch_id"
  MEMBERS ||--o{ CERTIFICATES : "recipient member_id"
  CERTIFICATES ||--o| CERTIFICATES : "replaces_cert_id"
  CERTIFICATES ||--o{ CERT_VERIFICATION_LOGS : "public scan log"
  FINANCE_RECEIPTS ||--o| CERTIFICATES : "3.7 80G bridge (optional)"
  CERTIFICATES ||--o{ AUDIT_LOGS : "immutable trail"

  CERT_TEMPLATES {
    bigint(20) id PK
    varchar(40) cert_type "WORKSHOP | GURUKULAM | THULIR | SPIRITUAL | VOLUNTEER | APPRECIATION | OFFICIAL | TAX_80G"
    varchar(16) version "semver e.g. 1.2.0"
    enum language "EN | TA | BILINGUAL"
    text html_template "Validated {{placeholders}}"
    json required_fields_json
    varchar(40) approver_role "COORDINATOR | PROG_LEAD | HEAD_TRUSTEE"
    bigint(20) signatory_id FK
    enum status "Draft | PendingApproval | Active | Retired"
    bigint(20) approved_by FK
  }
  CERT_SIGNATORIES {
    bigint(20) id PK
    bigint(20) member_id FK
    varchar(100) display_name
    varchar(100) designation
    varchar(255) signature_s3_key "Private encrypted PNG"
    date effective_from
    date effective_to
    boolean is_active
  }
  CERT_NUMBER_COUNTERS {
    varchar(30) cert_type PK
    varchar(7) financial_year PK "e.g. 2026-27"
    int last_number "Atomic UPSERT"
  }
  CERT_BATCH_JOBS {
    varchar(36) id PK
    bigint(20) template_id FK
    varchar(40) source_entity_type
    varchar(64) source_entity_id
    int total_count
    int issued_count
    int skipped_count
    int failed_count
    json failed_items_json
    enum status "queued | processing | completed | partial | failed"
  }
  CERTIFICATES {
    bigint(20) id PK
    varchar(48) cert_no UK "SUCT/CERT/TYPE/YYYY-YY/00001"
    varchar(36) verify_token UK "Signed QR ref"
    bigint(20) member_id FK "-> MEMBERS.id"
    bigint(20) template_id FK
    json template_snapshot_json "Immutable issued copy"
    varchar(40) cert_type
    varchar(40) source_entity_type "EVENT | GURUKULAM | THULIR | VOLUNTEER_ACTIVITY | RECEIPT"
    varchar(64) source_entity_id
    bigint(20) replaces_cert_id FK "Nullable chain"
    varchar(36) batch_id FK "Nullable"
    enum status "Draft | PendingApproval | Approved | Rendering | Issued | Delivered | Superseded | Revoked | Cancelled | RenderFailed"
    varchar(255) pdf_storage_key "Encrypted S3"
    char(64) pdf_sha256
    text revoke_or_reissue_reason
    bigint(20) approved_by FK
    datetime issued_at
    datetime delivered_at
  }
  CERT_VERIFICATION_LOGS {
    bigint(20) id PK
    bigint(20) certificate_id FK
    varchar(64) requester_ip_hash
    varchar(20) outcome "VALID | SUPERSEDED | REVOKED | NOT_FOUND"
    timestamp verified_at
  }
  MEMBERS {
    bigint(20) id PK
    varchar(24) member_code UK
  }
  FINANCE_RECEIPTS {
    int id PK
    varchar(40) receipt_no UK
  }
  AUDIT_LOGS {
    bigint(20) id PK
    bigint(20) actor_member_id FK
    varchar(80) action
    varchar(64) entity_id
  }`,
  },

  // =========================================================================
  // 3.5 FACILITY & RESOURCE MGMT + ONLINE ROOM BOOKING — L1 / L2 / L3
  // =========================================================================
  {
    id: 'tpl-fac-l1-overview',
    level: 'L1',
    parentId: null,
    name: 'Facility, Room Management & Online Booking Overview (L1)',
    code: `flowchart LR
  subgraph Channels["1. Demand Channels"]
    C1["Public Guests (suct.in/stay)\\nOTP Gate + Mobile Search"]
    C2["Members & Donors (portal.suct.in)\\nMember Rate Tier + History"]
    C3["Front Desk Walk-Ins (3.6)\\nReception Direct Allotment"]
    C4["Gurukulam (3.3) & Events (3.4)\\nCohort Blocks & Hall Bookings"]
  end

  subgraph Core["2. Facility & Resource Mgmt (3.5 — Master Owner)"]
    CAT["Buildings, Floors, Rooms, Dorms\\nHalls, Beds & Pricing Tiers"]
    BLK["Blackout Dates & Policies\\nLead Time · Max Stay · Approval"]
    OBK["Online Availability & Holds\\nSELECT FOR UPDATE + 20m TTL"]
    HAL["Hall & Venue Calendar\\nSetup & Teardown Buffers"]
    RES["Reusable Resources / Assets\\nIssue & Return Checklists"]
    MNT["Maintenance Work Orders\\nSafety Auto-Block & Vendor Bills"]
  end

  subgraph Downstream["3. Connected Trust Services"]
    FIN["3.7 Finance (Sole Money Owner)\\nEazypay · Non-80G · Refunds"]
    FD["3.6 Front Desk & Kitchen\\nQR Check-In · Cleaning · Meals"]
    NOTIF["Notifications (EN | TA)\\nRMB Pass/QR · Alerts · No-Show"]
    RPT["3.13 Analytics & Exports\\nOccupancy · Rev vs Cost · MTTR"]
  end

  C1 --> OBK
  C2 --> OBK
  C3 --> CAT
  C4 --> HAL
  C4 --> CAT
  CAT --> OBK
  BLK --> OBK
  MNT -->|"Auto-Block Maintenance"| CAT
  MNT -->|"Repair Bill"| FIN
  OBK -->|"Deposit / Stay Fee"| FIN
  OBK -->|"Confirmed QR Pass"| FD
  OBK --> NOTIF
  HAL --> RES
  RES -->|"Damaged Return"| MNT
  CAT --> RPT
  OBK --> RPT
  HAL --> RPT
  MNT --> RPT`,
  },
  {
    id: 'tpl-fac-online-booking-seq',
    level: 'L2',
    parentId: 'tpl-fac-l1-overview',
    name: 'Online Room & Dormitory Booking, Payment & Check-In Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor GUEST as Guest (suct.in/stay) / Member
  actor MGR as MAGARAGAM_MANAGER
  actor REC as Reception (3.6 Front Desk)
  participant API as FastAPI Facilities API
  participant DB as MariaDB (facility_*, room_bookings, members)
  participant FIN as 3.7 Finance (ICICI Eazypay)
  participant NOTIF as NotificationService (EN | TA)

  GUEST->>API: GET /public/facilities/search (dates, guests, gender, category, accessible)
  API->>DB: Filter [check_in, check_out), exclude Maintenance/Blackout/Active Holds (< 500ms p95)
  API-->>GUEST: Live rooms/beds, photos, amenities, exact paise rate & approval badge
  opt Public Guest (Not Logged In)
    GUEST->>API: Verify Mobile/Email OTP (REQ-AUTH-05)
    API->>DB: Match or create single offline MEMBERS row (REQ-MEM-04, zero dupes)
  end
  GUEST->>API: POST /public/facilities/bookings (occupants, optional ID proof, meal opt-in)
  API->>DB: Validate gender vs dorm, minor consent, magic-byte ID upload & stay policy caps
  API->>DB: SELECT ... FOR UPDATE on target bed_ids -> prevent concurrent double-booking
  alt Room requires_approval = true
    API->>DB: Insert ROOM_BOOKINGS (status=AwaitingApproval, no charge yet)
    API->>NOTIF: Notify MAGARAGAM_MANAGER of pending stay request
    MGR->>API: Approve stay request (or Reject with reason)
  end
  opt Paid Stay / Deposit Required
    API->>DB: Set status=AwaitingPayment, hold_expires_at = NOW + 20 mins
    API->>FIN: Start checkout (ACCOMMODATION_FEE, is_80g_allowed=false, exact paise)
    FIN-->>API: Verified callback on_finance_tx_verified(tx_ref)
  end
  API->>DB: Atomic TX -> status=Confirmed, issue RMB-YYYYMMDD-NNNN + qr_pass_token
  API->>NOTIF: Send Booking Pass, QR, directions & meal plan notice (WA/SMS/Email)
  opt Hold Expires Unpaid
    API->>DB: Sweep worker marks Expired & releases bed to live search
  end
  GUEST->>REC: Arrive at campus reception & present QR pass
  REC->>API: Scan qr_pass_token (3.6 Front Desk 1-click check-in)
  API->>DB: Confirmed -> CheckedIn, bed -> Occupied, Kitchen meal forecast synced`,
  },
  {
    id: 'tpl-fac-booking-state',
    level: 'L2',
    parentId: 'tpl-fac-l1-overview',
    name: 'Online Room Booking & Stay Lifecycle (State Diagram)',
    code: `stateDiagram-v2
  [*] --> AwaitingApproval: Online request (requires_approval = true)
  [*] --> AwaitingPayment: Instant paid online booking (20m hold)
  [*] --> Confirmed: Instant free / waived online booking (Checker approved)
  [*] --> Booked: Walk-in / Gurukulam cohort block (3.6 / 3.3)

  AwaitingApproval --> AwaitingPayment: Manager approves (paid room)
  AwaitingApproval --> Confirmed: Manager approves (free / waived)
  AwaitingApproval --> Rejected: Manager declines (reason logged)

  AwaitingPayment --> Confirmed: 3.7 Finance verifies payment (non-80G receipt)
  AwaitingPayment --> Expired: 20m hold TTL elapsed (bed freed)
  AwaitingPayment --> Cancelled: Guest abandons / cancels before pay

  Confirmed --> CheckedIn: QR scan check-in at 3.6 Front Desk
  Booked --> CheckedIn: Walk-in / cohort check-in at 3.6
  Confirmed --> Cancelled: Guest or admin cancel (dec-5 refund tier -> 3.7)
  Booked --> Cancelled: Reception / cohort cancel
  Booked --> NotAllotted: Pending request not allotted
  Confirmed --> NoShow: Past cutoff hour (alert sent, bed released)

  CheckedIn --> CheckedOut: Guest checks out (bed -> Cleaning in 3.6)

  Rejected --> [*]
  Expired --> [*]
  Cancelled --> [*]
  NoShow --> [*]
  NotAllotted --> [*]
  CheckedOut --> [*]`,
  },
  {
    id: 'tpl-fac-hall-resource-seq',
    level: 'L2',
    parentId: 'tpl-fac-l1-overview',
    name: 'Hall, Venue & Reusable Resource Reservation Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor ORG as Event / Programme Coordinator
  actor MGR as MAGARAGAM_MANAGER / HEAD_TRUSTEE
  actor STF as Facility / Logistics Staff
  participant API as FastAPI Facilities API
  participant DB as MariaDB (hall_bookings, facility_resources, work_orders)
  participant EVT as 3.4 Events / 3.3 Programmes

  ORG->>API: GET /facilities/halls/calendar (date range, min seating capacity)
  API->>DB: Check HALL_BOOKINGS + setup/teardown buffers + blackouts + maintenance
  API-->>ORG: Live hall availability timeline
  ORG->>API: POST /facilities/halls/bookings (event_ref, starts_at, ends_at, buffers)
  API->>DB: Validate zero overlap on [start - setup_buf, end + teardown_buf)
  alt Peak / Festival Date
    API->>DB: Insert status=PendingApproval
    MGR->>API: Approve reservation -> status=Reserved
  else Standard Date
    API->>DB: Insert status=Reserved & sync EVENTS.venue_or_hall_ref
  end
  ORG->>API: POST /facilities/resources/allocations (projector, mics, chairs, window)
  API->>DB: Reject Damaged/Maintenance/Retired or overlapping allocations (HTTP 409)
  API->>DB: Save RESOURCE_ALLOCATIONS (status=Reserved)
  opt Event Cancelled in 3.4
    EVT-->>API: Cancel linked venue & equipment reservations automatically
  end
  STF->>API: Issue equipment checklist (checked_out_by, condition=Good)
  STF->>API: Return checklist (returned_to, return_condition)
  alt return_condition = Damaged
    API->>DB: Flip asset to Maintenance & auto-open MAINTENANCE_WORK_ORDERS ticket
  else return_condition = Good
    API->>DB: Flip asset to Available & log audit entry
  end`,
  },
  {
    id: 'tpl-fac-maintenance-seq',
    level: 'L2',
    parentId: 'tpl-fac-l1-overview',
    name: 'Facility Maintenance Work Order & Auto-Blocking Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor STF as Staff / Housekeeping
  actor MGR as MAGARAGAM_MANAGER
  actor TECH as Technician / External Vendor
  actor HK as Housekeeping (3.6)
  participant API as FastAPI Maintenance API
  participant DB as MariaDB (maintenance_work_orders, facility_*, room_bookings)
  participant FIN as 3.7 Finance (Expenses & Payouts)
  participant NOTIF as NotificationService

  STF->>API: POST /facilities/maintenance (target_type, severity, defect notes, photo)
  API->>DB: Verify photo magic bytes -> encrypted private S3 + ticket_no (status=Open)
  opt severity HIGH/CRITICAL or Habitability Defect
    API->>DB: Auto-set room/bed/hall status=Maintenance (hidden from online & 3.6)
    API->>DB: Query upcoming Confirmed bookings -> flag for relocation
    API->>NOTIF: Alert MAGARAGAM_MANAGER (& HEAD_TRUSTEE if CRITICAL)
  end
  MGR->>API: Assign technician / vendor -> status=InProgress
  TECH->>API: Complete repair + submit completion notes & optional vendor invoice
  opt External Vendor Invoice
    API->>FIN: Route bill & cost_paise through 3.7 Finance Maker-Checker
  end
  MGR->>API: POST /facilities/maintenance/{id}/close (status=Closed)
  API->>DB: Room/Bed flips Maintenance -> Cleaning (NOT directly Active)
  HK->>API: Inspect & clear housekeeping turnaround checklist
  API->>DB: Flip status=Active -> immediately re-opens for online & 3.6 bookings`,
  },
  {
    id: 'tpl-fac-er',
    level: 'L2',
    parentId: 'tpl-fac-l1-overview',
    name: 'Facilities, Rooms, Beds, Online Bookings, Resources & Maintenance Schema (ER Diagram)',
    code: `erDiagram
  FACILITY_BUILDINGS ||--o{ FACILITY_ROOMS : "contains floors & spaces"
  FACILITY_ROOMS ||--o{ FACILITY_BEDS : "contains beds (0 for halls)"
  FACILITY_ROOMS ||--o{ FACILITY_BLACKOUTS : "date-range blackout blocks"
  FACILITY_BEDS ||--o{ ROOM_BOOKINGS : "allocated bed"
  MEMBERS ||--o{ ROOM_BOOKINGS : "occupant member_id"
  FINANCE_TRANSACTIONS ||--o{ ROOM_BOOKINGS : "finance_tx_ref (3.7)"
  FACILITY_ROOMS ||--o{ HALL_BOOKINGS : "venue reservations"
  EVENTS ||--o{ HALL_BOOKINGS : "event venue link (3.4)"
  FACILITY_RESOURCES ||--o{ RESOURCE_ALLOCATIONS : "scheduled asset use"
  HALL_BOOKINGS ||--o{ RESOURCE_ALLOCATIONS : "optional hall link"
  FACILITY_ROOMS ||--o{ FACILITY_RESOURCES : "home_room_id"
  FACILITY_ROOMS ||--o{ MAINTENANCE_WORK_ORDERS : "defect target"
  FACILITY_RESOURCES ||--o{ MAINTENANCE_WORK_ORDERS : "damaged asset ticket"
  FINANCE_TRANSACTIONS ||--o{ MAINTENANCE_WORK_ORDERS : "vendor repair bill"

  FACILITY_BUILDINGS {
    bigint(20) id PK
    varchar(30) building_code UK
    varchar(100) name
    varchar(60) campus_zone
    int floor_count
    enum status "Active | Inactive"
  }
  FACILITY_ROOMS {
    bigint(20) id PK
    bigint(20) building_id FK
    varchar(30) room_code UK
    int floor_no
    enum room_category "Room | MenDorm | WomenDorm | OthersDorm | Hall"
    int total_beds
    int seating_capacity
    bigint charge_per_bed_paise "Exact paise"
    bigint charge_per_room_paise "Exact paise"
    boolean is_online_bookable
    boolean requires_approval
    boolean is_accessible
    json amenities_json
    json photos_s3_keys_json
    enum status "Active | Maintenance | Cleaning | Blocked | Inactive"
  }
  FACILITY_BEDS {
    bigint(20) id PK
    bigint(20) room_id FK
    varchar(20) bed_no
    enum operational_status "Active | Booked | Occupied | Cleaning | Maintenance | Blocked | Inactive"
  }
  FACILITY_BLACKOUTS {
    bigint(20) id PK
    bigint(20) room_id FK
    date starts_on
    date ends_on
    varchar(120) reason "Festival / Camp / VIP / Deep Clean"
    bigint(20) created_by FK
  }
  ROOM_BOOKINGS {
    bigint(20) id PK
    varchar(32) booking_ref UK "RMB-YYYYMMDD-NNNN"
    bigint(20) member_id FK "Occupant MEMBERS.id"
    bigint(20) booked_by_member_id FK "Organizer / Self"
    bigint(20) visit_id FK "Nullable until 3.6 check-in"
    bigint(20) bed_id FK
    enum booking_source "OnlineSelfService | Visitor | GurukulamCohort | Event | Member"
    varchar(64) cohort_or_event_ref "Optional"
    date check_in_date
    date check_out_date
    bigint charge_amount_paise "Exact paise"
    boolean is_80g_allowed "Default 0 for stay fees (dec-3)"
    enum payment_status "NotRequired | Pending | Verified | Waived | Refunded"
    varchar(40) finance_tx_ref "Optional 3.7 link"
    datetime hold_expires_at "20m online pay hold"
    varchar(64) qr_pass_token UK
    varchar(255) pre_id_proof_s3_key "Encrypted private S3"
    boolean meal_plan_opt_in
    text cancellation_reason
    enum status "AwaitingApproval | AwaitingPayment | Confirmed | Booked | CheckedIn | CheckedOut | Cancelled | Expired | NoShow | Rejected | NotAllotted"
  }
  HALL_BOOKINGS {
    bigint(20) id PK
    bigint(20) room_id FK "room_category = Hall"
    bigint(20) event_id FK "Optional 3.4 link"
    datetime starts_at
    datetime ends_at
    int setup_buffer_mins
    int teardown_buffer_mins
    bigint(20) requested_by FK
    bigint(20) approved_by FK
    enum status "PendingApproval | Reserved | Completed | Cancelled"
  }
  FACILITY_RESOURCES {
    bigint(20) id PK
    varchar(32) asset_tag UK
    varchar(100) name
    varchar(40) category "AV | Seating | Bedding | Tent | Other"
    bigint(20) home_room_id FK
    enum status "Available | Reserved | InUse | Damaged | Maintenance | Retired"
  }
  RESOURCE_ALLOCATIONS {
    bigint(20) id PK
    bigint(20) resource_id FK
    bigint(20) hall_booking_id FK "Nullable"
    varchar(64) event_or_prog_ref "Optional"
    datetime starts_at
    datetime ends_at
    bigint(20) checked_out_by FK
    bigint(20) returned_to FK
    enum return_condition "Good | Damaged | Missing"
    enum status "Reserved | Issued | Returned | Cancelled"
  }
  MAINTENANCE_WORK_ORDERS {
    bigint(20) id PK
    varchar(32) ticket_no UK
    enum target_type "ROOM | BED | HALL | RESOURCE"
    bigint(20) target_id
    enum severity "LOW | MEDIUM | HIGH | CRITICAL"
    text defect_notes
    varchar(255) photo_s3_key "Encrypted private S3"
    bigint(20) assigned_to_member_id FK
    varchar(100) vendor_name
    bigint cost_paise "Exact paise"
    varchar(40) finance_tx_ref "Optional 3.7 expense link"
    enum status "Open | InProgress | Completed | Closed"
    datetime closed_at
  }
  MEMBERS {
    bigint(20) id PK
    varchar(24) member_code UK
  }
  FINANCE_TRANSACTIONS {
    varchar(40) tx_ref PK
    bigint amount_paise "Exact paise"
    boolean is_80g_allowed
  }
  EVENTS {
    bigint(20) id PK
    varchar(80) venue_or_hall_ref
  }`,
  },

  // =========================================================================
  // 3.6 FRONT DESK & OPERATIONS (VISITOR MANAGEMENT) — L1 / L2 / L3
  // =========================================================================
  {
    id: 'tpl-fd-l1-overview',
    level: 'L1',
    parentId: null,
    name: 'Front Desk, Visitor Management & Operations Overview (L1)',
    code: `flowchart LR
  subgraph Arrivals["1. Daily Campus Arrivals"]
    A1["Walk-In / General Visitor"]
    A2["Existing Member / Donor"]
    A3["Gurukulam Cohort Student"]
    A4["Volunteer / Staff / Vendor"]
  end

  subgraph Desk["2. Front Desk & Reception (3.6)"]
    LKP["Search MEMBERS First\\nCode / Phone / Name / QR"]
    CHK["Visitor Check-In & Pass\\nAccompanying + Purpose + ID"]
    ATT["On-Site Attendance Capture\\nEvent / Session / Cohort"]
    MEAL["Daily Meal Headcount\\n1-2 Click Kitchen Snapshot"]
    REG["Registers, Overstay Board\\n& Shift Handovers"]
  end

  subgraph Cross["3. Cross-Area Integrations"]
    RM["3.5 Facilities & Rooms\\nRooms · Beds · Dorms\\nCleaning Turnaround"]
    KIT["3.8 Kitchen & Inventory\\nGrocery Consumption & POs"]
    FIN["3.7 Finance\\nOptional Stay Fee / Donation"]
    RPT["3.13 Reports & 3.14 Audit\\nAsync XLSX/PDF/CSV Exports"]
  end

  A1 --> LKP
  A2 --> LKP
  A3 --> LKP
  A4 --> LKP
  LKP --> CHK
  CHK --> RM
  CHK --> ATT
  CHK --> MEAL
  ATT --> MEAL
  CHK -.->|"If stay fee / gift"| FIN
  MEAL --> KIT
  CHK --> REG
  RM --> REG
  REG --> RPT`,
  },
  {
    id: 'tpl-fd-visitor-state',
    level: 'L2',
    parentId: 'tpl-fd-l1-overview',
    name: 'Visitor Check-In, Stay & Checkout Lifecycle (State Diagram)',
    code: `stateDiagram-v2
  [*] --> PreRegistered: Event / Cohort / Host invite
  [*] --> WalkIn: Arrival at Reception desk
  PreRegistered --> AwaitingApproval: Restricted visit requires host/manager OK
  WalkIn --> AwaitingApproval: Restricted visit requires host/manager OK
  PreRegistered --> CheckedIn: Verified at Front Desk
  WalkIn --> CheckedIn: Verified at Front Desk
  AwaitingApproval --> CheckedIn: Approved
  AwaitingApproval --> Cancelled: Declined / No-show
  PreRegistered --> Cancelled: Cancelled / No-show

  CheckedIn --> Overstayed: Now > expected_checkout_at
  Overstayed --> CheckedOut: Late checkout with remarks
  Overstayed --> ForceCheckedOut: Manager override + reason + audit
  CheckedIn --> CheckedOut: Normal checkout (keys/pass returned)
  CheckedIn --> ForceCheckedOut: Manager override + reason + audit

  CheckedOut --> [*]
  ForceCheckedOut --> [*]
  Cancelled --> [*]`,
  },
  {
    id: 'tpl-fd-checkin-seq',
    level: 'L2',
    parentId: 'tpl-fd-l1-overview',
    name: 'Visitor Search, Member Link, Check-In & Gate Pass Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor V as Visitor / Member / Guest
  actor REC as Receptionist (Front Desk)
  participant API as FastAPI Front Desk API
  participant DB as MariaDB (members, visits, room_bookings, audit_logs)
  participant NOTIF as NotificationService

  V->>REC: Arrives at campus reception
  REC->>API: GET /members/lookup?q=phone_or_code_or_name
  alt Existing Member Found
    API-->>REC: Return SUCT-MEM-YYYY-NNNN + masked profile
  else New Visitor
    REC->>API: Create offline Member (keycloak_sub=NULL, association=VISITOR)
    API->>DB: Dedup guard + INSERT MEMBERS
  end
  REC->>API: POST /front-desk/visits/check-in (type, purpose/event, accompanying count, ID proof, requireRoom)
  API->>API: Encrypt optional ID proof via SecretBox
  API->>DB: BEGIN TX -> Insert VISITS (status=CheckedIn) + accompanying guests
  opt Room / Bed Required
    API->>DB: Lock bed row, verify Available & gender match, insert ROOM_BOOKINGS
    API->>DB: Atomically recompute occupied count (fixes legacy trigger bug)
  end
  API->>DB: COMMIT + append VISITOR_CHECKED_IN audit log
  API->>NOTIF: Send digital Gate Pass via WhatsApp / SMS (or print pass)
  API-->>REC: HTTP 201 Visit Pass + Live Meal/Occupancy Updated`,
  },
  {
    id: 'tpl-fd-room-booking-seq',
    level: 'L2',
    parentId: 'tpl-fd-l1-overview',
    name: 'Room, Bed & Dormitory Allocation & Turnaround Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor REC as Reception / MAGARAGAM_MANAGER
  actor HK as Housekeeping / Facility Staff
  participant API as FastAPI Room Allocation API
  participant DB as MariaDB (rooms, beds, room_bookings, audit_logs)
  participant FIN as 3.7 Finance (Optional)

  REC->>API: GET /facilities/availability?from=...&to=...&gender=...&type=Room|Dorm
  API->>DB: Exclude beds in Maintenance | Cleaning | Blocked | Inactive + blackouts + overlapping bookings
  API-->>REC: Available Rooms, Beds & Men/Women/Others Dormitories
  REC->>API: POST /front-desk/bookings (member_id, visit_id/cohort_id, bed_ids, dates)
  API->>DB: SELECT ... FOR UPDATE on target bed_ids (prevents double-booking)
  API->>DB: Insert ROOM_BOOKINGS (status=Booked or CheckedIn) + update occupancy atomically
  opt Stay Charge Applicable
    API->>FIN: Create linked fee/donation reference (3.7 owns money & receipt)
  end
  opt Room Transfer During Stay
    REC->>API: POST /front-desk/bookings/{id}/transfer (new_bed_id, reason)
    API->>DB: Atomic TX: release old_bed (Cleaning), occupy new_bed, recompute BOTH counts
  end
  REC->>API: Check-out visitor / cohort
  API->>DB: Set booking=CheckedOut & bed.operational_status=Cleaning (NOT immediately free)
  HK->>API: Mark bed cleaned & inspected
  API->>DB: Set bed.operational_status=Active (Available) + AUDIT_LOGS`,
  },
  {
    id: 'tpl-fd-room-state',
    level: 'L3',
    parentId: 'tpl-fd-room-booking-seq',
    name: 'Room & Bed Availability / Booking State Flow (State Diagram)',
    code: `stateDiagram-v2
  [*] --> Active: Room/Bed commissioned
  Active --> Booked: Reserved for future Visitor / Gurukulam Cohort
  Booked --> Occupied: Guest / Student checks in
  Booked --> Active: Booking cancelled
  Active --> Occupied: Walk-in direct check-in
  Occupied --> Cleaning: Guest checks out or transfers out
  Cleaning --> Active: Housekeeping marks cleaned & ready

  Active --> Maintenance: Repair raised (blocked from booking)
  Cleaning --> Maintenance: Damage reported during inspection
  Maintenance --> Cleaning: Repair completed
  Active --> Blocked: Reserved for VIP / Trust event
  Blocked --> Active: Block released
  Active --> Inactive: Decommissioned
  Inactive --> Active: Re-commissioned`,
  },
  {
    id: 'tpl-fd-meals-attendance',
    level: 'L2',
    parentId: 'tpl-fd-l1-overview',
    name: 'On-Site Attendance, Meal Count & Kitchen Handover Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor REC as Reception / Coordinator
  actor KIT as Kitchen / Store Staff
  participant API as FastAPI Operations API
  participant DB as MariaDB (attendance_logs, daily_meal_counts, inventory)
  participant INV as 3.8 Inventory & Procurement

  REC->>API: Check in Attendees (Member ID / QR / RFID / Phone / Roster)
  API->>DB: Save ATTENDANCE_LOGS (Front Desk captures, Event/Prog 3.4/3.3 owns final record)
  API->>DB: Compute live headcount = Checked-In Residents + On-Site Attendees + Accompanying Guests
  REC->>API: Confirm / Adjust Meal Slot (Breakfast / Lunch / Dinner / Snack + dietary notes)
  API->>DB: Lock cutoff snapshot in DAILY_MEAL_COUNTS (1-2 click tablet action)
  KIT->>API: Open Kitchen Daily View (read-only count + expected changes)
  KIT->>INV: Record actual grocery consumption against meal date
  opt Stock Below Reorder Level
    INV->>INV: Raise Purchase Request to MAGARAGAM_MANAGER / Finance (Maker-Checker)
  end`,
  },
  {
    id: 'tpl-fd-er',
    level: 'L2',
    parentId: 'tpl-fd-l1-overview',
    name: 'Front Desk, Visitors, Rooms, Beds, Meals & Shift Logs Schema (ER Diagram)',
    code: `erDiagram
  MEMBERS ||--o{ VISITS : "member_id (1 human = 1 ID)"
  VISITS ||--o{ VISIT_ACCOMPANYING_GUESTS : "accompanying group"
  FACILITY_ROOMS ||--o{ FACILITY_BEDS : "contains beds"
  VISITS ||--o{ ROOM_BOOKINGS : "optional stay"
  FACILITY_BEDS ||--o{ ROOM_BOOKINGS : "allocated bed"
  MEMBERS ||--o{ ATTENDANCE_LOGS : "session attendance"
  DAILY_MEAL_COUNTS ||--o{ SHIFT_HANDOVERS : "daily ops summary"
  MEMBERS ||--o{ SHIFT_HANDOVERS : "handover actor"
  MEMBERS ||--o{ REPORT_EXPORT_JOBS : "async exports"
  VISITS ||--o{ AUDIT_LOGS : "immutable log"

  VISITS {
    bigint(20) id PK
    varchar(32) visit_no UK "VIS-YYYYMMDD-NNNN"
    bigint(20) member_id FK "-> MEMBERS.id"
    enum visitor_type "Member | Guest | GurukulamStudent | Volunteer | Staff | Vendor"
    varchar(60) purpose_category "Event | Meeting | Gurukulam | General | Maintenance"
    varchar(64) source_event_id "Optional 3.4/3.3 ref"
    varchar(80) host_name
    int accompanying_count
    varchar(30) id_card_type
    text id_number_enc "SecretBox encrypted"
    varchar(24) id_number_masked
    datetime check_in_at
    datetime expected_checkout_at
    datetime actual_checkout_at
    enum status "PreRegistered | AwaitingApproval | CheckedIn | Overstayed | CheckedOut | ForceCheckedOut | Cancelled"
    text checkout_remarks
    boolean key_or_pass_returned
    bigint(20) checked_in_by FK
    bigint(20) checked_out_by FK
  }
  VISIT_ACCOMPANYING_GUESTS {
    bigint(20) id PK
    bigint(20) visit_id FK
    varchar(80) guest_name
    enum gender "Male | Female | Other"
    varchar(20) relation
  }
  FACILITY_ROOMS {
    bigint(20) id PK
    varchar(30) room_code UK
    enum room_category "Room | MenDorm | WomenDorm | OthersDorm | Hall"
    int total_beds
    bigint charge_per_bed_paise "Exact paise"
    enum status "Active | Maintenance | Cleaning | Blocked | Inactive"
  }
  FACILITY_BEDS {
    bigint(20) id PK
    bigint(20) room_id FK
    varchar(20) bed_no
    enum operational_status "Active | Booked | Occupied | Cleaning | Maintenance | Blocked | Inactive"
  }
  ROOM_BOOKINGS {
    bigint(20) id PK
    bigint(20) member_id FK
    bigint(20) visit_id FK "Nullable for pre-bookings"
    bigint(20) bed_id FK
    enum booking_source "OnlineSelfService | Visitor | GurukulamCohort | Event | Member"
    varchar(64) cohort_or_event_ref "Optional"
    date check_in_date
    date check_out_date
    bigint charge_amount_paise "Exact paise"
    boolean is_80g_allowed "Default 0 for stay fees (dec-3)"
    varchar(40) finance_tx_ref "Optional 3.7 link"
    enum status "AwaitingApproval | AwaitingPayment | Confirmed | Booked | CheckedIn | CheckedOut | Cancelled | Expired | NoShow | Rejected | NotAllotted"
  }
  ATTENDANCE_LOGS {
    bigint(20) id PK
    bigint(20) event_id FK "Nullable if non-event"
    bigint(20) session_id FK "Nullable if single-entry"
    varchar(40) source_type "EVENT | GURUKULAM | SPIRITUAL | MEETING"
    varchar(64) source_id
    bigint(20) member_id FK
    enum capture_mode "MANUAL | QR | RFID | ZOOM | YOUTUBE"
    enum status "Present | Late | Excused | Absent | WalkIn"
    int duration_minutes "For Zoom/online logs"
    datetime joined_at
    datetime left_at
    datetime captured_at
    bigint(20) captured_by FK
    boolean guardian_notified
  }
  DAILY_MEAL_COUNTS {
    bigint(20) id PK
    date meal_date
    enum meal_slot "Breakfast | Lunch | Dinner | Snack"
    int resident_count
    int visitor_count
    int attendee_count
    int adjustment_count
    int final_headcount
    text dietary_notes
    boolean is_locked
    datetime locked_at
    bigint(20) confirmed_by FK
  }
  SHIFT_HANDOVERS {
    bigint(20) id PK
    date shift_date
    varchar(20) shift_name "Morning | Evening | Night"
    bigint(20) outgoing_member_id FK
    bigint(20) incoming_member_id FK
    text pending_items
    text incidents_or_exceptions
    datetime acknowledged_at
  }
  MEMBERS {
    bigint(20) id PK
    varchar(24) member_code UK
  }
  REPORT_EXPORT_JOBS {
    varchar(36) id PK
    varchar(40) domain "front_desk_visits"
  }
  AUDIT_LOGS {
    bigint(20) id PK
    bigint(20) actor_member_id FK
    varchar(80) action
  }`,
  },

  // =========================================================================
  // 3.3 GURUKULAM PROGRAMME MANAGEMENT (LIKE THULIR) — L1 / L2 / L3
  // =========================================================================
  {
    id: 'tpl-gklm-l1-overview',
    level: 'L1',
    parentId: null,
    name: 'Gurukulam Programme End-to-End Overview (L1)',
    code: `flowchart TD
  subgraph S1["1. Programme Setup (3.3)"]
    SET["Course Master -> Batch -> Cohort -> Weeks\\nMax Capacity · Dates · Eligibility · Mentors"]
  end

  subgraph S2["2. Public Application (/gurukulam/apply — No Login)"]
    APP["Self or Parent/Donor-for-Child\\nOTP Gate -> Draft -> Personal/School/SOP/ID Proof\\nEN+TA Consent -> Submit (trackerToken)"]
  end

  subgraph S3["3. Screening, Offer & Enrolment"]
    REV["Shortlist / Waitlist -> Lead Accepts\\n1-Time Offer Link (accept_or_reject)\\nOptional Contribution Verified via 3.7 Finance"]
  end

  subgraph S4["4. Enrolled Participant & Camp Operations"]
    ENR["Child + Parent Separate Member IDs (PARENT_OF)\\nGKLM-YYYY-NNNN + GURUKULAM_PARTICIPANT\\nRooms/Dorms (3.6) · Meals · Weekly Attendance"]
  end

  subgraph S5["5. Completion, Certificates & Alumni"]
    FIN["Attendance Check -> Bulk Certificates (3.9)\\nParticipant -> Alumni on MEMBERS\\nCohort Analytics (3.13)"]
  end

  S1 --> S2
  S2 -->|"Status: Submitted"| S3
  S3 -->|"Offer Accepted + Paid (if applicable)"| S4
  S4 -->|"Cohort Completed"| S5`,
  },
  {
    id: 'tpl-gklm-roles',
    level: 'L2',
    parentId: 'tpl-gklm-l1-overview',
    name: 'Gurukulam Roles, Parent Links & Cross-Area Ownership (Flowchart)',
    code: `flowchart LR
  ROOT["Gurukulam Programme Roles"]

  ROOT --> PRG["Programme Roles"]
  PRG --> GL["GURUKULAM_LEAD\\nCourses, Batches, Cohorts, Accept/Reject\\nWaitlist, Bulk Certs & Analytics"]
  PRG --> GC["GURUKULAM_COORDINATOR\\nScreen Apps, Weekly Attendance, Feedback\\nRoom Roster & Guardian Alerts"]
  PRG --> GP["GURUKULAM_PARTICIPANT\\nOwn Schedule, Attendance, Stay Info\\nCertificates & Alumni Profile"]
  PRG --> PG["PARENT / GUARDIAN (MEMBER)\\nSeparate member_id via PARENT_OF Link\\nApplies for Child & Receives Alerts"]

  ROOT --> PUB["Public Applicant (No Login)"]
  PUB --> PA["Applicant (/gurukulam/apply & /status)\\nOTP Gate, Saved Draft, Upload Docs\\nOffer Accept/Decline & Withdraw"]

  ROOT --> CROSS["Cross-Cutting Areas"]
  CROSS --> MM["MAGARAGAM_MANAGER (3.6)\\nCamp Rooms, Beds, Dorms & Meals"]
  CROSS --> FA["FINANCE_ADMIN (3.7)\\nContribution Verification & Receipts"]
  CROSS --> HT["HEAD_TRUSTEE / TRUSTEE\\nBatch Approval, Fee Waiver & Audit"]
  CROSS --> AUD["AUDITOR (Read-Only)\\nEnrolment, Finance & Cert Trails"]`,
  },
  {
    id: 'tpl-gklm-app-state',
    level: 'L2',
    parentId: 'tpl-gklm-l1-overview',
    name: 'Gurukulam Application & Participant Lifecycle (State Diagram)',
    code: `stateDiagram-v2
  [*] --> Draft: OTP verified (/gurukulam/apply, 30-day draft)
  Draft --> Submitted: Required fields + ID proof + EN/TA consent
  Submitted --> Shortlisted: Coordinator/Lead screens eligibility
  Shortlisted --> Waitlisted: Cohort full (auto-ranked queue)
  Shortlisted --> Accepted: Lead approves seat
  Waitlisted --> Accepted: Seat opens -> promoted
  Accepted --> OfferSent: 1-time accept_or_reject link sent
  OfferSent --> OfferAccepted: Applicant/Parent confirms Yes
  OfferSent --> OfferExpired: SLA window elapsed (seat returns to waitlist)
  OfferAccepted --> PaymentPending: Contribution required for course
  OfferAccepted --> Enrolled: Free/waived -> GKLM ID issued immediately
  PaymentPending --> Enrolled: 3.7 Finance verifies payment -> GKLM ID issued

  Submitted --> NotAccepted: Staff rejects
  Shortlisted --> NotAccepted: Staff rejects
  Waitlisted --> NotAccepted: Staff rejects
  Submitted --> Withdrawn: Applicant withdraws
  Shortlisted --> Withdrawn: Applicant withdraws
  Waitlisted --> Withdrawn: Applicant withdraws
  OfferSent --> Withdrawn: Applicant declines offer

  Enrolled --> Attending: Camp / Cohort starts
  Attending --> Completed: Meets completion criteria (triggers 3.9 certs)
  Attending --> Deferred: Moved to future batch
  Deferred --> Attending: Re-joins approved batch
  Attending --> Discontinued: Dropped out (reason logged)
  Completed --> Alumni: Alumni profile updated on MEMBERS

  NotAccepted --> [*]
  Withdrawn --> [*]
  OfferExpired --> [*]
  Discontinued --> [*]
  Alumni --> [*]`,
  },
  {
    id: 'tpl-gklm-apply-enroll-seq',
    level: 'L2',
    parentId: 'tpl-gklm-l1-overview',
    name: 'Gurukulam Application, Parent-Child Link & Enrolment Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor APP as Applicant / Parent (No Login)
  actor GC as GURUKULAM_COORDINATOR
  actor GL as GURUKULAM_LEAD
  participant API as FastAPI Gurukulam API
  participant FIN as 3.7 Finance Service
  participant FD as 3.6 Front Desk & Rooms
  participant DB as MariaDB (members, gurukulam_*, audit_logs)
  participant NOTIF as NotificationService

  APP->>API: Open /gurukulam/apply -> verify OTP (self or parent applying for child)
  APP->>API: Submit application + ID proof + SOP + bilingual DPDP consent
  API->>DB: Dedup check (aadhaar_hmac + course/batch) -> insert status=Submitted
  API->>NOTIF: Send Application No + /gurukulam/status tracker link
  GC->>API: Screen docs & Shortlist (or Waitlist if cohort full)
  GL->>API: Accept candidate -> mint 1-time OfferSent link (accept_or_reject)
  API->>NOTIF: Send Offer link + SLA expiry via WA / SMS / Email
  APP->>API: Confirm Yes via 1-time link -> status=OfferAccepted (link burns 410 Gone)
  opt Paid / Contribution Course
    API->>FIN: Share payment link / instructions (3.7 owns receipt & verification)
    FIN-->>API: Payment Verified callback
  end
  API->>DB: BEGIN TX -> Create/link Child member_id + Parent member_id (PARENT_OF/CHILD_OF)
  API->>DB: Issue GKLM-YYYY-NNNN + grant GURUKULAM_PARTICIPANT + increment cohort filled_count
  API->>FD: Pre-reserve Room/Bed or Men/Women Dorm for cohort dates
  API->>DB: COMMIT + append GURUKULAM_ENROLLED audit log
  API->>NOTIF: Send Welcome pack, camp reporting date & portal link`,
  },
  {
    id: 'tpl-gklm-camp-cert-seq',
    level: 'L3',
    parentId: 'tpl-gklm-apply-enroll-seq',
    name: 'Gurukulam Camp Stay, Weekly Attendance & Certificate Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor GC as GURUKULAM_COORDINATOR
  actor GL as GURUKULAM_LEAD
  actor REC as Front Desk (3.6)
  participant API as FastAPI Gurukulam API
  participant FD as 3.6 Rooms & Meals
  participant CERT as 3.9 Certificate Engine
  participant DB as MariaDB (attendance, feedback, members)
  participant NOTIF as NotificationService

  REC->>FD: Check in arriving Gurukulam cohort participants (by GKLM ID / phone)
  FD->>FD: Mark beds Occupied & update daily meal counts for Kitchen
  loop Each Cohort Week / Workshop Session
    GC->>API: Mark attendance (In-Person or Zoom/YouTube Live) + discipline/mentor notes
    API->>DB: Save GURUKULAM_ATTENDANCE & recompute attendance_pct
    opt Unexcused Absence
      API->>NOTIF: Send guardian alert to linked PARENT_OF member_id
    end
  end
  GC->>API: Collect participant reflection & feedback survey
  GL->>API: Run cohort completion review (attendance_pct >= threshold)
  API->>CERT: POST /certificates/batches (Gurukulam Completion / Workshop Participation)
  CERT-->>API: Batch job queued -> PDFs + QR + SHA-256 generated & delivered
  API->>DB: Move status=Completed -> Alumni & sync MEMBER_ASSOCIATIONS`,
  },
  {
    id: 'tpl-gklm-bulk-migration',
    level: 'L3',
    parentId: 'tpl-gklm-app-state',
    name: 'Gurukulam Bulk Import & Legacy Data Migration Flow (Sequence)',
    code: `sequenceDiagram
  autonumber
  actor GL as GURUKULAM_LEAD / SYSTEM_ADMIN
  participant UI as Gurukulam Bulk Tab (/gurukulam?tab=bulk)
  participant API as FastAPI Import API
  participant WRK as Async Import Worker
  participant S3 as Private Encrypted S3
  participant DB as MariaDB (gurukulam_*, member_import_jobs, audit_logs)
  participant BELL as NotificationBell

  GL->>UI: Upload XLSX / CSV (replaces legacy bulk-upload-gurukulam.php)
  UI->>API: POST /gurukulam/imports?dry_run=true
  API-->>UI: Preview (New, Matched Member, Duplicate, Validation Errors)
  GL->>UI: Confirm Atomic Batch Commit
  UI->>API: POST /gurukulam/imports -> HTTP 202 job_id
  WRK->>DB: Process rows with checkpointing (utf8mb4, is_legacy_import=true)
  opt Legacy Migration (PHP gurukulam_application / Zoho Course_Registration)
    WRK->>S3: Re-upload filesystem/longtext ID proofs to encrypted private S3
    WRK->>DB: Convert plain Aadhaar to masked + HMAC blind index
  end
  WRK->>DB: Write GURUKULAM_BULK_IMPORTED audit log
  WRK->>BELL: Deliver summary + downloadable error ZIP`,
  },
  {
    id: 'tpl-gklm-er',
    level: 'L2',
    parentId: 'tpl-gklm-l1-overview',
    name: 'Gurukulam Programme, Batch, Cohort, Attendance & Stay Schema (ER Diagram)',
    code: `erDiagram
  GURUKULAM_COURSES ||--o{ GURUKULAM_BATCHES : "offers batches"
  GURUKULAM_BATCHES ||--o{ GURUKULAM_COHORTS : "splits into cohorts"
  GURUKULAM_COHORTS ||--o{ GURUKULAM_WEEKS : "weekly schedule"
  GURUKULAM_WEEKS ||--o{ GURUKULAM_SESSIONS : "workshops / sessions"
  GURUKULAM_COHORTS ||--o{ GURUKULAM_APPLICATIONS : "receives apps"
  GURUKULAM_APPLICATIONS ||--o{ GURUKULAM_DOCUMENTS : "encrypted S3 docs"
  GURUKULAM_APPLICATIONS ||--o| GURUKULAM_ENROLLMENTS : "promotes to"
  MEMBERS ||--o{ GURUKULAM_ENROLLMENTS : "child/student member_id"
  MEMBERS ||--o{ MEMBER_RELATIONSHIPS : "parent/guardian link"
  GURUKULAM_ENROLLMENTS ||--o{ GURUKULAM_ATTENDANCE : "session attendance"
  GURUKULAM_SESSIONS ||--o{ GURUKULAM_ATTENDANCE : "attendance roster"
  GURUKULAM_ENROLLMENTS ||--o{ GURUKULAM_FEEDBACK : "reflections & notes"
  GURUKULAM_ENROLLMENTS ||--o{ ROOM_BOOKINGS : "camp stay (3.5 / 3.6)"
  GURUKULAM_ENROLLMENTS ||--o{ CERTIFICATES : "completion cert (3.9)"

  GURUKULAM_COURSES {
    bigint(20) id PK
    varchar(30) course_code UK
    varchar(120) course_name
    int min_age
    int max_age
    bigint default_contribution_paise "Exact paise"
    boolean is_80g_allowed "Default 0 for mandatory fees (dec-3)"
    decimal_5_2 min_attendance_pct_for_cert
    boolean is_active
  }
  GURUKULAM_BATCHES {
    bigint(20) id PK
    bigint(20) course_id FK
    varchar(30) batch_no UK
    varchar(16) intake_cycle
    date start_date
    date end_date
    boolean is_published_on_web
    enum status "Draft | Open | Running | Completed | Archived"
  }
  GURUKULAM_COHORTS {
    bigint(20) id PK
    bigint(20) batch_id FK
    varchar(60) cohort_name
    int max_capacity
    int enrolled_count
    date start_date
    date end_date
    bigint(20) lead_member_id FK
  }
  GURUKULAM_WEEKS {
    bigint(20) id PK
    bigint(20) cohort_id FK
    varchar(40) week_name
    date week_start_date
    date week_end_date
  }
  GURUKULAM_SESSIONS {
    bigint(20) id PK
    bigint(20) week_id FK
    varchar(120) session_title
    enum mode "InPerson | Zoom | YouTubeLive | Hybrid"
    datetime starts_at
    datetime ends_at
  }
  GURUKULAM_APPLICATIONS {
    bigint(20) id PK
    varchar(32) application_no UK "GKLM-APP-YYYY-NNNN"
    bigint(20) cohort_id FK
    bigint(20) member_id FK "NULL until Enrolled"
    bigint(20) parent_member_id FK "Optional Donor/Parent link"
    varchar(50) first_name
    varchar(50) last_name
    date dob
    enum gender "Male | Female | Other"
    varchar(15) primary_phone
    varchar(100) email
    varchar(16) aadhaar_masked
    char(64) aadhaar_hmac "Dedup per batch"
    varchar(100) class_studying
    varchar(200) institution_name
    varchar(150) hobbies
    varchar(500) sop_text
    varchar(40) referral_method
    enum status "Draft | Submitted | Shortlisted | Waitlisted | Accepted | OfferSent | OfferAccepted | PaymentPending | Enrolled | NotAccepted | Withdrawn | OfferExpired"
    int waitlist_rank
    varchar(20) consent_version
    boolean is_legacy_import
  }
  GURUKULAM_DOCUMENTS {
    bigint(20) id PK
    bigint(20) application_id FK
    varchar(40) doc_type "IDProof | Photo | ConsentForm"
    varchar(255) storage_key "Encrypted S3"
    char(64) checksum_sha256
  }
  GURUKULAM_ENROLLMENTS {
    varchar(24) gurukulam_id PK "GKLM-YYYY-NNNN"
    bigint(20) member_id FK "-> MEMBERS.id"
    bigint(20) application_id UK
    bigint(20) cohort_id FK
    varchar(40) finance_tx_ref "Optional 3.7 contribution"
    decimal_5_2 attendance_pct
    enum status "Enrolled | Attending | Completed | Deferred | Discontinued | Alumni"
    date enrolled_date
    date completed_date
  }
  GURUKULAM_ATTENDANCE {
    bigint(20) id PK
    bigint(20) enrollment_id FK
    bigint(20) session_id FK
    enum status "Present | Late | Excused | Absent"
    boolean guardian_notified
    bigint(20) marked_by FK
  }
  GURUKULAM_FEEDBACK {
    bigint(20) id PK
    bigint(20) enrollment_id FK
    enum author_type "Participant | Mentor"
    tinyint rating
    text comments
    timestamp created_at
  }
  MEMBERS {
    bigint(20) id PK
    varchar(24) member_code UK
  }
  MEMBER_RELATIONSHIPS {
    bigint(20) id PK
    bigint(20) member_id FK
    bigint(20) related_member_id FK
    enum relationship_type
  }
  ROOM_BOOKINGS {
    bigint(20) id PK
    bigint(20) member_id FK
    varchar(64) cohort_or_event_ref
  }
  CERTIFICATES {
    bigint(20) id PK
    varchar(48) cert_no UK
    varchar(64) source_entity_id
  }`,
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
