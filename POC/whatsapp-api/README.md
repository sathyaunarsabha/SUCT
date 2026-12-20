# WhatsApp receipts POC: Sathya Unar Charitable Trust

**What this is:** a small test project (a "POC", proof of concept). It checks one idea: *when
someone pays the Trust, can our own software automatically send them a WhatsApp receipt?*

**Where it stands (13 Dec 2026):** the whole flow works on a laptop, in **pretend mode**:

- **WhatsApp is pretend.** The service writes "I would send this" in its log but never contacts
  Meta (the company behind WhatsApp).
- **ICICI is pretend.** A fake bank page stands in for ICICI Eazypay, so no real money moves.

This README is also a **learning guide**. If words like *API*, *port*, *token* or *webhook* are
new to you, read it from top to bottom. Every idea comes with a small real example from this
project.

---

## Contents

1. [The big picture](#1-the-big-picture)
2. [Web words you will keep seeing](#2-web-words-you-will-keep-seeing)
3. [WhatsApp and Meta words](#3-whatsapp-and-meta-words)
4. [Run it and look around](#4-run-it-and-look-around)
5. [The two "tokens" (and other secrets)](#5-the-two-tokens-and-other-secrets)
6. [How the code works](#6-how-the-code-works)
7. [Next step: send a REAL WhatsApp message using Meta's test number](#7-next-step-send-a-real-whatsapp-message-using-metas-test-number)
8. [Before using the Trust's real number](#8-before-using-the-trusts-real-number)
9. [ICICI Eazypay, explained](#9-icici-eazypay-explained)
10. [Learn by doing: small exercises](#10-learn-by-doing-small-exercises)
11. [Production checklist and cost](#11-production-checklist-and-cost)
12. [Where to learn more](#12-where-to-learn-more)

---

## 1. The big picture

### 1.1 What happens when someone donates

A short story, step by step:

1. Lakshmi opens the **donate page**, fills in her details, ticks *"Send my donation receipt on
   WhatsApp"* and presses **Proceed**.
2. Our **donation backend** saves her donation as `Initiated` and builds a special link to
   **ICICI's payment page**.
3. Her browser goes to ICICI in the **same tab**, and she pays.
4. ICICI sends her browser back to us **with the result**. The backend checks the result really
   came from ICICI (section 9), then marks the donation `Success`.
5. The donation backend tells the **WhatsApp service**: *"send a `donation.receipt` to
   9876543210 with these details"*.
6. The WhatsApp service asks **Meta** to deliver the message. A few seconds later Meta tells
   us back: *"delivered"*, then *"read"*.
7. Lakshmi sees *"Thank you"* on screen and gets the receipt on WhatsApp.

### 1.2 Three programs, three jobs

It helps to picture three desks in an office:

| Program | Like… | Its job | Address on your laptop |
|---|---|---|---|
| **Frontend** (React) | the **front counter** | What people see and click: the donate page, the result page, the admin page | http://localhost:5173 |
| **Donation backend** (FastAPI) | the **accounts office** | Saves donations, talks to ICICI, decides when a payment is real | http://localhost:8000 |
| **WhatsApp service** (FastAPI) | the **post office** | The only program that talks to WhatsApp. Keeps the message log and the "don't message me" list | http://localhost:8001 |

```
 Browser (donor)
   │  fills the form
   ▼
 Frontend :5173 ──/api──► Donation backend :8000 ──► ICICI page (fake one for now)
                               │       ▲  ICICI sends the result back
                               │ "send a receipt"
                               ▼
 any other system ───► WhatsApp service :8001 ──► Meta (WhatsApp) ──► donor's phone
 (room booking, fees…)          ▲  Meta reports back: delivered / read / "STOP" replies
```

**Why a separate WhatsApp service?** The Trust will have many sectors: donations, room booking,
Gurukulam fees, Zoom links… They all need WhatsApp. Only the post office knows the WhatsApp
password, the message formats and who said STOP. Every other system just says *"send event X to
person Y"*. If WhatsApp changes something, only one program needs fixing.

### 1.3 What's done and what isn't

| | Status |
|---|---|
| Donate page in the same look as donate.suct.in, with a WhatsApp opt-in box | ✅ Done |
| Donation backend, with ICICI's format copied from the Trust's PHP code | ✅ Done (fake bank page only) |
| WhatsApp service: message log, duplicate protection, STOP handling | ✅ Done (pretend mode) |
| Admin page: donations, receipt status, resend, check pending payments | ✅ Done |
| Automatic tests (36) | ✅ Pass |
| Sending a **real** WhatsApp message | ❌ Needs 2 values from Meta (section 7) |
| Real ICICI payments | ❌ Needs the Trust's server, and ICICI may need to register the new address (section 9) |
| Running on a server on the internet; staff login | ❌ Later, with the team's main system |

---

## 2. Web words you will keep seeing

**Server.** A program that waits for requests and answers them. Our two backends are servers.

**localhost and port.** `localhost` means *"this same computer"*. A **port** is like a door
number: one computer can run many servers, each at its own door. Here: 5173 = frontend,
8000 = donation backend, 8001 = WhatsApp service. So `http://localhost:8001/health` means "the
`/health` page of the server behind door 8001 on my own computer".

**Frontend and backend.** The **frontend** runs in the browser and is what people see (React
here). The **backend** runs on the server, holds the data and the secrets, and does the real
work (FastAPI here). Secrets never go in the frontend, because anyone can read a web page's
code.

**API.** A list of things a program lets other programs ask it to do. Each item is an
**endpoint**: a method plus an address.

```
GET  /health          → "are you alive?"
POST /v1/notify       → "please send this WhatsApp message"
GET  /v1/messages/ID  → "what happened to that message?"
```

**GET and POST.** `GET` reads something; `POST` sends something to be done or saved.

**JSON.** The text format programs use to send data to each other. It's like a filled-in form:

```json
{ "event": "donation.receipt", "to": "9876543210", "opted_in": true }
```

**Status code.** A number every answer starts with, saying how the request went:

| Code | Meaning | Example here |
|---|---|---|
| 200 | OK | `/health` answered |
| 201 | Created | a donation was saved |
| 202 | Accepted, will do it shortly | a message was queued |
| 303 | Go to this other page | after payment: "go to the result page" |
| 401 | Who are you? (wrong or missing key) | calling `/v1/notify` without a key |
| 404 | Not found | wrong reference number |
| 422 | Your data is wrong | PAN missing, phone number too short |

**Redirect.** The server answers *"go to this other address"* and the browser follows it. That's
how the donor moves from our page to ICICI and back.

**React.** A JavaScript library for building pages out of small pieces ("components"). Each page
in `donation-app/frontend/src/pages/` is a component.

**FastAPI.** A Python library for building APIs. You write a normal Python function, put a line
above it, and it becomes an endpoint:

```python
@app.get("/health")                 # "when someone does GET /health…"
def health() -> dict:
    return {"status": "ok", "mode": settings.mode}   # "…answer with this JSON"
```

FastAPI also gives you a free test page for every API at `/docs` (section 4.4).

**Vite.** The tool that runs the React app while you develop. It reloads the page as soon as
you save a file.

**Database (SQLite).** Where data is kept. SQLite is one file on disk (`donations.db`,
`whatsapp.db`), good enough for a POC. A real system would use PostgreSQL or MariaDB.

**Environment variables and `.env`.** Settings and secrets kept **outside** the code, in a
`.env` file next to the program:

```
WA_MODE=dry_run
WA_ACCESS_TOKEN=          ← Meta's password goes here, never in the code
```

`.env.example` is the blank template that is safe to share. `.env` holds the real values and
must **never** be shared or committed to Git.

**venv and node_modules.** The libraries each part needs. Python's go into a "virtual
environment" (here `~/.venvs/whatsapp-poc`); the frontend's go into `node_modules/` (installed by
`npm install`).

**Background task.** Work done *after* answering. The WhatsApp service says "accepted" at once,
then sends the message in the background, so the donor never waits for WhatsApp.

**Webhook.** The opposite of an API call: **Meta calls us** when something happens (message
delivered, message read, someone replied "STOP"). We give Meta an address (`/webhook`), and Meta
POSTs news to it.

**Idempotency.** A fancy word for *"doing it twice is the same as doing it once"*. Every message
request carries an `idempotency_key`, such as the receipt number. If the same key comes again
(a double click, or a retry after a network error), the service replies "already have it" and
does **not** send a second WhatsApp.

**Dry run and mock.** *Dry run* means "do everything except the real action": the WhatsApp
service logs the message instead of sending it. A *mock* is a fake stand-in: our fake ICICI page
behaves like the real one, but no money moves.

---

## 3. WhatsApp and Meta words

Meta (the company that owns Facebook and WhatsApp) organises things like boxes inside boxes. The
status column is from the 12 Dec meeting.

| Term | Plain meaning | Trust's status |
|---|---|---|
| **Business portfolio** (business.facebook.com, used to be called "Business Manager") | The Trust's "office" inside Meta. Everything below belongs to it. | ✅ "Sathya Unar Charitable Trust" |
| **Business verification** | Meta checks the Trust's documents to confirm it's real. | ❌ Not done, so only 250 people a day |
| **WhatsApp Business Account (WABA)** | The WhatsApp "department" in the office. Holds phone numbers and templates. | ✅ 1 exists |
| **Phone number** | The number messages come **from**. Can't be used on the normal WhatsApp app at the same time. | ⚠️ Bought; the OTP check isn't finished, so it can't send yet |
| **Display name** | The name people see on the message. Meta approves it. | ❓ Check |
| **Template** | A message text Meta approved in advance, with blanks like `{{1}}` that we fill in. Any message the Trust *starts* must use one. | ⚠️ Only Meta's sample `hello_world` |
| **Template category** | *Utility* = about something the person did (a receipt); cheap. *Marketing* = appeals, offers, events; costs more and gets checked harder. *Authentication* = OTP codes. | Use Utility only |
| **Payment method ("wallet")** | A card on file, because Meta charges per message. | ❌ Missing (the red banner) |
| **Messaging limit** | How many *different people* the Trust may start chats with in 24 hours. | 250 now; 2,000+ after verification |
| **Quality rating** | Meta's score of how people react. Many blocks or reports bring it down, and then limits shrink or the number is blocked. | Keep it high: opt-in only |
| **Meta developer app** (developers.facebook.com) | The connection point for *one piece of software*. Our server talks to WhatsApp through an app. Each app also comes with a **free test number**. | ❌ Our new system needs its **own** app (section 7.1). "ZohoNotifications" is the Zoho platform's app; leave it alone. |
| **Test number** | A free sender number Meta gives every app. It can send only to up to **5 phones you add and confirm**, so it can't spam anyone or get banned. | Use it now |
| **Phone number ID** | Meta's ID for the sender number (not the number itself). Our code needs it. | Found on API Setup |
| **Access token** | The password our server shows Meta when sending. | See section 5 |
| **System user** | A "robot" user in the portfolio, made for software. Its token doesn't expire. | ❌ Our system needs its own (section 8). Zoho's `suctadmin` token leaked, so revoke it. |
| **Webhook** | Meta calling our server with news (delivered, read, STOP). | Later, needs a public address |
| **Opt-in** | The person said yes to WhatsApp messages (our tick box). | Required by Meta's rules |

### What belongs to the Trust, and what belongs to one program

This trips everyone up at first:

- **The Trust's (shared):** the business portfolio, the WhatsApp Business Account, the phone
  number and its templates. These belong to the Trust, not to Zoho or to us. Any of the Trust's
  systems can use them.
- **One program's (separate):** the **app**, and the **system user and token** made for it.
  Zoho has its own (`ZohoNotifications`, `suctadmin`). Our new system gets its own, so the two
  never get mixed up, and switching Zoho off later can't break us.

Example: the **same** Trust number could send receipts from our new system while Zoho's app
still exists, because each app just "connects to" the Trust's WhatsApp account.

### The rules that keep the number safe from bans

1. **Only message people who opted in.** Our form's box is unticked by default; the person must
   tick it.
2. **Only send approved templates.** Never send free text to someone who hasn't written to us in
   the last 24 hours (Meta blocks that anyway).
3. **Keep receipts as Utility.** No "please donate again" inside a receipt.
4. **Honour STOP at once.** Our service blocks a number as soon as it replies STOP.
5. **Never send in bulk to an old list.** Many people blocking or reporting means the number gets
   restricted.
6. **Never automate a personal WhatsApp** with unofficial tools (whatsapp-web.js, Baileys,
   pywhatkit). Those are what get numbers banned. We only use Meta's official **Cloud API**.

---

## 4. Run it and look around

### 4.1 One-time setup

You need Python 3.12 and Node 20.19 or newer (`python3 --version`, `node --version`).

```bash
cd ~/personal/SUCT/POC/whatsapp-api

# 1. Make a Python "virtual environment" (a private box for this project's Python libraries)
python3 -m venv ~/.venvs/whatsapp-poc

# 2. Install the Python libraries listed in requirements.txt into that box
~/.venvs/whatsapp-poc/bin/pip install -r requirements.txt

# 3. The frontend's libraries are installed automatically by dev.sh the first time
```

### 4.2 Start everything

```bash
./scripts/dev.sh
```

It starts all three programs and prints their addresses. Leave that terminal open; it shows the
**log** (what each program is doing). Press **Ctrl+C** to stop everything.

- **First run:** it copies each `.env.example` to `.env`, so you start in pretend mode.
- **No restarting by hand:** when you save a `.py` file, `events.json` or `.env`, the Python
  programs restart by themselves (the log says `Reloading...`). The React page reloads by itself
  when you save a file in `src/`.
- **Does leaving it running cost anything?** No. These are ordinary programs on your laptop.
  They don't use any paid online service, and in pretend mode they never contact Meta (no WhatsApp
  charges). The `/admin` page refreshes every 5 seconds, but that's only your browser talking to
  your own laptop. They do use a little memory, so stop them (Ctrl+C) when you're done.

### 4.3 Make a donation and watch it happen

1. Open http://localhost:5173.
2. Fill in the form with any made-up details (mobile starting 6–9, PAN like `ABCDE1234F`), tick
   the WhatsApp box, and press **Proceed**.
3. You land on the **fake ICICI page**. It says *MOCK* and *no real money*. Click **Pay
   (simulate success)**.
4. You come back to the **result page**: *"Thank you…"*, and a line about the WhatsApp receipt
   saying *"test mode… nothing was sent"*.

Meanwhile the terminal log shows each step. Real lines from a test run (each real line also
starts with the date and time):

```
donations: donation SUCT26121318033794DB08 created: ₹1500 via UPI          ← step 2
"POST /api/donations HTTP/1.1" 201 Created
donations: ICICI return SUCT26121318033794DB08 → Success                     ← step 4
whatsapp: queued donation.receipt for 91******3210 (source=donations, ...)   ← step 5
whatsapp.sender: [dry run] donation.receipt → 91******3210 template=donation_receipt
```

Phone numbers are masked in logs on purpose (`91******3210`), so logs don't spread personal data.

Try the other buttons on the fake bank page too: **failed**, **cancel**, and **pay, then close
the tab**.

### 4.3b Pay for a Zoom class (added 14 Dec 2026)

On the same form, under **Category**, tick **Zoom class**:

- A **batch** dropdown appears: *Pattarai* or *Mouna Yogigal*.
- The amount is fixed at **₹1,200 for 1 year**. The **server** sets it (`DONATION_ZOOM_FEE`), so
  changing it in the browser does nothing.
- The 80G and ID-proof parts disappear, because a class fee is a **fee, not a donation**. It's
  paid on its own, never mixed with a donation.
- After a successful payment, the WhatsApp service gets the event **`zoom.enrolled`** (name, batch,
  amount, reference, date). For now it is mapped to `hello_world`, until a real Zoom template is
  approved.
- `/admin` shows *Zoom class* and the batch in the **For** column.

Batches live in `ZOOM_BATCHES` in `donation-app/backend/app/db.py`.

**Not built yet:** members, the personal "card" link (`/z/<code>`), and creating Zoom meetings
through Rakesh's Zoom app (`SUCT/POC/Zoom`).

> To ICICI, the fee travels in the **"Others"** amount field, because the Trust's Eazypay
> enrolment only has the four donation fields. Before going live, ask the accountant and ICICI
> whether class fees need their own sub-merchant id.

### 4.4 The `/admin` page

http://localhost:5173/admin is a simple page for **Trust staff**. It asks for the **admin
token**, which in this POC is `dev-admin-token-change-me` (section 5 explains it). It shows:

- every donation with its payment status and WhatsApp status;
- a **Resend** button when a receipt failed;
- **Check pending payments**: asks ICICI about payments still marked `Initiated`. This is for
  donors who paid and closed the tab before coming back (try it after the "pay, then close the
  tab" button);
- the **WhatsApp message log**.

It exists only on your laptop. In the real system it would be behind a proper staff login.

### 4.5 Try the API in your browser (`/docs`)

FastAPI makes a test page for every API. Open http://localhost:8001/docs:

1. Click **Authorize** (top right) and paste the key `dev-donations-key-change-me`.
2. Open **POST /v1/notify** → **Try it out**.
3. Paste this into the box and click **Execute**:

```json
{
  "event": "test.hello_world",
  "to": "9876543210",
  "opted_in": true,
  "idempotency_key": "my-first-test-1"
}
```

4. Below, you'll see the answer: status **202** and
   `{"id": "…", "status": "queued", "duplicate": false}`.
5. Click **Execute** again with the same `idempotency_key`. Now you get
   `"duplicate": true`. Nothing new was sent (idempotency, section 2).

Copy the `id`, open **GET /v1/messages/{message_id}**, paste it and execute. You get the
message's whole story:

```json
{
  "event": "test.hello_world",
  "to": "919876543210",
  "template": "hello_world",
  "status": "dry_run",
  "history": [
    {"status": "queued",  "note": "from donations"},
    {"status": "dry_run", "note": "WA_MODE=dry_run: not sent to Meta"}
  ]
}
```

(Trimmed. Note that `9876543210` became `919876543210`: the service adds India's code 91.)

### 4.6 The same thing from the terminal (`curl`)

`curl` sends a request from the terminal. Copy the whole block:

```bash
curl -X POST http://localhost:8001/v1/notify \
  -H "X-API-Key: dev-donations-key-change-me" \
  -H "Content-Type: application/json" \
  -d '{"event": "donation.receipt", "to": "9876543210", "opted_in": true,
       "idempotency_key": "SUCT-TEST-001",
       "data": {"donor_name": "Arul", "amount": "1,500",
                "reference_no": "SUCT-TEST-001", "paid_on": "13 Dec 2026, 10:30 AM"}}'
```

Each part, explained:

- `-X POST http://localhost:8001/v1/notify`: the method and the endpoint.
- `-H "X-API-Key: …"`: a **header** carrying our key, which says who is asking.
- `-H "Content-Type: application/json"`: says "the body is JSON".
- `-d '…'`: the **body**, the data itself.
- `\` at the end of a line: "the command continues on the next line". Nothing may come after it,
  not even a space.

Answer: `{"id":"48c2f0c4…","status":"queued","duplicate":false}`

When something is wrong, the answer says what. These are real answers:

```
no key:            401 {"detail":"missing or wrong X-API-Key"}
data missing:      422 {"detail":"missing data fields: amount, reference_no, paid_on"}
opted_in false:    422 {"detail":"recipient has not opted in to WhatsApp messages; nothing sent"}
phone "12345":     422 {"detail":"phone number has the wrong length: '12345'"}
```

### 4.7 Run the automatic tests

A **test** is a small program that uses the real code and checks the result, so you know you
didn't break anything:

```bash
(cd whatsapp-service     && ~/.venvs/whatsapp-poc/bin/python -m pytest -q)   # 19 tests
(cd donation-app/backend && ~/.venvs/whatsapp-poc/bin/python -m pytest -q)   # 17 tests
```

`19 passed` means all is well. Run them after every change.

---

## 5. The two "tokens" (and other secrets)

"Token" just means *a secret string that proves who you are*, like a password. This project has
several kinds. Don't mix them up:

| Name | What it is | Who made it | Where it lives |
|---|---|---|---|
| **Admin token** `dev-admin-token-change-me` | Password for the `/admin` page. Nothing to do with Meta. | Made up for the POC | `donation-app/backend/.env` → `DONATION_ADMIN_TOKEN` |
| **Meta access token** | The password our WhatsApp service shows Meta when sending. **This is the important one.** | Meta gives it | `whatsapp-service/.env` → `WA_ACCESS_TOKEN` |
| **API keys** `dev-donations-key-…`, `dev-admin-key-…` | Passwords between **our own** programs: the donation backend uses one to call the WhatsApp service. Each future system (room booking…) gets its own. | Made up; make random ones for real use | `whatsapp-service/.env` → `WA_API_KEYS`, and the caller's `.env` |
| **App secret** | Lets us check that a webhook call really came from Meta | Meta gives it | `whatsapp-service/.env` → `WA_APP_SECRET` |
| **ICICI encryption key** | Shared secret with ICICI to lock and seal payment data | ICICI gives it | Only on the Trust's server, **never** on a laptop |

There are two kinds of **Meta access token**:

- **Temporary:** click *Generate access token* on the API Setup page. It is **short-lived**: ours expired after about **2 hours** (Meta said "Session has expired"), even though older guides say 24 hours. When it expires, sending fails with error `190`; generate a new one and paste it into `.env` again.
  Perfect for learning.
- **Permanent:** made for the **system user** in Business settings. It's for the real system.
  Anyone who has it can send WhatsApp messages as the Trust.

Rules for every secret: keep it in `.env` or the server's secret store; never in code, chat,
screenshots, Google Docs or a screen-shared meeting. If one leaks, make a new one and cancel the
old one. (Zoho's `suctadmin` token in the "Zoho Applications" doc has leaked this way and must be
revoked. Our system never uses it; it gets its own token, section 8.)

Make a strong random key with:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(24))"
```

---

## 6. How the code works

### 6.1 The files, in reading order

```
whatsapp-api/
├── README.md                    ← you are here
├── requirements.txt             ← Python libraries
├── scripts/dev.sh               ← starts all three programs
│
├── whatsapp-service/            ── THE POST OFFICE ──
│   ├── events.json              ← 1. which template each event uses (start here)
│   ├── app/main.py              ← 2. the endpoints: /v1/notify, /v1/messages, /webhook
│   ├── app/registry.py          ← 3. turns an event + data into Meta's JSON
│   ├── app/sender.py            ← 4. actually calls Meta (or logs, in dry run); retries
│   ├── app/db.py                ← 5. the tables: messages, opt_outs, inbound_messages
│   ├── app/phone.py             ←    cleans phone numbers (98765 43210 → 919876543210)
│   ├── app/config.py            ←    reads .env
│   ├── templates_to_submit.md   ←    exact template texts to submit to Meta
│   └── tests/                   ←    automatic tests
│
└── donation-app/
    ├── backend/                 ── THE ACCOUNTS OFFICE ──
    │   ├── app/main.py          ← 1. the endpoints: create donation, ICICI return, admin
    │   ├── app/eazypay.py       ← 2. ICICI's format: encrypt, signature check, verify
    │   ├── app/notify.py        ← 3. the ONLY file that calls the WhatsApp service
    │   ├── app/mock_icici.py    ←    the fake bank page
    │   ├── app/db.py            ←    the donations table
    │   └── tests/
    └── frontend/                ── THE FRONT COUNTER ──
        └── src/
            ├── pages/DonatePage.tsx   ← the form
            ├── pages/ResultPage.tsx   ← "Thank you" + WhatsApp status
            ├── pages/AdminPage.tsx    ← staff page
            ├── api.ts                 ← how the pages talk to the backend
            └── styles.css             ← the donate.suct.in look
```

### 6.2 From "send a receipt" to Meta, in 4 steps

**Step 1. A caller asks** (`notify.py` in the donation backend does this):

```json
POST /v1/notify
{ "event": "donation.receipt", "to": "9876543210", "opted_in": true,
  "idempotency_key": "SUCT-TEST-001",
  "data": { "donor_name": "Arul", "amount": "1,500",
            "reference_no": "SUCT-TEST-001", "paid_on": "13 Dec 2026, 10:30 AM" } }
```

**Step 2. The service looks up the event** in `events.json`:

```json
"donation.receipt": {
  "template": "donation_receipt",
  "language": "en",
  "body_params": ["donor_name", "amount", "reference_no", "paid_on"]
}
```

`body_params` gives the **order** of the blanks. `donor_name` fills `{{1}}`, `amount` fills
`{{2}}`, and so on.

**Step 3. It runs some checks** (`main.py`, function `notify`):

- Is the API key right?
- Does the event exist?
- Is `opted_in` true?
- Is the phone number valid?
- Is all the data there?
- Is this `idempotency_key` new? If not, it answers "duplicate" and stops.
- Did this number reply STOP? If so, the status is `skipped_opted_out` and nothing is sent.

Then it saves the message as `queued` and answers **202** straight away.

**Step 4. In the background** (`sender.py`) it builds Meta's JSON (`registry.py`) and sends it.
This is exactly what goes to Meta:

```json
{
  "messaging_product": "whatsapp",
  "to": "919876543210",
  "type": "template",
  "template": {
    "name": "donation_receipt",
    "language": { "code": "en" },
    "components": [ { "type": "body", "parameters": [
      { "type": "text", "text": "Arul" },
      { "type": "text", "text": "1,500" },
      { "type": "text", "text": "SUCT-TEST-001" },
      { "type": "text", "text": "13 Dec 2026, 10:30 AM" } ] } ]
  }
}
```

It is POSTed to `https://graph.facebook.com/v25.0/<Phone number ID>/messages` with the header
`Authorization: Bearer <access token>`. That's the whole WhatsApp Cloud API for sending.

In **dry run** it stops before the POST and writes `[dry run]` in the log instead. If Meta has a
temporary problem, it retries up to 3 times, waiting a little longer each time.

**Afterwards, Meta's webhook** moves the status along:

```
queued → accepted (Meta took it) → sent → delivered → read
                                  ↘ failed (with Meta's error code and reason)
```

Updates can arrive in the wrong order, so a late "delivered" never overwrites "read".

### 6.3 The donation side, in 5 steps

1. **The form** (`DonatePage.tsx`) sends JSON to the backend and follows the link it gets back:

   ```ts
   const res = await api("/api/donations", { method: "POST", body: JSON.stringify(form) });
   window.location.assign(res.payment_url);   // go to ICICI, same tab
   ```

2. **The backend checks the form** with the same rules as the PHP: name letters only, mobile
   starts 6–9, PAN needed for 80G, and so on. In FastAPI this is a *Pydantic model*, a class
   that lists the fields and their rules:

   ```python
   class DonationCreate(BaseModel):
       first_name: str = Field(min_length=1, max_length=50, pattern=r"^[a-zA-Z ]+$")
       mobile: str = Field(pattern=r"^[6-9][0-9]{9}$")
       whatsapp_opt_in: bool = False
   ```

   Bad data is answered with 422 and a reason, for example *"PAN is required when claiming 80G"*.

3. **It saves the donation as `Initiated`** and builds the ICICI link (`eazypay.py`, section 9).
4. **ICICI posts the result** to `/api/payments/icici/return`. The backend checks the seal
   (section 9) and marks the donation `Success` or `Failed`.
5. **On `Success`, if the box was ticked,** `notify.py` calls the WhatsApp service in the
   background. The browser is sent to the result page, which asks every 3 seconds for the
   WhatsApp status until it's settled.

---

## 7. Next step: send a REAL WhatsApp message using Meta's test number

This is safe: the test number can only message the up to 5 phones you add and confirm, and test
messages are free.

### 7.1 Create our own Meta app (one time, about 10 minutes)

Our system is new, so it gets a new app. Don't use "ZohoNotifications"; that one belongs to the
Zoho setup.

**First, get access.** Rakesh made the Trust's Meta setup with the Trust's social-media Gmail.
Either sit with him and do this on his login, or ask him to add your own Facebook account to the
business portfolio: business.facebook.com → Settings → Users → People → Add, with **full
control**.

**Then create the app:**

1. Go to developers.facebook.com and log in. The first time, click **Get started** to register
   as a Meta developer (it confirms your phone or email).
2. Click **My Apps** → **Create app**.
3. Enter an **app name**, such as `SUCT Platform`, and the Trust's contact email. Don't put
   "WhatsApp", "Facebook" or "Meta" in the name; Meta refuses its own brand names.
4. As the use case, choose **Connect with customers through WhatsApp** → Next.
5. As the business portfolio, choose **Sathya Unar Charitable Trust** → Next → **Create app**.
6. Meta opens the app's **Quickstart** page. When you open **API Setup**, Meta automatically
   makes a **test WhatsApp account** and a **test phone number** just for this app. Testing with
   them is free.

Write down the app's name, and add Rakesh (or you) as an extra admin under **App roles →
Roles**, so the team never depends on one login.

### 7.2 Send one message without any code

1. Go to developers.facebook.com → **My Apps** → **our new app** (e.g. `SUCT Platform`) →
   **WhatsApp** → **API Setup**.
2. In **From**, choose the **test number**. Copy the **Phone number ID** shown under it.
3. Click **Generate access token**. Copy it somewhere private; it only lasts a short time (ours expired after about 2 hours).
4. In **To**, click *Manage phone number list*, add **your** mobile, and type in the code
   WhatsApp sends you.
5. Click **Send message**. If `hello_world` ("Welcome and congratulations!…") arrives on your
   phone, the Meta side works.

### 7.3 Now send it from our own server

1. Open `whatsapp-service/.env` and set:

   ```
   WA_MODE=live
   WA_PHONE_NUMBER_ID=<the Phone number ID>
   WA_ACCESS_TOKEN=<the temporary token>
   ```

2. Save the file. The WhatsApp service restarts by itself; the log should now say
   `WhatsApp service started in live mode`.
3. In http://localhost:8001/docs, send `test.hello_world` (section 4.5), but with
   `"to": "<your mobile>"` and a new `idempotency_key`.
4. Your phone gets `hello_world`, sent by **our** code. 🎉 That's the core of the POC.
5. Check the result with `GET /v1/messages/{id}`. Its status is `accepted`.

### 7.4 The real receipt

1. In WhatsApp Manager, create the template `donation_receipt` for the test number's account.
   The exact text and sample values are in
   [`whatsapp-service/templates_to_submit.md`](whatsapp-service/templates_to_submit.md).
2. When it says **Approved**, make a donation on http://localhost:5173 using **your** mobile, and
   tick the WhatsApp box.
3. The receipt arrives on your phone, and the result page says *"Receipt sent on WhatsApp"*.

### 7.5 Delivery statuses ("delivered", "read") and STOP (optional)

Meta needs a public `https://` address to call us back, and `localhost` isn't public. A
**tunnel** gives your laptop a temporary public address:

1. Install `cloudflared`, then run `cloudflared tunnel --url http://localhost:8001`. It prints an
   address like `https://something.trycloudflare.com`.
2. In `whatsapp-service/.env`, set `WA_APP_SECRET` (developers.facebook.com → your app → App
   settings → Basic → App secret) and `WA_WEBHOOK_VERIFY_TOKEN` (any random text), and save.
3. In the app: **WhatsApp → Configuration → Webhook → Edit**. Enter the callback URL
   `https://something.trycloudflare.com/webhook` and the same verify token, then **Verify and
   save**, and subscribe to the **messages** field.
4. Send yourself a message, then reply **STOP** from your phone. Look at `GET /v1/opt-outs` with
   the admin key.

### 7.6 When it doesn't work: Meta's common error codes

You'll see these in `GET /v1/messages/{id}` → `error`, or in the admin page:

| Code | Means | Fix |
|---|---|---|
| `190` | Access token expired or wrong | Generate a new one in API Setup and paste it into `.env` (temporary tokens can expire within ~2 hours; the log just says "Authentication Error") |
| `131030` | Recipient isn't in the test number's allowed list | Add and confirm the phone in API Setup → To |
| `132001` | Template doesn't exist, or the language doesn't match | Check the name and language (`en` vs `en_US`) in `events.json` |
| `132000` | Wrong number of `{{ }}` values | `body_params` must match the template's blanks |
| `131026` | Message couldn't be delivered (not on WhatsApp, old app version…) | Check the number |
| `131042` | Payment problem | Add the payment method (not needed on the test number) |
| `133010` | Sender number isn't registered | Finish the phone number verification (section 8) |
| `131056` / `130429` | Too many messages too fast | Slow down; the service retries these |

---

## 8. Before using the Trust's real number

Someone with admin access to the Trust's Meta account (Rakesh) does these. They take a few days
in total.

1. **Finish the phone number check.** WhatsApp Manager → Phone numbers → verify by SMS or call.
   The SIM must be in a phone that can receive it, and the number must **not** be on the normal
   WhatsApp app.
2. **Display name:** request "Sathya Unar Charitable Trust" and wait for approval.
3. **Payment method:** click the *"Missing valid payment method"* banner and add a card.
4. **Business verification:** business.facebook.com → Settings → Security Centre (or Business
   info) → Start verification. Upload the Trust registration certificate or deed, the PAN and an
   address proof. The name and address should match the website (suct.in).
5. **Templates:** create `donation_receipt` and `payment_received` again in the Trust's own
   WhatsApp account, as Utility.
6. **Connect our app to the Trust's real number.** In our app's **API Setup**, under **From**,
   choose the Trust's real number instead of the test number. (The number and the WhatsApp
   account stay the Trust's; our app only connects to them.)
7. **A permanent token for our system:**
   1. Go to business.facebook.com → Settings → Users → System users → **Add**. Name it, for
      example, `suct-platform`, with the Admin role.
   2. Click **Assign assets**. Give it our app and the Trust's WhatsApp account, both with full
      control.
   3. Click **Generate new token**, choose **our** app, and tick `whatsapp_business_messaging`
      and `whatsapp_business_management`. Set it to never expire.
   4. Put it only on the server, in `WA_ACCESS_TOKEN`. Never in a doc or a chat.
8. **Revoke Zoho's leaked `suctadmin` token,** whatever happens to Zoho. Anyone with that token
   can send messages as the Trust.
9. **Webhook** on the real server's address, as in 7.5.

---

## 9. ICICI Eazypay, explained

The Trust uses ICICI's **Eazypay** today (donate.suct.in). The donation backend copies how the
Trust's PHP code talks to it (`SUS-current/paymentgateway/`).

**How it works: a redirect, not a popup.** Eazypay has no popup and doesn't call our server by
itself. We send the donor's browser to ICICI's page (same tab), and after paying, ICICI's page
sends the browser back to our **return URL** with the result. (The odd new tab seen before was
Zoho Checkout's, not Eazypay's.)

**Encryption = a locked box.** The payment details in the link are locked with a key that only
the Trust and ICICI know (AES encryption), so nobody can read or change them on the way. Real
example with the fake key:

```python
>>> encrypt("1500", "MockKey123456789")
'JsAo5tAFwY95XXuz6/ez4A=='          # this is what travels in the link
>>> decrypt("JsAo5tAFwY95XXuz6/ez4A==", "MockKey123456789")
'1500'
```

**Signature = a seal on the result.** When ICICI sends the result back, it adds `RS`, a
fingerprint (SHA-512 hash) of all the result fields **plus the secret key**. We recompute it.
If even one character changed, the fingerprint is completely different:

```
amount 1500  → RS 535e68c61b949fab5fd10318dccebd1e…
amount 15000 → RS 15ca9e41e787070935e09da0ad1454b8…   ← doesn't match, rejected
```

Someone without the key can't make a matching seal, so a faked "payment successful" is caught.
There's a test for exactly this: `test_forged_success_is_not_trusted`.

**Verify = phoning the bank to double-check.** If the result isn't a clean, sealed success, the
backend asks ICICI's **verify** address what really happened, as the PHP does.

**The donor who closes the tab.** If they paid but closed the tab, ICICI never sends them back,
so we never hear about it. **Check pending payments** (`POST /api/admin/reconcile`) asks ICICI
about every `Initiated` donation, and sends the receipt for the ones that were paid. In
production a timer (cron) runs it every few minutes.

**Before real payments:**

- **No real ICICI key on a laptop.** The Trust's rules say test live mode only on a server.
- **ICICI checks where requests come from.** The PHP lists ICICI errors *E005 Unauthorized Return
  URL* and *E00333 invalid Referer*. So the new system's web address will probably need to be
  registered with ICICI for the Trust's merchant ID. Ask ICICI or the Trust's team first.

---

## 10. Learn by doing: small exercises

Each one takes 5–15 minutes and needs only `./scripts/dev.sh` running (pretend mode is fine).

1. **Your first API call.** Send `test.hello_world` from http://localhost:8001/docs (section
   4.5). Find it in http://localhost:5173/admin.
2. **Duplicate protection.** Send the same request twice. What's different in the second answer?
   Look at the message count in the admin page.
3. **Break it on purpose.** Remove `"opted_in"`, use `"to": "12345"`, or leave out `amount`.
   Read the 422 answers. Which file writes each message? (Hint: search for the text in
   `whatsapp-service/app/`.)
4. **Pretend to be Meta saying "STOP".** In pretend mode, with `WA_APP_SECRET` left empty, the
   webhook accepts unsigned calls, so you can play Meta:

   ```bash
   curl -X POST http://localhost:8001/webhook -H "Content-Type: application/json" \
     -d '{"entry":[{"changes":[{"value":{"messages":[{"from":"919876543210",
          "id":"wamid.test1","type":"text","text":{"body":"STOP"}}]}}]}]}'
   ```

   Now send a notify to 9876543210 again: the status is `skipped_opted_out`. Send the same webhook
   with `"START"` (and a new `"id"`) to undo it. In live mode, fake calls like this are refused,
   because they don't carry Meta's signature.
5. **Add a new event.** Add this to `whatsapp-service/events.json` (mind the comma before it),
   save, and call it from `/docs` with `data` filled in for the four fields:

   ```json
   "room.booking.confirmed": {
     "description": "Room booking confirmed.",
     "template": "room_booking_confirmed",
     "language": "en",
     "category": "UTILITY",
     "body_params": ["name", "room", "check_in", "booking_no"]
   }
   ```

   In pretend mode it works at once. To send it for real, the template `room_booking_confirmed`
   must first be created and approved in WhatsApp Manager.
6. **The lost donor.** On the fake bank page choose *"Pay, then close the tab"*. The admin page
   shows `Initiated`. Click **Check pending payments** and watch it become `Success`, and its
   WhatsApp receipt go out (`dry_run` in pretend mode).
7. **Change the page.** Edit a text in `donation-app/frontend/src/pages/DonatePage.tsx` and save.
   The browser updates by itself (that's Vite).
8. **Read a test.** Open `donation-app/backend/tests/test_donations.py`, find
   `test_success_sends_whatsapp_receipt` and follow it line by line. It does exactly what you
   did by hand in 4.3.

---

## 11. Production checklist and cost

- [ ] **Our own app and system user** (`suct-platform`), and Zoho's leaked `suctadmin` token
      revoked.
- [ ] **Business verification, display name, payment method,** and the phone number check
      (section 8).
- [ ] **Templates** re-created in the Trust's account, Utility only.
- [ ] **Opt-in only.** No bulk sends to old lists.
- [ ] **Hosting:** HTTPS on a real address, PostgreSQL or MariaDB instead of SQLite, and a real
      queue/worker instead of in-process background tasks.
- [ ] **Check pending payments** run by cron.
- [ ] **ICICI** told about the new return URL; live mode tested on a server.
- [ ] **Staff login** instead of the admin token.
- [ ] **Less personal data.** Don't keep full Aadhaar or ID numbers unless the 80G paperwork
      needs them. The PHP and this POC both store them as typed.
- [ ] **PDF receipt** by email, and/or attached on WhatsApp.
- [ ] **Alerts** when messages fail or Meta's quality rating drops.

**Cost (India):** about ₹0.11–0.15 per Utility message (a receipt); check Meta's current rate
card. Since 1 Oct 2026, Utility messages are charged even inside the 24-hour window. Marketing
messages cost several times more. The test number is free.

---

## 12. Where to learn more

- **FastAPI tutorial**, step by step, very beginner-friendly: https://fastapi.tiangolo.com/tutorial/
- **React, "Learn" section:** https://react.dev/learn
- **WhatsApp Cloud API, Get started** (Meta):
  https://developers.facebook.com/docs/whatsapp/cloud-api/get-started
- **WhatsApp messaging limits and pricing** (Meta):
  https://developers.facebook.com/docs/whatsapp/messaging-limits and
  https://developers.facebook.com/docs/whatsapp/pricing
- **How the web works / HTTP** (MDN): https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview
