#!/usr/bin/env python3
"""Check the static site before it goes live: entry files, internal links, sitemap.

Standard library only. Run from anywhere: python3 scripts/check_site.py
Reads href, src and poster in .html files, plus the site addresses in sitemap.xml, llms.txt
and robots.txt. It does not read JavaScript imports, CSS url(), srcset or #anchors.
Exit 0 when each of those addresses resolves to a file, 1 with one line per problem.
"""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://krosebrook.github.io"
ENTRY_FILES = ["index.html", "duet.html", "404.html", ".nojekyll", "llms.txt", "robots.txt", "sitemap.xml"]


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.found = []

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in ("href", "src", "poster") and value:
                self.found.append(value.strip())


def resolves(path):
    """Mirror how GitHub Pages serves a path: file, folder index, or extensionless .html."""
    target = (ROOT / unquote(path).lstrip("/")).resolve()
    if not target.is_relative_to(ROOT):
        return False
    return target.is_file() or (target / "index.html").is_file() or Path(f"{target}.html").is_file()


def main():
    problems = [f"missing entry file {name}" for name in ENTRY_FILES if not (ROOT / name).is_file()]
    checked = 0
    for page in sorted(ROOT.rglob("*.html")):
        where = page.relative_to(ROOT).as_posix()
        parser = Links()
        parser.feed(page.read_text(encoding="utf-8"))
        for link in parser.found:
            address = urlsplit(urljoin(f"{SITE}/{where}", link))
            if address.scheme not in ("http", "https") or address.netloc.lower() != urlsplit(SITE).netloc:
                continue
            checked += 1
            if not resolves(address.path):
                problems.append(f"{where}: {link} does not resolve to a file")

    sitemap = ROOT / "sitemap.xml"
    urls = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", sitemap.read_text(encoding="utf-8")) if sitemap.is_file() else []
    if not urls:
        problems.append("sitemap.xml: no <loc> addresses found")
    for url in urls:
        checked += 1
        if not url.startswith(f"{SITE}/") or not resolves(urlsplit(url).path):
            problems.append(f"sitemap.xml: {url} does not resolve to a file")
    for name in ("llms.txt", "robots.txt"):
        text = (ROOT / name).read_text(encoding="utf-8") if (ROOT / name).is_file() else ""
        for url in re.findall(re.escape(SITE) + r"/[^\s)>\"'`]*", text):
            checked += 1
            if not resolves(urlsplit(url).path):
                problems.append(f"{name}: {url} does not resolve to a file")

    for problem in problems:
        print(f"FAIL {problem}")
    if not problems:
        print(f"OK {checked} internal addresses resolve")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
