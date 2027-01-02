"""Basic checks for normalization helpers (standard-library unittest)."""

from __future__ import annotations

import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.normalize import (
    normalize_identifier,
    normalize_name,
    normalize_phone,
    parse_date,
    parse_donation,
    stable_hash,
)


class TestNormalize(unittest.TestCase):
    def test_phone(self):
        self.assertEqual(normalize_phone("9876543219.0"), "9876543219")
        self.assertEqual(normalize_phone("+91 96297-74927"), "9629774927")
        self.assertEqual(normalize_phone("0 9442377440"), "9442377440")
        self.assertIsNone(normalize_phone("0944237744"))  # 0 + 9 digits, not a valid 10-digit mobile
        self.assertIsNone(normalize_phone("same"))
        self.assertIsNone(normalize_phone("-"))

    def test_name(self):
        self.assertEqual(normalize_name("  A. , Ramesh  "), "a ramesh")

    def test_identifier(self):
        self.assertEqual(normalize_identifier(" NP - 138 "), "NP-138")
        self.assertEqual(normalize_identifier("p1 028"), "P1-028")
        self.assertIsNone(normalize_identifier("0"))
        self.assertIsNone(normalize_identifier("same"))

    def test_date(self):
        self.assertEqual(parse_date(dt.datetime(2024, 11, 24, 0, 0)), "2024-11-24")
        self.assertEqual(parse_date(45600), (dt.date(1899, 12, 30) + dt.timedelta(days=45600)).isoformat())
        self.assertEqual(parse_date("13.12.2026"), "2026-12-13")
        self.assertEqual(parse_date("Donated/7.11.2024"), "2024-11-07")
        self.assertEqual(parse_date("2500/05.01.2026"), "2026-01-05")
        self.assertIsNone(parse_date("NOV (2,3)"))

    def test_donation(self):
        self.assertEqual(parse_donation("2500/05.01.2026"), (2500.0, "2026-01-05"))
        self.assertEqual(parse_donation("Donated/7.11.2024"), (None, "2024-11-07"))

    def test_hash(self):
        self.assertEqual(stable_hash({"a": 1, "b": 2}), stable_hash({"b": 2, "a": 1}))
        self.assertNotEqual(stable_hash({"a": 1}), stable_hash({"a": 2}))


if __name__ == "__main__":
    unittest.main()
