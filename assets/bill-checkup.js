/* OVO Lab · Verovo — Zero-Upload 30-Second AI Bill Health Check Engine (Browser-Local)
 * Parses local Claude Code JSONL, Codex rollout JSONL, and OTel GenAI JSON spans
 * strictly inside the browser tab (zero network requests).
 * Generates a high-DPI (1200x630) shareable PNG checkup card with aggregate metrics only
 * — never prints file paths, prompts, or raw payloads onto the card.
 */
(function (root) {
  "use strict";

  // Published Anthropic / OpenAI baseline USD per 1M tokens (2026 reference table).
  // Unknown models stay explicitly UNPROVEN and are never coerced to $0.00.
  var PRICING = {
    "claude-sonnet-4-5": { provider: "anthropic", input: 3.0, output: 15.0, cacheRead: 0.30, cache5m: 3.75, cache1h: 6.0 },
    "claude-sonnet-4": { provider: "anthropic", input: 3.0, output: 15.0, cacheRead: 0.30, cache5m: 3.75, cache1h: 6.0 },
    "claude-opus-4-1": { provider: "anthropic", input: 15.0, output: 75.0, cacheRead: 1.50, cache5m: 18.75, cache1h: 30.0 },
    "claude-opus-4": { provider: "anthropic", input: 15.0, output: 75.0, cacheRead: 1.50, cache5m: 18.75, cache1h: 30.0 },
    "claude-haiku-4-5": { provider: "anthropic", input: 1.0, output: 5.0, cacheRead: 0.10, cache5m: 1.25, cache1h: 2.0 },
    "claude-3-5-sonnet": { provider: "anthropic", input: 3.0, output: 15.0, cacheRead: 0.30, cache5m: 3.75, cache1h: 6.0 },
    "claude-3-7-sonnet": { provider: "anthropic", input: 3.0, output: 15.0, cacheRead: 0.30, cache5m: 3.75, cache1h: 6.0 },
    "gpt-4o": { provider: "openai", input: 2.50, output: 10.0, cacheRead: 1.25 },
    "gpt-4.1": { provider: "openai", input: 2.00, output: 8.0, cacheRead: 0.50 },
    "gpt-5": { provider: "openai", input: 1.25, output: 10.0, cacheRead: 0.125 },
    "o3": { provider: "openai", input: 2.00, output: 8.0, cacheRead: 0.50 },
    "o4-mini": { provider: "openai", input: 1.10, output: 4.40, cacheRead: 0.275 }
  };

  function matchModel(rawModel) {
    if (!rawModel || typeof rawModel !== "string") return null;
    var m = rawModel.toLowerCase().trim();
    var keys = Object.keys(PRICING).sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < keys.length; i++) {
      if (m === keys[i] || m.indexOf(keys[i] + "-") === 0 || m.indexOf("/" + keys[i]) !== -1) {
        return { key: keys[i], rate: PRICING[keys[i]] };
      }
    }
    return null;
  }

  function numOrNull(v) {
    if (v === null || v === undefined || v === "") return null;
    var n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function parseInputText(text) {
    var trimmed = String(text || "").trim();
    if (!trimmed) return { records: [], parseErrors: 0 };
    if (trimmed[0] === "[" || (trimmed[0] === "{" && trimmed.indexOf("\n") !== -1)) {
      try {
        var parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return { records: parsed, parseErrors: 0 };
        if (parsed && Array.isArray(parsed.cases)) return { records: parsed.cases, parseErrors: 0 };
        if (parsed && Array.isArray(parsed.spans)) return { records: parsed.spans, parseErrors: 0 };
        if (parsed && Array.isArray(parsed.resourceSpans)) {
          var flat = [];
          parsed.resourceSpans.forEach(function (rs) {
            (rs.scopeSpans || []).forEach(function (ss) {
              (ss.spans || []).forEach(function (sp) { flat.push(sp); });
            });
          });
          return { records: flat, parseErrors: 0 };
        }
        return { records: [parsed], parseErrors: 0 };
      } catch (_e) {
        // Fall through to JSONL parsing
      }
    }
    var lines = trimmed.split(/\r?\n/);
    var records = [];
    var parseErrors = 0;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      try {
        records.push(JSON.parse(line));
      } catch (_err) {
        parseErrors++;
      }
    }
    return { records: records, parseErrors: parseErrors };
  }

  function extractOtelAttrs(span) {
    var attrs = {};
    if (!span) return attrs;
    if (span.attributes && !Array.isArray(span.attributes)) {
      return span.attributes;
    }
    if (Array.isArray(span.attributes)) {
      span.attributes.forEach(function (item) {
        if (!item || !item.key) return;
        var v = item.value || {};
        attrs[item.key] = v.intValue !== undefined ? Number(v.intValue) :
          (v.doubleValue !== undefined ? Number(v.doubleValue) :
          (v.stringValue !== undefined ? v.stringValue : null));
      });
    }
    return attrs;
  }

  function analyzeLogs(texts) {
    var allRecords = [];
    var parseErrors = 0;
    (Array.isArray(texts) ? texts : [texts]).forEach(function (t) {
      var res = parseInputText(t);
      allRecords = allRecords.concat(res.records);
      parseErrors += res.parseErrors;
    });

    var stats = {
      rowsTotal: allRecords.length,
      parseErrors: parseErrors,
      usageRows: 0,
      reconciledEvents: 0,
      naiveTokens: 0,
      reconciledTokens: 0,
      naiveCostUsd: 0,
      reconciledCostUsd: 0,
      pricedEvents: 0,
      unprovenEvents: 0,
      findings: {
        multiblockDupes: 0,
        multiblockExtraTokens: 0,
        codexReemits: 0,
        codexExtraTokens: 0,
        cache1hMismatchRows: 0,
        cache1hUnderstatedUsd: 0,
        openaiInclusiveTrapRows: 0,
        openaiDoubleChargeUsd: 0,
        missingUsageSpans: 0,
        unknownModelRows: 0
      },
      modelsSeen: {},
      formatsDetected: {}
    };

    var seenMsgIds = {};
    var lastCodexSig = null;

    allRecords.forEach(function (rec) {
      if (!rec || typeof rec !== "object") return;

      // 1) OTel GenAI span shape (including Verovo fixture wrapper {span: {...}})
      var span = rec.span && typeof rec.span === "object" ? rec.span :
        (rec.attributes && (rec.name || rec.span_id) ? rec : null);
      if (span) {
        stats.formatsDetected["OTel GenAI"] = true;
        var attrs = extractOtelAttrs(span);
        var inTok = numOrNull(attrs["gen_ai.usage.input_tokens"]);
        var outTok = numOrNull(attrs["gen_ai.usage.output_tokens"]);
        var modelName = attrs["gen_ai.response.model"] || attrs["gen_ai.request.model"] || "";
        var status = String(span.status || "").toUpperCase();
        if (inTok === null && outTok === null) {
          stats.findings.missingUsageSpans++;
          stats.unprovenEvents++;
          return;
        }
        stats.usageRows++;
        stats.reconciledEvents++;
        var total = (inTok || 0) + (outTok || 0);
        // Check modality subset trap
        var subIn = (numOrNull(attrs["gen_ai.usage.text.input_tokens"]) || 0) +
                    (numOrNull(attrs["gen_ai.usage.image.input_tokens"]) || 0) +
                    (numOrNull(attrs["gen_ai.usage.audio.input_tokens"]) || 0);
        stats.naiveTokens += total + (subIn > 0 ? subIn : 0);
        stats.reconciledTokens += total;
        if (modelName) stats.modelsSeen[modelName] = true;
        var matchedOtel = matchModel(modelName);
        if (matchedOtel) {
          var c = ((inTok || 0) * matchedOtel.rate.input + (outTok || 0) * matchedOtel.rate.output) / 1e6;
          stats.reconciledCostUsd += c;
          stats.naiveCostUsd += c + (subIn > 0 ? (subIn * matchedOtel.rate.input / 1e6) : 0);
          stats.pricedEvents++;
        } else {
          stats.findings.unknownModelRows++;
          stats.unprovenEvents++;
        }
        return;
      }

      // 2) Codex rollout token_count event shape
      var codexPayload = (rec.type === "event_msg" && rec.payload && rec.payload.type === "token_count")
        ? rec.payload : (rec.type === "token_count" ? rec : null);
      if (codexPayload) {
        stats.formatsDetected["Codex Rollout"] = true;
        var info = codexPayload.info || codexPayload;
        var usageObj = info.last_token_usage || info.total_token_usage || codexPayload.usage || null;
        if (!usageObj) {
          stats.findings.missingUsageSpans++;
          stats.unprovenEvents++;
          return;
        }
        var cIn = numOrNull(usageObj.input_tokens) || 0;
        var cCached = numOrNull(usageObj.cached_input_tokens) || numOrNull(usageObj.cached_tokens) || 0;
        var cOut = numOrNull(usageObj.output_tokens) || 0;
        var cTotal = cIn + cOut;
        var sig = JSON.stringify([
          info.total_token_usage ? info.total_token_usage.total_tokens : null,
          cIn, cCached, cOut
        ]);
        stats.usageRows++;
        stats.naiveTokens += cTotal;
        var cModel = codexPayload.model || rec.model || "gpt-5";
        stats.modelsSeen[cModel] = true;
        var cMatch = matchModel(cModel);
        if (lastCodexSig !== null && sig === lastCodexSig) {
          stats.findings.codexReemits++;
          stats.findings.codexExtraTokens += cTotal;
          if (cMatch) {
            stats.naiveCostUsd += (cIn * cMatch.rate.input + cOut * cMatch.rate.output) / 1e6;
          }
          return;
        }
        lastCodexSig = sig;
        stats.reconciledEvents++;
        stats.reconciledTokens += cTotal;
        if (cMatch) {
          var nonCached = Math.max(0, cIn - cCached);
          var exactCost = (nonCached * cMatch.rate.input + cCached * (cMatch.rate.cacheRead || cMatch.rate.input) + cOut * cMatch.rate.output) / 1e6;
          var naiveOpenAiCost = (cIn * cMatch.rate.input + cCached * (cMatch.rate.cacheRead || 0) + cOut * cMatch.rate.output) / 1e6;
          stats.reconciledCostUsd += exactCost;
          stats.naiveCostUsd += naiveOpenAiCost;
          stats.pricedEvents++;
          if (cCached > 0 && naiveOpenAiCost > exactCost) {
            stats.findings.openaiInclusiveTrapRows++;
            stats.findings.openaiDoubleChargeUsd += (naiveOpenAiCost - exactCost);
          }
        } else {
          stats.findings.unknownModelRows++;
          stats.unprovenEvents++;
        }
        return;
      }

      // 3) Claude Code / Anthropic / OpenAI JSONL message shape
      var msg = rec.message && typeof rec.message === "object" ? rec.message : rec;
      var usage = msg.usage || rec.usage || null;
      var msgId = msg.id || rec.message_id || null;
      var model = msg.model || rec.model || "";
      if (!usage) {
        if (rec.error || rec.status === "error" || rec.status === "aborted") {
          stats.findings.missingUsageSpans++;
          stats.unprovenEvents++;
        }
        return;
      }

      var inputTokens = numOrNull(usage.input_tokens !== undefined ? usage.input_tokens : usage.prompt_tokens);
      var outputTokens = numOrNull(usage.output_tokens !== undefined ? usage.output_tokens : usage.completion_tokens);
      var cacheRead = numOrNull(usage.cache_read_input_tokens) ||
        numOrNull(usage.prompt_tokens_details && usage.prompt_tokens_details.cached_tokens) ||
        numOrNull(usage.cached_tokens) || 0;
      var cacheCreate = numOrNull(usage.cache_creation_input_tokens) || 0;
      var cache1h = numOrNull(usage.cache_creation && usage.cache_creation.ephemeral_1h_input_tokens) || 0;
      var cache5m = numOrNull(usage.cache_creation && usage.cache_creation.ephemeral_5m_input_tokens) ||
        Math.max(0, cacheCreate - cache1h);

      if (inputTokens === null && outputTokens === null) {
        stats.findings.missingUsageSpans++;
        stats.unprovenEvents++;
        return;
      }

      var isOpenAi = (usage.prompt_tokens !== undefined) || (model && /^(gpt-|o[134]|chatgpt)/i.test(model));
      stats.formatsDetected[isOpenAi ? "OpenAI Usage JSONL" : "Claude Code JSONL"] = true;
      if (model) stats.modelsSeen[model] = true;

      var rowTokens = (inputTokens || 0) + (outputTokens || 0) + (isOpenAi ? 0 : (cacheRead + cacheCreate));
      stats.usageRows++;
      stats.naiveTokens += rowTokens;

      var matched = matchModel(model);
      var rowExactCost = null;
      var rowNaiveCost = null;
      if (matched) {
        if (matched.rate.provider === "anthropic") {
          rowExactCost = (
            (inputTokens || 0) * matched.rate.input +
            (outputTokens || 0) * matched.rate.output +
            cacheRead * matched.rate.cacheRead +
            cache5m * matched.rate.cache5m +
            cache1h * matched.rate.cache1h
          ) / 1e6;
          // Common bug: pricing 1h cache writes at 1.25x (5m tier) instead of 2.0x
          rowNaiveCost = (
            (inputTokens || 0) * matched.rate.input +
            (outputTokens || 0) * matched.rate.output +
            cacheRead * matched.rate.cacheRead +
            (cache5m + cache1h) * matched.rate.cache5m
          ) / 1e6;
        } else {
          var uncached = Math.max(0, (inputTokens || 0) - cacheRead);
          rowExactCost = (
            uncached * matched.rate.input +
            cacheRead * (matched.rate.cacheRead || matched.rate.input) +
            (outputTokens || 0) * matched.rate.output
          ) / 1e6;
          // Common bug: charging full prompt_tokens PLUS cached_tokens again
          rowNaiveCost = (
            (inputTokens || 0) * matched.rate.input +
            cacheRead * (matched.rate.cacheRead || 0) +
            (outputTokens || 0) * matched.rate.output
          ) / 1e6;
        }
      }

      // Check multi-block duplicate message.id
      if (msgId && seenMsgIds[msgId]) {
        stats.findings.multiblockDupes++;
        stats.findings.multiblockExtraTokens += rowTokens;
        if (rowNaiveCost !== null) stats.naiveCostUsd += rowNaiveCost;
        return;
      }
      if (msgId) seenMsgIds[msgId] = true;

      stats.reconciledEvents++;
      stats.reconciledTokens += rowTokens;
      if (matched) {
        stats.reconciledCostUsd += rowExactCost;
        stats.naiveCostUsd += rowNaiveCost;
        stats.pricedEvents++;
        if (matched.rate.provider === "anthropic" && cache1h > 0) {
          stats.findings.cache1hMismatchRows++;
          stats.findings.cache1hUnderstatedUsd += (rowExactCost - rowNaiveCost);
        }
        if (matched.rate.provider === "openai" && cacheRead > 0 && rowNaiveCost > rowExactCost) {
          stats.findings.openaiInclusiveTrapRows++;
          stats.findings.openaiDoubleChargeUsd += (rowNaiveCost - rowExactCost);
        }
      } else {
        stats.findings.unknownModelRows++;
        stats.unprovenEvents++;
      }
    });

    stats.inflationRatio = stats.reconciledTokens > 0
      ? (stats.naiveTokens / stats.reconciledTokens) : 1.0;

    var bugCount = 0;
    if (stats.findings.multiblockDupes > 0) bugCount++;
    if (stats.findings.codexReemits > 0) bugCount++;
    if (stats.findings.cache1hMismatchRows > 0) bugCount++;
    if (stats.findings.openaiInclusiveTrapRows > 0) bugCount++;
    if (stats.findings.missingUsageSpans > 0) bugCount++;
    stats.triggeredClasses = bugCount;

    if (stats.usageRows === 0 && stats.unprovenEvents === 0) {
      stats.verdict = "EMPTY";
    } else if (bugCount > 0) {
      stats.verdict = "HAZARDS_FOUND";
    } else if (stats.unprovenEvents > 0) {
      stats.verdict = "PARTIAL_UNPROVEN";
    } else {
      stats.verdict = "CLEAN";
    }

    return stats;
  }

  var SAMPLES = {
    claude: [
      { message_id: "msg_01A_demo", block_index: 0, block_type: "thinking", model: "claude-sonnet-4-5-20250929", usage: { input_tokens: 1800, output_tokens: 650, cache_read_input_tokens: 14000, cache_creation_input_tokens: 12000, cache_creation: { ephemeral_5m_input_tokens: 2000, ephemeral_1h_input_tokens: 10000 } } },
      { message_id: "msg_01A_demo", block_index: 1, block_type: "tool_use", model: "claude-sonnet-4-5-20250929", usage: { input_tokens: 1800, output_tokens: 650, cache_read_input_tokens: 14000, cache_creation_input_tokens: 12000, cache_creation: { ephemeral_5m_input_tokens: 2000, ephemeral_1h_input_tokens: 10000 } } },
      { message_id: "msg_01A_demo", block_index: 2, block_type: "text", model: "claude-sonnet-4-5-20250929", usage: { input_tokens: 1800, output_tokens: 650, cache_read_input_tokens: 14000, cache_creation_input_tokens: 12000, cache_creation: { ephemeral_5m_input_tokens: 2000, ephemeral_1h_input_tokens: 10000 } } },
      { message_id: "msg_02B_demo", block_index: 0, block_type: "text", model: "claude-opus-4-1-20250805", usage: { input_tokens: 2400, output_tokens: 1100, cache_read_input_tokens: 25000, cache_creation_input_tokens: 8000, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 8000 } } },
      { message_id: "msg_02B_demo", block_index: 1, block_type: "tool_use", model: "claude-opus-4-1-20250805", usage: { input_tokens: 2400, output_tokens: 1100, cache_read_input_tokens: 25000, cache_creation_input_tokens: 8000, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 8000 } } },
      { status: "aborted", error: "stream_timeout", model: "claude-sonnet-4-5-20250929" }
    ].map(function (r) { return JSON.stringify(r); }).join("\n"),

    codex: [
      { type: "event_msg", model: "gpt-5", payload: { type: "token_count", info: { total_token_usage: { total_tokens: 48200 }, last_token_usage: { input_tokens: 42000, cached_input_tokens: 34000, output_tokens: 6200 } } } },
      { type: "event_msg", model: "gpt-5", payload: { type: "token_count", info: { total_token_usage: { total_tokens: 48200 }, last_token_usage: { input_tokens: 42000, cached_input_tokens: 34000, output_tokens: 6200 } } } },
      { type: "event_msg", model: "gpt-5", payload: { type: "token_count", info: { total_token_usage: { total_tokens: 48200 }, last_token_usage: { input_tokens: 42000, cached_input_tokens: 34000, output_tokens: 6200 } } } },
      { type: "event_msg", model: "gpt-4o", payload: { type: "token_count", info: { total_token_usage: { total_tokens: 65000 }, last_token_usage: { input_tokens: 15000, cached_input_tokens: 11000, output_tokens: 1800 } } } },
      { span: { name: "chat gpt-5", status: "ERROR", attributes: { "gen_ai.request.model": "gpt-5", "gen_ai.usage.input_tokens": null, "gen_ai.usage.output_tokens": null } } }
    ].map(function (r) { return JSON.stringify(r); }).join("\n"),

    openaiCache: [
      { model: "gpt-4o", usage: { prompt_tokens: 48000, completion_tokens: 3400, prompt_tokens_details: { cached_tokens: 41000 } } },
      { model: "gpt-4.1", usage: { prompt_tokens: 62000, completion_tokens: 4100, prompt_tokens_details: { cached_tokens: 55000 } } },
      { model: "o3", usage: { prompt_tokens: 28000, completion_tokens: 2200, prompt_tokens_details: { cached_tokens: 22000 } } }
    ].map(function (r) { return JSON.stringify(r); }).join("\n"),

    otelUnproven: [
      { span: { name: "chat claude-sonnet-4-5", status: "ERROR", attributes: { "gen_ai.request.model": "claude-sonnet-4-5", "gen_ai.usage.input_tokens": null, "gen_ai.usage.output_tokens": null } } },
      { span: { name: "chat internal-custom-v9", status: "OK", attributes: { "gen_ai.request.model": "internal-custom-v9", "gen_ai.usage.input_tokens": 18500, "gen_ai.usage.output_tokens": 4200 } } },
      { span: { name: "chat gpt-5", status: "OK", attributes: { "gen_ai.request.model": "gpt-5", "gen_ai.usage.input_tokens": 14000, "gen_ai.usage.output_tokens": 1900 } } }
    ].map(function (r) { return JSON.stringify(r); }).join("\n"),

    clean: [
      { message_id: "msg_clean_01", model: "claude-sonnet-4-5-20250929", usage: { input_tokens: 1200, output_tokens: 450, cache_read_input_tokens: 6000, cache_creation_input_tokens: 1000, cache_creation: { ephemeral_5m_input_tokens: 1000, ephemeral_1h_input_tokens: 0 } } },
      { message_id: "msg_clean_02", model: "claude-haiku-4-5-20251001", usage: { input_tokens: 800, output_tokens: 210, cache_read_input_tokens: 2000, cache_creation_input_tokens: 0 } }
    ].map(function (r) { return JSON.stringify(r); }).join("\n")
  };

  function fmtInt(n) { return Math.round(Number(n || 0)).toLocaleString("en-US"); }
  function fmtUsd(n) { return "$" + Number(n || 0).toFixed(4); }

  function drawShareCard(canvas, stats, lang) {
    var ctx = canvas.getContext("2d");
    var W = 1200, H = 630;
    canvas.width = W;
    canvas.height = H;
    var isZh = lang === "zh";

    // Obsidian background (Instrumental Futurism v2)
    ctx.fillStyle = "#0C0E0D";
    ctx.fillRect(0, 0, W, H);

    // Subtle grid lines
    ctx.strokeStyle = "rgba(137, 145, 139, 0.12)";
    ctx.lineWidth = 1;
    for (var x = 60; x < W; x += 60) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (var y = 60; y < H; y += 60) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Top phosphor accent line
    ctx.fillStyle = stats.triggeredClasses > 0 ? "#EF714B" : "#C5ED70";
    ctx.fillRect(0, 0, W, 6);

    // Header kicker
    ctx.fillStyle = "#C5ED70";
    ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("OVO LAB · VEROVO · ZERO-UPLOAD BILL HEALTH CHECK", 56, 62);

    // Privacy stamp pill
    ctx.fillStyle = "rgba(197, 237, 112, 0.12)";
    ctx.fillRect(830, 36, 314, 36);
    ctx.strokeStyle = "rgba(197, 237, 112, 0.45)";
    ctx.strokeRect(830, 36, 314, 36);
    ctx.fillStyle = "#C5ED70";
    ctx.font = "600 14px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("100% LOCAL · NO PROMPTS OR PATHS", 846, 59);

    // Headline
    ctx.fillStyle = "#F5F6F1";
    ctx.font = "700 40px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
    var title = stats.triggeredClasses > 0
      ? (isZh ? "检出 " + stats.triggeredClasses + " 类常见 AI 计费误差风险" : stats.triggeredClasses + " AI Billing Hazard Class" + (stats.triggeredClasses > 1 ? "es" : "") + " Detected")
      : (isZh ? "本批日志未检出已知计费陷阱" : "No Known Billing Hazards Detected");
    ctx.fillText(title, 56, 134);

    // 4 Metric tiles
    var tiles = [
      {
        k: isZh ? "朴素累加 vs 核清 Token" : "NAIVE VS RECONCILED TOKENS",
        v: stats.inflationRatio.toFixed(2) + "x",
        sub: fmtInt(stats.naiveTokens) + " → " + fmtInt(stats.reconciledTokens),
        color: stats.inflationRatio > 1.05 ? "#EF714B" : "#C5ED70"
      },
      {
        k: isZh ? "重复消息 / 重复事件" : "DUPLICATE / RE-EMIT ROWS",
        v: String(stats.findings.multiblockDupes + stats.findings.codexReemits),
        sub: isZh ? "多块消息 + Codex 重发" : "multi-block + Codex re-emits",
        color: (stats.findings.multiblockDupes + stats.findings.codexReemits) > 0 ? "#EF714B" : "#F5F6F1"
      },
      {
        k: isZh ? "缓存计价陷阱行数" : "CACHE PRICING TRAPS",
        v: String(stats.findings.cache1hMismatchRows + stats.findings.openaiInclusiveTrapRows),
        sub: isZh ? "1h 2.0x / OpenAI 包含式缓存" : "1h 2.0x / OpenAI inclusive cache",
        color: (stats.findings.cache1hMismatchRows + stats.findings.openaiInclusiveTrapRows) > 0 ? "#EF714B" : "#F5F6F1"
      },
      {
        k: isZh ? "UNPROVEN（未臆造为 $0）" : "UNPROVEN (NOT COERCED TO $0)",
        v: String(stats.unprovenEvents),
        sub: isZh ? "缺失用量 / 未知模型单价" : "missing usage / unknown model",
        color: stats.unprovenEvents > 0 ? "#F2C94C" : "#C5ED70"
      }
    ];

    tiles.forEach(function (t, idx) {
      var tx = 56 + idx * 276;
      var ty = 178;
      ctx.fillStyle = "#161917";
      ctx.fillRect(tx, ty, 260, 176);
      ctx.strokeStyle = "rgba(232, 233, 226, 0.16)";
      ctx.strokeRect(tx, ty, 260, 176);

      ctx.fillStyle = "#89918B";
      ctx.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(t.k, tx + 18, ty + 34);

      ctx.fillStyle = t.color;
      ctx.font = "700 44px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(t.v, tx + 18, ty + 106);

      ctx.fillStyle = "#B8BEB9";
      ctx.font = "400 14px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
      ctx.fillText(t.sub, tx + 18, ty + 148);
    });

    // Cost comparison bar
    ctx.fillStyle = "#161917";
    ctx.fillRect(56, 386, 1088, 126);
    ctx.strokeStyle = "rgba(232, 233, 226, 0.16)";
    ctx.strokeRect(56, 386, 1088, 126);

    ctx.fillStyle = "#89918B";
    ctx.font = "600 15px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(
      isZh
        ? "已定价事件核对（仅供参考；未知单价行保持 UNPROVEN）"
        : "PRICED EVENTS RECONCILIATION (REFERENCE RATES; UNKNOWN ROWS STAY UNPROVEN)",
      80, 422
    );

    ctx.fillStyle = "#F5F6F1";
    ctx.font = "700 30px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(
      (isZh ? "朴素估算: " : "Naive tracker: ") + fmtUsd(stats.naiveCostUsd) +
      "    →    " +
      (isZh ? "Verovo 核清: " : "Verovo reconciled: ") + fmtUsd(stats.reconciledCostUsd),
      80, 474
    );

    // Footer
    ctx.fillStyle = "#89918B";
    ctx.font = "500 16px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("Try on your own logs (zero upload): roy-tong.github.io/ovo/checkup/  ·  github.com/roy-tong/Verovo", 56, 580);
  }

  function buildShareText(stats, lang) {
    if (lang === "zh") {
      return "刚用 Verovo 零上传浏览器体检工具跑了一下本机 AI Coding 日志：\n" +
        "• 朴素累加 vs 核清倍率：" + stats.inflationRatio.toFixed(2) + "x（" + fmtInt(stats.naiveTokens) + " → " + fmtInt(stats.reconciledTokens) + " tokens）\n" +
        "• 重复块/重发事件：" + (stats.findings.multiblockDupes + stats.findings.codexReemits) + " 行｜缓存计价陷阱：" + (stats.findings.cache1hMismatchRows + stats.findings.openaiInclusiveTrapRows) + " 行｜UNPROVEN 未臆造为 $0：" + stats.unprovenEvents + " 行\n" +
        "30 秒本地自查（不上传任何日志）：https://roy-tong.github.io/ovo/checkup/ · GitHub: https://github.com/roy-tong/Verovo";
    }
    return "Just ran my local AI coding logs through Verovo's zero-upload browser Bill Health Check:\n" +
      "• Naive vs reconciled ratio: " + stats.inflationRatio.toFixed(2) + "x (" + fmtInt(stats.naiveTokens) + " → " + fmtInt(stats.reconciledTokens) + " tokens)\n" +
      "• Duplicate/re-emit rows: " + (stats.findings.multiblockDupes + stats.findings.codexReemits) +
      " | Cache traps: " + (stats.findings.cache1hMismatchRows + stats.findings.openaiInclusiveTrapRows) +
      " | UNPROVEN (not coerced to $0): " + stats.unprovenEvents + "\n" +
      "Check yours in 30s locally: https://roy-tong.github.io/ovo/checkup/en.html · https://github.com/roy-tong/Verovo";
  }

  function computeHygieneScore(stats) {
    var score = 100;
    if (stats.findings.multiblockDupes > 0) score -= 28;
    if (stats.findings.codexReemits > 0) score -= 24;
    if (stats.findings.cache1hMismatchRows > 0) score -= 18;
    if (stats.findings.openaiInclusiveTrapRows > 0) score -= 16;
    if (stats.findings.missingUsageSpans > 0) score -= 14;
    if (stats.findings.unknownModelRows > 0) score -= 8;
    return Math.max(0, score);
  }

  function buildDisputeDraft(stats, lang) {
    var score = computeHygieneScore(stats);
    var dupes = stats.findings.multiblockDupes + stats.findings.codexReemits;
    var caches = stats.findings.cache1hMismatchRows + stats.findings.openaiInclusiveTrapRows;
    if (lang === "zh") {
      return {
        subject: "AI 用量账单复核申请（Verovo 离线体检分 " + score + "/100 · 膨胀倍率 " + stats.inflationRatio.toFixed(2) + "x）",
        body: "你好，\n\n我们使用开源离线工具 Verovo 对本周期 AI Coding / Agent 日志进行了零上传复算，发现账单统计健康分为 " + score + "/100（< 75 警戒线）：\n" +
          "- 朴素累加 vs 核清倍率：" + stats.inflationRatio.toFixed(2) + "x（" + fmtInt(stats.naiveTokens) + " → " + fmtInt(stats.reconciledTokens) + " tokens）\n" +
          "- 重复多块/重发事件：" + dupes + " 行\n" +
          "- 缓存计价陷阱：" + caches + " 行（1h 写入 / OpenAI 包含式缓存）\n" +
          "- UNPROVEN 未盲补 $0 行：" + stats.unprovenEvents + " 行\n" +
          "- 已定价参考费用：朴素 " + fmtUsd(stats.naiveCostUsd) + " → 核清 " + fmtUsd(stats.reconciledCostUsd) + "\n\n" +
          "请协助按去重后的真实事件粒度复核账单，并保留缺失用量行的独立审计口径。\n复核工具（免登录零上传）：https://roy-tong.github.io/ovo/verovo-check/"
      };
    }
    return {
      subject: "AI usage reconciliation review (Verovo hygiene " + score + "/100 · " + stats.inflationRatio.toFixed(2) + "x naive inflation)",
      body: "Hi team,\n\nWe ran a local zero-upload reconciliation with Verovo on this period's AI coding / agent telemetry and scored " + score + "/100:\n" +
        "- Naive vs reconciled ratio: " + stats.inflationRatio.toFixed(2) + "x (" + fmtInt(stats.naiveTokens) + " -> " + fmtInt(stats.reconciledTokens) + " tokens)\n" +
        "- Duplicate / re-emitted rows: " + dupes + "\n" +
        "- Cache-tier traps (1h 2.0x / OpenAI inclusive): " + caches + "\n" +
        "- UNPROVEN rows (never coerced to $0.00): " + stats.unprovenEvents + "\n" +
        "- Priced reference delta: naive " + fmtUsd(stats.naiveCostUsd) + " -> reconciled " + fmtUsd(stats.reconciledCostUsd) + "\n\n" +
        "Please reconcile the invoice against deduplicated event records and keep missing-usage spans explicitly marked UNPROVEN.\nZero-upload browser checkup: https://roy-tong.github.io/ovo/verovo-check/en.html"
    };
  }

  root.VerovoBillCheckup = {
    analyzeLogs: analyzeLogs,
    drawShareCard: drawShareCard,
    buildShareText: buildShareText,
    computeHygieneScore: computeHygieneScore,
    buildDisputeDraft: buildDisputeDraft,
    SAMPLES: SAMPLES,
    fmtInt: fmtInt,
    fmtUsd: fmtUsd
  };
})(typeof window !== "undefined" ? window : globalThis);
