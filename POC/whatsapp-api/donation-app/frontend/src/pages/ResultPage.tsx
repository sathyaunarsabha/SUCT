import { useEffect, useState } from "react";
import { api, inr, type DonationResult } from "../api";
import { Layout } from "../Layout";

// What each WhatsApp state means to a donor.
const WA_TEXT: Record<string, { text: string; color: string }> = {
  "": { text: "Preparing your WhatsApp receipt…", color: "#f1b44c" },
  queued: { text: "Sending your receipt on WhatsApp…", color: "#f1b44c" },
  sending: { text: "Sending your receipt on WhatsApp…", color: "#f1b44c" },
  accepted: { text: "Receipt sent on WhatsApp.", color: "#34c38f" },
  sent: { text: "Receipt sent on WhatsApp.", color: "#34c38f" },
  delivered: { text: "Receipt delivered on WhatsApp.", color: "#34c38f" },
  read: { text: "Receipt delivered on WhatsApp.", color: "#34c38f" },
  dry_run: { text: "Receipt logged (test mode: WhatsApp isn't connected yet, so nothing was sent).", color: "#556ee6" },
  failed: { text: "We couldn't send the WhatsApp receipt. Our team will follow up.", color: "#f46a6a" },
  error: { text: "We couldn't send the WhatsApp receipt. Our team will follow up.", color: "#f46a6a" },
  skipped_opted_out: { text: "No WhatsApp receipt: this number replied STOP earlier.", color: "#74788d" },
};
const WA_SETTLED = new Set(["read", "delivered", "failed", "error", "dry_run", "skipped_opted_out", "not_opted_in"]);

export function ResultPage() {
  const params = new URLSearchParams(window.location.search);
  const ref = params.get("ref") ?? "";
  const token = params.get("t") ?? "";
  const [data, setData] = useState<DonationResult | null>(null);
  const [error, setError] = useState(params.get("error") ? "We could not find this payment." : "");

  useEffect(() => {
    if (!ref || !token) {
      setError("We could not find this payment.");
      return;
    }
    let stop = false;
    let tries = 0;
    async function load() {
      try {
        const d = await api<DonationResult>(`/api/donations/${encodeURIComponent(ref)}?t=${encodeURIComponent(token)}`);
        if (stop) return;
        setData(d);
        tries += 1;
        // Keep checking for a short while so the donor sees "delivered" arrive.
        const waiting =
          (d.status === "Success" && d.whatsapp.opted_in && !WA_SETTLED.has(d.whatsapp.status)) ||
          d.status === "Initiated";
        if (waiting && tries < 20) setTimeout(load, 3000);
      } catch {
        if (!stop) setError("We could not find this payment.");
      }
    }
    load();
    return () => {
      stop = true;
    };
  }, [ref, token]);

  if (error) {
    return (
      <Layout>
        <div className="status-icon bad">!</div>
        <h4 className="text-center">{error}</h4>
        <p className="text-center">
          If money was debited, write to info@sathyaunarsabha.org with the date and amount.
        </p>
        <p className="text-center">
          <a className="btn btn-primary btn-rounded" href="/">Back to donation page</a>
        </p>
      </Layout>
    );
  }
  if (!data) {
    return (
      <Layout>
        <p className="text-center my-5">Loading…</p>
      </Layout>
    );
  }

  const ok = data.status === "Success";
  const pending = data.status === "Initiated";
  const isZoom = data.purpose === "zoom";
  const wa = WA_TEXT[data.whatsapp.status] ?? { text: `WhatsApp: ${data.whatsapp.status}`, color: "#74788d" };

  return (
    <Layout>
      <div className={`status-icon ${ok ? "ok" : pending ? "wait" : "bad"}`}>{ok ? "✓" : pending ? "…" : "✕"}</div>
      <h4 className="text-center mb-1">
        {ok ? `Thank you, ${data.first_name}!` : pending ? "Payment is being confirmed" : "Payment not completed"}
      </h4>
      <p className="text-center card-title-desc">
        {ok
          ? isZoom
            ? `Your Zoom class fee of ${inr(data.total)} for the ${data.zoom_batch} batch has been received.`
            : `Your donation of ${inr(data.total)} has been received.`
          : pending
            ? "We are waiting for the bank to confirm. This page updates by itself."
            : data.status_detail || "The bank reported that the payment did not go through."}
      </p>

      <table className="summary w-100 mb-4">
        <tbody>
          <tr><td>Reference No</td><td><strong>{data.reference}</strong></td></tr>
          <tr><td>Amount</td><td>{inr(data.total)}</td></tr>
          {Object.entries(data.categories).map(([k, v]) => (
            <tr key={k}><td className="ps-3">{k}</td><td>{inr(v)}</td></tr>
          ))}
          <tr><td>Mode</td><td>{data.pay_mode}</td></tr>
          <tr><td>Status</td><td>{data.status}{data.status_detail ? ` · ${data.status_detail}` : ""}</td></tr>
        </tbody>
      </table>

      {ok && data.whatsapp.opted_in && (
        <div className="wa-line mb-4">
          <span className="wa-dot" style={{ background: wa.color }} />
          <div>
            <strong>WhatsApp receipt</strong> to number ending {data.whatsapp.mobile_last4}
            <br />
            <span>{wa.text}</span>
          </div>
        </div>
      )}

      <p className="text-center mb-0">
        <a className="btn btn-primary btn-rounded" href="/">
          {!ok ? "Try again" : isZoom ? "Back to the payment page" : "Make another donation"}
        </a>
      </p>
    </Layout>
  );
}
