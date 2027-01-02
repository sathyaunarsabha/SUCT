"""Tests for member editing, roles, detach/attach, spiritual status, admin log and backups."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import backend.app.config as config
import backend.app.database as database
import backend.app.admin as admin
from backend.app.main import app
from backend.app.normalize import stable_hash


class TestAdminEdits(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.db_path = Path(self.tmp.name) / "admin.db"
        self.old_config = config.DB_PATH
        self.old_database = database.DB_PATH
        config.DB_PATH = self.db_path
        database.DB_PATH = self.db_path
        database.init_db()
        self.client = TestClient(app)
        conn = database.get_connection()
        try:
            with database.transaction(conn):
                conn.executemany(
                    """INSERT INTO person(person_id, member_code, origin_code, full_name, normalized_name, phone_normalized, spiritual_status)
                       VALUES (?,?,?,?,?,?,?)""",
                    [
                        ("P1", "SUCT-PAT-00056", "PAT", "Test Person One", "test person one", "9876543210", "none"),
                        ("P2", "SUCT-PAT-00106", "PAT", "Test Person Two", "test person two", "9876543211", "none"),
                        ("P3", "SUCT-NPT-00001", "NPT", "Test Person Three", "test person three", "9876543212", "pending"),
                    ],
                )
                conn.execute(
                    "INSERT INTO person_identifiers(person_id, source_code, identifier_type, identifier_value) "
                    "VALUES ('P1','MASTER','trust_pattarai_id','P1-056')"
                )
                conn.execute(
                    """INSERT INTO import_batches (source_code, file_name, row_count) VALUES ('ZOOM_SS','zoom.xlsx',1)"""
                )
                raw3200 = {"zoom_ss_id": "P1-005", "Name": "Pattarai-1234", "mbr_primobile": "9876543211"}
                conn.execute(
                    """INSERT INTO source_records(id, import_batch_id, source_code, sheet_name, row_number, raw_json, content_hash, person_id, link_status)
                       VALUES (3200, 1, 'ZOOM_SS', 'Pattarai', 5, ?, ?, 'P2', 'linked')""",
                    (json.dumps(raw3200), stable_hash(raw3200)),
                )
                conn.execute(
                    """INSERT INTO person_roles(person_id, role_type, batch, facility, status, source_record_id)
                       VALUES ('P2','pattarai','Pattarai1','Tirunelveli','active',3200)"""
                )
                conn.execute(
                    """INSERT INTO person_roles(person_id, role_type, batch, facility, status)
                       VALUES ('P1','pattarai','Pattarai1','Tirunelveli','active'),
                              ('P1','pattarai','Pattarai1','Tirunelveli','active'),
                              ('P1','pattarai','Pattarai2','Tirunelveli','active')"""
                )
        finally:
            conn.close()

    def tearDown(self):
        self.client.close()
        config.DB_PATH = self.old_config
        database.DB_PATH = self.old_database
        self.tmp.cleanup()

    def test_person_edit_and_revert_with_logging(self):
        r = self.client.post("/api/admin/settings", json={"audit_logging_enabled": True})
        self.assertEqual(r.status_code, 200)
        r = self.client.post("/api/persons/P1", json={
            "alt_phone": "9123456789", "blood_group": "O+", "education": "B.E.",
            "prior_meditation_experience": "2 sittings", "referred_by": "Rama",
            "referee_relation": "friend", "spiritual_status": "pending",
            "spiritual_batch": "Spiritual-2026",
        })
        self.assertEqual(r.status_code, 200, r.text)
        profile = self.client.get("/api/persons/P1/profile").json()
        self.assertEqual(profile["blood_group"], "O+")
        self.assertEqual(profile["alt_phone"], "9123456789")
        self.assertEqual(profile["spiritual_batch"], "Spiritual-2026")
        self.assertEqual(profile["referee_relation"], "friend")
        log = self.client.get("/api/admin/change-log?person_id=P1").json()
        self.assertEqual(len(log), 1)
        rev = self.client.post(f"/api/admin/change-log/{log[0]['id']}/revert")
        self.assertEqual(rev.status_code, 200, rev.text)
        profile2 = self.client.get("/api/persons/P1/profile").json()
        self.assertIsNone(profile2["blood_group"])
        self.assertEqual(profile2["spiritual_status"], "none")

    def test_role_dedupe_and_multi_batch(self):
        r = self.client.post("/api/persons/P1/roles/dedupe")
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["removed_count"], 1)
        profile = self.client.get("/api/persons/P1/profile").json()
        self.assertEqual(len(profile["roles"]), 2)
        self.assertIn("Pattarai1", profile["multi_batch_warning"])
        directory = self.client.get("/api/directory?has_multi_batch=true").json()
        self.assertEqual([i["person_id"] for i in directory["items"]], ["P1"])
        trust_sorted = self.client.get("/api/directory?sort=trust_id").json()
        self.assertEqual(trust_sorted["items"][0]["trust_id_primary"], "P1-056")

    def test_special_session_computed_and_spiritual_active(self):
        conn = database.get_connection()
        try:
            with database.transaction(conn):
                conn.execute(
                    """INSERT INTO subscription_eligibility(person_id, year, eligible_from, eligible_to)
                       VALUES ('P1', 2026, '2026-01-01', '2026-12-31')"""
                )
        finally:
            conn.close()
        profile = self.client.get("/api/persons/P1/profile").json()
        self.assertTrue(profile["special_session"]["enabled"])
        self.assertEqual(profile["special_session"]["source"], "eligibility")
        self.assertEqual(profile["effective_spiritual_status"], "active")
        zoom = self.client.get("/api/persons/P2/profile").json()
        self.assertTrue(zoom["special_session"]["enabled"])
        self.assertEqual(zoom["special_session"]["source"], "zoom_ss")

    def test_detach_ignore_reattach_and_auto_backup(self):
        self.client.post("/api/admin/settings", json={"audit_logging_enabled": True, "auto_backup_every_edits": 2})
        before = self.client.get("/api/persons/P2/profile").json()
        self.assertEqual(len(before["roles"]), 1)
        detach = self.client.post("/api/source-records/3200/detach", json={"reason": "wrong P1-005 row"})
        self.assertEqual(detach.status_code, 200, detach.text)
        self.assertTrue(detach.json()["suggestions"])
        after = self.client.get("/api/persons/P2/profile").json()
        self.assertEqual(len(after["roles"]), 0)
        self.assertFalse(after["special_session"]["enabled"])
        # attach manually to P1
        attach = self.client.post("/api/source-records/3200/attach", json={"person_id": "P1"})
        self.assertEqual(attach.status_code, 200, attach.text)
        src = self.client.get("/api/persons/P1/source-records").json()
        self.assertEqual([int(s["id"]) for s in src], [3200])
        p1 = self.client.get("/api/persons/P1/profile").json()
        self.assertTrue(p1["special_session"]["enabled"])
        backups = self.client.get("/api/admin/backups").json()
        self.assertTrue(any("auto-10-edits" in b["name"] for b in backups), backups)
        # verify ignored source row is skipped by re-import content-hash check
        from backend.app.importer import save_source_record
        conn = database.get_connection()
        try:
            sid = save_source_record(conn, 1, "ZOOM_SS", "Pattarai", {"zoom_ss_id": "P1-005", "Name": "Pattarai-1234", "mbr_primobile": "9876543211", "_row_number": 5})
            self.assertEqual(sid, 3200)
        finally:
            conn.close()

    def test_new_member_form_stubs_and_non_pattarai_check(self):
        import backend.app.config as config

        folder = Path(self.tmp.name) / "gdrive" / "Membership forms-20261229T123854Z-1-001" / "Membership forms" / "NewMemberRequestForms_WithoutID"
        folder.mkdir(parents=True)
        (folder / "Test Person Three_Membership Form.pdf").write_text("x", encoding="utf-8")
        (folder / "Fresh Applicant_Membership Form.pdf").write_text("x", encoding="utf-8")
        conn = database.get_connection()
        try:
            with database.transaction(conn):
                conn.execute(
                    "INSERT INTO person_roles(person_id, role_type, status) VALUES ('P3','non_pattarai','active')"
                )
        finally:
            conn.close()
        old_gdrive = config.GDRIVE_DIR
        config.GDRIVE_DIR = Path(self.tmp.name) / "gdrive"
        try:
            r = self.client.post("/api/admin/import-new-member-stubs")
            self.assertEqual(r.status_code, 200, r.text)
            body = r.json()
        finally:
            config.GDRIVE_DIR = old_gdrive
        self.assertEqual(len(body["created"]), 1)
        self.assertEqual(body["created"][0]["name"], "Fresh Applicant")
        stub = self.client.get(f"/api/persons/{body['created'][0]['person_id']}/profile").json()
        self.assertEqual(stub["spiritual_status"], "pending")
        self.assertEqual(body["skipped"][0]["reason"], "existing-person")
        self.assertEqual(body["skipped"][0]["non_pattarai_match"]["person_id"], "P3")
        conn = database.get_connection()
        try:
            n = conn.execute("SELECT count(*) FROM review_items WHERE item_type='new_member_form_stub'").fetchone()[0]
            self.assertEqual(n, 1)
        finally:
            conn.close()

    def test_restore_backup(self):
        self.client.post("/api/admin/settings", json={"audit_logging_enabled": True})
        self.client.post("/api/persons/P3", json={"spiritual_status": "active"})
        b = self.client.post("/api/admin/backup").json()["backup"]
        self.client.post("/api/persons/P3", json={"spiritual_status": "rejected"})
        r = self.client.post("/api/admin/restore", json={"name": b["name"], "confirm": b["name"]})
        self.assertEqual(r.status_code, 200, r.text)
        profile = self.client.get("/api/persons/P3/profile").json()
        self.assertEqual(profile["spiritual_status"], "active")


if __name__ == "__main__":
    unittest.main()
