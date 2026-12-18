"""Validate GitHub-rendered PR descriptions without loading contributor code or URLs."""

import json
import os
import re
import subprocess
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit


DESCRIPTION = "修改说明"
DEVICE = "原机图片"
RESULT = "修改后效果图"
OLD_LABELS = (
    "涉及的应用、菜单或按键",
    "原有表现及本次修改",
    "复现步骤（含角度单位、显示格式、输入内容和按键顺序）",
)


def has_description(text):
    for line in text.splitlines():
        line = line.strip(" \t-*：:")
        for label in OLD_LABELS:
            if line.startswith(label):
                line = line[len(label):].lstrip(" ：:")
        if line.lower() in {"待填写", "待补充", "无", "todo", "tbd", "n/a"}:
            continue
        if any(char.isalnum() for char in line):
            return True
    return False


def is_image(src):
    try:
        url = urlsplit(src.strip())
    except ValueError:
        return False
    if url.scheme and (url.scheme not in {"http", "https"} or not url.hostname):
        return False
    if url.hostname == "github.com" and re.fullmatch(r"/user-attachments/assets/[^/]+", url.path):
        return True
    return bool(re.search(r"\.(png|jpe?g|webp|gif|avif|svg|bmp)$", url.path, re.I))


class Evidence(HTMLParser):
    def __init__(self):
        super().__init__()
        self.section = None
        self.heading = None
        self.ignored = 0
        self.description = []
        self.images = set()

    def handle_starttag(self, tag, attrs):
        if tag in {"pre", "blockquote", "del"}:
            self.ignored += 1
        if self.ignored:
            return
        if tag in {"h1", "h2"}:
            self.heading = []
            self.section = None
        elif tag == "img" and self.section in {DEVICE, RESULT}:
            attributes = dict(attrs)
            src = attributes.get("data-canonical-src") or attributes.get("src")
            if src and is_image(src):
                self.images.add(self.section)
        elif tag in {"p", "li", "br"} and self.section == DESCRIPTION:
            self.description.append("\n")

    def handle_data(self, data):
        if self.ignored:
            return
        if self.heading is not None:
            self.heading.append(data)
        elif self.section == DESCRIPTION:
            self.description.append(data)

    def handle_endtag(self, tag):
        if tag in {"pre", "blockquote", "del"}:
            self.ignored = max(0, self.ignored - 1)
        elif tag in {"h1", "h2"} and self.heading is not None and not self.ignored:
            title = "".join(self.heading).strip().rstrip("：:")
            self.section = DESCRIPTION if title == "修改部分" else title
            self.heading = None


def evaluate(html):
    evidence = Evidence()
    evidence.feed(html)
    evidence.close()
    missing = []
    if not has_description("".join(evidence.description)):
        missing.append("请在「修改说明」中写明改动的位置和内容。")
    if RESULT not in evidence.images:
        missing.append("请在「修改后效果图」下插入修改后的网页截图。")
    recommendations = []
    if DEVICE not in evidence.images:
        recommendations.append("「原机图片」为选填，推荐补充 fx-991CN CW 实机照片以便对照核实。")
    return missing, recommendations


def api(endpoint, method="GET", payload=None, accept="application/vnd.github+json"):
    args = ["gh", "api", endpoint, "--method", method, "-H", f"Accept: {accept}"]
    if payload is not None:
        args.extend(["--input", "-"])
    response = subprocess.run(
        args, input=json.dumps(payload) if payload is not None else None,
        stdout=subprocess.PIPE, encoding="utf-8", check=True,
    )
    return json.loads(response.stdout)


def main():
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8"))
    repo = os.environ["GITHUB_REPOSITORY"]
    run_url = f"{os.environ['GITHUB_SERVER_URL']}/{repo}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
    sha = event["pull_request"]["head"]["sha"]
    checks = f"repos/{repo}/check-runs"
    # The workflow itself runs on main. The required check belongs to the PR commit.
    check = api(checks, "POST", {
        "name": "PR evidence", "head_sha": sha, "status": "in_progress",
        "details_url": run_url,
    })
    pr = api(f"repos/{repo}/pulls/{event['number']}", accept="application/vnd.github.full+json")
    if pr["head"]["sha"] != sha:
        errors = ["PR 已更新，请查看最新提交的检查结果。"]
        recommendations = []
    else:
        errors, recommendations = evaluate(pr.get("body_html") or "")

    if errors:
        title = "请补全 PR 正文"
        summary = "\n".join(f"- {error}" for error in errors)
    else:
        title = "修改说明和修改后效果图已齐全"
        summary = "\n\n".join([title, *recommendations])
    api(f"{checks}/{check['id']}", "PATCH", {
        "status": "completed",
        "conclusion": "failure" if errors else "success",
        "output": {"title": title, "summary": summary},
    })
    print(summary)
    return int(bool(errors))


if __name__ == "__main__":
    raise SystemExit(main())
