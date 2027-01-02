"""End-to-end API checks against an isolated temp SQLite DB."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import backend.app.config as config
import backend.app.database as database
from backend.app.main import app


class TestApi(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.db_path = Path(self.tmp.name) / "api.db"
        self.old_db_path = config.DB_PATH
        self.old_db_module_path = database.DB_PATH
        config.DB_PATH = self.db_path
        database.DB_PATH = self.db_path
        with TestClient(app) as client:
            self.client = client
            conn = database.get_connection()
            try:
                with database.transaction(conn):
                    conn.execute(
                        """INSERT INTO person (person_id, member_code, origin_code, full_name, normalized_name, phone_normalized)
                           VALUES ('P1','SUCT-PAT-00001','PAT','Rama Kumar','rama kumar','9876543210')"""
                    )
                    conn.execute(
                        """INSERT INTO person (person_id, member_code, origin_code, full_name, normalized_name)
                           VALUES ('P2','SUCT-DON-00001','DON','Rama Kumar','rama kumar')"""
                    )
                    conn.execute(
                        "INSERT INTO person_identifiers (person_id, source_code, identifier_type, identifier_value) VALUES ('P2','MASTER','trust_pattarai_id','P1-001')"
                    )
                    conn.execute("INSERT INTO code_sequences (origin_code, next_value) VALUES ('PAT', 2), ('DON', 2)")
                    conn.execute(
                        """INSERT INTO import_batches (source_code, file_name, row_count)
                           VALUES ('MASTER','master.xlsx',2)"""
                    )
                    conn.execute(
                        """INSERT INTO source_records (id, import_batch_id, source_code, sheet_name, row_number, raw_json, content_hash, link_status)
                           VALUES (10,1,'SBI_DONORS','DONOR NAME',4,'{"DONOR NAME":"Rama Kumar","_row_number":4}','h1','needs_review')"""
                    )
                    conn.execute(
                        """INSERT INTO match_candidates (source_record_id, candidate_person_id, score, reasons_json)
                           VALUES (10,'P1',75,'{"reasons":["same phone"]}')"""
                    )
                    conn.execute(
                        """INSERT INTO review_items (item_type, payload_json)
                           VALUES ('unmatched_id','{"identifier_value":"P1-999","source_record_id":10}')"""
                    )
            finally:
                conn.close()

    def tearDown(self):
        config.DB_PATH = self.old_db_path
        database.DB_PATH = self.old_db_module_path
        self.tmp.cleanup()

    def test_read_endpoints(self):
        self.assertEqual(self.client.get("/health").json()["status"], "ok")
        self.assertEqual(self.client.get("/stats").json()["person"], 2)
        self.assertEqual(len(self.client.get("/persons").json()), 2)
        self.assertEqual(len(self.client.get("/api/search-persons?q=P1-001").json()), 1)
        self.assertEqual(self.client.get("/api/persons/P1").json()["member_code"], "SUCT-PAT-00001")
        self.assertEqual(len(self.client.get("/match-candidates").json()), 1)
        self.assertEqual(len(self.client.get("/review-items").json()), 1)
        self.assertEqual(len(self.client.get("/api/import-batches").json()), 1)
        self.assertGreaterEqual(len(self.client.get("/api/relation-types").json()), 10)

    def test_browse_endpoints(self):
        meta = self.client.get("/api/browse-meta").json()
        self.assertIn("roles", meta)
        self.assertIn("labels", meta)
        overview = self.client.get("/api/overview").json()
        self.assertEqual(overview["counts"]["persons"], 2)
        self.assertEqual(overview["review_by_type"][0]["label"], "Legacy ID matches nothing")
        directory = self.client.get("/api/directory?origin=PAT&has_trust_id=true").json()
        self.assertEqual(directory["total"], 0)
        directory = self.client.get("/api/directory?q=P1-001").json()
        self.assertEqual(directory["total"], 1)
        self.assertEqual(directory["items"][0]["trust_ids"], ["P1-001"])
        self.assertEqual(directory["items"][0]["origin_label"], "Donor")
        profile = self.client.get("/api/persons/P2/profile").json()
        self.assertEqual(profile["legacy"]["trust_ids"][0]["identifier_value"], "P1-001")
        self.assertIn("timeline", profile)
        self.assertIn("conflicts", profile)
        self.assertIn("source_records", profile)

    def test_accept_merge_undo_and_audit(self):
        res = self.client.post("/api/match-candidates/1/accept")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.client.get("/stats").json()["person"], 2)
        merged = self.client.post("/api/merge", json={"survivor_person_id": "P1", "merged_person_id": "P2"})
        self.assertEqual(merged.status_code, 200)
        self.assertEqual(self.client.get("/stats").json()["person"], 1)
        audit = self.client.get("/api/merge-audit").json()
        self.assertEqual(len(audit), 1)
        self.assertEqual(audit[0]["merged_code"], "SUCT-DON-00001")
        undo = self.client.post(f"/api/merge/{audit[0]['id']}/undo")
        self.assertEqual(undo.status_code, 200)
        self.assertEqual(self.client.get("/stats").json()["person"], 2)

    def test_create_from_source_and_resolve(self):
        res = self.client.post("/api/persons/from-source/10")
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.json()["existing"])
        self.assertEqual(self.client.get("/stats").json()["person"], 3)
        resolve = self.client.post("/api/review-items/1/resolve", json={"person_id": res.json()["person_id"]})
        self.assertEqual(resolve.status_code, 200)
        self.assertEqual(len(self.client.get("/review-items").json()), 0)

    def test_relationships(self):
        res = self.client.post(
            "/api/relationships",
            json={"person_id": "P1", "related_person_id": "P2", "relation_type": "spouse_of", "valid_from": "2027-06-01"},
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.client.get("/stats").json()["person_relationships"], 1)


if __name__ == "__main__":
    unittest.main()
