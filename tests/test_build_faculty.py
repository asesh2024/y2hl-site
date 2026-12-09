"""Build tests for the faculty kit pages. Run: python -m unittest discover -s tests -p "test_*.py" """
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import build  # noqa: E402

SITE = ROOT / "site"


class FacultyKitBuild(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        build.build()

    def read(self, rel):
        return (SITE / rel).read_text(encoding="utf-8")

    def test_toc_faculty_page_exists(self):
        self.assertTrue((SITE / "courses/toc/faculty.html").exists())

    def test_faculty_data_embedded(self):
        html = self.read("courses/toc/faculty.html")
        m = re.search(r'<script type="application/json" id="faculty-data">(.*?)</script>', html, re.S)
        self.assertIsNotNone(m, "faculty-data JSON block missing")
        data = json.loads(m.group(1).replace("<\\/", "</"))
        self.assertEqual(data["course"], "Theory of Computation")
        self.assertEqual(data["pass_percent"], 60)
        self.assertEqual(len(data["topics"]), 26)
        self.assertEqual(data["outcome_levels"]["CO1"], "Apply")
        self.assertTrue(all(t["total"] > 0 for t in data["topics"]))
        self.assertTrue(all("keywords" in t for t in data["topics"]))
        self.assertEqual(next(t for t in data["topics"] if t["num"] == 3)["keywords"], "regex")
        self.assertTrue(data["questions"])
        self.assertTrue(all(1 <= q["topic"] <= 26 for q in data["questions"]))
        self.assertTrue(all(q["kind"] in ("quiz", "gate") for q in data["questions"]))
        self.assertEqual(sum(t["total"] for t in data["topics"]),
                         sum(1 for q in data["questions"] if q["kind"] == "quiz"))

    def test_no_kit_for_other_courses(self):
        self.assertFalse((SITE / "courses/aads/faculty.html").exists())

    def test_index_lists_toc(self):
        self.assertIn("/courses/toc/faculty.html", self.read("faculty/index.html"))

    def test_course_nav_links_teachers(self):
        self.assertIn("/courses/toc/faculty.html", self.read("courses/toc/index.html"))
        self.assertIn("/courses/toc/faculty.html", self.read("courses/toc/topic-01.html"))
        self.assertNotIn("faculty.html", self.read("courses/aads/index.html"))

    def test_faculty_scripts_load_only_on_faculty_pages(self):
        page = self.read("courses/toc/faculty.html")
        for js in ("marks-check.js", "faculty-core.js", "vendor/xlsx.full.min.js", "faculty.js"):
            self.assertIn(js, page)
        self.assertNotIn("faculty-core.js", self.read("courses/toc/marks.html"))


if __name__ == "__main__":
    unittest.main()
