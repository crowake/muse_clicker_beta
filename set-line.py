#!/usr/bin/env python3
"""Swap the line header (branding) of this repository between lines.

Usage:
  python3 set-line.py alpha
  python3 set-line.py beta

The repository's runnable form is a single build whose *branding* —
title mark, warning band, notice banner, h1 mark, build-version
caption — belongs to one "line" (alpha / beta / ...). Those parts are
NOT shared code: they live as byte-exact part files under
headers/<line>/ and are materialized into index.html inside marker
zones:

  <!-- LINE-TITLE:BEGIN -->    ... <!-- LINE-TITLE:END -->
  <!-- PWA-TAGS:BEGIN -->      ... <!-- PWA-TAGS:END -->
  <!-- ALPHA-WARNING:BEGIN --> ... <!-- ALPHA-WARNING:END -->
  <!-- LINE-BANNER:BEGIN -->   ... <!-- LINE-BANNER:END -->
  <!-- LINE-H1:BEGIN -->       ... <!-- LINE-H1:END -->
  <!-- LINE-BUILDVER:BEGIN --> ... <!-- LINE-BUILDVER:END -->
  <!-- ALPHA-CHEAT:BEGIN -->   ... <!-- ALPHA-CHEAT:END -->

This script rewrites each zone from headers/<line>/, copies the
line's line.js over src/js/00-line-header.js (the LINE_MARK
definition), and syncs the line-specific extra files listed in
headers/<line>/files.json into manifest.json (extras are appended at
the end of the css/js lists) plus the <link>/<script> runs in
index.html, which it regenerates from manifest.json so the two can
never drift apart (export.py asserts they match).

It deliberately does NOT touch GAME_VERSION / manifest gameVersion:
version numbers belong to flights, not to lines. The buildver part
carries the line's current caption as a reference instance; after a
version bump, refresh the zone and its part file together (the usual
three-point version sync: manifest gameVersion, GAME_VERSION,
#buildVer — the last one lives inside the LINE-BUILDVER zone).
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ZONES = [
    ("LINE-TITLE", "title.txt"),
    ("PWA-TAGS", "pwa.html"),
    ("ALPHA-WARNING", "warning.html"),
    ("LINE-BANNER", "banner.html"),
    ("LINE-H1", "h1.txt"),
    ("LINE-BUILDVER", "buildver.txt"),
    ("ALPHA-CHEAT", "cheat-card.html"),
]


def splice_zone(html: bytes, name: str, content: bytes) -> bytes:
    pat = re.compile(
        rb"(<!-- " + name.encode() + rb":BEGIN -->\n).*?(<!-- " + name.encode() + rb":END -->)",
        re.S,
    )
    html, n = pat.subn(lambda m: m.group(1) + content + m.group(2), html)
    assert n == 1, f"zone {name} not found exactly once"
    return html


def regen_runs(html: bytes, manifest: dict) -> bytes:
    css_run = b"".join(
        f'<link rel="stylesheet" href="{p}">\n'.encode() for p in manifest["css"]
    )
    html, n = re.subn(
        rb'(?:<link rel="stylesheet" href="src/css/[^"]+">\n)+',
        lambda m: css_run,
        html,
    )
    assert n == 1, "css link run not found exactly once"
    js_run = b"".join(
        f'<script src="{p}"></script>\n'.encode() for p in manifest["js"]
    )
    html, n = re.subn(
        rb'(?:<script src="src/js/[^"]+"></script>\n)+',
        lambda m: js_run,
        html,
    )
    assert n == 1, "js script run not found exactly once"
    return html


def main() -> None:
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    line = sys.argv[1]
    parts_dir = HERE / "headers" / line
    if not parts_dir.is_dir():
        print(f"no such line: {line} (expected headers/{line}/)")
        sys.exit(2)
    cfg = json.loads((parts_dir / "files.json").read_text(encoding="utf-8"))
    assert cfg["line"] == line

    manifest_path = HERE / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    # Collect every line's extras so switching removes the old line's.
    all_extras_css, all_extras_js = set(), set()
    for d in (HERE / "headers").iterdir():
        fj = d / "files.json"
        if fj.is_file():
            c = json.loads(fj.read_text(encoding="utf-8"))
            all_extras_css.update(c.get("extraCss", []))
            all_extras_js.update(c.get("extraJs", []))
    manifest["css"] = [p for p in manifest["css"] if p not in all_extras_css] + cfg.get("extraCss", [])
    manifest["js"] = [p for p in manifest["js"] if p not in all_extras_js] + cfg.get("extraJs", [])
    manifest["line"] = line
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    # LINE_MARK definition file.
    (HERE / "src/js/00-line-header.js").write_bytes((parts_dir / "line.js").read_bytes())

    # Zones + runs in index.html.
    html = (HERE / "index.html").read_bytes()
    for zone_name, part_file in ZONES:
        html = splice_zone(html, zone_name, (parts_dir / part_file).read_bytes())
    html = regen_runs(html, manifest)
    (HERE / "index.html").write_bytes(html)

    print(f"line header set to '{line}': zones {[z for z, _ in ZONES]}, "
          f"extraCss={cfg.get('extraCss', [])}, extraJs={cfg.get('extraJs', [])}")


if __name__ == "__main__":
    main()
