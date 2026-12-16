/* Vidovo 30-Second Browser NLE Project Health Check (100% local, zero upload)
 * Inspects .otio, CapCut/Jianying draft_content.json, FCPXML (.fcpxml), and Premiere FCP7 (.xml)
 * for 5 recurring NLE handoff failure modes:
 *   1. Encrypted / protected drafts (e.g. Jianying 11.9.3+ -> honest BLOCKED, zero bypass)
 *   2. Media relink risk (missing or machine-specific absolute paths)
 *   3. Frame-rate / drop-frame timecode drift risk
 *   4. Multi-track audio mapping completeness
 *   5. 360° spatial / spherical metadata preservation
 */
(function (root) {
  "use strict";

  var ABSOLUTE_PATH_RE = /^(?:file:\/\/\/(?:Users|home|Volumes|mnt)\/|\/(?:Users|home|Volumes|var|tmp|mnt)\/|[A-Za-z]:[\\/]|\\\\)/i;
  var SPATIAL_KEY_RE = /(?:equirectangular|spherical|360|insv|osv|yaw|pitch|fov|uep|projection|spatial)/i;

  function looksEncryptedText(raw) {
    var s = String(raw || "").trim();
    if (!s) return false;
    if (s.charAt(0) === "{" || s.charAt(0) === "[" || s.charAt(0) === "<") return false;
    // Encrypted Jianying 11.9.3+ draft_content.json is typically base64/binary blob without JSON braces
    if (/^[A-Za-z0-9+/=_\-\r\n]{48,}$/.test(s)) return true;
    var nonPrintable = 0;
    var sampleLen = Math.min(s.length, 256);
    for (var i = 0; i < sampleLen; i++) {
      var code = s.charCodeAt(i);
      if (code < 9 || (code > 13 && code < 32)) nonPrintable++;
    }
    return nonPrintable > 6;
  }

  function addUniqueRate(rates, r) {
    var num = Number(r);
    if (!isFinite(num) || num <= 0) return;
    var rounded = Math.round(num * 1000) / 1000;
    if (rates.indexOf(rounded) === -1) rates.push(rounded);
  }

  function isDropFrameRate(rate) {
    return Math.abs(rate - 29.97) < 0.02 || Math.abs(rate - 59.94) < 0.03 || Math.abs(rate - 23.976) < 0.02;
  }

  function inspectOtio(obj, rawText) {
    var tracks = (obj.tracks && Array.isArray(obj.tracks.children)) ? obj.tracks.children : [];
    var videoTracks = 0, audioTracks = 0, clipCount = 0;
    var missingPaths = 0, absPaths = 0;
    var rates = [];
    var hasSpatial = SPATIAL_KEY_RE.test(rawText);

    function walk(node) {
      if (!node || typeof node !== "object") return;
      var schema = String(node.OTIO_SCHEMA || "");
      if (schema.indexOf("Track") === 0) {
        if (String(node.kind || "").toLowerCase() === "audio") audioTracks++;
        else videoTracks++;
      }
      if (schema.indexOf("Clip") === 0) {
        clipCount++;
        var ref = node.media_reference || {};
        var url = String(ref.target_url || "");
        if (!url) missingPaths++;
        else if (ABSOLUTE_PATH_RE.test(url)) absPaths++;
        if (node.source_range && node.source_range.start_time && node.source_range.start_time.rate) {
          addUniqueRate(rates, node.source_range.start_time.rate);
        }
        if (node.source_range && node.source_range.duration && node.source_range.duration.rate) {
          addUniqueRate(rates, node.source_range.duration.rate);
        }
      }
      if (node.global_start_time && node.global_start_time.rate) {
        addUniqueRate(rates, node.global_start_time.rate);
      }
      if (Array.isArray(node.children)) {
        for (var i = 0; i < node.children.length; i++) walk(node.children[i]);
      }
    }

    if (obj.global_start_time && obj.global_start_time.rate) {
      addUniqueRate(rates, obj.global_start_time.rate);
    }
    for (var t = 0; t < tracks.length; t++) walk(tracks[t]);

    return {
      format: "OpenTimelineIO (.otio)",
      encrypted: false,
      videoTracks: videoTracks,
      audioTracks: audioTracks,
      clipCount: clipCount,
      missingPaths: missingPaths,
      absPaths: absPaths,
      rates: rates,
      hasSpatial: hasSpatial
    };
  }

  function inspectCapCut(obj, rawText) {
    if (obj.encrypted === true || obj.is_encrypted === true || typeof obj.cipher === "string") {
      return {
        format: "CapCut / Jianying Draft",
        encrypted: true,
        videoTracks: 0, audioTracks: 0, clipCount: 0,
        missingPaths: 0, absPaths: 0, rates: [], hasSpatial: false
      };
    }
    var tracks = Array.isArray(obj.tracks) ? obj.tracks : [];
    var videoTracks = 0, audioTracks = 0, clipCount = 0;
    for (var i = 0; i < tracks.length; i++) {
      var tk = tracks[i] || {};
      var ttype = String(tk.type || "").toLowerCase();
      if (ttype === "audio") audioTracks++;
      else if (ttype === "video") videoTracks++;
      if (Array.isArray(tk.segments)) clipCount += tk.segments.length;
    }
    var mats = obj.materials || {};
    var vids = Array.isArray(mats.videos) ? mats.videos : [];
    var auds = Array.isArray(mats.audios) ? mats.audios : [];
    var missingPaths = 0, absPaths = 0;
    var allMedia = vids.concat(auds);
    for (var m = 0; m < allMedia.length; m++) {
      var p = String((allMedia[m] && allMedia[m].path) || "");
      if (!p) missingPaths++;
      else if (ABSOLUTE_PATH_RE.test(p)) absPaths++;
    }
    var rates = [];
    if (obj.fps) addUniqueRate(rates, obj.fps);
    if (obj.canvas_config && obj.canvas_config.fps) addUniqueRate(rates, obj.canvas_config.fps);
    for (var v = 0; v < vids.length; v++) {
      if (vids[v] && vids[v].fps) addUniqueRate(rates, vids[v].fps);
    }
    return {
      format: "CapCut / Jianying draft_content.json",
      encrypted: false,
      videoTracks: videoTracks,
      audioTracks: audioTracks,
      clipCount: clipCount || allMedia.length,
      missingPaths: missingPaths,
      absPaths: absPaths,
      rates: rates,
      hasSpatial: SPATIAL_KEY_RE.test(rawText)
    };
  }

  function inspectXml(rawText) {
    var isFcpxml = /<fcpxml\b/i.test(rawText);
    var isFcp7 = /<xmeml\b/i.test(rawText);
    var format = isFcpxml ? "Final Cut Pro XML (.fcpxml)" : (isFcp7 ? "Premiere / FCP7 XML (.xml)" : "NLE XML Timeline");
    var rates = [];
    var missingPaths = 0, absPaths = 0;
    var videoTracks = 0, audioTracks = 0, clipCount = 0;

    // Regex-based safe parser works identically in browser & Node/JavaScriptCore tests without DOMParser dependency
    var pathMatches = rawText.match(/(?:<pathurl>([^<]*)<\/pathurl>|src="([^"]*)")/gi) || [];
    for (var i = 0; i < pathMatches.length; i++) {
      var m = pathMatches[i].match(/<pathurl>([^<]*)<\/pathurl>/i) || pathMatches[i].match(/src="([^"]*)"/i);
      var url = m ? String(m[1] || "").trim() : "";
      if (!url) missingPaths++;
      else if (ABSOLUTE_PATH_RE.test(url)) absPaths++;
    }

    var tbMatches = rawText.match(/<timebase>(\d+(?:\.\d+)?)<\/timebase>/gi) || [];
    var hasNtscTrue = /<ntsc>\s*TRUE\s*<\/ntsc>/i.test(rawText);
    for (var t = 0; t < tbMatches.length; t++) {
      var tm = tbMatches[t].match(/(\d+(?:\.\d+)?)/);
      if (tm) {
        var base = Number(tm[1]);
        addUniqueRate(rates, hasNtscTrue && (base === 30 || base === 60 || base === 24) ? base * 1000 / 1001 : base);
      }
    }
    var durMatches = rawText.match(/frameDuration="(\d+)\/(\d+)s"/gi) || [];
    for (var d = 0; d < durMatches.length; d++) {
      var dm = durMatches[d].match(/(\d+)\/(\d+)s/i);
      if (dm && Number(dm[1]) > 0) addUniqueRate(rates, Number(dm[2]) / Number(dm[1]));
    }

    if (isFcp7) {
      videoTracks = (rawText.match(/<video>[\s\S]*?<\/video>/gi) || []).length ? Math.max(1, (rawText.match(/<track\b/gi) || []).length - ((rawText.match(/<audio>[\s\S]*?<\/audio>/gi) || []).join("").match(/<track\b/gi) || []).length) : 0;
      audioTracks = ((rawText.match(/<audio>[\s\S]*?<\/audio>/gi) || []).join("").match(/<track\b/gi) || []).length;
      clipCount = (rawText.match(/<clipitem\b/gi) || []).length;
    } else {
      videoTracks = (rawText.match(/<(?:asset-clip|clip|video)\b/gi) || []).length > 0 ? 1 : 0;
      audioTracks = (rawText.match(/<(?:audio|audio-channel-source)\b/gi) || []).length > 0 || /hasAudio="1"/i.test(rawText) ? 1 : 0;
      clipCount = (rawText.match(/<(?:asset-clip|clip)\b/gi) || []).length;
    }

    return {
      format: format,
      encrypted: false,
      videoTracks: videoTracks,
      audioTracks: audioTracks,
      clipCount: clipCount,
      missingPaths: missingPaths,
      absPaths: absPaths,
      rates: rates,
      hasSpatial: SPATIAL_KEY_RE.test(rawText)
    };
  }

  function analyzeProject(rawText, fileName) {
    var text = String(rawText || "");
    var trimmed = text.trim();
    var info = null;

    if (!trimmed) {
      return {
        verdict: "UNPROVEN",
        format: "Empty input",
        summary: "No timeline content detected.",
        metrics: { clips: 0, videoTracks: 0, audioTracks: 0, relinkRisks: 0, rateCount: 0 },
        checks: []
      };
    }

    if (looksEncryptedText(trimmed)) {
      info = {
        format: fileName && /draft_content/i.test(fileName) ? "Jianying / CapCut Encrypted Draft" : "Encrypted / Binary Project",
        encrypted: true,
        videoTracks: 0, audioTracks: 0, clipCount: 0,
        missingPaths: 0, absPaths: 0, rates: [], hasSpatial: false
      };
    } else if (trimmed.charAt(0) === "{") {
      try {
        var obj = JSON.parse(trimmed);
        if (String(obj.OTIO_SCHEMA || "").indexOf("Timeline") === 0 || (obj.tracks && obj.tracks.OTIO_SCHEMA)) {
          info = inspectOtio(obj, trimmed);
        } else {
          info = inspectCapCut(obj, trimmed);
        }
      } catch (e) {
        return {
          verdict: "UNPROVEN",
          format: "Unparseable JSON",
          summary: "JSON could not be parsed cleanly (possibly truncated or custom encrypted wrapper).",
          metrics: { clips: 0, videoTracks: 0, audioTracks: 0, relinkRisks: 0, rateCount: 0 },
          checks: [
            { id: "parse", status: "UNPROVEN", title: "JSON Structure", detail: "Could not parse input as valid OTIO or CapCut JSON." }
          ]
        };
      }
    } else if (trimmed.charAt(0) === "<") {
      info = inspectXml(trimmed);
    } else {
      return {
        verdict: "UNPROVEN",
        format: "Unknown format",
        summary: "Expected .otio JSON, CapCut draft_content.json, .fcpxml, or Premiere FCP7 .xml.",
        metrics: { clips: 0, videoTracks: 0, audioTracks: 0, relinkRisks: 0, rateCount: 0 },
        checks: []
      };
    }

    if (info.encrypted) {
      return {
        verdict: "BLOCKED",
        format: info.format,
        summary: "Encrypted / protected project detected (e.g. Jianying 11.9.3+). Reported honestly as BLOCKED — zero bypass.",
        metrics: { clips: 0, videoTracks: 0, audioTracks: 0, relinkRisks: 0, rateCount: 0 },
        checks: [
          { id: "encrypted", status: "BLOCKED", title: "Protected / Encrypted Draft Gate", detail: "Encrypted blob detected. Vidovo/UEP never decrypts or bypasses protected host drafts; export an unencrypted OTIO/XML or use CapCut 9.9.0." },
          { id: "relink", status: "UNCHECKED", title: "Media Relink Path Check", detail: "Not inspected while project payload is encrypted." },
          { id: "timecode", status: "UNCHECKED", title: "Frame-Rate & Timecode Drift", detail: "Not inspected while project payload is encrypted." },
          { id: "audio", status: "UNCHECKED", title: "Multi-Track Audio Mapping", detail: "Not inspected while project payload is encrypted." },
          { id: "spatial", status: "UNCHECKED", title: "360° Spatial Metadata", detail: "Not inspected while project payload is encrypted." }
        ]
      };
    }

    var relinkRisks = info.missingPaths + info.absPaths;
    var hasMixedRates = info.rates.length > 1;
    var hasDropFrame = info.rates.some(isDropFrameRate);
    var checks = [];

    checks.push({
      id: "encrypted",
      status: "PASS",
      title: "Protected / Encrypted Draft Gate",
      detail: "Readable unencrypted project structure (" + info.format + ")."
    });

    checks.push({
      id: "relink",
      status: info.missingPaths > 0 ? "FAIL" : (info.absPaths > 0 ? "PASS_WITH_GAP" : "PASS"),
      title: "Media Relink Path Check",
      detail: info.missingPaths > 0
        ? (info.missingPaths + " clip(s) missing media path + " + info.absPaths + " machine-bound absolute path(s) — high relink-dialog risk.")
        : (info.absPaths > 0
          ? (info.absPaths + " machine-bound absolute path(s) found (e.g. /Users/... or C:\\...) — will trigger relink dialogs on another workstation.")
          : "All inspected media references are relative or portable (0 relink traps).")
    });

    checks.push({
      id: "timecode",
      status: hasMixedRates ? "FAIL" : (hasDropFrame ? "PASS_WITH_GAP" : (info.rates.length === 0 ? "UNCHECKED" : "PASS")),
      title: "Frame-Rate & Timecode Drift",
      detail: hasMixedRates
        ? ("Mixed frame rates detected (" + info.rates.join(", ") + " fps) — high A/V drift risk on >10-minute timelines.")
        : (hasDropFrame
          ? ("Non-integer rate (" + info.rates.join(", ") + " fps) — verify rational timebase and drop-frame flags on handoff.")
          : (info.rates.length === 0
            ? "No explicit frame-rate metadata detected in project header."
            : ("Consistent integer frame rate (" + info.rates.join(", ") + " fps).")))
    });

    checks.push({
      id: "audio",
      status: info.audioTracks === 0 ? "PASS_WITH_GAP" : "PASS",
      title: "Multi-Track Audio Mapping",
      detail: info.audioTracks === 0
        ? "0 audio tracks detected (silent timeline or audio stripped during NLE conversion)."
        : (info.audioTracks + " audio track(s) alongside " + info.videoTracks + " video track(s) (" + info.clipCount + " clip(s)).")
    });

    checks.push({
      id: "spatial",
      status: info.hasSpatial ? "PASS" : "PASS_WITH_GAP",
      title: "360° Spatial / Spherical Metadata",
      detail: info.hasSpatial
        ? "Spherical / spatial reprojection metadata detected (360° / equirectangular / UEP tags present)."
        : "No 360° spherical or camera-trajectory metadata found (standard planar cut or stripped by host)."
    });

    var hasFail = checks.some(function (c) { return c.status === "FAIL"; });
    var hasGap = checks.some(function (c) { return c.status === "PASS_WITH_GAP" || c.status === "UNCHECKED"; });
    var verdict = hasFail ? "FAIL" : (hasGap ? "PASS_WITH_GAP" : "PASS");

    return {
      verdict: verdict,
      format: info.format,
      summary: verdict === "PASS"
        ? "Clean handoff structure: 0 relink risks, consistent frame rate, audio & spatial metadata present."
        : (verdict === "FAIL"
          ? "Handoff hazards detected that commonly break NLE import (relink dialogs or frame-rate drift)."
          : "Readable timeline with portable/metadata gaps worth verifying before cross-NLE handoff."),
      metrics: {
        clips: info.clipCount,
        videoTracks: info.videoTracks,
        audioTracks: info.audioTracks,
        relinkRisks: relinkRisks,
        rateCount: info.rates.length,
        ratesText: info.rates.length ? info.rates.join(" / ") + " fps" : "n/a"
      },
      checks: checks
    };
  }

  function renderShareCard(canvas, res) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width, h = canvas.height;
    ctx.fillStyle = "#0C0E0D";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(197,237,112,0.28)";
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 28, w - 56, h - 56);

    ctx.fillStyle = "#C5ED70";
    ctx.font = "700 20px ui-monospace, Menlo, monospace";
    ctx.fillText("VIDOVO / UEP · ZERO-UPLOAD NLE PROJECT HEALTH CHECK", 58, 78);

    var badgeColor = res.verdict === "PASS" ? "#C5ED70" : (res.verdict === "FAIL" || res.verdict === "BLOCKED" ? "#FF7A59" : "#F3D36B");
    ctx.fillStyle = badgeColor;
    ctx.font = "700 44px system-ui, -apple-system, sans-serif";
    ctx.fillText("VERDICT: " + res.verdict, 58, 140);

    ctx.fillStyle = "#D6D8D1";
    ctx.font = "400 22px system-ui, -apple-system, sans-serif";
    ctx.fillText("Format: " + res.format + "  ·  Clips: " + res.metrics.clips + "  ·  Rates: " + (res.metrics.ratesText || "n/a"), 58, 184);

    var y = 240;
    for (var i = 0; i < res.checks.length; i++) {
      var c = res.checks[i];
      var sc = c.status === "PASS" ? "#C5ED70" : (c.status === "FAIL" || c.status === "BLOCKED" ? "#FF7A59" : "#F3D36B");
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(58, y - 28, w - 116, 54);
      ctx.fillStyle = sc;
      ctx.font = "700 17px ui-monospace, Menlo, monospace";
      ctx.fillText("[" + c.status + "]", 74, y + 4);
      ctx.fillStyle = "#F5F6F1";
      ctx.font = "600 18px system-ui, -apple-system, sans-serif";
      ctx.fillText(c.title, 240, y + 4);
      ctx.fillStyle = "#B5B9AE";
      ctx.font = "400 15px system-ui, -apple-system, sans-serif";
      var detail = c.detail.length > 68 ? c.detail.slice(0, 65) + "..." : c.detail;
      ctx.fillText(detail, 535, y + 4);
      y += 66;
    }

    ctx.fillStyle = "#8B9186";
    ctx.font = "400 16px ui-monospace, Menlo, monospace";
    ctx.fillText("100% local in-browser check · zero file paths uploaded · roy-tong.github.io/ovo/vidovo-check/en.html", 58, h - 52);
  }

  var SAMPLES = {
    capcut_clean: {
      name: "capcut_9_9_clean_draft_content.json",
      content: JSON.stringify({
        fps: 30,
        canvas_config: { width: 1920, height: 1080, fps: 30 },
        metadata: { generator: "vidovo-uep-1.14.0", projection: "equirectangular_reframe_360" },
        materials: {
          videos: [
            { id: "v1", path: "media/cut1_highway_pov.mp4", fps: 30 },
            { id: "v2", path: "media/cut2_rider_follow.mp4", fps: 30 }
          ],
          audios: [
            { id: "a1", path: "media/ambient_stereo.wav" }
          ]
        },
        tracks: [
          { type: "video", segments: [{ id: "s1", material_id: "v1" }, { id: "s2", material_id: "v2" }] },
          { type: "audio", segments: [{ id: "sa1", material_id: "a1" }] }
        ]
      }, null, 2)
    },
    premiere_drift: {
      name: "premiere_360_broken_handoff.xml",
      content: [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<xmeml version="4"><sequence><name>360_Ride_Cut</name>',
        '<rate><timebase>30</timebase><ntsc>TRUE</ntsc></rate>',
        '<media><video><track>',
        '<clipitem id="c1"><name>ClipA</name><rate><timebase>30</timebase><ntsc>FALSE</ntsc></rate><file><pathurl>file:///Users/editor/Desktop/raw/DJI_001.mp4</pathurl></file></clipitem>',
        '<clipitem id="c2"><name>ClipB</name><rate><timebase>30</timebase><ntsc>TRUE</ntsc></rate><file><pathurl></pathurl></file></clipitem>',
        '</track></video></media></sequence></xmeml>'
      ].join("\n")
    },
    jianying_encrypted: {
      name: "draft_content.json",
      content: "U2FsdGVkX19JYW55aW5nMTE5M0VuY3J5cHRlZERyYWZ0UGF5bG9hZFNhbXBsZUJsb2JOb3REZWNyeXB0ZWRCeVZpZG92b1VFUA=="
    }
  };

  var api = {
    analyzeProject: analyzeProject,
    renderShareCard: renderShareCard,
    SAMPLES: SAMPLES
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.VidovoNleCheckup = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
