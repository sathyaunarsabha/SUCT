"""Tests for M5 form-image reconciliation, policy rules and MySQL linking (isolated temp DB)."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import backend.app.config as config
import backend.app.database as database
from backend.app.enrichment import reconcile_form_images, seed_policy_rules
from backend.app.mysql_link import link_mysql_rows, normalize_mysql_row, stage_mysql_rows
from backend.app.parsing import extract_form_ids


class TestM5(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "test.db"
        self.old_db_path = config.DB_PATH
        self.old_db_module_path = database.DB_PATH
        config.DB_PATH = self.db_path
        database.DB_PATH = self.db_path
        database.init_db()
        self.conn = database.get_connection()
        with database.transaction(self.conn):
            database.seed_relation_types(self.conn)
            self.conn.execute(
                """INSERT INTO person (person_id, member_code, origin_code, full_name, normalized_name, phone_normalized)
                   VALUES ('P1', 'SUCT-PAT-00001', 'PAT', 'S Vijayalakshmi', 's vijayalakshmi', '9876543210')"""
            )
            self.conn.execute(
                "INSERT INTO person_identifiers (person_id, source_code, identifier_type, identifier_value) "
                "VALUES ('P1','MASTER','trust_pattarai_id','P4-056')"
            )
        seed_policy_rules(self.conn)

    def tearDown(self):
        self.conn.close()
        config.DB_PATH = self.old_db_path
        database.DB_PATH = self.old_db_module_path
        self.tmp.cleanup()

    def test_extract_form_ids_multiple(self):
        ids = extract_form_ids("SVijayalakshmi_P4_056_MAnandan_New.jpeg")
        self.assertEqual(ids[0]["identifier_value"], "P4-056")
        self.assertEqual(ids[0]["role"], "applicant")
        pair = extract_form_ids("RPalavesam_P5_118_SMeena_NP_184.jpeg")
        self.assertEqual([x["identifier_value"] for x in pair], ["P5-118", "NP-184"])
        self.assertEqual(pair[1]["role"], "spouse")
        np_ids = extract_form_ids("NP 489 Jothi S.jpg")
        self.assertEqual(np_ids[0]["identifier_value"], "NP-489")

    def test_form_image_reconciliation(self):
        raw = {
            "FILE_NAME": "SVijayalakshmi_P4_056_MAnandan_New.jpeg",
            "FOLDER": "MembersForms-tomerge/New", "ARCHIVE": "a.zip",
            "FILE_SIZE": 1234, "CRC": "abcdef01",
        }
        raw2 = {**raw, "FILE_NAME": "Unknown_P4_999_NA.jpeg"}
        with database.transaction(self.conn):
            for item in (raw, raw2):
                self.conn.execute(
                    "INSERT INTO source_records (source_code, sheet_name, raw_json, content_hash) VALUES (?,?,?,?)",
                    ("FORM_IMAGES", item["FOLDER"], json.dumps(item), "hash" + item["FILE_NAME"]),
                )
        stats = reconcile_form_images(self.conn)
        self.assertEqual(stats["documents"], 2)
        self.assertEqual(stats["linked_documents"], 1)
        self.assertEqual(stats["missing_from_master"], 1)
        doc = self.conn.execute("SELECT * FROM person_documents ORDER BY id LIMIT 1").fetchone()
        self.assertEqual(doc["person_id"], "P1")
        items = self.conn.execute(
            "SELECT item_type FROM review_items WHERE item_type = 'missing_from_master'"
        ).fetchall()
        self.assertEqual(len(items), 1)
        rules = self.conn.execute("SELECT COUNT(*) FROM policy_rules").fetchone()[0]
        self.assertEqual(rules, 7)

    def test_mysql_link_by_id_and_review(self):
        row = {"id": "P4-056", "name": "S Vijayalakshmi", "mobile": "9876543210", "batch": "2024"}
        normalized = normalize_mysql_row(row, "MYSQL_THULIR")
        self.assertEqual(normalized["thulir_id"], "P4-056")
        self.assertEqual(normalized["mbr_primobile"], "9876543210")
        with database.transaction(self.conn):
            stage_mysql_rows(self.conn, "MYSQL_THULIR", [row], label="export.json")
            stage_mysql_rows(self.conn, "MYSQL_GURUKULAM", [
                {"gklm_id": "G-999", "name": "Completely Different", "mobile": "9123456789"}
            ], label="export.json")
        stats = link_mysql_rows(self.conn)
        self.assertEqual(stats["linked_by_id"], 1)
        self.assertEqual(stats["review_needed"], 1)
        role = self.conn.execute(
            "SELECT * FROM person_roles WHERE person_id = 'P1' AND role_type = 'thulir'"
        ).fetchone()
        self.assertIsNotNone(role)
        ident = self.conn.execute(
            "SELECT * FROM person_identifiers WHERE person_id = 'P1' AND identifier_type = 'thulir_id'"
        ).fetchone()
        self.assertEqual(ident["identifier_value"], "P4-056")
        review = self.conn.execute(
            "SELECT * FROM review_items WHERE item_type = 'mysql_match_candidate'"
        ).fetchone()
        self.assertIsNotNone(review)


if __name__ == "__main__":
    unittest.main()
