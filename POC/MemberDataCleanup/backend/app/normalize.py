"""Normalization helpers for names, phones, IDs, dates and raw-row hashing."""

from __future__ import annotations

import datetime as dt
import hashlib
import json
import re
from typing import Any

MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}
DATE_PREFIXES = re.compile(r"^\s*(?:donated|paid|amount|rs\.?|inr)?\s*[:=/]?\s*", re.I)


def clean_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return re.sub(r"\s+", " ", str(value)).strip()


def normalize_phone(value: Any) -> str | None:
    """Return a 10-digit Indian mobile number, or None when not parseable."""
    text = clean_text(value)
    if not text or text.lower() in {"same", "none", "n/a", "-"}:
        return None
    text = re.sub(r"^(\d{10})\.0+$", r"\1", text)  # stringified Excel float
    digits = re.sub(r"\D", "", text)
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    if digits.startswith("0"):
        return None  # 10-digit mobile numbers do not start with 0
    return digits if len(digits) == 10 else None


def normalize_name(value: Any) -> str:
    """Casefolded name with punctuation normalized; useful for blocking/scoring."""
    text = clean_text(value).casefold()
    text = re.sub(r"[.,]", " ", text)
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def name_tokens(value: Any) -> list[str]:
    return [t for t in normalize_name(value).split() if t]


def normalize_identifier(value: Any) -> str | None:
    """Normalize legacy IDs such as 'NP - 138' -> 'NP-138', 'p1 028' -> 'P1-028'."""
    text = clean_text(value).upper()
    if not text or text in {"0", "-", "--", "NONE", "N/A", "SAME", "NA", "TBD"}:
        return None
    text = re.sub(r"\s*[-_/]\s*", "-", text)
    text = re.sub(r"\s+", "-", text)
    return text.strip("-")


def parse_date(value: Any) -> str | None:
    """Parse common Excel/string date formats into ISO YYYY-MM-DD."""
    if value is None or value == "":
        return None
    if isinstance(value, dt.datetime):
        return value.date().isoformat()
    if isinstance(value, dt.date):
        return value.isoformat()
    if isinstance(value, (int, float)):
        # Excel serial date (1900 date system)
        if 30000 <= float(value) <= 80000:
            return (dt.date(1899, 12, 30) + dt.timedelta(days=int(value))).isoformat()
        return None

    text = clean_text(value)
    if not text or text.lower() in {"same", "-", "none", "n/a"}:
        return None
    text = DATE_PREFIXES.sub("", text)
    text = re.sub(r"^\d+(?:\.\d+)?\s*[/:]\s*", "", text)  # leading amount, e.g. "2500/05.01.2026"
    # Extract a date-like substring from strings such as "2500/05.01.2026" or "Donated/7.11.2024"
    for part in re.split(r"[\s,;]+", text):
        part = part.strip("/:")
        m = re.match(r"^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})$", part)
        if m:
            d, mo, y = map(int, m.groups())
            if y < 100:
                y += 2000 if y < 70 else 1900
            try:
                return dt.date(y, mo, d).isoformat()
            except ValueError:
                return None
        m = re.match(r"^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})$", part)
        if m:
            y, mo, d = map(int, m.groups())
            try:
                return dt.date(y, mo, d).isoformat()
            except ValueError:
                return None
        m = re.match(r"^(\d{1,2})-([A-Za-z]{3,9})-(\d{4})$", part)
        if m:
            d, mon, y = int(m.group(1)), m.group(2)[:3].lower(), int(m.group(3))
            if mon in MONTHS:
                try:
                    return dt.date(y, MONTHS[mon], d).isoformat()
                except ValueError:
                    return None
    return None


def parse_donation(value: Any) -> tuple[float | None, str | None]:
    """Extract (amount, ISO date) from cells like '2500/05.01.2026' or 'Donated/7.11.2024'."""
    text = clean_text(value)
    without_dates = re.sub(
        r"(?<![\d.])\d{1,2}[.\-/]\d{1,2}[.\-/]\d{2,4}(?![\d.])|(?<![\d.])\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2}(?![\d.])",
        " ",
        text,
    )
    amount_match = re.search(r"(?:rs\.?|inr)?\s*(\d{3,6})\b", without_dates, re.I)
    amount = float(amount_match.group(1)) if amount_match else None
    return amount, parse_date(text)


def stable_hash(record: dict[str, Any]) -> str:
    payload = json.dumps(record, sort_keys=True, default=str, ensure_ascii=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()
