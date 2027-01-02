"""Tests for compatibility with the shared PHP `sus_test` MySQL schema (isolated temp DB)."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import backend.app.config as config
import backend.app.database as database
from backend.app.mysql_link import (
    PHP_EXPECTED_COLUMNS,
    PHP_SOURCE_CODES,
    PHP_TABLES,
    link_mysql_rows,
    normalize_php_row,
    parse_mysql_record,
    stage_mysql_rows,
)


class TestPhpCompatibility(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "test.db"
        config.DB_PATH = self.db_path
        database.DB_PATH = self.db_path
        database.init_db()
        self.conn = database.get_connection()
        with database.transaction(self.conn):
            database.seed_relation_types(self.conn)
            self.conn.execute(
                """INSERT INTO person
                   (person_id, member_code, origin_code, full_name, normalized_name, phone_normalized)
                   VALUES ('P1', 'SUCT-PAT-00001', 'PAT', 'S Vijayalakshmi', 's vijayalakshmi', '9876543210')"""
            )
            self.conn.execute(
                "INSERT INTO person_identifiers (person_id, source_code, identifier_type, identifier_value) "
                "VALUES ('P1','MASTER','master_application_id','123')"
            )
            self.conn.execute(
                "INSERT INTO person_identifiers (person_id, source_code, identifier_type, identifier_value) "
                "VALUES ('P1','MASTER','trust_pattarai_id','P4-056')"
            )
            self.conn.execute(
                """INSERT INTO person
                   (person_id, member_code, origin_code, full_name, normalized_name, phone_normalized)
                   VALUES ('P2', 'SUCT-THU-00001', 'THU', 'Karthik Raja', 'karthik raja', '9123456789')"""
            )

    def tearDown(self):
        self.conn.close()
        config.DB_PATH = self.db_path.parent / "closed.db"  # avoid temp cleanup lock on Windows
        database.DB_PATH = config.DB_PATH
        self.tmp.cleanup()

    def test_normalize_member_details_and_pii_hash(self):
        row = {
            "mbr_appln_id": 123, "mbr_id": "P4-056", "mbr_fname": "S", "mbr_lname": "Vijayalakshmi",
            "mbr_primobile": 9876543210, "mbr_email": "vijay@example.com", "mbr_dob": "1985-04-12",
            "mbr_gender": "Female", "mbr_comm_address": "Tirunelveli", "mbr_children1_name": "Anandan",
            "mbr_refered_by": "S Meena", "mbr_idproof_opt": "AADHAAR-1234-5678",
            "mbr_status": "Active", "mbr_date_received": "2020-06-01",
            "unique_id": "11111111-2222-3333-4444-555555555555",
        }
        raw = normalize_php_row(row, "PHP_MEMBER_DETAILS")
        self.assertEqual(raw["full_name"], "S Vijayalakshmi")
        self.assertEqual(raw["phone"], "9876543210")
        self.assertIn(["master_application_id", "123"], raw["identifiers"])
        self.assertIn(["trust_pattarai_id", "P4-056"], raw["identifiers"])
        self.assertIn(["php_member_unique_id", "11111111-2222-3333-4444-555555555555"], raw["identifiers"])
        self.assertIn(["parent_of", "Anandan"], raw["relationships"])
        self.assertIn(["referred_by", "S Meena"], raw["relationships"])
        self.assertEqual(len(raw["document_ref"]), 32)
        self.assertNotIn("AADHAAR-1234-5678", json.dumps(raw))

        gklm = normalize_php_row({
            "gklm_appln_id": 7, "gklm_fname": "Ravi", "gklm_lname": "Kumar",
            "gklm_primobile": "9123456789", "gklm_aadhaar_number": "1234 5678 9012",
        }, "PHP_GURUKULAM")
        self.assertEqual(len(gklm["document_ref"]), 32)
        self.assertNotIn("1234 5678 9012", json.dumps(gklm))

    def test_exact_master_link_and_strict_namespace_collision_guard(self):
        with database.transaction(self.conn):
            stage_mysql_rows(self.conn, "PHP_MEMBER_DETAILS", [{
                "mbr_appln_id": 123, "mbr_id": "P4-056", "mbr_fname": "S",
                "mbr_lname": "Vijayalakshmi", "mbr_primobile": "9876543210",
                "mbr_children1_name": "Anandan", "mbr_wedddate": "2010-05-05",
            }], label="export.json")
            # Same integer 123 as mbr_appln_id, different table namespace -> must NOT hit P1 by bare value
            stage_mysql_rows(self.conn, "PHP_THULIR_APPLICATION", [{
                "tlr_sch_appln_id": 123, "tlr_sch_fname": "Karthik", "tlr_sch_lname": "Raja",
                "tlr_sch_primobile": "9123456789", "tlr_sch_date_received": "2022-07-01",
                "tlr_sch_father_fname": "Rajan", "tlr_sch_gardfname": "S Vijayalakshmi",
                "tlr_sch_appln_status": "Accepted",
            }], label="export.json")
        stats = link_mysql_rows(self.conn)
        self.assertEqual(stats["linked_by_id"], 1)
        self.assertEqual(stats["linked_by_contact"], 1)
        member = self.conn.execute(
            "SELECT person_id FROM source_records WHERE source_code='PHP_MEMBER_DETAILS'"
        ).fetchone()
        self.assertEqual(member["person_id"], "P1")
        thulir = self.conn.execute(
            "SELECT person_id FROM source_records WHERE source_code='PHP_THULIR_APPLICATION'"
        ).fetchone()
        self.assertEqual(thulir["person_id"], "P2")
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM person").fetchone()[0], 2)
        self.assertIsNotNone(self.conn.execute(
            "SELECT 1 FROM person_identifiers WHERE person_id='P2' AND identifier_type='thulir_application_id' AND identifier_value='123'"
        ).fetchone())
        roles = [r[0] for r in self.conn.execute("SELECT role_type FROM person_roles")]
        self.assertIn("thulir", roles)
        self.assertIn("pattarai", roles)
        self.assertEqual(self.conn.execute(
            "SELECT COUNT(*) FROM person_relationships WHERE person_id='P2' AND related_person_id='P1' AND relation_type='ward_of'"
        ).fetchone()[0], 1)

    def test_thulir_details_donations_visitors_and_review(self):
        with database.transaction(self.conn):
            stage_mysql_rows(self.conn, "PHP_THULIR_APPLICATION", [{
                "tlr_sch_appln_id": 55, "tlr_sch_fname": "Karthik", "tlr_sch_lname": "Raja",
                "tlr_sch_primobile": "9123456789", "tlr_sch_date_received": "2022-07-01",
            }], label="export.json")
        with database.transaction(self.conn):
            stage_mysql_rows(self.conn, "PHP_THULIR_DETAILS", [{
                "tlr_id": 99, "tlr_sch_appln_id": 55, "tlr_status": "Studying",
                "tlr_created_date": "2022-08-01", "tlr_mentor": "Sundari",
            }], label="export.json")
            stage_mysql_rows(self.conn, "PHP_TRANSACTIONS", [{
                "sus_transaction_no": 1001, "sus_payee_name": "S Vijayalakshmi",
                "sus_payee_mobile": "9876543210", "sus_pg_receipt_number": "PG2026DEC00000001",
                "sus_payment_reference": "PAYREF123", "sus_transaction_amt": 2500,
                "sus_transaction_date": "2026-01-10", "sus_payment_mode": "directaccounttransfer",
                "sus_payment_status": "Success",
            }], label="export.json")
            stage_mysql_rows(self.conn, "PHP_VISITORS", [{
                "vstr_id": 42, "vstr_full_name": "Karthik Raja", "vstr_mobile_number": "9123456789",
                "vstr_check_in_time": "2026-02-01 10:00:00", "vstr_status": "Checked-In",
                "vstr_accom_id": 1, "vstr_purpose": "Meditation",
                "unique_id": "UUID()",  # literal default in PHP schema; must not be treated as UUID
            }], label="export.json")
            # Unmatchable Gurukulam row -> review item, no fabricated person
            stage_mysql_rows(self.conn, "PHP_GURUKULAM", [{
                "gklm_appln_id": 777, "gklm_fname": "Unknown Person", "gklm_lname": "XYZ",
                "gklm_primobile": "9000000000", "gklm_aadhaar_number": "9999 8888 7777",
            }], label="export.json")
        stats = link_mysql_rows(self.conn)
        self.assertEqual(stats["linked_by_id"], 1)
        self.assertEqual(stats["linked_by_contact"], 3)
        self.assertEqual(stats["donations"], 1)
        self.assertEqual(stats["review_needed"], 1)
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM person").fetchone()[0], 2)
        self.assertIsNotNone(self.conn.execute(
            "SELECT 1 FROM person_identifiers WHERE person_id='P2' AND identifier_type='thulir_id' AND identifier_value='99'"
        ).fetchone())
        donation = self.conn.execute("SELECT * FROM donations").fetchone()
        self.assertEqual(donation["person_id"], "P1")
        self.assertEqual(donation["receipt_no"], "PG2026DEC00000001")
        self.assertEqual(donation["mode"], "bank_transfer")
        roles = {r[0] for r in self.conn.execute("SELECT role_type FROM person_roles")}
        self.assertTrue({"thulir", "donor", "visitor"}.issubset(roles))
        rec = self.conn.execute(
            "SELECT * FROM source_records WHERE source_code='PHP_VISITORS'"
        ).fetchone()
        parsed = parse_mysql_record(rec)
        self.assertEqual(parsed.raw["identifiers"], [["php_visitor_id", "42"]])
        self.assertEqual(self.conn.execute(
            "SELECT COUNT(*) FROM review_items WHERE item_type='mysql_match_candidate'"
        ).fetchone()[0], 1)

    def test_adapter_matches_php_ddl(self):
        ddl = Path(__file__).resolve().parent.parent / "php_app_sqlschema" / "02-sus_test.sql"
        if not ddl.exists():
            self.skipTest("Shared PHP DDL not present locally")
        text = ddl.read_text(encoding="utf-8", errors="replace")
        for table in set(PHP_TABLES.values()) | set(PHP_EXPECTED_COLUMNS):
            self.assertIn(f"CREATE TABLE `{table}`", text)
        for table, cols in PHP_EXPECTED_COLUMNS.items():
            block = text.split(f"CREATE TABLE `{table}` (", 1)[1].split("ENGINE=", 1)[0]
            for col in cols:
                self.assertIn(f"`{col}`", block)
        self.assertEqual(len(PHP_SOURCE_CODES), 6)


if __name__ == "__main__":
    unittest.main()
