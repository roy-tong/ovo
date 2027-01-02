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
    var parts = rawModel.toLowerCase().trim().split("/");
    var seg = (parts[parts.length - 1] || "").trim();
    if (!seg) return null;
    var keys = Object.keys(PRICING).sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      if (seg === key) return { key: key, rate: PRICING[key] };
      if (seg.indexOf(key) === 0) {
        var suffix = seg.slice(key.length);
        if (/^-\d{8}$/.test(suffix) || /^-\d{4}-\d{2}-\d{2}$/.test(suffix)) {
          return { key: key, rate: PRICING[key] };
        }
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

  function stableSerialize(val, omitKey) {
    if (val === null || typeof val !== "object") return JSON.stringify(val === undefined ? null : val);
    if (Array.isArray(val)) {
      return "[" + val.map(function (v) { return stableSerialize(v, omitKey); }).join(",") + "]";
    }
    var keys = Object.keys(val).filter(function (k) { return k !== omitKey && val[k] !== undefined; }).sort();
    return "{" + keys.map(function (k) { return JSON.stringify(k) + ":" + stableSerialize(val[k], omitKey); }).join(",") + "}";
  }

  function codexSessionId(rec, codexPayload) {
    var sid = rec.session_id || rec.thread_id || codexPayload.session_id || codexPayload.thread_id ||
      (rec.payload && (rec.payload.session_id || rec.payload.thread_id)) || null;
    return sid ? String(sid) : null;
  }

  function codexCumTotal(info) {
    if (!info || !info.total_token_usage || typeof info.total_token_usage !== "object") return null;
    var ttu = info.total_token_usage;
    var tot = numOrNull(ttu.total_tokens);
    if (tot !== null) return tot;
    var inT = numOrNull(ttu.input_tokens);
    var outT = numOrNull(ttu.output_tokens);
    return (inT !== null || outT !== null) ? ((inT || 0) + (outT || 0)) : null;
  }

  function lastUsageSignature(lastU) {
    if (!lastU || typeof lastU !== "object") return null;
    return stableSerialize({
      input_tokens: numOrNull(lastU.input_tokens),
      output_tokens: numOrNull(lastU.output_tokens),
      cached_input_tokens: numOrNull(lastU.cached_input_tokens !== undefined ? lastU.cached_input_tokens : lastU.cached_tokens)
    });
  }

  // Supported Codex reconciliation boundary:
  // - Scope: state is kept per input file, or per explicit session_id / thread_id when present
  //   (a shared explicit session id may span files). Separate files never share previous-row state
  //   unless they carry the same explicit session id.
  // - With last_token_usage: count last_token_usage per distinct turn. Consecutive rows in the same
  //   scope dedupe ONLY when both report a finite total_token_usage.total_tokens and that cumulative
  //   total is unchanged AND last usage amounts match (ignores sibling rate_limits). Unchanged
  //   cumulative with differing last usage is a usage conflict: flagged UNPROVEN/ambiguous and never
  //   added to reconciled tokens or price. Equal last usage alone never proves a re-emit.
  // - Cumulative-only (total_token_usage without last_token_usage): in a single file (or explicit
  //   session id) monotonic sequence, sum deltas from baseline 0 for the first snapshot (100 -> 200 = 200).
  //   Baseline input/output counters track cumulative input_tokens/output_tokens (including after a
  //   last_token_usage turn that reported cumulative totals) so mixed turn/snapshot sequences do not
  //   re-count cumulative input. Price is computed only when both cumulative input and output deltas
  //   are known and non-negative; otherwise delta tokens stay in reconciledTokens as UNPROVEN with
  //   missingTokenSplitRows incremented. Negative input/output deltas while total increases are
  //   treated as usage conflicts. A cumulative drop (cum < previous) starts a new session epoch from
  //   reset baseline 0 (never sums pre-reset totals). Cumulative-only rows across multiple files
  //   without a shared explicit session id have ambiguous baseline/order: tokens are kept in
  //   reconciledTokens but rows are marked UNPROVEN (unprovenEvents, ambiguousUsageRows).
  function analyzeLogs(texts, options) {
    options = options || {};
    var assumedModel = typeof options.assumedModel === "string" ? options.assumedModel.trim() : "";
    var inputList = Array.isArray(texts) ? texts : [texts];
    var parsedFiles = inputList.map(function (t) { return parseInputText(t); });
    var fileCount = parsedFiles.length;
    var rowsTotal = 0;
    var parseErrors = 0;
    parsedFiles.forEach(function (pf) {
      rowsTotal += pf.records.length;
      parseErrors += pf.parseErrors;
    });

    var stats = {
      rowsTotal: rowsTotal,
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
        unknownModelRows: 0,
        ambiguousUsageRows: 0,
        missingTokenSplitRows: 0,
        usageConflictRows: 0
      },
      modelsSeen: {},
      formatsDetected: {}
    };

    var seenMsgIds = {};
    var codexScopes = {};

    function priceCodex(cIn, cCached, cOut, cModel, isAssumed) {
      var cMatch = cModel ? matchModel(cModel) : null;
      if (!cMatch) {
        stats.findings.unknownModelRows++;
        stats.unprovenEvents++;
        return;
      }
      var nonCached = Math.max(0, cIn - cCached);
      var exactCost = (nonCached * cMatch.rate.input + cCached * (cMatch.rate.cacheRead || cMatch.rate.input) + cOut * cMatch.rate.output) / 1e6;
      var naiveOpenAiCost = (cIn * cMatch.rate.input + cCached * (cMatch.rate.cacheRead || 0) + cOut * cMatch.rate.output) / 1e6;
      stats.reconciledCostUsd += exactCost;
      stats.naiveCostUsd += naiveOpenAiCost;
      if (isAssumed) {
        stats.unprovenEvents++;
        return;
      }
      stats.pricedEvents++;
      if (cCached > 0 && naiveOpenAiCost > exactCost) {
        stats.findings.openaiInclusiveTrapRows++;
        stats.findings.openaiDoubleChargeUsd += (naiveOpenAiCost - exactCost);
      }
    }

    parsedFiles.forEach(function (pf, fileIdx) {
      pf.records.forEach(function (rec) {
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
        var matchedOtel = modelName ? matchModel(modelName) : null;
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
        var lastU = info.last_token_usage || codexPayload.usage || null;
        var ttu = info.total_token_usage && typeof info.total_token_usage === "object" ? info.total_token_usage : null;
        var cumTotal = codexCumTotal(info);
        var sid = codexSessionId(rec, codexPayload);
        var scopeKey = sid ? ("sid:" + sid) : ("file:" + fileIdx);
        var scope = codexScopes[scopeKey];
        if (!scope) {
          scope = codexScopes[scopeKey] = { prevCum: null, prevIn: null, prevOut: null, prevLastUsageSig: null };
        }
        var realModel = codexPayload.model || rec.model || "";
        var cModel = realModel || assumedModel;
        var isAssumedModel = !realModel && Boolean(assumedModel);
        var cMatchModel = cModel ? matchModel(cModel) : null;
        if (cModel && cMatchModel) stats.modelsSeen[cModel] = true;

        if (lastU) {
          // Distinct-turn mode: last_token_usage is authoritative per turn.
          var luIn = numOrNull(lastU.input_tokens);
          var luOut = numOrNull(lastU.output_tokens);
          var luTot = numOrNull(lastU.total_tokens);
          if (luIn === null && luOut === null && luTot === null) {
            stats.findings.missingUsageSpans++;
            stats.unprovenEvents++;
            if (cumTotal !== null) scope.prevCum = cumTotal;
            scope.prevIn = ttu ? numOrNull(ttu.input_tokens) : null;
            scope.prevOut = ttu ? numOrNull(ttu.output_tokens) : null;
            scope.prevLastUsageSig = lastUsageSignature(lastU);
            return;
          }
          var lcIn = luIn || 0;
          var lcOut = luOut || 0;
          var lcCached = numOrNull(lastU.cached_input_tokens) || numOrNull(lastU.cached_tokens) || 0;
          var lcTotal = (luIn !== null || luOut !== null) ? (lcIn + lcOut) : luTot;
          var lastSig = lastUsageSignature(lastU);
          // Re-emit requires unchanged cumulative total AND matching last usage amounts.
          // Unchanged cumulative with conflicting last usage is ambiguous/conflict, never priced.
          var cumUnchanged = (cumTotal !== null && scope.prevCum !== null && cumTotal === scope.prevCum);
          var isReemit = cumUnchanged && lastSig !== null && lastSig === scope.prevLastUsageSig;
          var isConflict = cumUnchanged && !isReemit;
          stats.usageRows++;
          if (isReemit) {
            stats.naiveTokens += lcTotal;
            stats.findings.codexReemits++;
            stats.findings.codexExtraTokens += lcTotal;
            if (cMatchModel) {
              stats.naiveCostUsd += (lcIn * cMatchModel.rate.input + lcCached * (cMatchModel.rate.cacheRead || 0) + lcOut * cMatchModel.rate.output) / 1e6;
            }
            return;
          }
          if (isConflict) {
            stats.naiveTokens += lcTotal;
            stats.findings.usageConflictRows++;
            stats.findings.ambiguousUsageRows++;
            stats.unprovenEvents++;
            return;
          }
          stats.naiveTokens += lcTotal;
          stats.reconciledEvents++;
          stats.reconciledTokens += lcTotal;
          if (luIn === null && luOut === null) {
            stats.findings.missingTokenSplitRows++;
            stats.unprovenEvents++;
          } else {
            priceCodex(lcIn, lcCached, lcOut, cModel, isAssumedModel);
          }
          if (cumTotal !== null) scope.prevCum = cumTotal;
          scope.prevIn = ttu ? numOrNull(ttu.input_tokens) : null;
          scope.prevOut = ttu ? numOrNull(ttu.output_tokens) : null;
          scope.prevLastUsageSig = lastSig;
          return;
        }

        if (!ttu || cumTotal === null) {
          stats.findings.missingUsageSpans++;
          stats.unprovenEvents++;
          return;
        }

        // Cumulative-only mode: sum deltas inside a file/session epoch starting from baseline 0.
        var tIn = numOrNull(ttu.input_tokens);
        var tOut = numOrNull(ttu.output_tokens);
        var dTotal, dIn, dOut;
        var isFirstOrReset = (scope.prevCum === null || cumTotal < scope.prevCum);
        if (isFirstOrReset) {
          dTotal = cumTotal;
          dIn = tIn;
          dOut = tOut;
        } else {
          dTotal = cumTotal - scope.prevCum;
          dIn = (tIn !== null && scope.prevIn !== null) ? (tIn - scope.prevIn) : null;
          dOut = (tOut !== null && scope.prevOut !== null) ? (tOut - scope.prevOut) : null;
        }
        var negSplitDelta = !isFirstOrReset && dTotal > 0 &&
          ((dIn !== null && dIn < 0) || (dOut !== null && dOut < 0));
        scope.prevCum = cumTotal;
        scope.prevIn = tIn;
        scope.prevOut = tOut;
        scope.prevLastUsageSig = null;

        stats.usageRows++;
        stats.naiveTokens += dTotal;
        if (negSplitDelta) {
          stats.findings.usageConflictRows++;
          stats.findings.ambiguousUsageRows++;
          stats.unprovenEvents++;
          return;
        }
        stats.reconciledEvents++;
        stats.reconciledTokens += dTotal;

        if (fileCount > 1 && !sid) {
          // Cross-file cumulative-only without shared session id: ordering/baseline ambiguous.
          stats.findings.ambiguousUsageRows++;
          stats.unprovenEvents++;
          if (dTotal > 0 && (dIn === null || dOut === null)) stats.findings.missingTokenSplitRows++;
          return;
        }
        if (dTotal > 0) {
          if (dIn === null || dOut === null) {
            stats.findings.missingTokenSplitRows++;
            stats.unprovenEvents++;
          } else {
            priceCodex(dIn, 0, dOut, cModel, isAssumedModel);
          }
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
    });

    stats.unknownModelRows = stats.findings.unknownModelRows;
    stats.codexReemits = stats.findings.codexReemits;
    stats.ambiguousRows = stats.findings.ambiguousUsageRows;
    stats.missingTokenSplitRows = stats.findings.missingTokenSplitRows;
    stats.usageConflictRows = stats.findings.usageConflictRows;

    stats.inflationRatio = stats.reconciledTokens > 0
      ? (stats.naiveTokens / stats.reconciledTokens) : 1.0;

    var bugCount = 0;
    if (stats.findings.multiblockDupes > 0) bugCount++;
    if (stats.findings.codexReemits > 0) bugCount++;
    if (stats.findings.cache1hMismatchRows > 0) bugCount++;
    if (stats.findings.openaiInclusiveTrapRows > 0) bugCount++;
    if (stats.findings.missingUsageSpans > 0) bugCount++;
    stats.triggeredClasses = bugCount;

    if (stats.usageRows === 0) {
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

    var isEmpty = !stats || stats.usageRows === 0;
    var hasUnproven = !isEmpty && stats.unprovenEvents > 0;

    // Top phosphor accent line
    ctx.fillStyle = isEmpty || hasUnproven ? "#F2C94C" : (stats.triggeredClasses > 0 ? "#EF714B" : "#C5ED70");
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
    var title;
    if (isEmpty) {
      title = isZh ? "无法核验：未识别到有效用量记录" : "NO USAGE RECORDS RECOGNIZED (UNVERIFIED)";
    } else if (stats.triggeredClasses > 0) {
      title = isZh ? "检出 " + stats.triggeredClasses + " 类常见 AI 计费日志风险（非账单结论）"
        : stats.triggeredClasses + " Log Accounting Risk Class" + (stats.triggeredClasses > 1 ? "es" : "") + " Detected";
    } else if (hasUnproven) {
      title = isZh ? "存在未证实项（UNPROVEN）· 价格或用量未完全核实"
        : "UNPROVEN ITEMS PRESENT — USAGE OR PRICE UNVERIFIED";
    } else {
      title = isZh ? "未检出已知日志计费陷阱（非付款通过）" : "No Known Log Traps (Not Invoice Approval)";
    }
    ctx.fillText(title, 56, 134);

    // 4 Metric tiles
    var tiles = [
      {
        k: isZh ? "朴素累加 vs 核清 Token" : "NAIVE VS RECONCILED TOKENS",
        v: isEmpty ? "—" : (stats.inflationRatio.toFixed(2) + "x"),
        sub: isEmpty
          ? (isZh ? ("解析 " + stats.rowsTotal + " 行 · 有效用量 0 行") : (stats.rowsTotal + " rows parsed · 0 usable usage"))
          : (fmtInt(stats.naiveTokens) + " → " + fmtInt(stats.reconciledTokens)),
        color: isEmpty ? "#F2C94C" : (stats.inflationRatio > 1.05 ? "#EF714B" : "#F5F6F1")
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
        color: stats.unprovenEvents > 0 ? "#F2C94C" : "#F5F6F1"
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
    var vm = buildViewModel(stats, lang);
    var isZh = lang === "zh";
    if (vm.isEmpty) {
      return isZh
        ? "用 Verovo 零上传工具检查本机 AI Coding 日志：解析 " + stats.rowsTotal + " 行，未识别到有效用量记录，结果无法核验（NO USAGE / UNVERIFIED）。\n边界：日志工具不作付款或续约判断。\nhttps://roy-tong.github.io/ovo/checkup/ · GitHub: https://github.com/roy-tong/Verovo"
        : "Checked local AI coding logs with Verovo (zero upload): " + stats.rowsTotal + " rows parsed, no usable usage records recognized — insufficient data to verify (NO USAGE / UNVERIFIED).\nBoundary: log patterns never approve or reject a payment.\nhttps://roy-tong.github.io/ovo/checkup/en.html · GitHub: https://github.com/roy-tong/Verovo";
    }
    if (lang === "zh") {
      return "刚用 Verovo 零上传浏览器工具检查了本机 AI Coding 日志模式（非账单/付款核验结论）：\n" +
        "• 状态：" + (stats.unprovenEvents > 0 ? "存在 UNPROVEN 未证实项 " + stats.unprovenEvents + " 行" : (stats.triggeredClasses > 0 ? "检出 " + stats.triggeredClasses + " 类日志计费风险" : "未检出已知日志计费陷阱（非付款通过）")) + "\n" +
        "• 朴素累加 vs 核清倍率：" + stats.inflationRatio.toFixed(2) + "x（" + fmtInt(stats.naiveTokens) + " → " + fmtInt(stats.reconciledTokens) + " tokens）\n" +
        "• 重复块/重发事件：" + (stats.findings.multiblockDupes + stats.findings.codexReemits) + " 行｜缓存计价陷阱：" + (stats.findings.cache1hMismatchRows + stats.findings.openaiInclusiveTrapRows) + " 行｜UNPROVEN：" + stats.unprovenEvents + " 行\n" +
        "本地自查（不上传日志）：https://roy-tong.github.io/ovo/checkup/ · GitHub: https://github.com/roy-tong/Verovo";
    }
    return "Checked my local AI coding log patterns with Verovo's zero-upload tool (not an invoice/payment verdict):\n" +
      "• State: " + (stats.unprovenEvents > 0 ? "UNPROVEN items (" + stats.unprovenEvents + " rows)" : (stats.triggeredClasses > 0 ? stats.triggeredClasses + " log accounting risk classes" : "No known log traps detected (not invoice approval)")) + "\n" +
      "• Naive vs reconciled ratio: " + stats.inflationRatio.toFixed(2) + "x (" + fmtInt(stats.naiveTokens) + " → " + fmtInt(stats.reconciledTokens) + " tokens)\n" +
      "• Duplicate/re-emit rows: " + (stats.findings.multiblockDupes + stats.findings.codexReemits) +
      " | Cache traps: " + (stats.findings.cache1hMismatchRows + stats.findings.openaiInclusiveTrapRows) +
      " | UNPROVEN: " + stats.unprovenEvents + "\n" +
      "Check locally: https://roy-tong.github.io/ovo/checkup/en.html · https://github.com/roy-tong/Verovo";
  }

  function computeHygieneScore(stats) {
    if (!stats || stats.usageRows === 0) return null;
    var score = 100;
    if (stats.findings.multiblockDupes > 0) score -= 28;
    if (stats.findings.codexReemits > 0) score -= 24;
    if (stats.findings.cache1hMismatchRows > 0) score -= 18;
    if (stats.findings.openaiInclusiveTrapRows > 0) score -= 16;
    if (stats.findings.missingUsageSpans > 0) score -= 14;
    if (stats.findings.unknownModelRows > 0) score -= 8;
    if (stats.findings.ambiguousUsageRows > 0) score -= Math.min(20, stats.findings.ambiguousUsageRows * 5);
    if (stats.findings.missingTokenSplitRows > 0) score -= Math.min(20, stats.findings.missingTokenSplitRows * 6);
    if (stats.findings.usageConflictRows > 0) score -= Math.min(24, stats.findings.usageConflictRows * 10);
    return Math.max(0, score);
  }

  function buildViewModel(stats, lang) {
    var isEn = lang === "en";
    var isEmpty = !stats || stats.usageRows === 0;
    var verdict = isEmpty ? "EMPTY" : stats.verdict;
    var score = isEmpty ? null : computeHygieneScore(stats);
    var boundaryNote = isEn
      ? "Boundary: this checkup inspects local log patterns only. Payment or renewal decisions require contract terms, the provider's official invoice, and delivery acceptance evidence."
      : "边界说明：本工具仅检查本机日志的重复记录与计价字段模式；付款或续约决策须核对合同条款、供应商正式账单与交付验收证据。";
    var bannerClass, bannerText, scoreNote, disputeEnabled = true;

    if (isEmpty) {
      bannerClass = "warn";
      disputeEnabled = false;
      bannerText = isEn
        ? "Insufficient usage data — Unable to verify (NO_USAGE / EMPTY): parsed " + stats.rowsTotal + " rows, recognized 0 usable usage records" + (stats.parseErrors ? " (" + stats.parseErrors + " parse errors)" : "") + ". No score or billing finding is issued."
        : "无法核验（NO_USAGE / EMPTY）：解析了 " + stats.rowsTotal + " 行记录，仅识别出 0 行有效用量记录" + (stats.parseErrors ? "（" + stats.parseErrors + " 行解析失败）" : "") + "。不生成通过评分或计费结论。";
      scoreNote = isEn ? ("Parsed " + stats.rowsTotal + " · usable usage 0") : ("解析 " + stats.rowsTotal + " 行 · 有效用量 0 行");
    } else if (verdict === "PARTIAL_UNPROVEN" || stats.unprovenEvents > 0 || stats.findings.usageConflictRows > 0 || stats.findings.ambiguousUsageRows > 0) {
      bannerClass = "warn";
      var unknownRateN = stats.findings.unknownModelRows || 0;
      var missingSplitN = stats.findings.missingTokenSplitRows || 0;
      var missingAllN = (stats.findings.missingUsageSpans || 0) + missingSplitN;
      var conflictN = stats.findings.usageConflictRows || 0;
      var ambiguousN = stats.findings.ambiguousUsageRows || 0;
      bannerText = isEn
        ? "UNPROVEN items — price or usage not fully verified: " + stats.unprovenEvents + " UNPROVEN rows (unknown model price: " + unknownRateN + ", missing usage/token split: " + missingAllN + ", usage conflicts: " + conflictN + (ambiguousN ? ", ambiguous baseline/order rows: " + ambiguousN : "") + ")" +
          (stats.triggeredClasses > 0 ? "; also detected " + stats.triggeredClasses + " log trap class(es)." : ". Review these items before drawing any billing conclusion.")
        : "存在未证实项（UNPROVEN）——价格或用量未完全核实：" + stats.unprovenEvents + " 行 UNPROVEN（未知模型单价 " + unknownRateN + "、缺失用量或 token 拆分 " + missingAllN + "、用量冲突 " + conflictN + " 行" + (ambiguousN ? "、基线/顺序不明 " + ambiguousN + " 行" : "") + "）" +
          (stats.triggeredClasses > 0 ? "，另检出 " + stats.triggeredClasses + " 类日志风险" : "。核实前不能得出账单结论");
      scoreNote = isEn ? "Reference score only · UNPROVEN present" : "仅供参考 · 含未证实项，不作通过判断";
    } else if (verdict === "HAZARDS_FOUND") {
      bannerClass = "bad";
      bannerText = isEn
        ? "Detected " + stats.triggeredClasses + " log accounting risk class(es) (" + stats.inflationRatio.toFixed(2) + "x naive vs reconciled). Inspect expanded BAD items; this is a log-hygiene signal, not proof of invoice overcharge."
        : "检出 " + stats.triggeredClasses + " 类日志计费模式风险（朴素/核清倍率 " + stats.inflationRatio.toFixed(2) + "×）。请查看展开的 BAD 项；这是日志模式信号，不等于账单多收结论。";
      scoreNote = isEn ? "Log-pattern reference only · risks found" : "日志模式参考分 · 检出风险";
    } else {
      bannerClass = "ok";
      bannerText = isEn
        ? "No known log accounting traps detected (not invoice or delivery approval)"
        : "未检出已知日志计费陷阱（不等于账单或交付已核验通过）";
      scoreNote = isEn ? "Log patterns only · not a payment gate" : "仅反映日志模式 · 非付款门槛";
    }

    return {
      verdict: verdict,
      isEmpty: isEmpty,
      hasUnproven: !isEmpty && stats.unprovenEvents > 0,
      hasHazards: !isEmpty && stats.triggeredClasses > 0,
      score: score,
      scoreText: score === null ? "—" : (score + " / 100"),
      scoreNote: scoreNote,
      bannerClass: bannerClass,
      bannerText: bannerText,
      boundaryNote: boundaryNote,
      disputeEnabled: disputeEnabled,
      parsedRows: stats ? stats.rowsTotal : 0,
      usageRows: stats ? stats.usageRows : 0
    };
  }

  function buildDisputeDraft(stats, lang) {
    var isZh = lang === "zh";
    var vm = buildViewModel(stats, lang);
    var dupes = stats.findings.multiblockDupes + stats.findings.codexReemits;
    var caches = stats.findings.cache1hMismatchRows + stats.findings.openaiInclusiveTrapRows;
    if (vm.isEmpty) {
      return {
        neutralOnly: true,
        subject: isZh ? "申请提供逐项 AI 用量明细（本地日志未识别到有效用量记录）" : "Request for itemized AI usage records (no usable usage recognized locally)",
        body: isZh
          ? "你好，\n\n我们在本地用零上传工具整理本周期日志时，解析了 " + stats.rowsTotal + " 行内容，但未识别到可用于复核的有效模型用量记录（无法核验）。\n因此本邮件不作任何多收费或扣费结论，仅申请提供本账期的逐项用量明细（时间、模型、输入/输出/缓存 token 数、计费单价与对应请求 ID），以便与合同和正式账单核对。\n\n工具说明：https://roy-tong.github.io/ovo/checkup/"
          : "Hi team,\n\nWhile organizing this period's local logs with a zero-upload tool, we parsed " + stats.rowsTotal + " rows but recognized no usable model usage records to verify against.\nThis message makes no overcharge or refund claim. Could you please provide itemized usage records for the billing period (timestamps, model IDs, input/output/cache tokens, billed unit rates, and request IDs) so we can reconcile them against our contract and your official invoice?\n\nTool reference: https://roy-tong.github.io/ovo/checkup/en.html"
      };
    }
    var score = vm.score;
    var hasFindings = (dupes + caches) > 0;
    var hasUnproven = stats.unprovenEvents > 0;
    if (isZh) {
      var headZh = hasFindings
        ? "我们在本地用零上传工具对本周期 AI Coding / Agent 日志模式进行了复算（日志模式参考分 " + score + "/100，仅反映日志重复与字段模式，非账单核验通过或付款结论）。"
        : (hasUnproven
          ? "我们在本地用零上传工具整理了本周期 AI Coding / Agent 日志（日志模式参考分 " + score + "/100，未直接确认多收费）。部分行存在未证实项，需结合贵方明细核对。"
          : "我们在本地用零上传工具整理了本周期 AI Coding / Agent 日志（日志模式参考分 " + score + "/100，未检出已知日志计费模式陷阱，非账单核验通过或付款结论）。");
      return {
        neutralOnly: false,
        subject: "AI 用量明细与账单核对申请（本地日志参考 " + (hasFindings ? "检出待核对模式" : (hasUnproven ? "含未证实项" : "仅日志模式核对")) + " · 倍率 " + stats.inflationRatio.toFixed(2) + "x）",
        body: "你好，\n\n" + headZh + "\n" +
          "- 朴素累加 vs 本地去重倍率：" + stats.inflationRatio.toFixed(2) + "x（" + fmtInt(stats.naiveTokens) + " → " + fmtInt(stats.reconciledTokens) + " tokens）\n" +
          "- 重复多块/连续相同累计重发行：" + dupes + " 行\n" +
          "- 缓存计价字段模式行：" + caches + " 行（1h 写入 / OpenAI 包含式缓存）\n" +
          "- UNPROVEN 未证实行（缺失用量 / 未知模型单价 / 基线不明）：" + stats.unprovenEvents + " 行\n" +
          "- 已识别单价的参考费用估算（未知单价未计入）：朴素 " + fmtUsd(stats.naiveCostUsd) + " → 本地参考 " + fmtUsd(stats.reconciledCostUsd) + "\n\n" +
          "请协助提供逐项用量明细并按去重后的事件粒度核对正式账单；最终结算以合同、供应商账单与验收记录为准。\n本地自查工具（免登录零上传）：https://roy-tong.github.io/ovo/checkup/"
      };
    }
    var headEn = hasFindings
      ? "We ran a local zero-upload check on this period's AI coding / agent log patterns (log-pattern reference score " + score + "/100; this reflects log patterns only and is neither invoice approval nor proof of overcharge)."
      : (hasUnproven
        ? "We ran a local zero-upload pass over this period's AI coding / agent logs (log-pattern reference score " + score + "/100; no overcharge is asserted). Some rows remain unproven and need itemized detail."
        : "We ran a local zero-upload pass over this period's AI coding / agent logs (log-pattern reference score " + score + "/100; no known log accounting traps detected — not invoice approval).");
    return {
      neutralOnly: false,
      subject: "AI usage itemization & reconciliation request (local log reference: " + (hasFindings ? "patterns to review" : (hasUnproven ? "unproven rows" : "log patterns only")) + ", " + stats.inflationRatio.toFixed(2) + "x)",
      body: "Hi team,\n\n" + headEn + "\n" +
        "- Naive vs locally deduplicated ratio: " + stats.inflationRatio.toFixed(2) + "x (" + fmtInt(stats.naiveTokens) + " -> " + fmtInt(stats.reconciledTokens) + " tokens)\n" +
        "- Multi-block / unchanged-cumulative re-emit rows: " + dupes + "\n" +
        "- Cache-tier field pattern rows (1h write / OpenAI inclusive): " + caches + "\n" +
        "- UNPROVEN rows (missing usage / unknown model rate / ambiguous baseline): " + stats.unprovenEvents + "\n" +
        "- Reference cost for rate-matched rows only (unknown rates excluded): naive " + fmtUsd(stats.naiveCostUsd) + " -> local reference " + fmtUsd(stats.reconciledCostUsd) + "\n\n" +
        "Please share itemized usage records and reconcile the official invoice against deduplicated event records. Settlement should follow our contract, provider invoice, and delivery acceptance evidence.\nZero-upload local checkup: https://roy-tong.github.io/ovo/checkup/en.html"
    };
  }

  root.VerovoBillCheckup = {
    analyzeLogs: analyzeLogs,
    matchModel: matchModel,
    drawShareCard: drawShareCard,
    buildShareText: buildShareText,
    computeHygieneScore: computeHygieneScore,
    buildViewModel: buildViewModel,
    buildDisputeDraft: buildDisputeDraft,
    SAMPLES: SAMPLES,
    fmtInt: fmtInt,
    fmtUsd: fmtUsd
  };
})(typeof window !== "undefined" ? window : globalThis);
