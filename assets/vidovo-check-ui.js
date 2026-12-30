/* OVO Lab · Vidovo Zero-Upload NLE Handoff Checkup UI (Strict CSP, Terminal Replay + Handoff Memo Composer) */
(function () {
  "use strict";

  function byId(id) { return document.getElementById(id); }
  function clearEl(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }
  function makeEl(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function init() {
    var root = byId("vidovoCheckApp");
    var engine = window.VidovoNleCheckup;
    if (!root || !engine) return;
    var isEn = root.dataset.lang === "en";
    var lang = isEn ? "en" : "zh";
    var lastRes = null;
    var replayTimer = null;

    function mapCheckStatus(st) {
      if (st === "PASS") return "ok";
      if (st === "FAIL" || st === "BLOCKED") return "bad";
      return "warn";
    }

    function fixHint(id) {
      var mapEn = {
        encrypted: "Export unencrypted OTIO/FCPXML or use CapCut 9.9.0; Vidovo never cracks encrypted host drafts.",
        relink: "Consolidate media into a relative `media/` folder next to the timeline file before zipping.",
        timecode: "Normalize mixed frame rates to one rational sequence timebase via `vidovo` before NLE export.",
        audio: "Verify audio stems were not muted or stripped during XML/OTIO translation.",
        spatial: "Preserve equirectangular / spherical camera keyframes so 360° reframing remains editable."
      };
      var mapZh = {
        encrypted: "请导出未加密的 OTIO/FCPXML 或使用 CapCut 9.9.0；Vidovo 严守边界，绝不破解宿主加密草稿。",
        relink: "打包交接前将素材归集到工程同级 `media/` 相对路径目录，消除跨电脑断链弹窗。",
        timecode: "交接前统一序列帧率与有理数时基，避免 10 分钟以上长片出现音画漂移。",
        audio: "核对多轨人声/环境音在 XML/OTIO 转换中是否完整保留。",
        spatial: "保留 360° 等距柱状投影与运镜关键帧元数据，确保下游软件可继续调整视角。"
      };
      return (isEn ? mapEn : mapZh)[id] || (isEn ? "Verify timeline settings before final render." : "交接前复核时间线配置。");
    }

    function renderCheckNode(c) {
      var cls = mapCheckStatus(c.status);
      var d = makeEl("details");
      if (cls === "bad") d.open = true;
      var s = makeEl("summary");
      var left = makeEl("span");
      var tag = cls === "ok" ? " OK " : (cls === "warn" ? "WARN" : "BAD ");
      left.appendChild(makeEl("span", "aud-tag " + cls, tag));
      left.appendChild(document.createTextNode(c.title + " — " + c.status));
      s.appendChild(left);
      d.appendChild(s);

      var body = makeEl("div", "aud-term-body " + cls);
      body.appendChild(makeEl("div", "", c.detail));
      body.appendChild(makeEl("div", "aud-term-fix", (isEn ? "Fix: " : "修复建议：") + fixHint(c.id)));
      d.appendChild(body);
      return d;
    }

    function replayChecks(checks, instant, runKey) {
      if (replayTimer) clearInterval(replayTimer);
      var box = byId("vdTermRows");
      clearEl(box);
      var seen = false;
      if (runKey) {
        try {
          seen = window.localStorage.getItem("ovo-vd-seen:" + runKey) === "1";
          window.localStorage.setItem("ovo-vd-seen:" + runKey, "1");
        } catch (_e) {}
      }
      var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (instant || reduced || seen) {
        checks.forEach(function (c) { box.appendChild(renderCheckNode(c)); });
        return;
      }
      var i = 0;
      replayTimer = setInterval(function () {
        if (i >= checks.length) {
          clearInterval(replayTimer);
          replayTimer = null;
          return;
        }
        box.appendChild(renderCheckNode(checks[i]));
        i += 1;
      }, 85);
    }

    function renderResult(res, presetKey) {
      lastRes = res;
      document.querySelectorAll("[data-sample]").forEach(function (b) {
        b.classList.toggle("active", Boolean(presetKey && b.dataset.sample === presetKey));
      });
      byId("vdResult").classList.remove("aud-hidden");
      var score = engine.computeReadinessScore(res);

      var banner = byId("vdBanner");
      banner.className = "aud-alert " + (score < 75 ? "bad" : (score < 95 ? "warn" : "ok"));
      banner.textContent = score < 75
        ? (isEn
          ? "Pre-Handoff Warning (" + score + "/100 < 75 · " + res.verdict + "): " + res.summary
          : "工程交接预警（" + score + "/100 < 75 · " + res.verdict + "）：" + res.summary)
        : (isEn
          ? "Handoff Gate Passed (" + score + "/100 ≥ 75 · " + res.verdict + "): " + res.summary
          : "工程交接门禁通过（" + score + "/100 ≥ 75 · " + res.verdict + "）：" + res.summary);

      var kpis = byId("vdKpis");
      clearEl(kpis);
      [
        { cls: score < 75 ? "bad" : "ok", k: isEn ? "HANDOFF SCORE" : "交接就绪分", v: score + " / 100", n: res.verdict + " · " + res.format },
        { cls: res.metrics.relinkRisks > 0 ? "bad" : "ok", k: isEn ? "RELINK RISKS" : "断链路径风险", v: String(res.metrics.relinkRisks), n: isEn ? "Missing or workstation-bound" : "空路径或本机绝对路径" },
        { cls: res.metrics.rateCount > 1 ? "bad" : "ok", k: isEn ? "FRAME RATES" : "时间线帧率", v: res.metrics.ratesText || "n/a", n: res.metrics.rateCount > 1 ? (isEn ? "Mixed-rate drift risk" : "混帧率音画漂移风险") : (isEn ? "Detected sequence rate" : "序列时基检测") },
        { cls: "", k: isEn ? "TRACKS / CLIPS" : "轨道与片段", v: res.metrics.videoTracks + "V / " + res.metrics.audioTracks + "A", n: res.metrics.clips + (isEn ? " clips" : " 个片段") }
      ].forEach(function (c) {
        var box = makeEl("div", "aud-kpi " + c.cls);
        box.appendChild(makeEl("div", "k", c.k));
        box.appendChild(makeEl("div", "v", c.v));
        box.appendChild(makeEl("div", "n", c.n));
        kpis.appendChild(box);
      });

      byId("vdTermMeta").textContent = "$ vidovo checkup --offline (" + res.format + " · 0 bytes uploaded)";
      replayChecks(res.checks || [], false, (presetKey || res.format) + ":" + score);

      var draft = engine.buildHandoffDraft(res, lang);
      byId("vdMemoSubj").value = draft.subject;
      byId("vdMemoBody").value = draft.body;

      engine.renderShareCard(byId("share-canvas"), res);

      var shareX = byId("share-x");
      if (shareX) {
        var xTxt = isEn
          ? ("Vidovo 30s NLE & 360° Timeline Check (via @elliwoodtong): " + score + "/100 (" + res.verdict + ") on " + res.format + " — " + res.metrics.relinkRisks + " relink traps caught offline. Check yours (zero upload): https://roy-tong.github.io/ovo/vidovo-check/en.html")
          : ("用 Vidovo 跑了 30 秒剪辑与全景工程离线体检（via @elliwoodtong）：" + score + "/100（" + res.verdict + " · " + res.format + "），检出 " + res.metrics.relinkRisks + " 处断链隐患。零上传自测：https://roy-tong.github.io/ovo/vidovo-check/");
        shareX.href = "https://x.com/intent/tweet?text=" + encodeURIComponent(xTxt);
      }

      var repBtn = byId("report-demand");
      if (repBtn) {
        var issTitle = isEn
          ? ("[NLE / 360° workflow request] " + res.format + " · score " + score + "/100")
          : ("[全景/剪辑工程需求反馈] " + res.format + " · 体检分 " + score + "/100");
        var issBody = isEn
          ? ("### Redacted Timeline Check Summary (Zero Paths / Zero Footage)\n" +
            "- Format: `" + res.format + "` (`" + score + "/100`, `" + res.verdict + "`)\n" +
            "- Tracks / clips: `" + res.metrics.videoTracks + "V / " + res.metrics.audioTracks + "A` (`" + res.metrics.clips + "` clips)\n" +
            "- Relink risks: `" + res.metrics.relinkRisks + "` | Frame rates: `" + (res.metrics.ratesText || "n/a") + "`\n\n" +
            "### What camera, NLE version, or editing pain point should Vidovo solve next?\n\n")
          : ("### 离线工程体检脱敏摘要（不含任何本机路径或素材）\n" +
            "- 工程格式：`" + res.format + "`（`" + score + "/100` · `" + res.verdict + "`）\n" +
            "- 轨道与片段：`" + res.metrics.videoTracks + "V / " + res.metrics.audioTracks + "A`（`" + res.metrics.clips + "` 个片段）\n" +
            "- 断链风险：`" + res.metrics.relinkRisks + "` ｜ 帧率：`" + (res.metrics.ratesText || "n/a") + "`\n\n" +
            "### 你在用哪款全景相机或剪辑软件？最希望 Vidovo 帮你省掉哪一步？\n\n");
        repBtn.href = "https://github.com/roy-tong/Vidovo/issues/new?title=" + encodeURIComponent(issTitle) + "&body=" + encodeURIComponent(issBody);
      }
    }

    document.querySelectorAll("[data-sample]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.dataset.sample;
        var s = engine.SAMPLES[key];
        if (s) renderResult(engine.analyzeProject(s.content, s.name), key);
      });
    });

    byId("vdSkipBtn").addEventListener("click", function () {
      if (lastRes) replayChecks(lastRes.checks || [], true, null);
    });

    byId("paste-toggle").addEventListener("click", function () {
      byId("paste-box").classList.toggle("aud-hidden");
    });
    byId("run-paste").addEventListener("click", function () {
      renderResult(engine.analyzeProject(byId("raw-input").value, "pasted_timeline"), null);
    });

    function handleFile(file) {
      if (!file) return;
      file.text().then(function (txt) {
        renderResult(engine.analyzeProject(txt, file.name), null);
      });
    }
    var filesIn = byId("files");
    var drop = byId("drop");
    filesIn.addEventListener("change", function () { if (filesIn.files[0]) handleFile(filesIn.files[0]); });
    drop.addEventListener("dragover", function (e) { e.preventDefault(); });
    drop.addEventListener("drop", function (e) { e.preventDefault(); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); });

    byId("vdCopyMemo").addEventListener("click", async function () {
      var txt = "Subject: " + byId("vdMemoSubj").value + "\n\n" + byId("vdMemoBody").value;
      try {
        await navigator.clipboard.writeText(txt);
        byId("vdMemoHint").textContent = isEn ? "Copied handoff note!" : "已复制交接说明草稿";
      } catch (_e) {
        byId("vdMemoHint").textContent = isEn ? "Copy manually" : "请手动复制";
      }
      setTimeout(function () { byId("vdMemoHint").textContent = ""; }, 2200);
    });

    byId("dl-card").addEventListener("click", function () {
      if (!lastRes) return;
      var a = document.createElement("a");
      a.download = "vidovo-nle-checkup.png";
      a.href = byId("share-canvas").toDataURL("image/png");
      a.click();
    });

    byId("copy-summary").addEventListener("click", async function () {
      if (!lastRes) return;
      var score = engine.computeReadinessScore(lastRes);
      var txt = isEn
        ? ("Vidovo 30s NLE Handoff Check: " + score + "/100 (" + lastRes.verdict + ") on " + lastRes.format + " — " + lastRes.metrics.relinkRisks + " relink traps. Zero-upload check: https://roy-tong.github.io/ovo/vidovo-check/en.html")
        : ("用 Vidovo 跑了 30 秒剪辑工程离线体检：" + score + "/100（" + lastRes.verdict + " · " + lastRes.format + "），检出 " + lastRes.metrics.relinkRisks + " 处断链风险。零上传体检：https://roy-tong.github.io/ovo/vidovo-check/");
      try {
        await navigator.clipboard.writeText(txt);
        byId("vdCopyHint").textContent = isEn ? "Copied summary!" : "已复制摘要文本";
      } catch (_e) {
        byId("vdCopyHint").textContent = isEn ? "Copy manually" : "请手动复制";
      }
      setTimeout(function () { byId("vdCopyHint").textContent = ""; }, 2200);
    });

    var def = engine.SAMPLES.premiere_drift;
    renderResult(engine.analyzeProject(def.content, def.name), "premiere_drift");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
