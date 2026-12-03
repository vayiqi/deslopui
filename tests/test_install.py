import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import install


class InstallerTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.out = io.StringIO()
        self.enter(contextlib.redirect_stdout(self.out))
        self.enter(contextlib.redirect_stderr(self.out))
        self.enter(patch.object(Path, "home", return_value=self.root))
        self.fetch = self.enter(patch.object(install, "checkout", side_effect=self.source))

    def enter(self, manager):
        result = manager.__enter__()
        self.addCleanup(manager.__exit__, None, None, None)
        return result

    @staticmethod
    def source(repo, rev, paths, root):
        for path in paths:
            doc = root / path
            doc.parent.mkdir(parents=True, exist_ok=True)
            doc.write_text("---\nname: original\ndescription: Test\n---\nBody")
            (doc.parent / "references").mkdir()
            (doc.parent / "references/example").write_text("example")

    def test_preview_and_catalog(self):
        self.assertEqual(install.main(["--all", "--project", str(self.root)]), 0)
        self.fetch.assert_not_called()
        self.assertFalse((self.root / ".agents").exists())
        lock = json.loads(install.LOCK.read_text())
        html = install.LOCK.with_name("skills.html").read_text()
        self.assertEqual(len(lock["skills"]), html.count('<a href="https://github.com/'))
        for name, (_, repo, path) in lock["skills"].items():
            self.assertRegex(name, r"^[a-z0-9-]{1,64}$")
            self.assertRegex(lock["revisions"][repo], r"^[0-9a-f]{40}$")
            self.assertIn("/" + path + '"', html)

    def test_project_and_repeat(self):
        args = ["--skill", "deslop-ui", "--project", str(self.root), "--install"]
        self.assertEqual(install.main(args), 0)
        folder = self.root / ".agents/skills/deslop-ui"
        self.assertTrue((folder / "references/example").exists())
        doc = folder / "SKILL.md"
        self.assertIn("name: deslop-ui\n", doc.read_text())
        doc.write_text("local edits")
        self.assertEqual(install.main(args), 0)
        self.assertEqual(doc.read_text(), "local edits")
        self.fetch.assert_called_once()

    def test_global_destinations(self):
        for app, path in [("codex", ".agents/skills"), ("antigravity", ".gemini/config/skills")]:
            self.assertEqual(install.main(["--global", app, "--skill", "impeccable", "--install"]), 0)
            self.assertTrue((self.root / path / "impeccable/SKILL.md").exists())

    def test_failure_continues(self):
        def partial(repo, *args):
            if repo == "vayiqi/deslopui":
                raise OSError("offline")
            self.source(repo, *args)
        self.fetch.side_effect = partial
        self.assertEqual(install.main(["--global", "codex", "--skill", "deslop-ui", "impeccable", "--install"]), 1)
        self.assertIn("1 installed, 0 existing, 1 failed", self.out.getvalue())

    def test_description_with_colon(self):
        path = self.root / "SKILL.md"
        path.write_text("---\nname: old\ndescription: Draw materials: wood and glass\n---\nBody")
        install.normalize(path, "materials")
        self.assertIn('description: "Draw materials: wood and glass"', path.read_text())

    def test_indented_and_long_description(self):
        path = self.root / "SKILL.md"
        text = "Design a layout. " * 100
        path.write_text("---\nname: old\n description: >-\n  " + text + "\n---\nBody")
        install.normalize(path, "layout")
        header, body = path.read_text().split("\n---\n")
        self.assertLess(len(json.loads(header.split("description: ")[1])), 1025)
        self.assertIn(text.strip(), body)

    def test_missing_header(self):
        path = self.root / "SKILL.md"
        path.write_text("# Example")
        install.normalize(path, "example")
        self.assertTrue(path.read_text().startswith("---\nname: example\ndescription:"))
        self.assertTrue(path.read_text().endswith("# Example"))


if __name__ == "__main__":
    unittest.main()
