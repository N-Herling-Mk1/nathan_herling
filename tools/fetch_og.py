#!/usr/bin/env python3
"""
fetch_og.py — pull each designed website's social card (og:image) into the repo.

The Websites deck face (js/apps/websites.js) leads every site card with that site's
social-media tile. A browser can only read og:image off a live page when the site
sends CORS headers (GitHub Pages does, a self-hosted Flask box may not), so this
script runs on your machine and stores a local copy the page can always show:

  1. read the `sites` list of the Websites entry in js/config.js (id + url),
  2. fetch each page, take <meta property="og:image"> (falling back to
     twitter:image), resolve it against the page URL,
  3. download it and save assets/sites/<id>.png (converted with Pillow, max 1200 px
     wide) — the path each site's `og:` field already points at.

Stdlib + Pillow. You review the diff and commit yourself — this never touches git.

Usage (from anywhere; paths resolve against the repo root):
    python tools/fetch_og.py              # skip sites that already have a card
    python tools/fetch_og.py --force      # re-fetch everything
    python tools/fetch_og.py --dry-run    # report what it would do, write nothing

After a run, bump the ?v= stamp in index.html only if you also changed css/ or js/.
"""
from __future__ import annotations

import argparse
import io
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/130.0 Safari/537.36")
TIMEOUT = 15
MAX_HTML = 3_000_000
MAX_IMG = 8_000_000
MAX_W = 1200
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "sites"


def bar(i: int, n: int, width: int = 24) -> str:
    filled = int(width * i / n) if n else width
    return "[" + "#" * filled + "-" * (width - filled) + f"] {i}/{n}"


def log(msg: str) -> None:
    print(msg, flush=True)


def get(url: str, limit: int) -> tuple[bytes, str, str]:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return r.read(limit), r.headers.get("Content-Type", ""), r.geturl()


class MetaGrab(HTMLParser):
    KEYS = ("og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src")

    def __init__(self) -> None:
        super().__init__()
        self.found: dict[str, str] = {}

    def handle_starttag(self, tag, attrs):
        if tag != "meta":
            return
        a = {k.lower(): (v or "") for k, v in attrs}
        key = (a.get("property") or a.get("name") or "").strip().lower()
        if key in self.KEYS and a.get("content") and key not in self.found:
            self.found[key] = a["content"].strip()

    def best(self) -> str | None:
        for k in self.KEYS:
            if k in self.found:
                return self.found[k]
        return None


def read_sites() -> list[tuple[str, str]]:
    """(id, url) for every site in the Websites panel's `sites:` list."""
    src = (ROOT / "js" / "config.js").read_text(encoding="utf-8")
    m = re.search(r"app:\s*'websites'[\s\S]*?sites:\s*\[([\s\S]*?)\n\s*\]\s*\}", src)
    if not m:
        sys.exit("could not find the Websites panel's sites: [...] list in js/config.js")
    out = []
    for obj in re.finditer(r"\{\s*id:\s*'([^']+)'[\s\S]*?url:\s*'([^']+)'", m.group(1)):
        out.append((obj.group(1), obj.group(2)))
    if not out:
        sys.exit("sites list found but no { id: ..., url: ... } entries in it")
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--force", action="store_true", help="re-fetch sites that already have a card")
    ap.add_argument("--dry-run", action="store_true", help="report only; write nothing")
    a = ap.parse_args()

    try:
        from PIL import Image
    except ImportError:
        sys.exit("Pillow is required:  python -m pip install --user pillow")

    sites = read_sites()
    log(f"fetch_og: {len(sites)} site(s) from js/config.js -> {OUT.relative_to(ROOT)}")
    if not a.dry_run:
        OUT.mkdir(parents=True, exist_ok=True)

    ok = skipped = failed = 0
    for i, (sid, url) in enumerate(sites, 1):
        dest = OUT / f"{sid}.png"
        tag = f"{bar(i, len(sites))}  {sid:<12}"
        if dest.exists() and not a.force:
            log(f"{tag} skip — {dest.name} exists (use --force)")
            skipped += 1
            continue
        try:
            log(f"{tag} page   {url}")
            html, _, final = get(url, MAX_HTML)
            g = MetaGrab()
            g.feed(html.decode("utf-8", "replace"))
            og = g.best()
            if not og:
                log(f"{' ' * len(tag)} !! no og:image / twitter:image meta tag on the page")
                failed += 1
                continue
            og = urllib.parse.urljoin(final, og)
            log(f"{' ' * len(tag)} card   {og}")
            if a.dry_run:
                ok += 1
                continue
            body, ctype, _ = get(og, MAX_IMG)
            im = Image.open(io.BytesIO(body))
            im.load()
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGBA")
            if im.width > MAX_W:
                im = im.resize((MAX_W, round(im.height * MAX_W / im.width)), Image.LANCZOS)
            im.save(dest, "PNG")
            log(f"{' ' * len(tag)} saved  {dest.relative_to(ROOT)}  {im.width}x{im.height}  "
                f"{dest.stat().st_size // 1024} KB")
            ok += 1
        except (urllib.error.URLError, OSError, ValueError) as e:
            log(f"{' ' * len(tag)} !! {type(e).__name__}: {e}")
            failed += 1

    log(f"done: {ok} fetched, {skipped} skipped, {failed} failed"
        + ("  (dry run — nothing written)" if a.dry_run else ""))
    if failed:
        log("A site with no card still works: its card falls back to the live og:image, then a monogram.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
