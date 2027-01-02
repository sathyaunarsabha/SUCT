"""Explainable hybrid scoring and blocking for candidate duplicate detection."""

from __future__ import annotations

import difflib
import json
from typing import Any

from .parsing import ParsedRow


def name_similarity(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    seq = difflib.SequenceMatcher(None, a, b).ratio()
    ta, tb = set(a.split()), set(b.split())
    jaccard = len(ta & tb) / len(ta | tb) if (ta | tb) else 0.0
    return max(seq, 0.7 * seq + 0.3 * jaccard)


def blocking_keys(parsed: ParsedRow, include_zoom_id: bool = True) -> set[str]:
    keys: set[str] = set()
    if parsed.phone_normalized:
        keys.add(f"phone:{parsed.phone_normalized}")
    if parsed.email:
        keys.add(f"email:{parsed.email.casefold()}")
    if parsed.normalized_name:
        keys.add(f"name:{parsed.normalized_name}")
        if parsed.dob:
            keys.add(f"name_dob:{parsed.normalized_name}|{parsed.dob}")
        tokens = parsed.normalized_name.split()
        if len(tokens) >= 2 and parsed.phone_normalized:
            keys.add(f"surname_phone:{tokens[-1]}|{parsed.phone_normalized}")
    for id_type, value in parsed.identifiers:
        if id_type == "mobile_from_sheet":
            continue
        if id_type == "zoom_ss_id" and not include_zoom_id:
            continue
        keys.add(f"id:{id_type}:{value}")
    return keys


def score_pair(parsed: ParsedRow, candidate: dict[str, Any], id_match: tuple[str, str] | None = None) -> tuple[float, list[str]]:
    """Return (score, human-readable reasons) for a row vs a canonical person."""
    score = 0.0
    reasons: list[str] = []

    if id_match:
        score += 60
        reasons.append(f"same legacy ID ({id_match[0]}={id_match[1]})")

    p_phone, c_phone = parsed.phone_normalized, candidate.get("phone_normalized")
    if p_phone and c_phone:
        if p_phone == c_phone:
            score += 35
            reasons.append("same phone")
        else:
            score -= 10
            reasons.append("different phone")

    p_email = (parsed.email or "").casefold()
    c_email = (candidate.get("email") or "").casefold()
    if p_email and c_email:
        if p_email == c_email:
            score += 25
            reasons.append("same email")
        else:
            score -= 8
            reasons.append("different email")

    sim = name_similarity(parsed.normalized_name, (candidate.get("normalized_name") or ""))
    if sim >= 0.99:
        score += 20
        reasons.append("exact name")
    elif sim >= 0.85:
        score += 18
        reasons.append(f"name similarity {sim:.2f}")
    elif sim >= 0.70:
        score += 12
        reasons.append(f"name similarity {sim:.2f}")
    elif sim >= 0.55:
        score += 6
        reasons.append(f"weak name similarity {sim:.2f}")

    p_dob, c_dob = parsed.dob, candidate.get("date_of_birth")
    if p_dob and c_dob:
        if p_dob == c_dob:
            score += 15
            reasons.append("same DOB")
        else:
            score -= 20
            reasons.append("conflicting DOB")

    p_doc, c_doc = (parsed.document_ref or ""), (candidate.get("document_ref") or "")
    if p_doc and c_doc and p_doc.casefold() == c_doc.casefold():
        score += 25
        reasons.append("same document reference")

    p_addr = ((parsed.address or "") + " " + (parsed.city or "")).casefold()
    c_addr = ((candidate.get("address") or "") + " " + (candidate.get("city") or "")).casefold()
    if p_addr.strip() and c_addr.strip():
        if p_addr.strip() in c_addr or c_addr.strip() in p_addr:
            score += 6
            reasons.append("matching address/place")

    return round(score, 2), reasons


def reasons_to_json(reasons: list[str], key: str | None = None) -> str:
    payload: dict[str, Any] = {"reasons": reasons}
    if key:
        payload["blocking_key"] = key
    return json.dumps(payload, ensure_ascii=False)
