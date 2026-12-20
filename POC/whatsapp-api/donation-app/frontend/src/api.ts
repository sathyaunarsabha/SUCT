// Small fetch helpers for the donation backend (/api is proxied to :8000 in development).

export class ApiError extends Error {
  messages: string[];
  status: number;
  constructor(status: number, messages: string[]) {
    super(messages.join("; "));
    this.status = status;
    this.messages = messages;
  }
}

const FIELD_LABELS: Record<string, string> = {
  first_name: "First name",
  last_name: "Last name",
  email: "E-mail",
  mobile: "Mobile",
  address: "Address",
  description: "Description",
  pan: "PAN",
  id_type: "ID type",
  id_number: "ID number",
  zoom_batch: "Batch",
};

// FastAPI sends {detail: "text"} or {detail: [{loc, msg}, ...]} for validation errors.
function readErrors(body: unknown, status: number): string[] {
  const detail = (body as { detail?: unknown })?.detail;
  if (typeof detail === "string") return [detail];
  if (Array.isArray(detail)) {
    return detail.map((d: { loc?: string[]; msg?: string }) => {
      const field = d.loc?.[d.loc.length - 1] ?? "";
      const msg = (d.msg ?? "Invalid value").replace(/^Value error, /, "");
      const label = FIELD_LABELS[field];
      return label ? `${label}: ${msg}` : msg;
    });
  }
  return [`Request failed (HTTP ${status})`];
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, readErrors(body, res.status));
  return body as T;
}

export const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);

export interface ZoomOptions {
  fee: number;
  valid_months: number;
  batches: { id: string; name: string }[];
}

export interface DonationResult {
  reference: string;
  first_name: string;
  purpose: "donation" | "zoom";
  zoom_batch: string; // batch name, e.g. "Pattarai"; empty for donations
  total: number;
  categories: Record<string, number>;
  pay_mode: string;
  status: "Initiated" | "Success" | "Failed";
  status_detail: string;
  paid_at: string | null;
  whatsapp: { opted_in: boolean; status: string; error: string; mobile_last4: string };
}

export interface AdminDonation extends DonationResult {
  name: string;
  mobile: string;
  email: string;
  response_code: string;
  icici_unique_ref: string;
  whatsapp_message_id: string;
  created_at: string;
}

export interface WhatsAppMessage {
  id: string;
  event: string;
  idempotency_key: string;
  to: string;
  template: string;
  status: string;
  error: { code: string; title: string; detail: string } | null;
  attempts: number;
  created_at: string;
}
