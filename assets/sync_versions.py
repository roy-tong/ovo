#!/usr/bin/env python3
"""Synchronize marked install blocks, inline version markers, copy commands and the agent manifest."""
from __future__ import annotations

import argparse
import html as html_module
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO_NAMES = {
    "askovo": "Askovo",
    "growovo": "Growovo",
    "verovo": "Verovo",
    "folovo": "Folovo",
    "vidovo": "Vidovo",
    "resovo": "Resovo",
    "adovo": "Adovo",
    "ovo-lab": "ovo-lab",
}


def replace_block(text, tag, replacement):
    pattern = re.compile(
        r"(<!--(?:OVO|VERSION):" + re.escape(tag) + r"-->)(.*?)(<!--/(?:OVO|VERSION):" + re.escape(tag) + r"-->)",
        re.DOTALL,
    )

    def _sub(match):
        opening, inner, closing = match.group(1), match.group(2), match.group(3)
        if inner.lstrip().startswith("```bash\n") and inner.rstrip().endswith("```"):
            return opening + "\n```bash\n" + replacement + "\n```\n" + closing
        return opening + replacement + closing

    updated, count = pattern.subn(_sub, text)
    if count != 1:
        raise ValueError("expected one marked block for %s, found %d" % (tag, count))
    return updated


def replace_inline(text, tag, replacement):
    """Replace one or more inline markers (e.g. ``<!--OVO:folovo-ver-->``)."""
    pattern = re.compile(
        r"(<!--(?:OVO|VERSION):" + re.escape(tag) + r"-->)(.*?)(<!--/(?:OVO|VERSION):" + re.escape(tag) + r"-->)",
        re.DOTALL,
    )
    return pattern.sub(lambda match: match.group(1) + replacement + match.group(3), text)


def install_command(product, version, *, prefer_pipx=False):
    if product.get("distribution") == "github_release":
        repository = str(product.get("repository") or "").strip()
        if not repository:
            raise ValueError("github_release product requires repository")
        return "pip install git+%s@v%s" % (repository, version)
    if product.get("install"):
        return product["install"]
    return "%s install %s==%s" % ("pipx" if prefer_pipx else "pip", product["package"], version)


def install_block(product, channel, html=False):
    version = product[channel]
    if product.get("install") or product.get("distribution") == "github_release":
        command = install_command(product, version)
        if product.get("demo"):
            command += "\n" + product["demo"]
    elif product.get("demo"):
        command = "pipx install %s==%s\n%s" % (product["package"], version, product["demo"])
    else:
        command = install_command(product, version)
    return "<pre><code>%s</code></pre>" % command if html else command


def _active_version(row):
    return row.get("stable") or row.get("preview") or ""


def render(text, products, html=False, shared_runtime=None):
    """Return the text with every install block, inline version marker and copy command updated."""
    entries = dict(products)
    if isinstance(shared_runtime, dict) and shared_runtime.get("stable"):
        entries["ovo-lab"] = shared_runtime
    for name, product in entries.items():
        for channel in ("stable", "preview"):
            if channel not in product:
                continue
            tag = "%s-%s" % (name, channel)
            replacement = install_block(product, channel, html=html)
            if ("<!--OVO:%s-->" % tag) in text or ("<!--VERSION:%s-->" % tag) in text:
                text = replace_block(text, tag, replacement)
            elif (
                product.get("demo")
                and replacement in text
                and ("<!--OVO:%s-" % name) not in text
                and ("<!--VERSION:%s-" % name) not in text
            ):
                style = "VERSION" if html else "OVO"
                text = text.replace(
                    replacement,
                    "<!--%s:%s-->%s<!--/%s:%s-->" % (style, tag, replacement, style, tag),
                    1,
                )
            if html and product.get("demo"):
                command = "pipx install %s==%s\n%s" % (
                    product["package"], product[channel], product["demo"])
                escaped = html_module.escape(command, quote=True).replace("\n", "&#10;")
                pattern = re.compile(
                    r'(<!--/VERSION:' + re.escape(tag) +
                    r'-->\s*<button\b[^>]*\bdata-copy=")pipx install ' +
                    re.escape(product["package"]) + r'==[^"]*(")')
                text = pattern.sub(lambda match: match.group(1) + escaped + match.group(2), text)
        ver = _active_version(product)
        pkg = product.get("package") or name
        if ver:
            text = replace_inline(text, "%s-ver" % name, ver)
            text = replace_inline(text, "%s-pin" % name, "%s==%s" % (pkg, ver))
            repo = REPO_NAMES.get(name, name)
            text = replace_inline(
                text, "%s-git" % name,
                "git+https://github.com/roy-tong/%s.git@v%s" % (repo, ver),
            )
    return text


def sync_file(path, products, html=False, shared_runtime=None):
    """Rewrite one file in place. Returns True when it was out of date."""
    original = path.read_text(encoding="utf-8")
    updated = render(original, products, html=html, shared_runtime=shared_runtime)
    if updated == original:
        return False
    path.write_text(updated, encoding="utf-8")
    return True


def render_manifest(text, products, shared_runtime=None):
    """Update installation commands in the manifest without assuming compact JSON.

    The manifest is hand-edited and pretty-printed; matching its serialized
    form made this check fail whenever someone formatted the file.
    """
    document = json.loads(text)
    changed = False
    for name, product in products.items():
        record = document["products"][name]
        installation = {
            channel: install_command(product, product[channel], prefer_pipx=True)
            for channel in ("stable", "preview") if channel in product
        }
        if record.get("installation") != installation:
            record["installation"] = installation
            changed = True
    if isinstance(shared_runtime, dict) and shared_runtime.get("stable") and "ovo-lab" in document.get("products", {}):
        cmd = "pip install %s==%s" % (shared_runtime.get("package") or "ovo-lab", shared_runtime["stable"])
        installation = {"stable": cmd, "preview": cmd}
        if document["products"]["ovo-lab"].get("installation") != installation:
            document["products"]["ovo-lab"]["installation"] = installation
            changed = True
    if not changed:
        return text
    return json.dumps(document, ensure_ascii=False, indent=2) + "\n"


def sync_manifest(products, shared_runtime=None):
    path = ROOT / "agent-tools.json"
    original = path.read_text(encoding="utf-8")
    updated = render_manifest(original, products, shared_runtime=shared_runtime)
    if updated == original:
        return False
    path.write_text(updated, encoding="utf-8")
    return True


def targets(args):
    """Every file that carries an install block or version marker, as (path, product-or-None).

    Product subpages and ovo-lab pages are listed here on purpose: they carry
    managed version markers so no page drifts behind versions.json.
    """
    files = [(ROOT / name, None) for name in ("start.html", "en-start.html", "index.html", "en.html", "benchmark/index.html", "benchmark/en.html", "verovo/sample-review.html")]
    for name in ("askovo", "growovo", "verovo", "folovo", "vidovo", "adovo"):
        for page in ("index.html", "en.html"):
            files.append((ROOT / name / page, name))
    for page in ("index.html", "en.html"):
        files.append((ROOT / "ovo-lab" / page, None))
    for relative in ("llms.txt", "README.md"):
        files.append((ROOT / relative, None))
    for name, directory in (
        ("askovo", args.askovo), ("growovo", args.growovo), ("verovo", args.verovo),
        ("folovo", args.folovo), ("vidovo", args.vidovo),
    ):
        if directory is None:
            continue
        for filename in ("README.md", "README.zh-CN.md", "README.en.md", "llms.txt"):
            path = directory / filename
            if path.is_file():
                files.append((path, name))
    return files


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--askovo", type=Path)
    parser.add_argument("--growovo", type=Path)
    parser.add_argument("--verovo", type=Path)
    parser.add_argument("--folovo", type=Path)
    parser.add_argument("--vidovo", type=Path)
    parser.add_argument("--check", action="store_true",
                        help="只比对不写入；与 versions.json 不一致就退 1")
    args = parser.parse_args()
    document = json.loads((ROOT / "versions.json").read_text(encoding="utf-8"))
    if document.get("schema") != "ovo.release-channels/1":
        raise ValueError("unsupported release channel schema")
    products = document["products"]
    shared_runtime = document.get("shared_runtime")
    stale = []
    for path, product in targets(args):
        if not path.is_file():
            continue
        scoped = products if product is None else {product: products[product]}
        scoped_shared = shared_runtime if product is None else None
        original = path.read_text(encoding="utf-8")
        if render(original, scoped, html=path.suffix == ".html", shared_runtime=scoped_shared) != original:
            stale.append(path)
            if not args.check:
                sync_file(path, scoped, html=path.suffix == ".html", shared_runtime=scoped_shared)
    manifest = ROOT / "agent-tools.json"
    if render_manifest(manifest.read_text(encoding="utf-8"), products, shared_runtime=shared_runtime) != manifest.read_text(encoding="utf-8"):
        stale.append(manifest)
        if not args.check:
            sync_manifest(products, shared_runtime=shared_runtime)
    if args.check:
        if stale:
            for path in stale:
                print("out of sync with versions.json: %s" % path.relative_to(ROOT))
            print("运行 python3 assets/sync_versions.py 后重新提交")
            return 1
        print("所有安装块与 %s 一致（%d 个产品）" % (
            (ROOT / "versions.json").relative_to(ROOT), len(products)))
        return 0
    for path in stale:
        print("updated %s" % path)
    print("synchronized %d products from %s（改动 %d 个文件）" % (
        len(products), (ROOT / "versions.json").relative_to(ROOT), len(stale)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
