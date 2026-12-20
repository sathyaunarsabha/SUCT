import { useCallback, useEffect, useState } from "react";
import { api, ApiError, inr, type AdminDonation, type WhatsAppMessage } from "../api";
import { Layout } from "../Layout";

// Staff view for the POC: donations, their WhatsApp receipts, and the WhatsApp message log.
const BADGE: Record<string, string> = {
  Success: "success", Failed: "danger", Initiated: "warning",
  read: "success", delivered: "success", sent: "info", accepted: "info", dry_run: "primary",
  queued: "warning", sending: "warning", failed: "danger", error: "danger",
  skipped_opted_out: "secondary", not_opted_in: "light",
};

function Badge({ value }: { value: string }) {
  if (!value) return <span className="text-muted">–</span>;
  const tone = BADGE[value] ?? "secondary";
  return <span className={`badge badge-status text-bg-${tone}`}>{value}</span>;
}

const when = (iso: string | null) => (iso ? new Date(iso.endsWith("Z") || iso.includes("+") ? iso : iso + "Z").toLocaleString("en-IN") : "");

function readToken(): string {
  try {
    return sessionStorage.getItem("suct-admin-token") ?? "";
  } catch {
    return "";
  }
}

export function AdminPage() {
  const [token, setToken] = useState(readToken);
  const [draft, setDraft] = useState("");
  const [donations, setDonations] = useState<AdminDonation[]>([]);
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const headers = { "X-Admin-Token": token };

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setDonations(await api<AdminDonation[]>("/api/admin/donations", { headers }));
      setError("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setToken("");
        try { sessionStorage.removeItem("suct-admin-token"); } catch { /* ignore */ }
      }
      setError(e instanceof ApiError ? e.message : "Could not load donations");
      return;
    }
    try {
      setMessages(await api<WhatsAppMessage[]>("/api/admin/whatsapp-messages", { headers }));
    } catch (e) {
      setMessages([]);
      setNote(e instanceof ApiError ? `WhatsApp log: ${e.message}` : "WhatsApp log unavailable");
    }
  }, [token]);

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  async function reconcile() {
    setNote("Asking ICICI about unfinished payments…");
    try {
      const r = await api<{ checked: number; confirmed: string[] }>("/api/admin/reconcile", { method: "POST", headers });
      setNote(`Checked ${r.checked} pending payment(s). Newly confirmed: ${r.confirmed.join(", ") || "none"}.`);
      load();
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : "Reconcile failed");
    }
  }

  async function resend(ref: string) {
    try {
      await api(`/api/admin/donations/${ref}/resend-whatsapp`, { method: "POST", headers });
      setNote(`Resending the WhatsApp receipt for ${ref}.`);
      load();
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : "Resend failed");
    }
  }

  if (!token) {
    return (
      <Layout>
        <h4>Admin (POC)</h4>
        <p className="card-title-desc">Enter the admin token (DONATION_ADMIN_TOKEN in the backend's .env).</p>
        {error && <div className="alert alert-danger">{error}</div>}
        <form
          className="d-flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            try { sessionStorage.setItem("suct-admin-token", draft); } catch { /* ignore */ }
            setToken(draft);
          }}
        >
          <input className="form-control" type="password" value={draft} onChange={(e) => setDraft(e.target.value)}
            placeholder="Admin token" aria-label="Admin token" />
          <button className="btn btn-primary btn-rounded">Open</button>
        </form>
      </Layout>
    );
  }

  return (
    <Layout wide>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h4 className="mb-0">Donations and WhatsApp receipts</h4>
        <div className="d-flex gap-2">
          <button className="btn btn-outline-primary btn-sm" onClick={reconcile}>Check pending payments</button>
          <button className="btn btn-outline-secondary btn-sm" onClick={load}>Refresh</button>
        </div>
      </div>
      {note && <div className="alert alert-info py-2">{note}</div>}
      {error && <div className="alert alert-danger py-2">{error}</div>}

      <div className="table-responsive mb-4">
        <table className="table table-sm table-hover">
          <thead>
            <tr><th>Created</th><th>Reference</th><th>For</th><th>Donor</th><th>Mobile</th>
              <th className="text-end">Amount</th><th>Payment</th><th>WhatsApp</th><th /></tr>
          </thead>
          <tbody>
            {donations.length === 0 && <tr><td colSpan={9} className="text-muted">No donations yet.</td></tr>}
            {donations.map((d) => (
              <tr key={d.reference}>
                <td>{when(d.created_at)}</td>
                <td className="mono">{d.reference}</td>
                <td>{d.purpose === "zoom" ? <>Zoom class<div className="text-muted">{d.zoom_batch}</div></> : "Donation"}</td>
                <td>{d.name}</td>
                <td>{d.mobile}</td>
                <td className="text-end">{inr(d.total)}</td>
                <td><Badge value={d.status} /> <small className="text-muted">{d.status_detail}</small></td>
                <td>
                  {d.whatsapp.opted_in ? <Badge value={d.whatsapp.status} /> : <Badge value="not_opted_in" />}
                  {d.whatsapp.error && <div><small className="text-danger">{d.whatsapp.error}</small></div>}
                </td>
                <td>
                  {d.status === "Success" && d.whatsapp.opted_in &&
                    (["failed", "error", ""].includes(d.whatsapp.status)) && (
                      <button className="btn btn-link btn-sm p-0" onClick={() => resend(d.reference)}>Resend</button>
                    )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h4>WhatsApp message log</h4>
      <p className="card-title-desc mb-2">From the WhatsApp service (messages sent for donations).</p>
      <div className="table-responsive">
        <table className="table table-sm">
          <thead>
            <tr><th>Time</th><th>Event</th><th>To</th><th>Template</th><th>Status</th><th>Tries</th><th>Error</th></tr>
          </thead>
          <tbody>
            {messages.length === 0 && <tr><td colSpan={7} className="text-muted">No messages yet.</td></tr>}
            {messages.map((m) => (
              <tr key={m.id}>
                <td>{when(m.created_at)}</td>
                <td>{m.event}<div className="mono text-muted">{m.idempotency_key}</div></td>
                <td>+{m.to}</td>
                <td className="mono">{m.template}</td>
                <td><Badge value={m.status} /></td>
                <td>{m.attempts}</td>
                <td>{m.error ? <small className="text-danger">{m.error.code} {m.error.title}</small> : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
