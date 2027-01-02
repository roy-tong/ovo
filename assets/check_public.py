"""Check the Pages tree and Folovo declarations, including untracked assets.

正本。`python3 assets/check_public.py <站点目录> [Folovo目录]`，失败退 1。
默认 Folovo 目录是站点同级 `Folovo/`，引用检查不会在缺目录时跳过。
检查公开文件清单、站内链接与锚点、场景入口/输出/边界、测试与证据/状态引用，
并运行内置负样例自检。本地 `.superpowers/` 不属于公开文件。
"""
import ast
import copy
from html.parser import HTMLParser
import json
from pathlib import Path
import posixpath
import re
import sys
from urllib.parse import urlsplit

root = Path(sys.argv[1]).resolve()
folovo_root = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else root.parent / "Folovo"
products = ("askovo", "growovo", "verovo", "folovo", "vidovo", "adovo", "adovo-audit", "resovo", "resovo-check", "ovo-lab", "verify", "benchmark", "checkup", "vidovo-check", "verovo-check")
pages = (
    {"index.html", "en.html", "adovo/ads-mcp.html", "adovo/ads-mcp-zh.html", "adovo/calculators.html", "adovo/calculators-zh.html"}
    | {p + n + ".html" for p in ("", "en-") for n in ("cases", "journal", "start", "about", "ventures", "engineering")}
    | {product + "/" + page for product in products for page in ("index.html", "en.html")}
    | {"verovo/sample-review.html"}
)
allowed = pages | {
    ".nojekyll", "LICENSE", "README.md", "DESIGN.md", "llms.txt", "robots.txt", "sitemap.xml",
    "install.sh", "install.ps1",
    "versions.json", "agent-tools.json", "release-manifest.json", "assets/sync_versions.py", "assets/check_public.py",
    "assets/adovo-audit.css", "assets/adovo-audit.js", "assets/adovo-calculators.js",
    "assets/verovo-check-ui.js", "assets/verovo-check-redirect.js", "assets/vidovo-check-ui.js", "assets/resovo-checkup.js",
    "tests/test-bill-checkup.js", "tests/test-bill-pricing-regression.js", "tests/test-shared-token-vectors.js",
    "tests/vectors/token-accounting-vectors.json",
    "assets/app.js", "assets/brand-tokens.css", "assets/ovo.css", "assets/home.js",
    "assets/benchmark-data.js", "assets/bill-checkup.js", "assets/nle-checkup.js",
    "assets/orbital-favicon.svg", "assets/orbital-mark.svg", "assets/social-preview.png",
    "assets/x-banner-20261202-en.png",
    "assets/askovo.webp", "assets/growovo.webp", "assets/verovo.webp",
    "verovo/sample-review.html", "verovo/sample-review-raw.html", "verovo/sample-review.json",
    "assets/fonts/Geist-Variable.woff2", "assets/fonts/GeistMono-Variable.woff2",
    "assets/fonts/Archivo-Variable.woff2",
    "verify/pkg/ovo_verify_wasm.js", "verify/pkg/ovo_verify_wasm_bg.wasm",
    "verify/fixtures/otel-usage-reconciliation.json",
    "verify/fixtures/claude-cache-billing.jsonl",
    "verify/fixtures/agent-acceptance-boundary.jsonl",
    "verify/fixtures/agent-acceptance-verdicts.jsonl",
    "verify/fixtures/empty-200-billing-dispute.jsonl",
    "verify/fixtures/idempotent-readback.json",
}
scenario_ids = ("direct-polish", "open-host-collaboration", "creative-deck-delivery")
website_surfaces = ("folovo/index.html", "folovo/en.html", "llms.txt", "README.md")
folovo_surfaces = {
    "README.md": ("en", "|"),
    "README.zh-CN.md": ("zh", "|"),
    "skills/folovo/SKILL.md": ("zh", "|"),
    "llms.txt": ("en", "-"),
    "docs/quickstart.md": ("en", "-"),
    "docs/feature-status.md": ("en", "|"),
}


def resolved_file(base, relative, ref):
    path = (base / relative).resolve()
    try:
        path.relative_to(base.resolve())
    except ValueError:
        raise AssertionError("reference escapes Folovo root: %s" % ref)
    assert path.is_file(), "reference does not exist: %s" % ref
    return path


def validate_test_ref(ref):
    parts = ref.split("::")
    assert len(parts) == 3 and all(parts), "test ref must be path::class::method: %s" % ref
    path = resolved_file(folovo_root, parts[0], ref)
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    classes = {node.name: node for node in tree.body if isinstance(node, ast.ClassDef)}
    assert parts[1] in classes, "test class missing: %s" % ref
    methods = {node.name for node in classes[parts[1]].body
               if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))}
    assert parts[2] in methods, "test method missing: %s" % ref


def markdown_anchors(text):
    anchors = set()
    for line in text.splitlines():
        match = re.match(r"^#{1,6}\s+(.+?)\s*#*$", line)
        if not match:
            continue
        title = re.sub(r"[`*_]", "", match.group(1)).strip().lower()
        slug = re.sub(r"[^\w\- ]", "", title, flags=re.UNICODE)
        anchors.add(re.sub(r"\s", "-", slug))
    return anchors


def validate_status_ref(ref):
    relative, _, fragment = ref.partition("#")
    path = resolved_file(folovo_root, relative, ref)
    if fragment:
        assert fragment in markdown_anchors(path.read_text(encoding="utf-8")), "fragment missing: %s" % ref


def validate_declarations(manifest):
    folovo = manifest["products"]["folovo"]
    scenarios = folovo.get("scenarios", {})
    contracts = folovo.get("surface_contracts", {})
    assert set(contracts) == set(scenario_ids), "structured surface contracts are incomplete"
    assert set(scenarios) == set(scenario_ids), "Folovo scenario IDs are incomplete"
    for scenario_id in scenario_ids:
        scenario = scenarios[scenario_id]
        assert set(contracts[scenario_id]) == {"en", "zh"}, "surface contract languages: %s" % scenario_id
        rules = contracts[scenario_id]["en"]
        assert "case_refs" not in scenario, "use evidence_refs/status_refs, not case_refs: %s" % scenario_id
        for language in ("en", "zh"):
            for surface in ("cli", "mcp"):
                entries = scenario.get("entrypoints", {}).get(surface, [])
                assert entries, (scenario_id, surface)
                joined = "\n".join(entries)
                for marker in contracts[scenario_id][language][surface]:
                    assert marker in joined, "stale or missing %s entrypoint %s: %s" % (surface, marker, scenario_id)
        direct_flow = ("folovo_start", "folovo_draft", "folovo_apply", "folovo_next")
        if scenario_id == "direct-polish":
            positions = [scenario["entrypoints"]["mcp"].index(name) for name in direct_flow]
            assert positions == sorted(positions), "direct-polish MCP flow is out of order"
        if scenario_id == "open-host-collaboration":
            assert "folovo_prompt" not in scenario["entrypoints"]["mcp"], "MCP prompt tool does not exist"
        outputs = "\n".join(scenario.get("expected_outputs", [])).lower()
        for marker in rules["outputs"]:
            assert marker in outputs, "wrong or missing output %s: %s" % (marker, scenario_id)
        missing = "\n".join(scenario.get("missing_acceptance", [])).lower()
        assert missing, "missing_acceptance omitted: %s" % scenario_id
        for marker in rules["missing"]:
            assert marker in missing, "missing acceptance boundary %s: %s" % (marker, scenario_id)
        assert scenario.get("test_refs"), "test_refs omitted: %s" % scenario_id
        for ref in scenario["test_refs"]:
            validate_test_ref(ref)
        refs = scenario.get("evidence_refs", []) + scenario.get("status_refs", [])
        assert refs, "evidence_refs/status_refs omitted: %s" % scenario_id
        for ref in refs:
            validate_status_ref(ref)
    creative = scenarios["creative-deck-delivery"]
    assert "pptx" not in "\n".join(creative["missing_acceptance"]).lower(), "PPTX is a limitation, not acceptance"
    limitations = "\n".join(creative.get("limitations", [])).lower()
    assert "static html" in limitations and "no pptx" in limitations, "creative limitations must state static HTML/no PPTX"
    status = folovo.get("status", {})
    assert status.get("lifecycle") == "early_preview", "contradictory lifecycle"
    assert status.get("l2_l3_acceptance") == "not_passed", "contradictory L2/L3 status"
    assert status.get("delegated_service") is False, "contradictory delegated-service status"
    assert status.get("deck_format") == "static_html_only", "contradictory deck format"
    assert status.get("pptx") is False, "contradictory PPTX status"
    assert status.get("visual_qa") == "pending", "contradictory visual QA status"
    evaluation = folovo.get("evaluation", {})
    assert "ovo_eval blind prepare" in evaluation.get("entrypoints", {}).get("cli", "")
    assert evaluation.get("initial_result") == "not_run"
    assert evaluation.get("initial_review_status") == "pending_human_review"
    assert "independent human reviewer" in evaluation.get("missing_acceptance", "")


def surface_texts(overrides=None):
    texts = {name: (root / name).read_text(encoding="utf-8") for name in website_surfaces}
    texts.update(overrides or {})
    return texts


def validate_website_surfaces(manifest, overrides=None):
    texts = surface_texts(overrides)
    for name, text in texts.items():
        lowered = text.lower()
        for scenario_id in scenario_ids:
            assert scenario_id in text, (name, scenario_id)
        for marker in ("--intent polish", "folovo_draft", "--tier creative", "pending_visual_qa", "l2/l3", "early preview"):
            assert marker in lowered, "surface %s misses semantic/boundary marker %s" % (name, marker)
        assert "--intent stale" not in lowered and "--tier stale" not in lowered, "stale command in %s" % name
        assert any(marker in text for marker in ("not delegated", "not a delegated service", "不进入委托入口", "不宣称")), (
            "surface %s omits not-delegated boundary" % name)
    for name in ("folovo/index.html", "folovo/en.html"):
        assert 'folovo start "existing article"' in texts[name], "public polish card must include article input: %s" % name
    assert "Precondition: <project> has approved draft <draft-id>" in texts["llms.txt"], (
        "creative sequence must declare approved project/draft placeholders")


def folovo_surface_texts(overrides=None):
    texts = {name: (folovo_root / name).read_text(encoding="utf-8") for name in folovo_surfaces}
    texts.update(overrides or {})
    return texts


def scenario_surface_line(text, scenario_id, kind):
    prefix = "| `%s`" % scenario_id if kind == "|" else "- `%s`:" % scenario_id
    matches = [line for line in text.splitlines() if line.startswith(prefix)]
    assert len(matches) == 1, "expected one %s scenario row/section, found %d" % (scenario_id, len(matches))
    return matches[0]


def validate_folovo_surfaces(manifest, overrides=None):
    contracts = manifest["products"]["folovo"]["surface_contracts"]
    texts = folovo_surface_texts(overrides)
    for name, (language, kind) in folovo_surfaces.items():
        for scenario_id in scenario_ids:
            line = scenario_surface_line(texts[name], scenario_id, kind).lower()
            contract = contracts[scenario_id][language]
            for group in ("cli", "mcp", "outputs", "missing"):
                for marker in contract[group]:
                    assert marker in line, "%s %s misses %s marker %s" % (name, scenario_id, group, marker)
            if scenario_id == "open-host-collaboration":
                assert "folovo_prompt" not in line, "%s advertises nonexistent MCP prompt" % name


def validate_workflow():
    text = (root / ".github" / "workflows" / "gates.yml").read_text(encoding="utf-8")
    for marker in ("repository: roy-tong/Folovo", "ref: main", "path: website", "path: Folovo",
                   "python3 assets/check_public.py . ../Folovo"):
        assert marker in text, "CI workflow misses %s" % marker
    assert text.index("path: website") < text.index("repository: roy-tong/Folovo") < text.index(
        "python3 assets/check_public.py . ../Folovo"), "CI must checkout website, provision Folovo, then run the gate"


def expect_declaration_failure(name, manifest):
    try:
        validate_declarations(manifest)
    except AssertionError:
        return name
    raise AssertionError("negative self-check was accepted: %s" % name)


def expect_surface_failure(name, manifest, override_name, text):
    try:
        validate_website_surfaces(manifest, {override_name: text})
    except AssertionError:
        return name
    raise AssertionError("negative self-check was accepted: %s" % name)


def expect_folovo_failure(name, manifest, override_name, text):
    try:
        validate_folovo_surfaces(manifest, {override_name: text})
    except AssertionError:
        return name
    raise AssertionError("negative self-check was accepted: %s" % name)


def run_negative_self_checks(manifest):
    checks = []

    def mutated(scenario_id, field, value):
        document = copy.deepcopy(manifest)
        document["products"]["folovo"]["scenarios"][scenario_id][field] = value
        return document

    checks.append(expect_declaration_failure(
        "stale direct command", mutated("direct-polish", "entrypoints", {
            "cli": ["folovo start <article> --intent stale"], "mcp": ["folovo_start"]})))
    checks.append(expect_declaration_failure(
        "stale creative command", mutated("creative-deck-delivery", "entrypoints", {
            "cli": ["folovo deck <project> D1 --tier stale"], "mcp": ["folovo_export"]})))
    checks.append(expect_declaration_failure(
        "wrong outputs", mutated("direct-polish", "expected_outputs", ["PPTX"])))
    checks.append(expect_declaration_failure(
        "omitted boundaries", mutated("direct-polish", "missing_acceptance", [])))
    document = copy.deepcopy(manifest)
    document["products"]["folovo"]["scenarios"]["direct-polish"]["test_refs"][0] = (
        "tests/test_host_open_workflow.py::HostOpenWorkflowTest::test_not_present")
    checks.append(expect_declaration_failure("invalid structural test ref", document))
    document = copy.deepcopy(manifest)
    document["products"]["folovo"]["scenarios"]["direct-polish"]["status_refs"] = [
        "docs/feature-status.md#not-a-section"]
    checks.append(expect_declaration_failure("invalid status fragment", document))
    document = copy.deepcopy(manifest)
    document["products"]["folovo"]["status"]["delegated_service"] = True
    checks.append(expect_declaration_failure("contradictory delegated status", document))
    checks.append(expect_declaration_failure(
        "PPTX mislabeled as acceptance", mutated(
            "creative-deck-delivery", "missing_acceptance", ["PPTX output"])))
    texts = surface_texts()
    checks.append(expect_surface_failure(
        "stale public command", manifest, "folovo/en.html",
        texts["folovo/en.html"].replace("--intent polish", "--intent stale")))
    checks.append(expect_surface_failure(
        "omitted public L2/L3 boundary", manifest, "README.md",
        texts["README.md"].replace("L2/L3", "acceptance")))
    contracts = manifest["products"]["folovo"]["surface_contracts"]
    local_texts = folovo_surface_texts()
    for name, (language, kind) in folovo_surfaces.items():
        for scenario_id in scenario_ids:
            line = scenario_surface_line(local_texts[name], scenario_id, kind)
            if scenario_id == "direct-polish":
                marker = "--intent polish"
            elif scenario_id == "open-host-collaboration":
                marker = contracts[scenario_id][language]["outputs"][0]
            else:
                marker = contracts[scenario_id][language]["missing"][0]
            changed_line = re.sub(re.escape(marker), "stale-or-omitted", line, count=1, flags=re.IGNORECASE)
            assert changed_line != line, "negative fixture setup missing marker: %s %s" % (name, marker)
            changed_text = local_texts[name].replace(line, changed_line, 1)
            checks.append(expect_folovo_failure(
                "%s / %s scenario semantics" % (name, scenario_id), manifest, name, changed_text))
    return checks


present = {p.relative_to(root).as_posix() for p in root.rglob("*")
           if not {".git", ".github", ".superpowers"} & set(p.relative_to(root).parts)
           and (p.is_file() or p.is_symlink())}
if present != allowed:
    raise SystemExit("Unexpected: %s, missing: %s" % (sorted(present - allowed), sorted(allowed - present)))
assert folovo_root.is_dir(), "Folovo root is required for structural references: %s" % folovo_root
manifest = json.loads((root / "agent-tools.json").read_text(encoding="utf-8"))
validate_declarations(manifest)
validate_website_surfaces(manifest)
validate_folovo_surfaces(manifest)
validate_workflow()
releases = json.loads((root / "versions.json").read_text(encoding="utf-8"))
for preview_only in ("folovo", "vidovo", "adovo"):
    block = releases["products"].get(preview_only) or {}
    assert "stable" not in block, "%s must not claim a stable channel" % preview_only
    assert block.get("preview"), "%s must declare a preview channel" % preview_only
for adovo_page in ("adovo/index.html", "adovo/en.html"):
    text = (root / adovo_page).read_text(encoding="utf-8")
    lowered = text.lower()
    for marker in ("adovo pilot demo", "<!--VERSION:adovo-ver-->", "<!--VERSION:adovo-preview-->",
                   "github.com/roy-tong/adovo", "l3", "l2/l3" if "l2/l3" in lowered else "l3",
                   "https://x.com/elliwoodtong", "https://discord.gg/uqrm8mcxb"):
        assert marker.lower() in lowered, (adovo_page, marker)
    assert any(m in lowered for m in ("not a delegated service", "不宣称可委托")), adovo_page
negative_checks = run_negative_self_checks(manifest)


def local_target(page, raw):
    """Map an href/src onto a repo-relative file path, or None when it is external."""
    ref = urlsplit(raw)
    if ref.scheme or ref.netloc:
        return None, None
    path = ref.path
    if path.startswith("/"):
        rest = path[len("/ovo/"):] if path.startswith("/ovo/") else path[1:]
        base = ""
    else:
        rest = path
        base = posixpath.dirname(page)
    if rest in ("", "."):
        return page, ref.fragment
    if rest.endswith("/"):
        rest += "index.html"
    return posixpath.normpath(posixpath.join(base, rest) if base else rest), ref.fragment


class Page(HTMLParser):
    def __init__(self, name):
        super().__init__()
        self.ids = set()
        self.refs = []
        self.feed((root / name).read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if "id" in values:
            assert values["id"] not in self.ids, values["id"]
            self.ids.add(values["id"])
        for key in ("href", "src"):
            if key in values:
                self.refs.append(values[key])


docs = {p: Page(p) for p in pages}
for p, doc in docs.items():
    for raw in doc.refs:
        target, fragment = local_target(p, raw)
        if target is None:
            continue
        assert target in allowed, (p, raw, target)
        if fragment:
            assert target in docs, (p, raw, target)
            assert fragment in docs[target].ids, (p, raw, fragment)
for name in present:
    assert not (root / name).is_symlink(), name

strict_csp_pages = (
    "adovo-audit/index.html", "adovo-audit/en.html",
    "adovo/calculators.html", "adovo/calculators-zh.html",
    "adovo/ads-mcp.html", "adovo/ads-mcp-zh.html",
    "verovo-check/index.html", "verovo-check/en.html",
    "checkup/index.html", "checkup/en.html",
    "vidovo-check/index.html", "vidovo-check/en.html",
    "resovo-check/index.html", "resovo-check/en.html",
)
for csp_page in strict_csp_pages:
    raw_html = (root / csp_page).read_text(encoding="utf-8")
    assert "script-src 'self'" in raw_html and "style-src 'self'" in raw_html, ("missing strict CSP meta", csp_page)
    assert re.search(r"<script(?![^>]*\bsrc=)", raw_html, re.I) is None, ("inline script in strict CSP page", csp_page)
    assert re.search(r"<style\b", raw_html, re.I) is None, ("inline style tag in strict CSP page", csp_page)
    assert "onclick=" not in raw_html.lower(), ("inline onclick in strict CSP page", csp_page)
    assert re.search(r"\sstyle=", raw_html, re.I) is None, ("inline style attr in strict CSP page", csp_page)

print("Verified %d pages (%d strict-CSP tool pages), local links and fragments, %d public files; %d Folovo scenarios, semantic surfaces, structural refs and preview boundaries; %d negative self-checks." % (
    len(pages), len(strict_csp_pages), len(present), len(scenario_ids), len(negative_checks)))
