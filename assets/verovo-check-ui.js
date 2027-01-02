/* OVO Lab · Verovo Zero-Login Bill Checkup UI (Strict CSP, Terminal Replay + Dispute Composer) */
(function () {
  "use strict";

  function byId(id) { return document.getElementById(id); }
  function clearEl(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function makeEl(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function init() {
    var root = byId("verovoCheckApp");
    var engine = window.VerovoBillCheckup;
    if (!root || !engine) return;
    var isEn = root.dataset.lang === "en";
    var lang = isEn ? "en" : "zh";

    var lastStats = null;
    var replayTimer = null;

    function buildCheckItems(stats) {
      var missingSplit = stats.findings.missingTokenSplitRows || 0;
      var usageConflicts = stats.findings.usageConflictRows || 0;
      var ambiguousRows = stats.findings.ambiguousUsageRows || stats.ambiguousRows || 0;
      var unprovenWarn = stats.unprovenEvents > 0 || stats.findings.missingUsageSpans > 0 ||
        stats.findings.unknownModelRows > 0 || missingSplit > 0 || usageConflicts > 0 || ambiguousRows > 0;
      var items = [
        {
          id: "multiblock",
          status: stats.findings.multiblockDupes > 0 ? "bad" : "ok",
          label: isEn ? "Claude Multi-Block message.id Deduplication" : "Claude 多内容块 message.id 去重校验",
          summary: stats.findings.multiblockDupes > 0
            ? (isEn
              ? stats.findings.multiblockDupes + " duplicate blocks (+" + engine.fmtInt(stats.findings.multiblockExtraTokens) + " phantom tokens)"
              : "检出 " + stats.findings.multiblockDupes + " 行重复块（多算 " + engine.fmtInt(stats.findings.multiblockExtraTokens) + " tokens）")
            : (isEn ? "No multi-block overcounting detected" : "未检出多块重复累加"),
          detail: isEn
            ? "Anthropic streaming emits thinking/tool_use/text blocks sharing one message.id with identical usage; summing rows naively inflates bills 2x-5x."
            : "Claude 流式响应会把 thinking/tool_use/text 拆成多条共享同一 message.id 的记录，朴素逐行相加会直接虚增 2×–5×。",
          fix: isEn ? "Deduplicate by message.id before billing aggregation (`verovo recount`)." : "按 message.id 去重后再计费（运行 `verovo recount`）。"
        },
        {
          id: "codex",
          status: stats.findings.codexReemits > 0 ? "bad" : "ok",
          label: isEn ? "Codex Byte-Identical token_count Re-emits" : "Codex 字节一致 token_count 重发校验",
          summary: stats.findings.codexReemits > 0
            ? (isEn
              ? stats.findings.codexReemits + " re-emitted events (+" + engine.fmtInt(stats.findings.codexExtraTokens) + " tokens)"
              : "检出 " + stats.findings.codexReemits + " 行重发事件（多算 " + engine.fmtInt(stats.findings.codexExtraTokens) + " tokens）")
            : (isEn ? "No Codex re-emit duplicates found" : "未检出重发事件"),
          detail: isEn
            ? "Codex rollout logs can emit consecutive identical total_token_usage snapshots; naively summing last_token_usage double-counts."
            : "Codex rollout 日志常连续发射相同的累计用量快照，直接累加 last_token_usage 会造成重复计费。",
          fix: isEn ? "Only dedupe consecutive snapshots with unchanged finite cumulative totals." : "仅对连续且有限累计总量未变化的快照去重，不以单次用量相同判定重发。"
        },
        {
          id: "cache1h",
          status: stats.findings.cache1hMismatchRows > 0 ? "bad" : "ok",
          label: isEn ? "Anthropic 1h Cache Write Tier (2.0x vs 1.25x)" : "Anthropic 1h 缓存写入阶梯（2.0× vs 1.25×）",
          summary: stats.findings.cache1hMismatchRows > 0
            ? (isEn
              ? stats.findings.cache1hMismatchRows + " rows (" + engine.fmtUsd(stats.findings.cache1hUnderstatedUsd) + " understated if priced at 1.25x)"
              : "检出 " + stats.findings.cache1hMismatchRows + " 行（误按 1.25× 算将低估 " + engine.fmtUsd(stats.findings.cache1hUnderstatedUsd) + "）")
            : (isEn ? "No 1h cache tier mismatch" : "未检出 1h 缓存错价"),
          detail: isEn
            ? "Ephemeral 1-hour cache writes cost 2.0x input rate, whereas many open-source trackers hardcode the 5-minute 1.25x tier."
            : "1 小时缓存写入单价为输入单价的 2.0×，但多数开源工具写死了 5 分钟的 1.25× 费率。",
          fix: isEn ? "Split ephemeral_5m_input_tokens and ephemeral_1h_input_tokens explicitly." : "分开核算 5m 与 1h 缓存写入字段。"
        },
        {
          id: "openai_cache",
          status: stats.findings.openaiInclusiveTrapRows > 0 ? "bad" : "ok",
          label: isEn ? "OpenAI Inclusive cached_tokens Double-Charge Trap" : "OpenAI 包含式 cached_tokens 重复加收陷阱",
          summary: stats.findings.openaiInclusiveTrapRows > 0
            ? (isEn
              ? stats.findings.openaiInclusiveTrapRows + " rows (+" + engine.fmtUsd(stats.findings.openaiDoubleChargeUsd) + " if added on top of prompt_tokens)"
              : "检出 " + stats.findings.openaiInclusiveTrapRows + " 行（若叠加计算将多收 " + engine.fmtUsd(stats.findings.openaiDoubleChargeUsd) + "）")
            : (isEn ? "No inclusive cache double-charge" : "未检出包含式缓存重算"),
          detail: isEn
            ? "OpenAI prompt_tokens already includes cached_tokens; adding cached_tokens separately charges cached context twice."
            : "OpenAI 的 prompt_tokens 已包含 cached_tokens，直接再把 cached_tokens 另行计费会导致缓存部分被算两次。",
          fix: isEn ? "Subtract cached_tokens from prompt_tokens before pricing uncached input." : "计价前先从 prompt_tokens 减去 cached_tokens 再分别乘单价。"
        },
        {
          id: "unproven",
          status: unprovenWarn ? "warn" : "ok",
          label: isEn ? "Missing Usage, Token Split & Unknown Model Boundary (UNPROVEN)" : "缺失用量、Token 拆分与未知单价边界（绝不补零）",
          summary: unprovenWarn
            ? (isEn
              ? stats.unprovenEvents + " UNPROVEN rows (missing usage: " + stats.findings.missingUsageSpans + ", missing input/output split: " + missingSplit + ", unknown rate: " + stats.findings.unknownModelRows + ", usage conflicts: " + usageConflicts + (ambiguousRows ? ", ambiguous baseline/conflict rows: " + ambiguousRows : "") + ")"
              : "保留 " + stats.unprovenEvents + " 行 UNPROVEN（缺失用量 " + stats.findings.missingUsageSpans + " · 缺输入/输出拆分 " + missingSplit + " · 未知单价 " + stats.findings.unknownModelRows + " · 用量冲突 " + usageConflicts + " 行" + (ambiguousRows ? " · 基线/冲突不明行 " + ambiguousRows : "") + "）")
            : (isEn ? "All events have verified usage & pricing rates" : "全部事件用量与单价均已核清"),
          detail: isEn
            ? "Aborted spans, rows missing input/output token split, conflicting cumulative/last usage counters, or unrecognized model IDs are never silently coerced to $0.00—Verovo keeps them explicitly UNPROVEN for finance review."
            : "中断 Span、缺少输入/输出 token 拆分的行、累计与单轮用量冲突或无法精确匹配单价的模型 ID，绝不静默填成 $0.00，Verovo 严格保留 UNPROVEN 供财务复核。",
          fix: isEn ? "Cross-check UNPROVEN rows against provider invoice CSV via `verovo buyer-ledger`." : "使用 `verovo buyer-ledger` 结合厂商官方账单 CSV 复核未证行。"
        }
      ];
      if (!stats.usageRows) {
        items.forEach(function (it) {
          it.status = "warn";
          it.summary = isEn
            ? "Not verified (" + stats.rowsTotal + " rows parsed, 0 usable usage records)"
            : "未核验（解析 " + stats.rowsTotal + " 行，识别到 0 行有效用量）";
        });
      }
      return items;
    }

    function renderCheckNode(item) {
      var d = makeEl("details");
      if (item.status === "bad") d.open = true;
      var s = makeEl("summary");
      var left = makeEl("span");
      var tag = item.status === "ok" ? " OK " : (item.status === "warn" ? "WARN" : "BAD ");
      left.appendChild(makeEl("span", "aud-tag " + item.status, tag));
      left.appendChild(document.createTextNode(item.label + " — " + item.summary));
      s.appendChild(left);
      d.appendChild(s);

      var body = makeEl("div", "aud-term-body " + item.status);
      body.appendChild(makeEl("div", "", item.detail));
      body.appendChild(makeEl("div", "aud-term-fix", (isEn ? "Action: " : "核清建议：") + item.fix));
      d.appendChild(body);
      return d;
    }

    function replayChecks(items, instant, runKey) {
      if (replayTimer) clearInterval(replayTimer);
      var box = byId("vkTermRows");
      clearEl(box);
      var seenBefore = false;
      if (runKey) {
        try {
          seenBefore = window.localStorage.getItem("ovo-vk-seen:" + runKey) === "1";
          window.localStorage.setItem("ovo-vk-seen:" + runKey, "1");
        } catch (_e) {}
      }
      var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (instant || reduced || seenBefore) {
        items.forEach(function (it) { box.appendChild(renderCheckNode(it)); });
        return;
      }
      var idx = 0;
      replayTimer = setInterval(function () {
        if (idx >= items.length) {
          clearInterval(replayTimer);
          replayTimer = null;
          return;
        }
        box.appendChild(renderCheckNode(items[idx]));
        idx += 1;
      }, 85);
    }

    function renderStats(stats) {
      lastStats = stats;
      byId("vkResult").classList.remove("aud-hidden");
      var vm = engine.buildViewModel(stats, lang);
      var dupes = stats.findings.multiblockDupes + stats.findings.codexReemits;
      var cacheTraps = stats.findings.cache1hMismatchRows + stats.findings.openaiInclusiveTrapRows;

      var banner = byId("vkBanner");
      banner.className = "aud-alert " + vm.bannerClass;
      banner.textContent = vm.bannerText;

      var kpis = byId("vkKpis");
      clearEl(kpis);
      [
        { cls: vm.isEmpty || vm.hasUnproven ? "warn" : (vm.bannerClass === "ok" ? "ok" : "bad"), k: isEn ? "LOG PATTERN SCORE" : "日志模式参考分", v: vm.scoreText, n: vm.scoreNote },
        { cls: !vm.isEmpty && stats.inflationRatio > 1.05 ? "bad" : (vm.isEmpty ? "warn" : "ok"), k: isEn ? "NAIVE / RECONCILED" : "朴素 / 核清倍率", v: vm.isEmpty ? "—" : (stats.inflationRatio.toFixed(2) + "x"), n: engine.fmtInt(stats.naiveTokens) + " → " + engine.fmtInt(stats.reconciledTokens) + " tokens" },
        { cls: (dupes + cacheTraps) > 0 ? "bad" : "ok", k: isEn ? "DUPES & CACHE TRAPS" : "重复块与缓存陷阱", v: String(dupes + cacheTraps), n: (isEn ? "Dupes " : "重复 ") + dupes + " · " + (isEn ? "Cache " : "缓存 ") + cacheTraps },
        { cls: stats.unprovenEvents > 0 ? "warn" : "ok", k: "UNPROVEN", v: String(stats.unprovenEvents), n: engine.fmtUsd(stats.naiveCostUsd) + " → " + engine.fmtUsd(stats.reconciledCostUsd) }
      ].forEach(function (c) {
        var box = makeEl("div", "aud-kpi " + c.cls);
        box.appendChild(makeEl("div", "k", c.k));
        box.appendChild(makeEl("div", "v", c.v));
        box.appendChild(makeEl("div", "n", c.n));
        kpis.appendChild(box);
      });

      var boundaryEl = byId("vkBoundaryNote");
      if (boundaryEl) boundaryEl.textContent = vm.boundaryNote;
      byId("vkTermMeta").textContent = "$ verovo checkup --offline (" +
        (isEn
          ? stats.rowsTotal + " rows parsed · " + stats.usageRows + " usable usage rows"
          : "解析 " + stats.rowsTotal + " 行 · 有效用量 " + stats.usageRows + " 行") +
        " · 0 network requests)";
      var items = buildCheckItems(stats);
      replayChecks(items, false, String(stats.rowsTotal) + ":" + String(stats.naiveTokens) + ":" + String(stats.reconciledTokens));

      var draft = engine.buildDisputeDraft(stats, lang);
      byId("vkDisputeSubj").value = draft.subject;
      byId("vkDisputeBody").value = draft.body;
      var copyDisputeBtn = byId("vkCopyDispute");
      if (copyDisputeBtn) copyDisputeBtn.disabled = !vm.disputeEnabled;
      var disputeHint = byId("vkDisputeHint");
      if (disputeHint) {
        disputeHint.textContent = vm.isEmpty
          ? (isEn ? "Draft is a neutral request for itemized usage; overcharge claims disabled." : "已预填中性的用量明细索取说明；未识别有效用量时禁用多收结论复制。")
          : "";
      }

      engine.drawShareCard(byId("share-canvas"), stats, lang);

      var shareX = byId("share-x");
      if (shareX) {
        var shareBody = engine.buildShareText(stats, lang);
        shareX.href = "https://x.com/intent/tweet?text=" + encodeURIComponent(shareBody);
      }

      var repBtn = byId("report-demand");
      if (repBtn) {
        var fmts = Object.keys(stats.formatsDetected || {}).join(", ") || "unrecognized";
        var scoreLabel = vm.score === null ? "N/A (no usage)" : (vm.score + "/100");
        var issTitle = isEn
          ? ("[Real-world log / billing edge case] verdict " + vm.verdict + " · score " + scoreLabel + " · format: " + fmts)
          : ("[真实账单/日志适配需求] 判定 " + vm.verdict + " · 参考分 " + scoreLabel + " · 格式: " + fmts);
        var issBody = isEn
          ? ("### Redacted Offline Checkup Summary (Zero Prompts / Zero Local Paths)\n" +
            "- Verdict: `" + vm.verdict + "` (log patterns only, not invoice/payment approval)\n" +
            "- Log-pattern reference score: `" + scoreLabel + "`\n" +
            "- Rows scanned: `" + stats.rowsTotal + "`, usable usage rows: `" + stats.usageRows + "` (detected formats: `" + fmts + "`)\n" +
            "- Naive vs reconciled ratio: `" + (vm.isEmpty ? "N/A" : stats.inflationRatio.toFixed(2) + "x") + "` (`UNPROVEN` rows: `" + stats.unprovenEvents + "`)\n\n" +
            "### What tool / provider / billing mismatch are you running into?\n" +
            "<!-- Tell us which agent, IDE, gateway, or invoice format you want Verovo to support next (please DO NOT paste API keys or private prompts): -->\n\n")
          : ("### 离线体检脱敏摘要（不含任何 Prompt 或本机路径）\n" +
            "- 判定：`" + vm.verdict + "`（仅反映日志模式，不等于账单或付款核验通过）\n" +
            "- 日志模式参考分：`" + scoreLabel + "`\n" +
            "- 扫描行数：`" + stats.rowsTotal + "`，有效用量行：`" + stats.usageRows + "`（识别格式：`" + fmts + "`）\n" +
            "- 朴素/核清倍率：`" + (vm.isEmpty ? "N/A" : stats.inflationRatio.toFixed(2) + "x") + "`（`UNPROVEN` 行数：`" + stats.unprovenEvents + "`）\n\n" +
            "### 你遇到了什么未支持的工具日志或对不上的真实账单场景？\n" +
            "<!-- 请写下你希望 Verovo 支持的 Coding Agent、网关、模型或怪异扣费问题（请勿粘贴 API Key 或私人对话原文）： -->\n\n");
        repBtn.href = "https://github.com/roy-tong/Verovo/issues/new?title=" + encodeURIComponent(issTitle) + "&body=" + encodeURIComponent(issBody);
      }
    }

    function runTexts(texts, presetId) {
      document.querySelectorAll("[data-sample]").forEach(function (b) {
        b.classList.toggle("active", Boolean(presetId && b.dataset.sample === presetId));
      });
      renderStats(engine.analyzeLogs(texts));
    }

    document.querySelectorAll("[data-sample]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.dataset.sample;
        if (engine.SAMPLES[key]) runTexts([engine.SAMPLES[key]], key);
      });
    });

    byId("vkSkipBtn").addEventListener("click", function () {
      if (lastStats) replayChecks(buildCheckItems(lastStats), true);
    });

    byId("paste-toggle").addEventListener("click", function () {
      byId("paste-box").classList.toggle("aud-hidden");
    });
    byId("run-paste").addEventListener("click", function () {
      runTexts([byId("raw-input").value], null);
    });

    function readFiles(fileList) {
      var files = Array.prototype.slice.call(fileList || []);
      if (!files.length) return;
      Promise.all(files.map(function (f) { return f.text(); })).then(function (texts) {
        runTexts(texts, null);
      });
    }
    var filesIn = byId("files");
    var drop = byId("drop");
    filesIn.addEventListener("change", function () { readFiles(filesIn.files); });
    drop.addEventListener("dragover", function (e) { e.preventDefault(); });
    drop.addEventListener("drop", function (e) { e.preventDefault(); readFiles(e.dataTransfer.files); });

    byId("dl-card").addEventListener("click", function () {
      if (!lastStats) return;
      var a = document.createElement("a");
      a.download = "verovo-bill-checkup.png";
      a.href = byId("share-canvas").toDataURL("image/png");
      a.click();
    });

    byId("copy-summary").addEventListener("click", async function () {
      if (!lastStats) return;
      try {
        await navigator.clipboard.writeText(engine.buildShareText(lastStats, lang));
        byId("vkCopyHint").textContent = isEn ? "Copied share summary!" : "已复制晒图文案";
      } catch (_e) {
        byId("vkCopyHint").textContent = isEn ? "Copy manually" : "请手动复制";
      }
      setTimeout(function () { byId("vkCopyHint").textContent = ""; }, 2200);
    });

    byId("vkCopyDispute").addEventListener("click", async function () {
      if (lastStats && lastStats.usageRows === 0) return;
      var txt = "Subject: " + byId("vkDisputeSubj").value + "\n\n" + byId("vkDisputeBody").value;
      try {
        await navigator.clipboard.writeText(txt);
        byId("vkDisputeHint").textContent = isEn ? "Copied dispute draft!" : "已复制复核/外联草稿";
      } catch (_e) {
        byId("vkDisputeHint").textContent = isEn ? "Copy manually" : "请手动复制";
      }
      setTimeout(function () { byId("vkDisputeHint").textContent = ""; }, 2200);
    });

    runTexts([engine.SAMPLES.claude], "claude");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
