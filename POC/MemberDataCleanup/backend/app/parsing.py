"""Turn staged raw Excel rows into structured candidate person fields and legacy identifiers."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .normalize import (
    clean_text,
    name_tokens,
    normalize_identifier,
    normalize_name,
    normalize_phone,
    parse_date,
    parse_donation,
)

NAME_PLACE_SPLIT = re.compile(r"\s*(?:,|\s-\s)\s*")
APP_YEAR = re.compile(r"^(\d{4})(?:MEM|NP|GKLM|P)")


@dataclass
class ParsedRow:
    source_record_id: int
    source_code: str
    sheet_name: str
    row_number: int
    full_name: str = ""
    normalized_name: str = ""
    name_tokens: list[str] = field(default_factory=list)
    phone_normalized: str | None = None
    phone_raw: str | None = None
    email: str | None = None
    dob: str | None = None
    gender: str | None = None
    address: str | None = None
    city: str | None = None
    document_ref: str | None = None
    identifiers: list[tuple[str, str]] = field(default_factory=list)  # (identifier_type, normalized_value)
    origin_hint: str = "GEN"
    origin_date: str | None = None
    role_hint: str | None = None
    batch: str | None = None
    facility: str | None = None
    donation_amount: float | None = None
    donation_date: str | None = None
    highlight_reason: str | None = None
    is_sbi_name: bool = False
    skip: bool = False
    rank: int = 9
    raw: dict[str, Any] = field(default_factory=dict)


def get(raw: dict[str, Any], *keys: str) -> Any:
    for key in keys:
        if key in raw and raw[key] not in (None, ""):
            return raw[key]
    lower = {str(k).casefold(): v for k, v in raw.items()}
    for key in keys:
        val = lower.get(key.casefold())
        if val not in (None, ""):
            return val
    return None


def split_name_place(value: Any) -> tuple[str, str | None]:
    text = clean_text(value)
    parts = NAME_PLACE_SPLIT.split(text, maxsplit=1)
    return (parts[0].strip(), parts[1].strip() if len(parts) > 1 else None)


def split_full_name(first: Any, last: Any) -> str:
    return " ".join(p for p in (clean_text(first), clean_text(last)) if p)


def app_year(value: Any) -> str | None:
    m = APP_YEAR.match(normalize_identifier(value) or "")
    return f"{m.group(1)}-01-01" if m else None


FORM_P_ID = re.compile(r"(?<![A-Z0-9])P([1-7])[-_ ]?(\d{1,3})(?![A-Z0-9])")
FORM_NP_ID = re.compile(r"(?<![A-Z0-9])NP[-_ ]?(\d{1,4})(?![A-Z0-9])")
FORM_MY_ID = re.compile(r"(?<![A-Z0-9])MY[-_ ]?(\d{1,3})(?![A-Z0-9])")
FORM_NAME_SEGMENT = re.compile(r"^[A-Z]{2,20}$")
FORM_RESERVED = {"NEW", "NA", "NONAME", "IMG", "MEMBERSHIP", "FORM", "FORMS", "MEMBERS", "NP", "MY", "PATTARAI"}


def extract_form_ids(file_name: str) -> list[dict[str, str]]:
    """Extract every legacy ID + approximate name hint from a form image filename.

    Filenames often encode both applicant and spouse, e.g.
    ``SVijayalakshmi_P4_056_MAnandan_New.jpeg`` -> P4-056 (SVijayalakshmi)
    plus a name hint MAnandan for the spouse.
    """
    text = Path(file_name).stem.upper().replace(" ", "_")
    matches: list[tuple[int, int, str]] = []
    for regex, fmt in (
        (FORM_P_ID, lambda m: f"P{m.group(1)}-{int(m.group(2)):03d}"),
        (FORM_NP_ID, lambda m: f"NP-{int(m.group(1)):03d}"),
        (FORM_MY_ID, lambda m: f"MY-{int(m.group(1)):02d}"),
    ):
        for m in regex.finditer(text):
            matches.append((m.start(), m.end(), fmt(m)))
    matches.sort()
    if not matches:
        return []

    def name_hint(segment: str) -> str | None:
        for token in re.split(r"[_\-]+", segment):
            if FORM_NAME_SEGMENT.match(token) and token not in FORM_RESERVED:
                return token.title()
        return None

    result: list[dict[str, str]] = []
    for i, (start, end, value) in enumerate(matches):
        before = text[:start]
        after = text[end:]
        # Hint preferred from the segment immediately before this ID (applicant name),
        # otherwise from the segment after it (e.g. "NP-503 Sridharan").
        hint = name_hint(before.split("_")[-1]) or name_hint(after)
        if hint is None and i > 0:
            hint = name_hint(text[matches[i - 1][1]:start])
        result.append({
            "identifier_value": value,
            "name_hint": hint or "",
            "role": "applicant" if i == 0 else "spouse",
        })
    return result


def extract_form_id(file_name: str) -> str | None:
    """Return the first legacy ID embedded in a form image filename, if any."""
    ids = extract_form_ids(file_name)
    return ids[0]["identifier_value"] if ids else None


def _add_id(parsed: ParsedRow, id_type: str, value: Any) -> None:
    norm = normalize_identifier(value)
    if norm:
        parsed.identifiers.append((id_type, norm))


def parse_source_record(record) -> ParsedRow:
    raw = json.loads(record["raw_json"])
    parsed = ParsedRow(
        source_record_id=record["id"],
        source_code=record["source_code"],
        sheet_name=record["sheet_name"] or "",
        row_number=record["row_number"] or 0,
        highlight_reason=record["highlight_reason"],
        rank={"MASTER": 0, "MEMBERS_LIST": 1, "ZOOM_SS": 2, "SBI_DONORS": 3}.get(record["source_code"], 9),
        raw=raw,
    )
    src, sheet = parsed.source_code, parsed.sheet_name

    # Sheets that are hints/summaries only, not standalone person rows
    if src == "MEMBERS_LIST" and sheet in {"Summary", "TirunelveliSheetReference"}:
        parsed.skip = True
        return parsed
    if src == "ZOOM_SS" and not any(
        tag in sheet for tag in ("Pattarai", "Mouna Yogigal", "Non Pattarai")
    ):
        parsed.skip = True
        return parsed

    # Skip summary/total/blank rows that carry no person identity at all
    if src == "MASTER" and not any(get(raw, k) for k in ("mbr_fname", "mbr_id", "mbr_primobile", "mbr_email")):
        parsed.skip = True
        return parsed
    if src == "SBI_DONORS" and not clean_text(get(raw, "DONOR NAME")):
        parsed.skip = True
        return parsed
    if src == "ZOOM_SS" and not get(raw, "ID") and not clean_text(get(raw, "NAME", "Name", "Memeber name")):
        parsed.skip = True
        return parsed

    # --- Name, phone, contact fields -----------------------------------------
    if src == "FORM_IMAGES":
        # Form images are reconciled separately against canonical identifiers;
        # they must never create unnamed "Unknown" canonical persons.
        parsed.skip = True
        return parsed

    if src == "VOLUNTEERS":
        parsed.full_name = clean_text(get(raw, "Name", "IT Wing"))
        name_lower = parsed.full_name.casefold()
        if (
            not parsed.full_name
            or name_lower in {"it wing", "contributors", "contacts", "speech to subtopics:", "full text:"}
            or clean_text(get(raw, "Domain")) == "Domain"
            or name_lower.startswith(("people contributing", "future volunteers", "data tagging active"))
        ):
            parsed.skip = True
            return parsed
        parsed.phone_raw = clean_text(get(raw, "Contact number"))
        parsed.phone_normalized = normalize_phone(get(raw, "Contact number"))
        parsed.email = clean_text(get(raw, "gmail", "Mail ID", "Email ID")) or None
        parsed.origin_hint = "VOL"
        parsed.role_hint = "volunteer"
        parsed.normalized_name = normalize_name(parsed.full_name)
        parsed.name_tokens = name_tokens(parsed.full_name)
        return parsed

    if src == "MASTER":
        parsed.full_name = split_full_name(get(raw, "mbr_fname"), get(raw, "mbr_lname"))
        parsed.phone_raw = clean_text(get(raw, "mbr_primobile")) or clean_text(get(raw, "mbr_altmobile"))
        parsed.phone_normalized = normalize_phone(get(raw, "mbr_primobile")) or normalize_phone(get(raw, "mbr_altmobile"))
        parsed.email = clean_text(get(raw, "mbr_email")) or None
        parsed.dob = parse_date(get(raw, "mbr_dob"))
        parsed.gender = clean_text(get(raw, "mbr_gender")) or None
        parsed.address = clean_text(get(raw, "mbr_comm_address")) or None
        parsed.document_ref = clean_text(get(raw, "mbr_idproof_opt")) or None
        parsed.origin_date = parse_date(get(raw, "mbr_date_received")) or app_year(get(raw, "mbr_appln_id"))
    elif src == "SBI_DONORS":
        parsed.full_name = clean_text(get(raw, "DONOR NAME"))
        parsed.address = clean_text(get(raw, "DONOR ADDRESS")) or None
        parsed.document_ref = clean_text(get(raw, "DOCUMENT NO.")) or None
        parsed.is_sbi_name = True
        parsed.origin_hint = "DON"
    else:
        name_val = get(raw, "NAME", "Name", "Memeber name")
        parsed.full_name, parsed.city = split_name_place(name_val)
        parsed.phone_raw = clean_text(get(raw, "CONTACT_NO", "Phone Number", "PHONE NUMBER"))
        parsed.phone_normalized = normalize_phone(parsed.phone_raw)
        _add_id(parsed, "mobile_from_sheet", parsed.phone_normalized)

    parsed.normalized_name = normalize_name(parsed.full_name)
    parsed.name_tokens = name_tokens(parsed.full_name)

    # --- Legacy identifiers & origin hints -----------------------------------
    if src == "MASTER":
        if sheet == "Member":
            trust_id = normalize_identifier(get(raw, "mbr_id"))
            center_id = normalize_identifier(get(raw, "Tirunelveli ID or Kutralam ID"))
            if trust_id:
                id_type = "trust_pattarai_id" if re.match(r"^P\d", trust_id) else (
                    "non_pattarai_id" if trust_id.startswith("NP") else "trust_member_id"
                )
                _add_id(parsed, id_type, trust_id)
            if center_id:
                center_type = "kutralam_id" if (trust_id or "").startswith(("P6", "P7")) else "tirunelveli_id"
                _add_id(parsed, center_type, center_id)
            parsed.origin_hint = "PAT"
            batch_m = re.match(r"^P([1-7])", trust_id or "")
            if batch_m:
                parsed.batch = f"Pattarai{batch_m.group(1)}"
        elif sheet == "Non Pattarai":
            _add_id(parsed, "non_pattarai_id", get(raw, "mbr_id"))
            parsed.origin_hint = "NPT"
        elif sheet == "New Members wo ID":
            parsed.origin_hint = "GEN"
        _add_id(parsed, "master_application_id", get(raw, "mbr_appln_id"))

    elif src == "MEMBERS_LIST":
        if sheet.startswith("Pattarai"):
            num = sheet.replace("Pattarai", "")
            parsed.batch = f"Pattarai{num}"
            trust_col = next(
                (k for k in ("SUS ID No.", "ID.No", "ID.NO", "ID.No.", "ID.No (SUST)", "ID.No. (SUST)") if get(raw, k)),
                None,
            )
            _add_id(parsed, "trust_pattarai_id", get(raw, trust_col) if trust_col else None)
            center_col = next(
                (k for k in ("TIRUNELVELI ID", "Courtrallam ID") if get(raw, k)),
                None,
            )
            if center_col:
                center_type = "kutralam_id" if int(num) >= 6 else "tirunelveli_id"
                _add_id(parsed, center_type, get(raw, center_col))
            parsed.origin_hint = "PAT"
        elif sheet == "NonPattarai":
            _add_id(parsed, "non_pattarai_id", get(raw, "ID NO."))
            parsed.origin_hint = "NPT"
        elif sheet == "Mounigal":
            _add_id(parsed, "mouna_yogigal_id", get(raw, "ID"))
            _add_id(parsed, "np_running_no", get(raw, "NP_No."))
            parsed.origin_hint = "MYG"

    elif src == "SBI_DONORS":
        _add_id(parsed, "sbi_running_no", get(raw, "SL.NO"))

    elif src == "ZOOM_SS":
        if sheet.startswith("Pattarai"):
            # ID column may contain either trust or center ID; resolved against the global index
            _add_id(parsed, "zoom_ss_id", get(raw, "ID"))
            parsed.origin_hint = "PAT"
            m = re.search(r"Pattarai-?(\d)", sheet)
            if m:
                parsed.batch = f"Pattarai{m.group(1)}"
            donation = get(raw, "Amount Donated/Date (2025-2026)", "Amount Donated/Date\n(2025-2026)")
            parsed.donation_amount, parsed.donation_date = parse_donation(donation)
        elif sheet == "Mouna Yogigal":
            _add_id(parsed, "mouna_yogigal_id", get(raw, "ID"))
            _add_id(parsed, "np_running_no", get(raw, "NP_No."))
            parsed.origin_hint = "MYG"
            parsed.donation_amount, parsed.donation_date = parse_donation(get(raw, "Amount Donated/Date\n(2025-2026)"))
        elif sheet == "Non Pattarai":
            _add_id(parsed, "non_pattarai_id", get(raw, "ID"))
            parsed.origin_hint = "NPT"
            parsed.donation_amount, parsed.donation_date = parse_donation(get(raw, "Amount Donated/Date\n(2025-2026)"))

    return parsed
