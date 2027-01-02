"""Immutable member ID generation: ULID + origin-prefixed member_code."""

from __future__ import annotations

import secrets
import time

ORIGIN_PRIORITY = [
    "THU", "GUR", "PAT", "MYG", "NPT", "DON", "VOL", "STF", "TRS", "GEN",
]
PRIORITY_INDEX = {code: idx for idx, code in enumerate(ORIGIN_PRIORITY)}

CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


def new_ulid() -> str:
    """Generate a 26-char monotonic-ish ULID without external dependencies."""
    timestamp = int(time.time() * 1000)
    time_part = ""
    for _ in range(10):
        time_part = CROCKFORD[timestamp % 32] + time_part
        timestamp //= 32
    rand_part = "".join(CROCKFORD[secrets.randbelow(32)] for _ in range(16))
    return time_part + rand_part


def earliest_origin(evidence: list[tuple[str, str | None]]) -> str:
    """Pick origin by earliest verified date, then by ORIGIN_PRIORITY.

    evidence: list of (origin_code, ISO date or None).
    """
    dated = [(code, date) for code, date in evidence if date]
    if dated:
        min_date = min(date for _code, date in dated)
        candidates = [code for code, date in dated if date == min_date]
        return min(candidates, key=lambda c: PRIORITY_INDEX.get(c, len(ORIGIN_PRIORITY)))
    undated = [code for code, _date in evidence if code != "GEN"]
    if undated:
        return min(undated, key=lambda c: PRIORITY_INDEX.get(c, len(ORIGIN_PRIORITY)))
    return "GEN"


def allocate_member_code(conn, origin_code: str) -> str:
    """Transaction-safely allocate the next SUCT-<ORIGIN>-NNNNN code."""
    if origin_code not in PRIORITY_INDEX:
        origin_code = "GEN"
    conn.execute(
        "INSERT OR IGNORE INTO code_sequences (origin_code, next_value) VALUES (?, 1)",
        (origin_code,),
    )
    next_value = conn.execute(
        "SELECT next_value FROM code_sequences WHERE origin_code = ?", (origin_code,)
    ).fetchone()[0]
    conn.execute(
        "UPDATE code_sequences SET next_value = next_value + 1 WHERE origin_code = ?",
        (origin_code,),
    )
    return f"SUCT-{origin_code}-{next_value:05d}"
