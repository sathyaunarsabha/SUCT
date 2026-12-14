"""ICICI Eazypay, ported from the Trust's PHP (SUS-current/paymentgateway).

How Eazypay works (there is no popup or server-to-server webhook):
1. We build a URL whose fields are AES-128-ECB encrypted with the merchant key (Eazypay.php),
   and send the donor's browser to it (same tab).
2. The donor pays on ICICI's page. ICICI's page then POSTs the result back to our return URL.
   We check its SHA-512 "RS" signature with the same key (txreponse.php).
3. For anything that isn't a clean success, or a donor who never came back, we ask ICICI's
   verify URL for the real status (EazyPGVerify.php).

The field layout below matches what ICICI enrolled for the Trust's merchant account, so it must
stay exactly as the PHP sends it.
"""

import base64
import hashlib
import hmac
from dataclasses import dataclass
from urllib.parse import parse_qsl, unquote

import httpx
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

PAY_MODES = {"NEFTorRTGS": 2, "Netbanking": 3, "Debitcard": 4, "Creditcard": 5, "UPI": 6}

# The PHP sends these placeholders instead of the donor's real Aadhaar and PAN (index.php:144).
DUMMY_AADHAAR = "111122223333"
DUMMY_PAN = "AAABB0000C"

# Fields ICICI posts back to the return URL, in the order used for the RS signature.
RESPONSE_FIELDS = [
    "ID", "Response_Code", "Unique_Ref_Number", "Service_Tax_Amount", "Processing_Fee_Amount",
    "Total_Amount", "Transaction_Amount", "Transaction_Date", "Interchange_Value", "TDR",
    "Payment_Mode", "SubMerchantId", "ReferenceNo", "TPS",
]

RESPONSE_CODES = {
    "E000": "Payment successful. Settlement process is initiated.",
    "E001": "Unauthorized Payment Mode", "E002": "Unauthorized Key", "E003": "Unauthorized Packet",
    "E004": "Unauthorized Merchant", "E005": "Unauthorized Return URL",
    "E006": "Transaction already paid, yet to settle", "E007": "Transaction Failed",
    "E008": "Failure from third party due to technical error", "E009": "Bill Already Expired",
    "E00321": "Mandatory/optional columns don't match the enrolment",
    "E00325": "Merchant Reference Number Duplicate",
    "E00330": "Transaction amount mismatch in request URL",
    "E00331": "UPI transaction initiated, please accept or reject it",
    "E00335": "Transaction Cancelled By User",
    "E0801": "FAIL", "E0802": "User Dropped", "E0803": "Canceled by user",
}

# Status words returned by the verify URL → our status (from decodepaymentStatus in EazyPGVerify.php).
VERIFY_STATUS = {
    "rip": "Success", "sip": "Success", "success": "Success",
    "notinitiated": "Failed", "failed": "Failed", "bill expired": "Failed", "timeout": "Failed",
    "challan generated": "Initiated", "transaction initiated": "Initiated",
}


def _key_bytes(key: str) -> bytes:
    # PHP's openssl_encrypt('aes-128-ecb') cuts the key to 16 bytes or pads it with NUL bytes.
    return key.encode()[:16].ljust(16, b"\0")


def encrypt(plain: str, key: str) -> str:
    """Same as Eazypay.php getEncryptValue(): AES-128-ECB, PKCS#7 padding, base64."""
    padder = padding.PKCS7(128).padder()
    data = padder.update(plain.encode()) + padder.finalize()
    enc = Cipher(algorithms.AES(_key_bytes(key)), modes.ECB()).encryptor()
    return base64.b64encode(enc.update(data) + enc.finalize()).decode()


def decrypt(token: str, key: str) -> str:
    dec = Cipher(algorithms.AES(_key_bytes(key)), modes.ECB()).decryptor()
    data = dec.update(base64.b64decode(token)) + dec.finalize()
    unpadder = padding.PKCS7(128).unpadder()
    return (unpadder.update(data) + unpadder.finalize()).decode()


def clean_field(text: str) -> str:
    """'|' separates Eazypay fields, so it must never appear inside one."""
    return " ".join(str(text).replace("|", " ").split())


def money(value: int | float) -> str:
    """PHP prints 1500.0 as '1500'. Amounts here are whole rupees."""
    return str(int(value)) if float(value).is_integer() else f"{float(value):.2f}"


@dataclass
class PaymentRequest:
    reference: str
    name: str
    mobile: str
    address: str
    description: str
    amt_education: int
    amt_amutha_bhojanam: int
    amt_disaster_relief: int
    amt_others: int
    pay_mode: str

    @property
    def total(self) -> int:
        return self.amt_education + self.amt_amutha_bhojanam + self.amt_disaster_relief + self.amt_others


def build_payment_url(req: PaymentRequest, *, base_url: str, merchant_id: str, key: str,
                      sub_merchant_id: str, return_url: str, trust_pan_80g: str,
                      trust_email: str) -> str:
    """Same string as Eazypay.php generatePaymentUrl(). Not URL-encoded, like the PHP."""
    pg_amount = 0
    mandatory = "|".join([
        req.reference, sub_merchant_id, str(pg_amount), clean_field(req.name), req.mobile,
        DUMMY_AADHAAR, DUMMY_PAN, clean_field(req.address), clean_field(req.description),
        "",  # UPI VPA (unused)
        money(req.amt_education), trust_pan_80g,
    ])
    optional = "|".join([trust_email, money(req.amt_amutha_bhojanam),
                         money(req.amt_disaster_relief), money(req.amt_others)])
    return (
        f"{base_url}merchantid={merchant_id}"
        f"&mandatory fields={encrypt(mandatory, key)}"
        f"&optional fields={encrypt(optional, key)}"
        f"&returnurl={encrypt(return_url, key)}"
        f"&Reference No={encrypt(req.reference, key)}"
        f"&submerchantid={encrypt(sub_merchant_id, key)}"
        f"&transaction amount={encrypt(money(req.total), key)}"
        f"&paymode={encrypt(str(PAY_MODES[req.pay_mode]), key)}"
    )


def parse_raw_query(query: str) -> dict[str, str]:
    """Parse a query string WITHOUT turning '+' into a space (base64 uses '+')."""
    out: dict[str, str] = {}
    for part in query.split("&"):
        if not part:
            continue
        k, _, v = part.partition("=")
        out[unquote(k)] = unquote(v)
    return out


def response_signature(fields: dict[str, str], key: str) -> str:
    """The RS value ICICI sends: sha512 of the response fields + key, '|' separated."""
    text = "|".join(str(fields.get(f, "")) for f in RESPONSE_FIELDS) + "|" + key
    return hashlib.sha512(text.encode()).hexdigest()


def signature_ok(fields: dict[str, str], key: str) -> bool:
    rs = str(fields.get("RS", "")).lower()
    return bool(rs) and hmac.compare_digest(response_signature(fields, key), rs)


@dataclass
class VerifyResult:
    status: str  # Success / Failed / Initiated / Unknown
    raw_status: str
    amount: str
    ezpay_tran_id: str
    payment_mode: str
    tran_date: str


def verify_payment(verify_url: str, merchant_id: str, reference: str,
                   client: httpx.Client | None = None) -> VerifyResult | None:
    """Ask ICICI for the real status of a reference (EazyPGVerify.php verifyPayment)."""
    url = (f"{verify_url}ezpaytranid=&amount=&paymentmode=&merchantid={merchant_id}"
           f"&trandate=&pgreferenceno={reference}")
    own = client is None
    client = client or httpx.Client(timeout=8)
    try:
        resp = client.get(url)
        resp.raise_for_status()
    except httpx.HTTPError:
        return None
    finally:
        if own:
            client.close()
    return parse_verify_response(resp.text)


def parse_verify_response(text: str) -> VerifyResult:
    """The verify URL answers with a query string: status=RIP&ezpaytranid=...&amount=..."""
    params = dict(parse_qsl(text.strip(), keep_blank_values=True))
    raw = params.get("status", "")
    return VerifyResult(
        status=VERIFY_STATUS.get(raw.lower(), "Unknown"), raw_status=raw,
        amount=params.get("amount", ""), ezpay_tran_id=params.get("ezpaytranid", ""),
        payment_mode=params.get("PaymentMode", ""), tran_date=params.get("trandate", ""),
    )
