#!/usr/bin/env node
"use strict";

// Self-contained regression suite for the 2027-01-02 incremental pricing review.
// Inputs are embedded verbatim; no external family paths and no network access.

var assert = require("assert");
var path = require("path");

var rootDir = path.resolve(__dirname, "..");
require(path.join(rootDir, "assets/bill-checkup.js"));
var engine = globalThis.VerovoBillCheckup;
assert(engine, "engine attached to globalThis.VerovoBillCheckup");

var INPUTS = {
  mixed: '{"type": "token_count", "model": "gpt-5", "info": {"last_token_usage": {"input_tokens": 100000, "output_tokens": 20000}, "total_token_usage": {"total_tokens": 120000, "input_tokens": 100000, "output_tokens": 20000}}}\n{"type": "token_count", "model": "gpt-5", "info": {"total_token_usage": {"input_tokens": 200000, "output_tokens": 40000, "total_tokens": 240000}}}',
  lastOnly: '{"type": "token_count", "model": "gpt-5", "info": {"last_token_usage": {"total_tokens": 120000}}}',
  cumOnly: '{"type": "token_count", "model": "gpt-5", "info": {"total_token_usage": {"total_tokens": 120000}}}',
  unknownSuffix: '{"type": "token_count", "model": "gpt-5-unknown-lab-demo", "info": {"last_token_usage": {"input_tokens": 100000, "output_tokens": 20000}}}',
  conflict: '{"type": "token_count", "model": "gpt-5", "info": {"last_token_usage": {"input_tokens": 100000, "output_tokens": 20000}, "total_token_usage": {"total_tokens": 120000}}}\n{"type": "token_count", "model": "gpt-5", "info": {"last_token_usage": {"input_tokens": 20000, "output_tokens": 20000}, "total_token_usage": {"total_tokens": 120000}}}',
  control: '{"type": "token_count", "model": "gpt-5", "info": {"last_token_usage": {"input_tokens": 100000, "output_tokens": 20000}}}\n{"type": "token_count", "model": "gpt-5", "info": {"last_token_usage": {"input_tokens": 100000, "output_tokens": 20000}}}'
};

var passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("ok - " + name);
  } catch (err) {
    console.error("FAIL - " + name);
    throw err;
  }
}

function run(key, opts) {
  return engine.analyzeLogs([INPUTS[key]], opts);
}

function wrapEnvelope(jsonl, outerModel) {
  return jsonl.split("\n").map(function (line) {
    var row = JSON.parse(line);
    var payload = { type: "token_count", info: row.info };
    if (row.model) payload.model = row.model;
    var rec = { type: "event_msg", payload: payload };
    if (outerModel && row.model) rec.model = row.model;
    return JSON.stringify(rec);
  }).join("\n");
}

var FORBIDDEN_PASS_PHRASES = [
  "Billing Hygiene Passed", "账单核验通过", "approval gate", "付款通过"
];
function assertNoPaymentPass(text) {
  FORBIDDEN_PASS_PHRASES.forEach(function (phrase) {
    assert(text.indexOf(phrase) === -1, "must not contain payment-pass phrase: " + phrase);
  });
}

test("control: two 100k/20k gpt-5 turns reconcile to 240k tokens and $0.65", function () {
  var a = run("control");
  assert.strictEqual(a.reconciledTokens, 240000);
  assert.strictEqual(a.pricedEvents, 2);
  assert(a.reconciledCostUsd > 0);
  assert(Math.abs(a.reconciledCostUsd - 0.65) < 1e-9);
  assert.strictEqual(a.unprovenEvents, 0);
  assert.strictEqual(a.verdict, "CLEAN");
});

test("mixed: turn row followed by cumulative-only row uses cumulative input/output baseline deltas", function () {
  var control = run("control");
  var a = run("mixed");
  assert.strictEqual(a.reconciledTokens, control.reconciledTokens);
  assert.strictEqual(a.reconciledTokens, 240000);
  assert(Math.abs(a.reconciledCostUsd - control.reconciledCostUsd) < 1e-9,
    "mixed cost " + a.reconciledCostUsd + " must equal control " + control.reconciledCostUsd);
  assert(Math.abs(a.reconciledCostUsd - 0.65) < 1e-9);
  assert.strictEqual(a.pricedEvents, 2);
  assert.strictEqual(a.unprovenEvents, 0);
  assert.strictEqual(a.missingTokenSplitRows, 0);
  assert.strictEqual(a.usageConflictRows, 0);
  assert.strictEqual(a.verdict, "CLEAN");
});

test("lastOnly: last_token_usage with total_tokens only keeps tokens but never prices all-input", function () {
  var a = run("lastOnly");
  assert.strictEqual(a.reconciledTokens, 120000);
  assert(a.unprovenEvents > 0);
  assert(a.missingTokenSplitRows > 0);
  assert.strictEqual(a.missingTokenSplitRows, 1);
  assert.strictEqual(a.pricedEvents, 0);
  assert.strictEqual(a.reconciledCostUsd, 0);
  assert(a.verdict !== "CLEAN");
  assert.strictEqual(a.verdict, "PARTIAL_UNPROVEN");
  assert(engine.computeHygieneScore(a) < 100);
});

test("cumOnly: total_token_usage with total_tokens only keeps tokens and stays UNPROVEN", function () {
  var a = run("cumOnly");
  assert.strictEqual(a.reconciledTokens, 120000);
  assert(a.unprovenEvents > 0);
  assert(a.missingTokenSplitRows > 0);
  assert.strictEqual(a.missingTokenSplitRows, 1);
  assert.strictEqual(a.pricedEvents, 0);
  assert.strictEqual(a.reconciledCostUsd, 0);
  assert(a.verdict !== "CLEAN");
  assert.strictEqual(a.verdict, "PARTIAL_UNPROVEN");
  assert(engine.computeHygieneScore(a) < 100);
});

test("unknownSuffix: gpt-5-unknown-lab-demo is not priced as gpt-5 or overridden by assumedModel", function () {
  var a = run("unknownSuffix");
  assert(a.unprovenEvents > 0);
  assert.strictEqual(a.pricedEvents, 0);
  assert.strictEqual(a.reconciledCostUsd, 0);
  assert.strictEqual(a.unknownModelRows, 1);
  assert(a.verdict !== "CLEAN");

  // assumedModel is only a fallback for rows with NO model ID; it never overrides an explicit unknown ID.
  var assumed = run("unknownSuffix", { assumedModel: "gpt-5" });
  assert.strictEqual(assumed.reconciledCostUsd, 0);
  assert.strictEqual(assumed.pricedEvents, 0);
  assert(assumed.unprovenEvents > 0);
  assert(assumed.verdict !== "CLEAN");
});

test("conflict: unchanged cumulative with differing last usage is conflict/UNPROVEN, not re-emit", function () {
  var a = run("conflict");
  assert(a.unprovenEvents > 0 || a.ambiguousRows > 0);
  assert.strictEqual(a.unprovenEvents, 1);
  assert.strictEqual(a.ambiguousRows, 1);
  assert.strictEqual(a.usageConflictRows, 1);
  assert.strictEqual(a.findings.usageConflictRows, 1);
  assert.strictEqual(a.codexReemits, 0);
  assert.strictEqual(a.findings.codexReemits, 0);
  assert.strictEqual(a.reconciledTokens, 120000);
  assert.strictEqual(a.pricedEvents, 1);
  assert(Math.abs(a.reconciledCostUsd - 0.325) < 1e-9);
  assert.strictEqual(a.verdict, "PARTIAL_UNPROVEN");
});

test("all six cases produce identical web results for bare token_count vs event_msg envelope forms", function () {
  Object.keys(INPUTS).forEach(function (key) {
    var bare = run(key);
    var wrapped = engine.analyzeLogs([wrapEnvelope(INPUTS[key], false)]);
    var wrappedOuterModel = engine.analyzeLogs([wrapEnvelope(INPUTS[key], true)]);
    assert.deepStrictEqual(wrapped, bare, key + " payload-envelope parity");
    assert.deepStrictEqual(wrappedOuterModel, bare, key + " outer-model envelope parity");
  });
});

test("matchModel strict matching: exact, namespace last segment and date/snapshot suffixes only", function () {
  var positives = {
    "gpt-5": "gpt-5",
    "gpt-5-20250929": "gpt-5",
    "gpt-5-2025-09-29": "gpt-5",
    "openai/gpt-5": "gpt-5",
    "  OpenAI/GPT-5-20250929  ": "gpt-5",
    "gpt-4o": "gpt-4o",
    "gpt-4o-2024-08-06": "gpt-4o",
    "gpt-4.1": "gpt-4.1",
    "gpt-4.1-2025-04-14": "gpt-4.1",
    "o3": "o3",
    "o4-mini": "o4-mini",
    "claude-sonnet-4-5-20250929": "claude-sonnet-4-5",
    "claude-opus-4-1-20250805": "claude-opus-4-1",
    "claude-haiku-4-5-20251001": "claude-haiku-4-5",
    "claude-3-5-sonnet-20241022": "claude-3-5-sonnet"
  };
  Object.keys(positives).forEach(function (m) {
    var hit = engine.matchModel(m);
    assert(hit && hit.key === positives[m], "expected " + m + " -> " + positives[m] + ", got " + JSON.stringify(hit));
  });

  [
    "gpt-5-unknown-lab-demo", "gpt-5-mini", "gpt-5-turbo", "gpt-5-codex", "gpt-5-latest",
    "foo/gpt-5-extra", "claude-sonnet-4-5-fake", "claude-sonnet-4-5-latest", "claude-sonnet-4-5-extra",
    "gpt-5/unknown", "gpt-5-123", "gpt-5-2025-9-29", "", "/", "   ", null, undefined, 123
  ].forEach(function (m) {
    assert.strictEqual(engine.matchModel(m), null, "expected null for " + String(m));
  });
});

test("cumulative-only naive column uses comparable delta basis so 100 -> 200 has inflationRatio 1", function () {
  var withSplit = [
    JSON.stringify({ type: "token_count", model: "gpt-5", info: { total_token_usage: { total_tokens: 100, input_tokens: 100, output_tokens: 0 } } }),
    JSON.stringify({ type: "token_count", model: "gpt-5", info: { total_token_usage: { total_tokens: 200, input_tokens: 200, output_tokens: 0 } } })
  ].join("\n");
  var s = engine.analyzeLogs([withSplit]);
  assert.strictEqual(s.reconciledTokens, 200);
  assert.strictEqual(s.naiveTokens, 200);
  assert.strictEqual(s.inflationRatio, 1);
  assert.strictEqual(s.pricedEvents, 2);
  assert.strictEqual(s.triggeredClasses, 0);
  assert.strictEqual(s.verdict, "CLEAN");

  var totalOnly = [
    JSON.stringify({ type: "token_count", model: "gpt-5", info: { total_token_usage: { total_tokens: 100 } } }),
    JSON.stringify({ type: "token_count", model: "gpt-5", info: { total_token_usage: { total_tokens: 200 } } })
  ].join("\n");
  var s2 = engine.analyzeLogs([totalOnly]);
  assert.strictEqual(s2.reconciledTokens, 200);
  assert.strictEqual(s2.naiveTokens, 200);
  assert.strictEqual(s2.inflationRatio, 1);
  assert.strictEqual(s2.pricedEvents, 0);
});

test("UNPROVEN banner is warn (never green) and names missing split and conflict counts in zh and en", function () {
  ["lastOnly", "cumOnly", "unknownSuffix", "conflict"].forEach(function (key) {
    var stats = run(key);
    ["zh", "en"].forEach(function (lang) {
      var vm = engine.buildViewModel(stats, lang);
      assert.strictEqual(vm.bannerClass, "warn", key + " " + lang + " bannerClass");
      assert(vm.bannerClass !== "ok");
      assertNoPaymentPass(vm.bannerText + " " + vm.scoreNote);
      if (lang === "en") {
        assert(vm.bannerText.indexOf("UNPROVEN") !== -1);
        if (key === "lastOnly" || key === "cumOnly") {
          assert(vm.bannerText.indexOf("split") !== -1, vm.bannerText);
        }
        if (key === "conflict") {
          assert(vm.bannerText.indexOf("usage conflicts: 1") !== -1, vm.bannerText);
        }
      } else {
        assert(vm.bannerText.indexOf("未证实") !== -1 || vm.bannerText.indexOf("UNPROVEN") !== -1);
        if (key === "lastOnly" || key === "cumOnly") {
          assert(vm.bannerText.indexOf("拆分") !== -1, vm.bannerText);
        }
        if (key === "conflict") {
          assert(vm.bannerText.indexOf("用量冲突 1") !== -1, vm.bannerText);
        }
      }
    });
  });
});

test("fake-DOM UI check: unproven check item and banner render warn for split-only and conflict cases", function () {
  function createFakeDom(lang) {
    function makeNode(tag) {
      var node = {
        tagName: tag, nodeType: 1, className: "", dataset: {}, children: [],
        _text: "", value: "", disabled: false, href: "", open: false,
        listeners: {}, style: {},
        classList: {
          list: function () { return node.className ? node.className.split(/\s+/) : []; },
          add: function (c) { var l = this.list(); if (l.indexOf(c) === -1) l.push(c); node.className = l.join(" "); },
          remove: function (c) { node.className = this.list().filter(function (x) { return x !== c; }).join(" "); },
          contains: function (c) { return this.list().indexOf(c) !== -1; },
          toggle: function (c, force) {
            var has = this.contains(c);
            var next = force === undefined ? !has : Boolean(force);
            if (next) this.add(c); else this.remove(c);
            return next;
          }
        },
        get firstChild() { return node.children[0] || null; },
        appendChild: function (c) { node.children.push(c); return c; },
        removeChild: function (c) { var i = node.children.indexOf(c); if (i >= 0) node.children.splice(i, 1); return c; },
        addEventListener: function (ev, fn) { (node.listeners[ev] = node.listeners[ev] || []).push(fn); },
        click: function () { (node.listeners.click || []).forEach(function (fn) { fn({ preventDefault: function () {} }); }); },
        getContext: function () {
          return { fillRect: function () {}, strokeRect: function () {}, beginPath: function () {},
            moveTo: function () {}, lineTo: function () {}, stroke: function () {}, fillText: function () {} };
        },
        toDataURL: function () { return "data:image/png;base64,"; }
      };
      Object.defineProperty(node, "textContent", {
        get: function () { return node._text + node.children.map(function (c) { return c.textContent; }).join(""); },
        set: function (v) { node._text = String(v); node.children = []; }
      });
      return node;
    }

    var ids = [
      "verovoCheckApp", "vkResult", "vkBanner", "vkKpis", "vkBoundaryNote", "vkTermMeta", "vkTermRows",
      "vkSkipBtn", "paste-toggle", "paste-box", "run-paste", "raw-input", "files", "drop",
      "dl-card", "share-canvas", "copy-summary", "vkCopyHint", "vkCopyDispute", "vkDisputeSubj",
      "vkDisputeBody", "vkDisputeHint", "share-x", "report-demand"
    ];
    var byIdMap = {};
    ids.forEach(function (id) { byIdMap[id] = makeNode("div"); });
    byIdMap.verovoCheckApp.dataset.lang = lang;

    var presets = ["claude", "codex", "openaiCache", "otelUnproven", "clean"].map(function (key) {
      var b = makeNode("button");
      b.dataset.sample = key;
      return b;
    });

    var domListeners = {};
    var documentObj = {
      getElementById: function (id) { return byIdMap[id] || null; },
      createElement: function (tag) { return makeNode(tag); },
      createTextNode: function (txt) { return { textContent: String(txt) }; },
      querySelectorAll: function (sel) { return sel === "[data-sample]" ? presets : []; },
      addEventListener: function (ev, fn) { (domListeners[ev] = domListeners[ev] || []).push(fn); }
    };

    var prevWindow = globalThis.window;
    var prevDocument = globalThis.document;
    globalThis.window = globalThis;
    globalThis.document = documentObj;
    globalThis.localStorage = { getItem: function () { return null; }, setItem: function () {} };
    globalThis.matchMedia = function () { return { matches: true }; };

    delete require.cache[require.resolve(path.join(rootDir, "assets/verovo-check-ui.js"))];
    require(path.join(rootDir, "assets/verovo-check-ui.js"));
    (domListeners.DOMContentLoaded || []).forEach(function (fn) { fn(); });

    return {
      byId: byIdMap,
      setPasteAndRun: function (text) {
        byIdMap["raw-input"].value = text;
        byIdMap["run-paste"].click();
      },
      cleanup: function () {
        globalThis.window = prevWindow;
        globalThis.document = prevDocument;
        delete globalThis.localStorage;
        delete globalThis.matchMedia;
      }
    };
  }

  function findUnprovenBody(nodes) {
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.tagName === "details") {
        var bodies = (function collect(el) {
          var out = [];
          (el.children || []).forEach(function (c) {
            if (c.className && c.className.indexOf("aud-term-body") !== -1) out.push(c);
            out = out.concat(collect(c));
          });
          return out;
        })(n);
        if (n.textContent.indexOf("UNPROVEN") !== -1 && bodies.length) return bodies[0];
      }
      var sub = findUnprovenBody(n.children || []);
      if (sub) return sub;
    }
    return null;
  }

  ["zh", "en"].forEach(function (lang) {
    var dom = createFakeDom(lang);
    try {
      ["lastOnly", "cumOnly", "conflict"].forEach(function (key) {
        dom.setPasteAndRun(INPUTS[key]);
        assert(dom.byId.vkBanner.className.indexOf("warn") !== -1, key + " banner warn");
        assert(dom.byId.vkBanner.className.indexOf("ok") === -1, key + " banner never ok");
        var body = findUnprovenBody(dom.byId.vkTermRows.children);
        assert(body, key + " renders unproven check item");
        assert.strictEqual(body.className, "aud-term-body warn", key + " unproven item must be warn: " + body.className);
        if (lang === "en") {
          assert(dom.byId.vkTermRows.textContent.indexOf("missing input/output split") !== -1);
          assert(dom.byId.vkTermRows.textContent.indexOf("usage conflicts:") !== -1);
        } else {
          assert(dom.byId.vkTermRows.textContent.indexOf("缺输入/输出拆分") !== -1);
          assert(dom.byId.vkTermRows.textContent.indexOf("用量冲突") !== -1);
        }
        assertNoPaymentPass(dom.byId.vkBanner.textContent);
      });
    } finally {
      dom.cleanup();
    }
  });
});

console.log("\nAll " + passed + " incremental pricing regression tests passed.");
