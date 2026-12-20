import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { api, ApiError, inr, type ZoomOptions } from "../api";
import { Layout } from "../Layout";

// Same fields, order and rules as SUS-current/paymentgateway/index.php, plus the WhatsApp opt-in.
const CATEGORIES = [
  { key: "amt_education", label: "Education", tip: "Empowering the less fortunate through education" },
  { key: "amt_amutha_bhojanam", label: "Amutha Bhojanam", tip: "An initiative to ensure that no one who visits our trust leaves hungry" },
  { key: "amt_disaster_relief", label: "Disaster Relief", tip: "Providing urgent relief to disaster-affected communities" },
  { key: "amt_others", label: "Others", tip: "Others" },
] as const;

const ID_PLACEHOLDER: Record<string, string> = {
  "": "Please select ID Type",
  aadhaar: "Aadhaar number*",
  driving_license: "Driving License number*",
  voter_id: "Voter ID number*",
};

type Form = {
  // "zoom" = the yearly Zoom class fee: paid on its own, fixed amount, no 80G, no ID proof.
  purpose: "donation" | "zoom";
  zoom_batch: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  address: string;
  description: string;
  need_80g: "yes" | "no";
  pan: string;
  id_type: string;
  id_number: string;
  amt_education: string;
  amt_amutha_bhojanam: string;
  amt_disaster_relief: string;
  amt_others: string;
  pay_mode: string;
  whatsapp_opt_in: boolean;
};

const EMPTY: Form = {
  purpose: "donation", zoom_batch: "",
  first_name: "", last_name: "", email: "", mobile: "", address: "", description: "",
  need_80g: "yes", pan: "", id_type: "", id_number: "",
  amt_education: "", amt_amutha_bhojanam: "", amt_disaster_relief: "", amt_others: "",
  pay_mode: "UPI",
  whatsapp_opt_in: false, // consent must be an active choice, never pre-ticked
};

const toAmount = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

export function DonatePage() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  // Zoom class fee and batches come from the backend, so they're set in one place only.
  const [zoom, setZoom] = useState<ZoomOptions | null>(null);

  useEffect(() => {
    api<ZoomOptions>("/api/zoom/options").then(setZoom).catch(() => setZoom(null));
  }, []);

  const set = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const v = type === "checkbox" ? (e.target as HTMLInputElement).checked : value;
    setForm((f) => ({ ...f, [name]: v, ...(name === "id_type" ? { id_number: "" } : {}) }));
  };

  const isZoom = form.purpose === "zoom";
  const toggleZoom = (e: ChangeEvent<HTMLInputElement>) => {
    const on = e.target.checked;
    setForm((f) => ({
      ...f,
      purpose: on ? "zoom" : "donation",
      zoom_batch: "",
      // The Zoom fee is paid on its own, so clear any donation amounts.
      ...(on ? { amt_education: "", amt_amutha_bhojanam: "", amt_disaster_relief: "", amt_others: "" } : {}),
    }));
  };

  const total = isZoom
    ? (zoom?.fee ?? 0)
    : CATEGORIES.reduce((sum, c) => sum + toAmount(form[c.key]), 0);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (isZoom && !form.zoom_batch) {
      setErrors(["Please select a batch for the Zoom class."]);
      return;
    }
    if (!isZoom && total <= 0) {
      setErrors(["Enter an amount in at least one category."]);
      return;
    }
    setBusy(true);
    setErrors([]);
    try {
      const res = await api<{ reference: string; payment_url: string }>("/api/donations", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          need_80g: form.need_80g === "yes",
          pan: form.pan.toUpperCase(),
          amt_education: toAmount(form.amt_education),
          amt_amutha_bhojanam: toAmount(form.amt_amutha_bhojanam),
          amt_disaster_relief: toAmount(form.amt_disaster_relief),
          amt_others: toAmount(form.amt_others),
        }),
      });
      // Same tab, like the PHP: ICICI's page sends the donor back to our result page.
      window.location.assign(res.payment_url);
    } catch (err) {
      setErrors(err instanceof ApiError ? err.messages : ["Unable to initiate payment right now. Please try again."]);
      setBusy(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  return (
    <Layout>
      <h4>{isZoom ? "Enter Zoom class details" : "Enter donation details"}</h4>
      <p className="card-title-desc">
        <small>
          <strong>
            Fields marked with an asterisk(*) are mandatory.
            <br />
            {isZoom
              ? "The Zoom class fee is a fee, not a donation, so it is not eligible for 80G."
              : "All donations made to us are eligible for tax exemption under 80G of IT Act ITBA EXM SEC 80G"}
          </strong>
        </small>
      </p>

      <form onSubmit={submit}>
        {errors.length > 0 && (
          <div className="alert alert-danger" role="alert">
            {errors.map((m) => (
              <div key={m}>{m}</div>
            ))}
          </div>
        )}
        <hr />

        <div className="row">
          <div className="col-md-6 mb-4">
            <input className="form-control" name="first_name" value={form.first_name} onChange={set}
              placeholder="First name*" required maxLength={50} pattern="[a-z A-Z]+"
              title="Only alphabetic characters are allowed" aria-label="First name" />
          </div>
          <div className="col-md-6 mb-4">
            <input className="form-control" name="last_name" value={form.last_name} onChange={set}
              placeholder="Last name*" required maxLength={48} pattern="[a-z A-Z]+"
              title="Only alphabetic characters are allowed" aria-label="Last name" />
          </div>
        </div>

        <div className="row">
          <div className="col-md-6 mb-4">
            <input type="email" className="form-control" name="email" value={form.email} onChange={set}
              placeholder="E-mail" maxLength={50} aria-label="E-mail" />
          </div>
          <div className="col-md-6 mb-4">
            <div className="input-group">
              <span className="input-group-text">+91</span>
              <input type="tel" className="form-control" name="mobile" value={form.mobile} onChange={set}
                placeholder="Mobile*" maxLength={10} pattern="[6-9][0-9]{9}" inputMode="numeric" required
                title="10-digit mobile number" aria-label="Mobile" />
            </div>
          </div>
        </div>

        <div className="row">
          <div className="col-md-6 mb-4">
            <textarea className="form-control" name="address" rows={2} value={form.address} onChange={set}
              placeholder="Address*" maxLength={98} required aria-label="Address" />
          </div>
          <div className="col-md-6 mb-4">
            <textarea className="form-control" name="description" rows={2} value={form.description}
              onChange={set} placeholder="Description (If Any)" maxLength={98} aria-label="Description" />
          </div>
        </div>

        <hr />

        {/* 80G and ID proof are for donations only; the Zoom class fee needs neither. */}
        {!isZoom && (<>
        <div className="row align-items-start">
          <div className="col-md-4">
            <p className="label-strong">Do you want to claim 80G?</p>
          </div>
          <div className="col-md-3 mb-4">
            {(["no", "yes"] as const).map((v) => (
              <div className="form-check form-check-inline" key={v}>
                <input className="form-check-input" type="radio" name="need_80g" id={`80g-${v}`} value={v}
                  checked={form.need_80g === v} onChange={set} />
                <label className="form-check-label" htmlFor={`80g-${v}`}>{v === "yes" ? "Yes" : "No"}</label>
              </div>
            ))}
          </div>
          <div className="col-md-5 mb-4">
            <input className="form-control" name="pan" value={form.pan} onChange={set}
              placeholder={form.need_80g === "yes" ? "PAN*" : "PAN"} maxLength={10}
              pattern="[A-Za-z]{5}[0-9]{4}[A-Za-z]{1}" style={{ textTransform: "uppercase" }}
              required={form.need_80g === "yes"} title="Format: ABCDE1234F" aria-label="PAN" />
          </div>
        </div>

        <div className="row align-items-start">
          <div className="col-md-4">
            <p className="label-strong">Provide any ID proof*</p>
          </div>
          <div className="col-md-3 mb-4">
            <select className="form-select" name="id_type" value={form.id_type} onChange={set} required
              aria-label="ID type">
              <option value="">Select ID Type*</option>
              <option value="aadhaar">Aadhaar</option>
              <option value="driving_license">Driving License</option>
              <option value="voter_id">Voter ID</option>
            </select>
          </div>
          <div className="col-md-5 mb-4">
            <input className="form-control" name="id_number" value={form.id_number} onChange={set}
              disabled={!form.id_type} required maxLength={20} placeholder={ID_PLACEHOLDER[form.id_type]}
              aria-label="ID number" />
          </div>
        </div>

        <hr />
        </>)}

        <div className="row">
          <div className="col-xl-8">
            <h4>Category</h4>
            <div className="row">
              {CATEGORIES.map((c) => (
                <div className="col-xl-6 col-sm-6 mb-4" key={c.key}>
                  <div className="input-group" title={c.tip}>
                    <span className="input-group-text">₹</span>
                    <input type="number" className="form-control" name={c.key} value={form[c.key]}
                      onChange={set} placeholder={c.label} min={0} max={9999999} step={1}
                      inputMode="numeric" aria-label={c.label} disabled={isZoom} />
                  </div>
                </div>
              ))}
            </div>

            {zoom && (
              <div className={`zoom-box mb-4${isZoom ? " on" : ""}`}>
                <div className="form-check mb-0">
                  <input className="form-check-input" type="checkbox" id="zoom" checked={isZoom}
                    onChange={toggleZoom} />
                  <label className="form-check-label" htmlFor="zoom">
                    <strong>Zoom class</strong> · {inr(zoom.fee)} fixed fee, valid for 1 year
                  </label>
                </div>
                {isZoom && (
                  <div className="mt-2">
                    <select className="form-select" name="zoom_batch" value={form.zoom_batch} onChange={set}
                      required aria-label="Batch">
                      <option value="">Select batch*</option>
                      {zoom.batches.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                    <small>
                      Paid on its own, not together with a donation. Untick to make a donation instead.
                    </small>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="col-xl-4">
            <h4>Mode</h4>
            <div className="mb-4">
              <select className="form-select" name="pay_mode" value={form.pay_mode} onChange={set}
                aria-label="Payment mode">
                <option value="UPI">UPI (Recommended)</option>
                <option value="Netbanking">Net Banking</option>
                <option value="Creditcard">Credit card</option>
                <option value="Debitcard">Debit card</option>
              </select>
            </div>
          </div>
        </div>

        <div className="wa-optin mb-4">
          <div className="form-check mb-0">
            <input className="form-check-input" type="checkbox" id="wa" name="whatsapp_opt_in"
              checked={form.whatsapp_opt_in} onChange={set} />
            <label className="form-check-label" htmlFor="wa">
              <strong>{isZoom ? "Send my receipt and Zoom class details on WhatsApp" : "Send my donation receipt on WhatsApp"}</strong>{" "}
              to the mobile number above
            </label>
            <br />
            <small>
              {isZoom
                ? "Only your receipt and your Zoom class link and updates, from the Trust's official number."
                : "Only receipts and updates about your donation, from the Trust's official number."}{" "}
              Reply STOP any time to stop.
            </small>
          </div>
        </div>

        <div className="row align-items-center">
          <div className="col-sm-6 mb-2 mb-sm-0">
            <h5 className="mb-0">
              Total: <strong>{inr(total)}</strong>
            </h5>
          </div>
          <div className="col-sm-6 text-sm-end">
            <button type="submit" className="btn btn-primary btn-rounded" disabled={busy}>
              {busy ? "Please wait…" : "Proceed »"}
            </button>
          </div>
        </div>
      </form>
    </Layout>
  );
}
