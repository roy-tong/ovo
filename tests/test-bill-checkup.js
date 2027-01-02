#!/usr/bin/env node
"use strict";

var assert = require("assert");
var fs = require("fs");
var path = require("path");

var rootDir = path.resolve(__dirname, "..");
require(path.join(rootDir, "assets/bill-checkup.js"));
var engine = globalThis.VerovoBillCheckup;
assert(engine, "engine attached to globalThis.VerovoBillCheckup");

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

function codexRow(opts) {
  var info = {};
  if (opts.last) info.last_token_usage = opts.last;
  if (opts.cum !== undefined || opts.ttuIn !== undefined || opts.ttuOut !== undefined) {
    info.total_token_usage = {};
    if (opts.cum !== undefined) info.total_token_usage.total_tokens = opts.cum;
    if (opts.ttuIn !== undefined) info.total_token_usage.input_tokens = opts.ttuIn;
    if (opts.ttuOut !== undefined) info.total_token_usage.output_tokens = opts.ttuOut;
  }
  var payload = { type: "token_count", info: info };
  if (opts.rateLimits !== undefined) payload.rate_limits = opts.rateLimits;
  if (opts.model !== undefined) payload.model = opts.model;
  var rec = { type: "event_msg", payload: payload };
  if (opts.model !== undefined) rec.model = opts.model;
  if (opts.requestId !== undefined) rec.request_id = opts.requestId;
  if (opts.sessionId !== undefined) rec.session_id = opts.sessionId;
  return JSON.stringify(rec);
}

var FORBIDDEN_PASS_PHRASES = [
  "Billing Hygiene Passed", "账单核验通过", "approval gate", "Clears ≥ 75 gate",
  "低于 75 付款红线", "before approving invoice", "付款通过", "通过 ≥ 75", "≥ 75 门槛"
];

function assertNoPaymentPass(text) {
  FORBIDDEN_PASS_PHRASES.forEach(function (phrase) {
    assert(text.indexOf(phrase) === -1, "must not contain payment-pass phrase: " + phrase);
  });
}

// a) note-only / non-usage JSON -> EMPTY, no score, no pass banner, neutral usage request
test("note-only array and single object return EMPTY with no numeric score or pass banner", function () {
  ['[{"note":"no usage"}]', '{"note":"not a usage log"}', '[]'].forEach(function (input) {
    var stats = engine.analyzeLogs(input);
    assert.strictEqual(stats.usageRows, 0);
    assert.strictEqual(stats.reconciledTokens, 0);
    assert.strictEqual(stats.verdict, "EMPTY");
    assert.strictEqual(engine.computeHygieneScore(stats), null);

    ["zh", "en"].forEach(function (lang) {
      var vm = engine.buildViewModel(stats, lang);
      assert.strictEqual(vm.isEmpty, true);
      assert.strictEqual(vm.score, null);
      assert.strictEqual(vm.scoreText, "—");
      assert.notStrictEqual(vm.bannerClass, "ok");
      assert(vm.bannerClass === "warn" || vm.bannerClass === "bad");
      assert.strictEqual(vm.parsedRows, stats.rowsTotal);
      assert(vm.bannerText.indexOf(String(stats.rowsTotal)) !== -1,
        "banner reports parsed row count: " + vm.bannerText);
      assert(vm.bannerText.indexOf("0") !== -1, "banner reports usable usage count");
      assert.strictEqual(vm.disputeEnabled, false);
      assert(vm.boundaryNote.length > 20);
      assertNoPaymentPass(vm.bannerText + " " + vm.scoreNote + " " + vm.boundaryNote);

      var draft = engine.buildDisputeDraft(stats, lang);
      assert.strictEqual(draft.neutralOnly, true);
      assert(draft.body.indexOf("verovo-check") === -1);
      assert(draft.body.indexOf("itemized usage") !== -1 || draft.body.indexOf("逐项用量明细") !== -1);
      assert(draft.body.toLowerCase().indexOf("no overcharge") !== -1 || draft.body.indexOf("不作任何多收费") !== -1);

      var share = engine.buildShareText(stats, lang);
      assert(share.indexOf("checkup") !== -1);
      assert(share.indexOf("verovo-check") === -1);
      assert(share.toLowerCase().indexOf("unverified") !== -1 || share.indexOf("无法核验") !== -1);

      var textsDrawn = drawCardTexts(stats, lang);
      assert(textsDrawn.indexOf("no known billing hazards detected") === -1);
      assert(textsDrawn.toLowerCase().indexOf("no usage") !== -1 || textsDrawn.indexOf("未识别到有效用量") !== -1);
    });
  });
});

function drawCardTexts(stats, lang) {
  var drawn = [];
  var ctx = {
    fillStyle: "", strokeStyle: "", lineWidth: 0, font: "",
    fillRect: function () {}, strokeRect: function () {}, beginPath: function () {},
    moveTo: function () {}, lineTo: function () {}, stroke: function () {},
    fillText: function (t) { drawn.push(String(t)); }
  };
  var canvas = { width: 0, height: 0, getContext: function () { return ctx; } };
  engine.drawShareCard(canvas, stats, lang);
  return drawn.join("\n");
}

// b) independent equal last_token_usage requests are never deduped by equal amounts alone
test("two independent Codex requests with input 100 output 20 and no cumulative count 240 tokens", function () {
  [false, true].forEach(function (withReqIds) {
    var t1 = codexRow({ model: "gpt-5", last: { input_tokens: 100, output_tokens: 20 }, requestId: withReqIds ? "A" : undefined });
    var t2 = codexRow({ model: "gpt-5", last: { input_tokens: 100, output_tokens: 20 }, requestId: withReqIds ? "B" : undefined });
    var stats = engine.analyzeLogs([t1 + "\n" + t2]);
    assert.strictEqual(stats.reconciledTokens, 240);
    assert.strictEqual(stats.reconciledEvents, 2);
    assert.strictEqual(stats.findings.codexReemits, 0);
    assert.strictEqual(stats.codexReemits, 0);
    assert.strictEqual(stats.usageRows, 2);
    assert.strictEqual(stats.verdict, "CLEAN");
    assert.strictEqual(engine.buildViewModel(stats, "en").bannerClass, "ok");
  });
});

test("non-consecutive equal last usage without cumulative or across regression epochs counts every distinct turn", function () {
  var nonConsec = [
    codexRow({ model: "gpt-5", last: { input_tokens: 100, output_tokens: 20 } }),
    codexRow({ model: "gpt-5", last: { input_tokens: 150, output_tokens: 30 } }),
    codexRow({ model: "gpt-5", last: { input_tokens: 100, output_tokens: 20 } })
  ].join("\n");
  var s1 = engine.analyzeLogs(nonConsec);
  assert.strictEqual(s1.reconciledTokens, 420);
  assert.strictEqual(s1.reconciledEvents, 3);
  assert.strictEqual(s1.findings.codexReemits, 0);

  // Cumulative advances 120 -> 400, then regression to 120 starts a new epoch: third turn is NOT a consecutive re-emit.
  var outOfOrder = [
    codexRow({ model: "gpt-5", last: { input_tokens: 100, output_tokens: 20 }, cum: 120 }),
    codexRow({ model: "gpt-5", last: { input_tokens: 200, output_tokens: 80 }, cum: 400 }),
    codexRow({ model: "gpt-5", last: { input_tokens: 100, output_tokens: 20 }, cum: 120 })
  ].join("\n");
  var s2 = engine.analyzeLogs(outOfOrder);
  assert.strictEqual(s2.reconciledTokens, 520);
  assert.strictEqual(s2.reconciledEvents, 3);
  assert.strictEqual(s2.findings.codexReemits, 0);
});

// c) cumulative-only sequences and ambiguity handling
test("cumulative-only 100 -> 200 in one monotonic file counts 200 tokens with no hazard false positive", function () {
  var text = [
    codexRow({ model: "gpt-5", cum: 100, ttuIn: 100, ttuOut: 0 }),
    codexRow({ model: "gpt-5", cum: 200, ttuIn: 200, ttuOut: 0 })
  ].join("\n");
  var stats = engine.analyzeLogs([text]);
  assert.strictEqual(stats.reconciledTokens, 200);
  assert.strictEqual(stats.usageRows, 2);
  assert.strictEqual(stats.unprovenEvents, 0);
  assert.strictEqual(stats.findings.codexReemits, 0);
  assert.strictEqual(stats.triggeredClasses, 0);
  assert.strictEqual(stats.verdict, "CLEAN");
});

test("cumulative-only regression starts a new epoch from reset baseline without summing old cumulative", function () {
  var text = [
    codexRow({ model: "gpt-5", cum: 100 }),
    codexRow({ model: "gpt-5", cum: 200 }),
    codexRow({ model: "gpt-5", cum: 50 }),
    codexRow({ model: "gpt-5", cum: 120 })
  ].join("\n");
  var stats = engine.analyzeLogs(text);
  // 100 + 100 (delta) + 50 (reset epoch baseline) + 70 (delta) = 320
  assert.strictEqual(stats.reconciledTokens, 320);
  assert.strictEqual(stats.findings.codexReemits, 0);
});

test("multi-file cumulative-only without shared session id is marked UNPROVEN rather than guessed", function () {
  var f1 = codexRow({ model: "gpt-5", cum: 100 }) + "\n" + codexRow({ model: "gpt-5", cum: 200 });
  var f2 = codexRow({ model: "gpt-5", cum: 100 }) + "\n" + codexRow({ model: "gpt-5", cum: 200 });
  var stats = engine.analyzeLogs([f1, f2]);
  assert.strictEqual(stats.findings.ambiguousUsageRows, 4);
  assert(stats.unprovenEvents >= 4);
  assert.strictEqual(stats.verdict, "PARTIAL_UNPROVEN");
  assert.strictEqual(stats.reconciledTokens, 400);
  assert.strictEqual(engine.buildViewModel(stats, "en").bannerClass, "warn");
});

test("explicit shared session_id across two files allows ordered cumulative-only delta tracking", function () {
  var f1 = codexRow({ model: "gpt-5", cum: 100, sessionId: "sess-1" });
  var f2 = codexRow({ model: "gpt-5", cum: 200, sessionId: "sess-1" });
  var stats = engine.analyzeLogs([f1, f2]);
  assert.strictEqual(stats.reconciledTokens, 200);
  // Intentional rule update: cumulative-only rows with total_tokens but no input/output split keep
  // their reconciled delta tokens (200) and shared-session ordering, but stay UNPROVEN instead of
  // guessing an all-input price. Split-bearing snapshots below remain fully verified.
  assert.strictEqual(stats.missingTokenSplitRows, 2);
  assert.strictEqual(stats.unprovenEvents, 2);
  assert.strictEqual(stats.pricedEvents, 0);
  assert.strictEqual(stats.ambiguousRows, 0);

  var g1 = codexRow({ model: "gpt-5", cum: 100, ttuIn: 90, ttuOut: 10, sessionId: "sess-2" });
  var g2 = codexRow({ model: "gpt-5", cum: 200, ttuIn: 180, ttuOut: 20, sessionId: "sess-2" });
  var splitStats = engine.analyzeLogs([g1, g2]);
  assert.strictEqual(splitStats.reconciledTokens, 200);
  assert.strictEqual(splitStats.unprovenEvents, 0);
  assert.strictEqual(splitStats.pricedEvents, 2);
  assert.strictEqual(splitStats.ambiguousRows, 0);
});

// d) missing model on Codex, Claude, OTel keeps tokens and stays UNPROVEN
test("missing model keeps tokens, counts unknownModelRows and unprovenEvents, never fabricates gpt-5 price", function () {
  var cases = [
    [codexRow({ last: { input_tokens: 100, output_tokens: 20 } })],
    [JSON.stringify({ message_id: "m-no-model", usage: { input_tokens: 100, output_tokens: 20 } })],
    [JSON.stringify({ span: { name: "chat unknown", attributes: { "gen_ai.usage.input_tokens": 100, "gen_ai.usage.output_tokens": 20 } } })]
  ];
  cases.forEach(function (texts, idx) {
    var stats = engine.analyzeLogs(texts);
    assert.strictEqual(stats.reconciledTokens, 120, "case " + idx);
    assert.strictEqual(stats.findings.unknownModelRows, 1, "case " + idx);
    assert.strictEqual(stats.unknownModelRows, 1, "case " + idx);
    assert(stats.unprovenEvents >= 1, "case " + idx);
    assert.strictEqual(stats.verdict, "PARTIAL_UNPROVEN", "case " + idx);
    assert.strictEqual(stats.pricedEvents, 0, "case " + idx);
    assert.strictEqual(stats.reconciledCostUsd, 0, "case " + idx);
    ["zh", "en"].forEach(function (lang) {
      var vm = engine.buildViewModel(stats, lang);
      assert.strictEqual(vm.bannerClass, "warn");
      assert.notStrictEqual(vm.bannerClass, "ok");
      assert(vm.bannerText.toLowerCase().indexOf("unproven") !== -1 || vm.bannerText.indexOf("未证实") !== -1);
      assertNoPaymentPass(vm.bannerText + " " + vm.scoreNote);
      var draft = engine.buildDisputeDraft(stats, lang);
      assert(draft.body.indexOf("verovo-check") === -1);
    });
    var cardText = drawCardTexts(stats, "en");
    assert(cardText.indexOf("UNPROVEN ITEMS PRESENT") !== -1);
    assert(cardText.indexOf("No Known Log Traps") === -1);

    // Explicit assumed model (Codex option) gives a labelled estimate without claiming proven price.
    if (idx === 0) {
      var assumed = engine.analyzeLogs(texts, { assumedModel: "gpt-5" });
      assert(assumed.reconciledCostUsd > 0);
      assert.strictEqual(assumed.pricedEvents, 0);
      assert(assumed.unprovenEvents >= 1);
      assert.strictEqual(assumed.verdict, "PARTIAL_UNPROVEN");
    }
  });
});

// e) controls: dedupe of true re-emits, rate_limits variation, cumulative reset, cross-file, Claude
test("control: identical Codex info and cumulative repeated consecutively in one rollout dedupes to 120", function () {
  var row = { type: "event_msg", model: "gpt-5", payload: { type: "token_count", info: {
    last_token_usage: { input_tokens: 100, output_tokens: 20 },
    total_token_usage: { input_tokens: 100, output_tokens: 20, total_tokens: 120 }
  } } };
  var text = JSON.stringify(row) + "\n" + JSON.stringify(row);
  var stats = engine.analyzeLogs([text]);
  assert.strictEqual(stats.reconciledTokens, 120);
  assert.strictEqual(stats.reconciledEvents, 1);
  assert.strictEqual(stats.findings.codexReemits, 1);
  assert.strictEqual(stats.verdict, "HAZARDS_FOUND");
  assert.strictEqual(engine.buildViewModel(stats, "en").bannerClass, "bad");
});

test("byte-identical info with differing sibling rate_limits still dedupes when cumulative is unchanged", function () {
  var info = { last_token_usage: { input_tokens: 100, output_tokens: 20 }, total_token_usage: { total_tokens: 120 } };
  var r1 = JSON.stringify({ type: "event_msg", payload: { type: "token_count", info: info, rate_limits: { remaining: 90 } }, model: "gpt-5" });
  var r2 = JSON.stringify({ type: "event_msg", payload: { type: "token_count", info: info, rate_limits: { remaining: 40 } }, model: "gpt-5" });
  var stats = engine.analyzeLogs(r1 + "\n" + r2);
  assert.strictEqual(stats.reconciledTokens, 120);
  assert.strictEqual(stats.reconciledEvents, 1);
  assert.strictEqual(stats.findings.codexReemits, 1);
});

test("last_token_usage + increasing cumulative counts distinct turns and does not collapse by cumulative totals", function () {
  var t1 = codexRow({ model: "gpt-5", last: { input_tokens: 80, output_tokens: 40 }, cum: 120, ttuIn: 80, ttuOut: 40 });
  var t2 = codexRow({ model: "gpt-5", last: { input_tokens: 90, output_tokens: 30 }, cum: 240, ttuIn: 170, ttuOut: 70 });
  var stats = engine.analyzeLogs([t1 + "\n" + t2]);
  assert.strictEqual(stats.reconciledTokens, 240);
  assert.strictEqual(stats.reconciledEvents, 2);
  assert.strictEqual(stats.findings.codexReemits, 0);
});

test("session cumulative reset 500 -> 50 with last_token_usage does not drop the 50", function () {
  var t1 = codexRow({ model: "gpt-5", last: { input_tokens: 400, output_tokens: 100 }, cum: 500 });
  var t2 = codexRow({ model: "gpt-5", last: { input_tokens: 40, output_tokens: 10 }, cum: 50 });
  var stats = engine.analyzeLogs([t1 + "\n" + t2]);
  assert.strictEqual(stats.reconciledTokens, 550);
  assert.strictEqual(stats.reconciledEvents, 2);
  assert.strictEqual(stats.findings.codexReemits, 0);
});

test("cross-file independent requests with identical tokens and cumulative both count; shared session dedupes", function () {
  var f1 = codexRow({ model: "gpt-5", requestId: "A", last: { input_tokens: 100, output_tokens: 20 }, cum: 120 });
  var f2 = codexRow({ model: "gpt-5", requestId: "B", last: { input_tokens: 100, output_tokens: 20 }, cum: 120 });
  var stats = engine.analyzeLogs([f1, f2]);
  assert.strictEqual(stats.reconciledTokens, 240);
  assert.strictEqual(stats.reconciledEvents, 2);
  assert.strictEqual(stats.findings.codexReemits, 0);

  var s1 = codexRow({ model: "gpt-5", sessionId: "rollout-9", last: { input_tokens: 100, output_tokens: 20 }, cum: 120 });
  var shared = engine.analyzeLogs([s1, s1]);
  assert.strictEqual(shared.reconciledTokens, 120);
  assert.strictEqual(shared.findings.codexReemits, 1);
});

test("1h cache tier bug and Claude multi-block dedup still detected; SAMPLES behave as expected", function () {
  var claude = engine.analyzeLogs(engine.SAMPLES.claude);
  assert.strictEqual(claude.verdict, "HAZARDS_FOUND");
  assert.strictEqual(claude.findings.multiblockDupes, 3);
  assert.strictEqual(claude.reconciledEvents, 2);
  assert(claude.findings.cache1hMismatchRows > 0);
  assert(engine.computeHygieneScore(claude) < 100);

  var codex = engine.analyzeLogs(engine.SAMPLES.codex);
  assert.strictEqual(codex.verdict, "HAZARDS_FOUND");
  assert.strictEqual(codex.findings.codexReemits, 2);
  assert.strictEqual(codex.findings.unknownModelRows, 0, "SAMPLES.codex rows carry explicit gpt-5/gpt-4o models");
  assert(codex.pricedEvents >= 2);

  var clean = engine.analyzeLogs(engine.SAMPLES.clean);
  assert.strictEqual(clean.verdict, "CLEAN");
  assert.strictEqual(clean.usageRows, 2);
  assert.strictEqual(clean.unprovenEvents, 0);
  assert.strictEqual(engine.buildViewModel(clean, "zh").bannerText, "未检出已知日志计费陷阱（不等于账单或交付已核验通过）");
  assert.strictEqual(engine.buildViewModel(clean, "en").bannerText, "No known log accounting traps detected (not invoice or delivery approval)");
  assert(engine.computeHygieneScore(clean) === 100);
});

// Minimal DOM stub to exercise assets/verovo-check-ui.js without npm dependencies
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

test("UI render: note-only JSON renders warn banner, — score, disabled dispute copy and no pass wording", function () {
  ["zh", "en"].forEach(function (lang) {
    var dom = createFakeDom(lang);
    try {
      dom.setPasteAndRun('[{"note":"no usage"}]');
      var banner = dom.byId.vkBanner;
      assert(banner.className.indexOf("warn") !== -1 || banner.className.indexOf("bad") !== -1);
      assert(banner.className.indexOf("ok") === -1);
      assertNoPaymentPass(banner.textContent);
      var kpiText = dom.byId.vkKpis.textContent;
      assert(kpiText.indexOf("—") !== -1, "score KPI shows dash: " + kpiText);
      assert(kpiText.indexOf("100 / 100") === -1);
      assertNoPaymentPass(kpiText);
      assert.strictEqual(dom.byId.vkCopyDispute.disabled, true);
      var draft = dom.byId.vkDisputeBody.value;
      assert(draft.indexOf("itemized usage") !== -1 || draft.indexOf("逐项用量明细") !== -1);
      assert(dom.byId.vkBoundaryNote.textContent.length > 20);

      // Also verify PARTIAL_UNPROVEN missing model never renders green
      dom.setPasteAndRun(codexRow({ last: { input_tokens: 100, output_tokens: 20 } }));
      assert(dom.byId.vkBanner.className.indexOf("warn") !== -1);
      assert(dom.byId.vkBanner.className.indexOf("ok") === -1);
      assert.strictEqual(dom.byId.vkCopyDispute.disabled, false);

      // Clean baseline renders green informational message with explicit non-approval wording
      dom.setPasteAndRun(engine.SAMPLES.clean);
      assert(dom.byId.vkBanner.className.indexOf("ok") !== -1);
      assert(lang === "en"
        ? dom.byId.vkBanner.textContent.indexOf("not invoice or delivery approval") !== -1
        : dom.byId.vkBanner.textContent.indexOf("不等于账单或交付已核验通过") !== -1);
    } finally {
      dom.cleanup();
    }
  });
});

test("static HTML, redirects, sitemap and dispute/share URLs use /checkup/ and contain no payment-pass claims", function () {
  var htmlFiles = ["checkup/index.html", "checkup/en.html", "verovo-check/index.html", "verovo-check/en.html"];
  htmlFiles.forEach(function (f) {
    var content = fs.readFileSync(path.join(rootDir, f), "utf8");
    assertNoPaymentPass(content);
    assert(content.indexOf("verovo-check/") === -1 || f.indexOf("verovo-check/") === 0, f + " must not link verovo-check path");
    assert(content.indexOf('content="default-src \'self\'; script-src \'self\';') !== -1, f + " keeps strict CSP");
    assert(!/<script(?![^>]*\bsrc=)/i.test(content), f + " has no inline script");
    assert(!/\sstyle=/i.test(content), f + " has no inline style");
  });

  var zhRedirect = fs.readFileSync(path.join(rootDir, "verovo-check/index.html"), "utf8");
  assert(zhRedirect.indexOf('href="https://roy-tong.github.io/ovo/checkup/"') !== -1);
  assert(zhRedirect.indexOf('url=../checkup/') !== -1);
  assert(zhRedirect.indexOf('data-target="../checkup/"') !== -1);

  var enRedirect = fs.readFileSync(path.join(rootDir, "verovo-check/en.html"), "utf8");
  assert(enRedirect.indexOf('href="https://roy-tong.github.io/ovo/checkup/en.html"') !== -1);
  assert(enRedirect.indexOf('url=../checkup/en.html') !== -1);

  var sitemap = fs.readFileSync(path.join(rootDir, "sitemap.xml"), "utf8");
  assert(sitemap.indexOf("https://roy-tong.github.io/ovo/checkup/") !== -1);
  assert(sitemap.indexOf("https://roy-tong.github.io/ovo/verovo-check/") === -1);

  var uiSrc = fs.readFileSync(path.join(rootDir, "assets/verovo-check-ui.js"), "utf8");
  assertNoPaymentPass(uiSrc);
});

test("redirect script preserves search and hash in location.replace", function () {
  var vm = require("vm");
  var code = fs.readFileSync(path.join(rootDir, "assets/verovo-check-redirect.js"), "utf8");
  var replaced = null;
  var sandbox = {
    document: { currentScript: { getAttribute: function () { return "../checkup/"; } } },
    window: { location: { search: "?x=1", hash: "#top", replace: function (u) { replaced = u; } } }
  };
  vm.runInNewContext(code, sandbox);
  assert.strictEqual(replaced, "../checkup/?x=1#top");
});

test("CLEAN dispute draft never claims unproven rows; UNPROVEN draft does", function () {
  
  var clean = engine.analyzeLogs([engine.SAMPLES.clean]);
  var dc = engine.buildDisputeDraft(clean, "zh");
  assert(dc.subject.indexOf("含未证实项") === -1, dc.subject);
  assert(dc.body.indexOf("部分行存在未证实项") === -1);
  var missing = engine.analyzeLogs([JSON.stringify({ model: "", usage: { input_tokens: 100, output_tokens: 20 } })]);
  var dm = engine.buildDisputeDraft(missing, "zh");
  assert(dm.subject.indexOf("含未证实项") !== -1, dm.subject);
});

console.log("\nAll " + passed + " tests passed.");
