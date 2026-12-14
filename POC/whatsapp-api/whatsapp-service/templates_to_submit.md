# WhatsApp templates to create

Create these in **WhatsApp Manager → Message templates → Create template**. Do it first in the
developer app's test account, and again later under the Trust's own account. Meta usually
approves Utility templates within minutes to a few hours.

Rules that keep them approved as **Utility**, which is the cheaper category and the one people
expect:
- The template is about one specific transaction the person made. No appeals, no "donate again",
  no event promotion. Those make it Marketing.
- Don't start or end the body with a variable, and don't put two variables next to each other.
- Give realistic sample values when Meta asks for them.

The variable order must match `body_params` in `events.json`.

---

## 1. `donation_receipt` (event `donation.receipt`)

- **Category:** Utility · **Language:** English (`en`) · **Name:** `donation_receipt`
- **Header (text):** `Donation received`
- **Body:**

```
Dear {{1}}, we have received your donation of ₹{{2}} to Sathya Unar Charitable Trust. Thank you.

Receipt no: {{3}}
Paid on: {{4}}

Please keep this message as the receipt for your donation.
```

> **Why this wording (14 Dec 2026):** the first version said *"Reference number: {{3}}"* and
> *"Please quote this reference number…"*. Meta's category check said it looked like an
> **Authentication** (one-time code) template and would be rejected. Don't use words like
> *code*, *quote*, *verify* or *OTP* near the reference variable.

- **Footer:** `Reply STOP to stop these messages`
- **Samples:** {{1}} `Arul Kumar` · {{2}} `1,500` · {{3}} `SUCT261212153012A1B2C3` · {{4}} `12 Dec 2026, 03:30 PM`

## 2. `payment_received` (event `payment.received`, for other sectors)

- **Category:** Utility · **Language:** English (`en`) · **Name:** `payment_received`
- **Body:**

```
Dear {{1}}, we have received your payment of ₹{{2}} towards {{3}}.

Receipt no: {{4}}

Thank you, Sathya Unar Charitable Trust.
```

- **Footer:** `Reply STOP to stop these messages`
- **Samples:** {{1}} `Arul Kumar` · {{2}} `2,000` · {{3}} `room booking for 14 Dec 2026` · {{4}} `RB-000123`

## 3. `hello_world` (event `test.hello_world`)

Meta creates this one in every account. Nothing to submit. Use it for the very first test.

---

### Later (not in the POC)

- **PDF receipt attached:** make a variant of `donation_receipt` with a *Document* header. Meta
  downloads the PDF from a public HTTPS link at send time, so the receipt PDF must be reachable
  through a short-lived, unguessable link. Add a `header` to the event in `events.json` and in
  `registry.py`.
- **Tamil version:** a second template with the same name in language `ta`. Pick the language
  per person (for example from a preference on the form).
