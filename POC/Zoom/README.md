<<<<<<< HEAD
﻿# Zoom Integrator POC
=======
# Zoom Integrator POC
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

A small full-stack proof of concept for managing Zoom meetings and issuing a **unique
registration join URL per participant**.

- **Backend:** Python 3.11+ (verified on 3.14), FastAPI, SQLAlchemy, SQLite
- **Frontend:** React 19, TypeScript, Vite, React Router, TanStack Query
- **Zoom integration:** Server-to-Server OAuth, isolated behind a `ZoomIntegrator` facade
- **Mock mode:** the whole app works without Zoom credentials

---

## What it does

- Create, edit and delete Zoom meetings created by this app.
- List the local user directory (seeded with sample users).
- Add users to a meeting as Zoom **registrants**.
- Show/copy each participant's **personal registration join URL**.
- Prevent duplicate registrations; adding the same user twice returns the existing link.
- Remove a participant, which deletes their Zoom registration.
- Import and update users from CSV.
- Generate an alias email (`user-{user_id}@{domain}`) for users without one.
- Suppress Zoom registration emails.
<<<<<<< HEAD
- Defaults: `Asia/Kolkata`, 120 minutes, waiting room off - all configurable.
- View **past hosted meetings** (Zoom previous-meetings/report APIs) and download **attendance** as CSV.
- Attendance report includes **unique attendees** (deduped by email, then Zoom user ID, then name) plus raw join sessions.
=======
- Defaults: `Asia/Kolkata`, 120 minutes, waiting room off — all configurable.
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

---

## Project layout

```text
POC/Zoom/
<<<<<<< HEAD
â”œâ”€â”€ backend/
â”‚   â”œâ”€â”€ app/
â”‚   â”‚   â”œâ”€â”€ integrations/zoom/   # ZoomIntegrator, OAuth, HTTP client, mock
â”‚   â”‚   â”œâ”€â”€ routers/             # /api/users, /api/meetings, /api/system
â”‚   â”‚   â”œâ”€â”€ services/            # user + meeting business logic
â”‚   â”‚   â”œâ”€â”€ scripts/             # CSV import CLI
â”‚   â”‚   â”œâ”€â”€ config.py            # settings + config.yaml loader
â”‚   â”‚   â”œâ”€â”€ models.py            # SQLite tables
â”‚   â”‚   â”œâ”€â”€ schemas.py           # API request/response models
â”‚   â”‚   â””â”€â”€ main.py              # FastAPI app
â”‚   â”œâ”€â”€ data/users.sample.csv
â”‚   â”œâ”€â”€ tests/
â”‚   â”œâ”€â”€ config.yaml
â”‚   â”œâ”€â”€ requirements.txt
â”‚   â””â”€â”€ .env.example
â”œâ”€â”€ frontend/
â”‚   â”œâ”€â”€ src/pages/               # Meetings, Meeting detail, Users
â”‚   â”œâ”€â”€ src/components/          # form, modal, copy button
â”‚   â”œâ”€â”€ src/api.ts               # typed API client
â”‚   â””â”€â”€ vite.config.ts           # proxies /api to the backend
â”œâ”€â”€ package.json                 # convenience scripts (setup, dev, tests)
â””â”€â”€ README.md
=======
├── backend/
│   ├── app/
│   │   ├── integrations/zoom/   # ZoomIntegrator, OAuth, HTTP client, mock
│   │   ├── routers/             # /api/users, /api/meetings, /api/system
│   │   ├── services/            # user + meeting business logic
│   │   ├── scripts/             # CSV import CLI
│   │   ├── config.py            # settings + config.yaml loader
│   │   ├── models.py            # SQLite tables
│   │   ├── schemas.py           # API request/response models
│   │   └── main.py              # FastAPI app
│   ├── data/users.sample.csv
│   ├── tests/
│   ├── config.yaml
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/pages/               # Meetings, Meeting detail, Users
│   ├── src/components/          # form, modal, copy button
│   ├── src/api.ts               # typed API client
│   └── vite.config.ts           # proxies /api to the backend
├── package.json                 # convenience scripts (setup, dev, tests)
└── README.md
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
```

---

## Quick start (mock mode)

> **The backend is a Python app.** Use `npm` only from the `POC\Zoom` root or the
<<<<<<< HEAD
> `frontend` folder â€” never inside `backend`. If you run `npm` in `backend`, you will see
=======
> `frontend` folder — never inside `backend`. If you run `npm` in `backend`, you will see
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
> `ENOENT ... backend\package.json`; that folder intentionally has no `package.json`.

### Fastest: one command from the project root

Requires Python 3.11+ on `PATH` and Node.js 20+.

```powershell
cd POC\Zoom
Copy-Item backend\.env.example backend\.env    # keep ZOOM_MOCK=true initially
npm install                                   # installs the root dev runner
npm run setup                                 # creates backend\.venv + installs deps
npm run dev                                   # starts backend :8000 + frontend :5173
```

Open <http://localhost:5173>.

Other root scripts:

| Command | What it does |
| --- | --- |
| `npm run dev` | Run FastAPI and Vite together |
| `npm run dev:backend` | Run only the backend |
| `npm run dev:frontend` | Run only the frontend |
| `npm run test:backend` | Run the backend test suite |
| `npm run build:frontend` | Type-check and build the frontend |
| `npm run setup` | Create the venv and install backend/frontend dependencies |

### Manual: two terminals

<<<<<<< HEAD
**Terminal 1 â€” backend (Python):**
=======
**Terminal 1 — backend (Python):**
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

```powershell
cd POC\Zoom\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env      # keep ZOOM_MOCK=true for now
python -m uvicorn app.main:app --reload --port 8000
```

<<<<<<< HEAD
**Terminal 2 â€” frontend (Node):**
=======
**Terminal 2 — frontend (Node):**
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

```powershell
cd POC\Zoom\frontend
npm install
npm run dev
```

On first start the backend creates `backend/data/zoom_poc.sqlite3` and seeds the five sample
users from `backend/data/users.sample.csv`.

- Frontend: <http://localhost:5173>
- API docs: <http://127.0.0.1:8000/docs>
- Health: <http://127.0.0.1:8000/api/health>

Vite proxies `/api` to `http://127.0.0.1:8000`, so the frontend needs no API URL config.

---

## Mock mode vs. real Zoom

`ZOOM_MOCK=true` uses an in-memory `MockZoomIntegrator`:

- No network calls.
- Meeting IDs start at `9000000001`.
- Join URLs look like `https://zoom.mock/j/{meeting}/{registrant}?pwd=mock`.
- Data still persists in SQLite, so lists and participants survive restarts. The fake
  Zoom-side meeting state resets when the backend restarts.

To use the real API, set `ZOOM_MOCK=false` and fill in the credentials below.

---

## Connecting the real Zoom account

1. In the Zoom App Marketplace, create a **Server-to-Server OAuth** app owned by the
   account that has the licensed host.
2. Add scopes:
   - `meeting:write:admin`
   - `meeting:read:admin`
   - `user:read:admin` (useful for host verification)
3. Copy the **Account ID**, **Client ID** and **Client Secret** into `backend/.env`.
4. Set `ZOOM_HOST_USER_ID` to the licensed host's Zoom email or user ID.
5. Set `ALIAS_EMAIL_DOMAIN` to a domain you control, e.g. `alias.yourcompany.com`.
6. Set `ZOOM_MOCK=false` and restart the backend.

> The host must be a **licensed** user and the account must be **Pro or higher** because
> meeting registration is a paid-plan feature.

> For realistic participant testing, prefer a **dedicated host account** that you do not
> use to join meetings. If your personal Zoom account is the host, opening a participant
<<<<<<< HEAD
> link will join you as the host and show â€œReclaim hostâ€. See
=======
> link will join you as the host and show “Reclaim host”. See
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
> [Why a host sees their own name](#why-a-host-sees-their-own-name-and-reclaim-host).

The server-to-server token is cached in memory and refreshed automatically. A 401 triggers
one re-authentication; 429/5xx responses get a short backoff.

---

## Configuration

### `backend/.env` (secrets, never committed)

| Variable | Purpose |
| --- | --- |
| `ZOOM_MOCK` | `true` = fake Zoom; `false` = call Zoom |
| `ZOOM_ACCOUNT_ID` | S2S OAuth account ID |
| `ZOOM_CLIENT_ID` | S2S OAuth client ID |
| `ZOOM_CLIENT_SECRET` | S2S OAuth client secret |
| `ZOOM_HOST_USER_ID` | Licensed host email or Zoom user ID |
| `ALIAS_EMAIL_DOMAIN` | Domain for generated alias emails |
| `DATABASE_URL` | Optional; defaults to SQLite in `backend/data/` |
| `CORS_ORIGINS` | Comma-separated origins, defaults to the Vite ports |
| `SEED_SAMPLE_USERS` | Seed sample users when the DB is empty (default `true`) |

### `backend/config.yaml` (non-secret defaults)

```yaml
meeting_defaults:
  timezone: Asia/Kolkata
  duration_minutes: 120
  waiting_room: false
  join_before_host: false
  require_passcode: true
  passcode: null            # null = let Zoom generate one
  approval_type: 1          # manual approval; app-added users are auto-approved
  registration_type: 1
  send_registration_emails: false
  allow_multiple_devices: false

alias_email:
  template: "user-{user_id}@{domain}"
  always_use_alias: false
```

The per-meeting form can override timezone, duration, waiting room, join-before-host and
passcode.

---

<<<<<<< HEAD
## How â€œregistered users onlyâ€ works
=======
## How “registered users only” works
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

1. Meetings are created with **registration enabled** and `approval_type: 1` (manual).
2. When you add a user from this app, the backend creates a Zoom registrant with
   `auto_approve: true`.
3. Zoom returns a `registrant_id`; the backend fetches the approved registrant to obtain
   the unique `join_url` and stores it.
4. The UI only shows per-user registration links, never the generic meeting link.
5. Self-registrants who find the meeting link stay **pending** and do not get an approved
   join URL.

Zoom embeds the meeting passcode in the registrant `join_url` as a `pwd` query parameter,
so participants do not type it separately.

<<<<<<< HEAD
### Why a host sees their own name and â€œReclaim hostâ€
=======
### Why a host sees their own name and “Reclaim host”
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

A registrant `join_url` is correct when it looks like
`https://<region>.zoom.us/w/<meeting>?tk=...&pwd=...`. The app never uses the host
`start_url` or the generic meeting link.

If you open that link while signed in to Zoom as the meeting host (or an alternative host),
Zoom recognizes the host account and shows your host name, with an option to reclaim the
host role. That is expected Zoom identity behavior and cannot be overridden by the app: a
signed-in host is always the host.

This is especially easy to hit on a phone. The Zoom mobile app uses whichever Zoom account
<<<<<<< HEAD
is signed in on that device. Opening a link in the app (or tapping â€œJoin from Zoom Workplace
appâ€) uses that account. Choosing â€œcontinue without signing inâ€ on a web page does **not**
sign out the app, so a host account stored on the phone can still join as host and offer
â€œReclaim hostâ€.

Use the participantâ€™s **Browser** button in the meeting page to open Zoom's web client
=======
is signed in on that device. Opening a link in the app (or tapping “Join from Zoom Workplace
app”) uses that account. Choosing “continue without signing in” on a web page does **not**
sign out the app, so a host account stored on the phone can still join as host and offer
“Reclaim host”.

Use the participant’s **Browser** button in the meeting page to open Zoom's web client
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
directly. The web client keeps the registrant `tk` token and pre-fills the registered name:

```
https://app.zoom.us/wc/<meeting>/join?tk=...&pwd=...&un=<registered name>
```

The API returns this as `browser_join_url` alongside the normal `join_url`. To confirm the
registrant identity:

1. Use the **Browser** button, or open the participant link in a private/incognito window
   on a device that is not signed in to Zoom as the host.
2. Or use a dedicated licensed Zoom user as `ZOOM_HOST_USER_ID`, separate from the account
   you use to test joins.
3. If you must use the Zoom app, sign out of the host account in the app first (or remove
   that account from the device), then join the registrant link.

If the host must also join as an attendee, Zoom will still show the host identity for that
account. That is a Zoom account-level rule, not a bug in the link.

### Important limitation

Zoom registration does not prove that the person clicking a link is the registrant. If a
user forwards their unique URL, someone else can use it. Preventing that requires a
waiting room, Zoom authentication, or a Meeting SDK gate. Waiting room is off by default
as requested; it can be enabled per meeting.

---

## Unique links and alias emails

- Every registrant gets a different `join_url` from Zoom (mocked in mock mode).
- The API also returns `browser_join_url`, which opens the same registrant token in Zoom's
  web client (`/wc/.../join`) without handing off to the signed-in app account.
- The API adds a `un` display-name hint built from the user's first and last name, so a
  signed-out guest sees the registered participant name.
- If a user has an email, it is used for the Zoom registration.
- If a user has no email, the backend generates
  `user-{user_id}@{ALIAS_EMAIL_DOMAIN}` using the template in `config.yaml`.
- For **real** Zoom, alias addresses must be deliverable only if you ever send email to
  them. The app suppresses Zoom's registration emails, so they only need to be unique
  strings. If your Zoom account validates deliverability, use real aliases or plus
  addresses instead. Set `always_use_alias: true` to use the alias for everyone.

---

## CSV import

Format (UTF-8, header required):

```csv
user_id,first_name,last_name,email,phone,department
1001,Asha,Rao,asha@example.com,,Engineering
1002,Vikram,Shah,,,Operations
```

- `user_id` and `first_name` are required.
- Existing users are updated by `user_id`; new users are created.
- Invalid rows are skipped and reported.
<<<<<<< HEAD
- Import from the UI (**Users â†’ Import CSV**) or the CLI:
=======
- Import from the UI (**Users → Import CSV**) or the CLI:
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

```powershell
cd POC\Zoom\backend
.\.venv\Scripts\python.exe -m app.scripts.import_users data\users.sample.csv
```

---

## API overview

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health + mock flag |
| `GET` | `/api/config` | Alias domain + meeting defaults |
| `GET` | `/api/users?search=` | List/search users |
| `POST` | `/api/users` | Create a user |
| `POST` | `/api/users/import` | Multipart CSV import |
| `GET` | `/api/meetings` | List app-created meetings |
| `POST` | `/api/meetings` | Create a Zoom meeting |
| `GET` | `/api/meetings/{id}` | Meeting details |
| `PATCH` | `/api/meetings/{id}` | Update meeting |
| `DELETE` | `/api/meetings/{id}` | Delete meeting |
| `GET` | `/api/meetings/{id}/participants` | List participants + join URLs |
| `POST` | `/api/meetings/{id}/participants` | Add registrants (`user_ids`) |
| `DELETE` | `/api/meetings/{id}/participants/{user_id}` | Remove a registrant |
<<<<<<< HEAD
| `GET` | `/api/reports/past-meetings` | List past hosted meetings (Zoom report API) |
| `GET` | `/api/reports/past-meetings/{meeting_id}/attendance` | Unique-attendee attendance report + sessions |
| `GET` | `/api/reports/past-meetings/{meeting_id}/attendance.csv` | Download attendance CSV |
=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

---

## Data model (SQLite)

```text
users                 id, user_id, first_name, last_name, email, phone, department, ...
meetings              id, zoom_meeting_id, topic, agenda, start_time_utc, duration_minutes,
                      timezone, waiting_room, join_before_host, require_passcode, ...
meeting_participants  id, meeting_id, user_id, registrant_email, zoom_registrant_id,
                      join_url, status, created_at
```

The participant table is the mapping between local users and Zoom registrants. It enables
idempotent adds, correct removals, refresh/list operations and per-user URLs.

Only meetings created through this app are stored. Meetings created directly in Zoom are
not imported.

---

## Tests

```powershell
cd POC\Zoom\backend
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
pytest
```

Coverage includes:

- health/config endpoints and sample-user seeding
- meeting CRUD, timezone conversion, validation
- adding/removing participants, alias emails, unique links, idempotent adds
- CSV import and user search
- `ZoomIntegrator` payloads, OAuth header, registrant join-URL fallback, 404 handling,
  and upstream error preservation (via `respx`, no real Zoom calls)

---

## Deliberately out of scope for this POC

- Authentication and authorization (no login, as requested)
- Sending invitations/emails (Zoom registration emails are disabled)
- Calendar integrations or recurring meetings
- Importing existing Zoom meetings
- Production database/migrations (SQLite is file-based; swap `DATABASE_URL` for
  PostgreSQL/MySQL and move secrets to a managed store)
- Hard prevention of registration-link sharing (see limitation above)
<<<<<<< HEAD


=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
