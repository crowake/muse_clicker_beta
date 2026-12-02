#!/usr/bin/env python3
"""Export-only transforms: repo form -> distribution forms.

The repository itself is the runnable form (root index.html loads
src/css/*.css and src/js/*.js, images referenced as Resource/...).
This script only *exports*:

  python3 export.py            -> dist/index.html
      The artifact-side source form: CSS inlined into <style>, all JS
      inlined into a single <script> wrapped in the original IIFE, and
      Resource/ image paths rewritten to assets/. With unmodified
      sources this is byte-identical to the artifact source it mirrors.

  python3 export.py --prod     -> dist/index-prod.html
      The production single file: the source form with every assets/...
      reference replaced by a data: URI (images and debug.html alike;
      a "?v=N" cache-buster suffix on a reference is dropped). This
      reproduces the production build exactly — the transform was
      verified byte-identical against the shipped v3.10.0 index.html.

Repo-form conventions this relies on:
  * every src/js file starts with the line  "use strict";
  * the IIFE prologue/epilogue live only here (PROLOGUE / EPILOGUE);
  * CSS <link> tags and JS <script src> tags in index.html are each a
    single consecutive run, in manifest.json order.
"""
import base64
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROLOGUE = b'(function(){\n  "use strict";\n'
EPILOGUE = b"})();\n"
STRICT_LINE = b'"use strict";\n'
IMAGES = ["muse.webp", "alraune.webp", "spirit.gif", "bloom.gif",
          "vine-stamp.png", "leaf.png", "flower-bud.png", "flower-half.png",
          "flower-full.png", "fog-tile.png"]
MIME = {
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript",
}


def build_source_form() -> bytes:
    manifest = json.loads((HERE / "manifest.json").read_text(encoding="utf-8"))
    html = (HERE / "index.html").read_bytes()

    # CSS: the consecutive <link> run -> one <style> block.
    css_links = re.findall(rb'<link rel="stylesheet" href="(src/css/[^"]+)">\n', html)
    assert [p.decode() for p in css_links] == manifest["css"], "css link run != manifest"
    css = b"".join((HERE / p).read_bytes() for p in manifest["css"])
    html, n = re.subn(
        rb'(?:<link rel="stylesheet" href="src/css/[^"]+">\n)+',
        lambda m: b"<style>\n" + css + b"</style>\n",
        html,
    )
    assert n == 1, "css link run not found exactly once"

    # JS: the consecutive <script src> run -> one <script> with the IIFE.
    js_srcs = re.findall(rb'<script src="(src/js/[^"]+)"></script>\n', html)
    assert [p.decode() for p in js_srcs] == manifest["js"], "js script run != manifest"
    parts = []
    for p in manifest["js"]:
        content = (HERE / p).read_bytes()
        assert content.startswith(STRICT_LINE), f"{p} lacks the strict line"
        parts.append(content[len(STRICT_LINE):])
    script = b"<script>\n" + PROLOGUE + b"".join(parts) + EPILOGUE + b"</script>\n"
    html, n = re.subn(
        rb'(?:<script src="src/js/[^"]+"></script>\n)+',
        lambda m: script,
        html,
    )
    assert n == 1, "js script run not found exactly once"

    # Image paths: repo form Resource/ -> artifact form assets/.
    for name in IMAGES:
        html = html.replace(f"Resource/{name}".encode(), f"assets/{name}".encode())
    assert b"Resource/" not in html, "Resource/ reference left in source form"
    assert b"src/css/" not in html and b"src/js/" not in html
    return html


def inline_assets(html: bytes, asset_map: dict) -> bytes:
    """Replace every assets/<name> reference with its data: URI.

    A "?v=N" cache-buster suffix on the reference is dropped, matching
    the production build. asset_map maps 'assets/<name>' -> raw bytes.
    """
    for path, raw in asset_map.items():
        ext = "." + path.rsplit(".", 1)[1]
        uri = f"data:{MIME[ext]};base64,".encode() + base64.b64encode(raw)
        html = re.sub(
            re.escape(path.encode()) + rb"(\?v=\d+)?",
            lambda m: uri,
            html,
        )
    return html


def build_prod_form() -> bytes:
    html = build_source_form()
    asset_map = {f"assets/{name}": (HERE / "Resource" / name).read_bytes()
                 for name in IMAGES}
    asset_map["assets/debug.html"] = (HERE / "assets" / "debug.html").read_bytes()
    html = inline_assets(html, asset_map)
    assert b"assets/" not in html, "assets/ reference left in prod form"
    return html


def main():
    prod = "--prod" in sys.argv
    out = HERE / "dist" / ("index-prod.html" if prod else "index.html")
    data = build_prod_form() if prod else build_source_form()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    print(f"wrote {out} ({len(data)} bytes)")


if __name__ == "__main__":
    main()
