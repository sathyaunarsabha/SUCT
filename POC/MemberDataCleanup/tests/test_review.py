"""Smoke tests for merge, undo, candidate decisions, and relationships (isolated temp DB)."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import backend.app.config as config
import backend.app.database as database
from backend.app.review import (
    accept_candidate,
    add_relationship,
    get_person,
    merge_persons,
    reject_candidate,
    resolve_review_item,
    search_persons,
    undo_merge,
)


class TestReview(unittest.TestCase):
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
                   VALUES ('P1', 'SUCT-PAT-00001', 'PAT', 'Alpha One', 'alpha one', '9876543210')"""
            )
            self.conn.execute(
                """INSERT INTO person (person_id, member_code, origin_code, full_name, normalized_name, email)
                   VALUES ('P2', 'SUCT-DON-00001', 'DON', 'Alpha One', 'alpha one', 'a@example.com')"""
            )
            self.conn.execute(
                "INSERT INTO person_identifiers (person_id, source_code, identifier_type, identifier_value) VALUES ('P2','MASTER','trust_pattarai_id','P1-001')"
            )
            self.conn.execute(
                "INSERT INTO person_names (person_id, full_name, name_source) VALUES ('P2','Alpha One','sbi_statement')"
            )
            self.conn.execute(
                """INSERT INTO source_records (id, source_code, sheet_name, row_number, raw_json, content_hash, link_status, person_id)
                   VALUES (10,'SBI_DONORS','DONOR NAME',4,'{"DONOR NAME":"Alpha One"}','h1','linked','P2')"""
            )
            self.conn.execute(
                """INSERT INTO match_candidates (source_record_id, candidate_person_id, score, reasons_json)
                   VALUES (10,'P1',75,'{"reasons":["same phone"]}')"""
            )
            self.conn.execute(
                """INSERT INTO review_items (item_type, payload_json)
                   VALUES ('sbi_name_match','{"sbi_name":"Alpha One","source_record_id":10}')"""
            )

    def tearDown(self):
        self.conn.close()
        config.DB_PATH = self.old_db_path
        database.DB_PATH = self.old_db_module_path
        self.tmp.cleanup()

    def test_merge_and_undo(self):
        before_persons = self.conn.execute("SELECT COUNT(*) FROM person").fetchone()[0]
        audit_id = merge_persons(self.conn, "P1", "P2")
        self.assertEqual(get_person("P1")["email"], "a@example.com")
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM person").fetchone()[0], before_persons - 1)
        self.assertEqual(
            self.conn.execute("SELECT person_id FROM person_identifiers WHERE identifier_value='P1-001'").fetchone()[0],
            "P1",
        )
        undo_merge(audit_id)
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM person").fetchone()[0], before_persons)
        self.assertEqual(
            self.conn.execute("SELECT person_id FROM person_identifiers WHERE identifier_value='P1-001'").fetchone()[0],
            "P2",
        )
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM match_candidates").fetchone()[0], 1)

    def test_candidate_decisions(self):
        reject_candidate(1)
        self.assertEqual(self.conn.execute("SELECT status FROM match_candidates WHERE id=1").fetchone()[0], "rejected")
        accept_candidate(1)
        self.assertEqual(self.conn.execute("SELECT status FROM match_candidates WHERE id=1").fetchone()[0], "accepted")
        self.assertEqual(
            self.conn.execute("SELECT person_id FROM source_records WHERE id=10").fetchone()[0], "P1"
        )

    def test_resolve_and_search(self):
        resolve_review_item(
            1,
            type("Body", (), {"person_id": "P1", "notes": "confirmed"})(),
        )
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM person_names WHERE person_id='P1'").fetchone()[0], 1)
        self.assertEqual(len(search_persons("P1-001")), 1)
        self.assertEqual(len(search_persons("9876543210")), 1)

    def test_relationships(self):
        body = type(
            "Body",
            (),
            {
                "person_id": "P1",
                "related_person_id": "P2",
                "relation_type": "spouse_of",
                "valid_from": "2027-06-01",
                "referral_program": None,
                "notes": "future marriage",
            },
        )()
        add_relationship(body)
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM person_relationships").fetchone()[0], 1)


if __name__ == "__main__":
    unittest.main()
