import unittest

from evernote_migrate import converter, progress
from evernote_migrate.vault import VaultWriter, sanitize_component


class CoreTests(unittest.TestCase):
    def test_sanitize_component(self):
        self.assertEqual(sanitize_component('A/B:C*D?'), 'A-B-C-D')
        self.assertEqual(sanitize_component('CON'), '_CON')
        self.assertEqual(sanitize_component('  name.  '), 'name')

    def test_nested_vault_path(self):
        class StubConfig:
            def path(self, key):
                return __import__("pathlib").Path(".")

            def get(self, key, default=None):
                return default

        path = VaultWriter(StubConfig()).note_path(
            "Speech\\04_Rishikesh", "04_Rishikesh\\Risikesh 20009", "A: note"
        )
        self.assertEqual(
            path.as_posix(),
            "Speech/04_Rishikesh/04_Rishikesh/Risikesh 20009/A- note.md",
        )

    def test_tag_paths(self):
        tags = [
            {"id": "1", "name": "Work Projects", "parentId": None},
            {"id": "2", "name": "Alpha", "parentId": "1"},
        ]
        paths = converter.build_tag_paths(tags)
        self.assertEqual(paths["2"], "Work-Projects/Alpha")

    def test_tag_unicode(self):
        self.assertEqual(
            converter.normalize_tag("நடு நிலை சாதகர்கள்"),
            "நடு-நிலை-சாதகர்கள்",
        )

    def test_markdown_conversion(self):
        html = (
            '<h1>Hello</h1><p>A <b>bold</b> note</p>'
            '<en-todo checked="true"/>Done item'
            '<en-media hash="abc" type="image/png"/>'
            '<a href="evernote:///view/1/s1/GUID1234567890abcdef/GUID1234567890abcdef/">link</a>'
        )
        markdown, warnings = converter.html_to_markdown(
            html,
            resource_map={"abc": "abc.png"},
            note_link_map={"GUID1234567890abcdef": "Stack/Notebook/Target"},
        )
        self.assertIn("# Hello", markdown)
        self.assertIn("**bold**", markdown)
        self.assertIn("- [x] Done item", markdown)
        self.assertIn("![[_resources/abc.png]]", markdown)
        self.assertIn("[[Stack/Notebook/Target|link]]", markdown)
        self.assertEqual(warnings, [])

    def test_frontmatter(self):
        text = converter.frontmatter(
            {"title": "A: note", "stack": "Work", "tags": ["ignored"]},
            ["Work/Alpha"],
        )
        self.assertIn('title: "A: note"', text)
        self.assertIn("tags:\n  - \"Work/Alpha\"", text)

    def test_progress(self):
        manifest = {
            "notes": {
                "a": {"stack": "Work", "notebook": "Projects"},
                "b": {"stack": "Work", "notebook": "Projects"},
            },
            "tags": [],
            "totals": {"tags": 0, "attachments": 0},
        }
        state = {
            "started_at": "2026-01-01T00:00:00+00:00",
            "run_id": "test",
            "source": "mcp",
            "notes": {
                "a": {"status": "done"},
                "b": {"status": "pending"},
            },
        }
        data = progress.derive(manifest, state)
        self.assertEqual(data["totals"]["done"], 1)
        self.assertEqual(data["totals"]["notes"], 2)
        self.assertEqual(data["stacks"][0]["pending"], 1)


if __name__ == "__main__":
    unittest.main()
