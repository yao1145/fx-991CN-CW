"""Exercise the template using the same Markdown renderer as GitHub PRs."""

import json
import subprocess
import unittest
from pathlib import Path

from pr_evidence import missing_items


def render(markdown):
    result = subprocess.run(
        ["gh", "api", "markdown", "--input", "-"],
        input=json.dumps({"mode": "gfm", "text": markdown}),
        stdout=subprocess.PIPE, encoding="utf-8", check=True,
    )
    return result.stdout


class TemplateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        template = Path(__file__).parents[1] / "pull_request_template.md"
        cls.template = template.read_text(encoding="utf-8")
        cls.details = "修正分数线在根号旁的高度。"
        cls.photo = "![原机](https://github.com/user-attachments/assets/15fe2551-34c8-48db-94e5-9387c888f323)"
        cls.screenshot = '<img width="320" src="docs/calculator.png" />'
        cls.filled = cls.template.replace("## 修改说明", "## 修改说明\n\n" + cls.details)
        cls.filled = cls.filled.replace("## 原机图片", "## 原机图片\n\n" + cls.photo)
        cls.filled = cls.filled.replace("## 修改后效果图", "## 修改后效果图\n\n" + cls.screenshot)

    def test_complete(self):
        self.assertEqual(missing_items(render(self.filled)), [])

    def test_missing_one_item(self):
        for section, value in [("修改说明", self.details), ("原机图片", self.photo),
                               ("修改后效果图", self.screenshot)]:
            with self.subTest(section=section):
                errors = missing_items(render(self.filled.replace(value, "")))
                self.assertEqual(len(errors), 1)
                self.assertIn(section, errors[0])

    def test_empty_template(self):
        self.assertEqual(len(missing_items(render(self.template))), 3)

    def test_placeholders_and_examples(self):
        body = self.filled.replace("修改说明", "修改部分").replace(self.details, "- 原有表现及本次修改：")
        body = body.replace(self.photo, f"<!-- {self.photo} -->\n\n```\n{self.photo}\n```")
        body = body.replace(self.screenshot, "[截图](docs/calculator.png)")
        self.assertEqual(len(missing_items(render(body))), 3)

    def test_both_images_in_one_section(self):
        body = self.filled.replace(self.screenshot, "").replace(self.photo, self.photo + "\n" + self.screenshot)
        errors = missing_items(render(body))
        self.assertEqual(len(errors), 1)
        self.assertIn("修改后效果图", errors[0])


if __name__ == "__main__":
    unittest.main(verbosity=2)
