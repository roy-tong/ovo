/* OVO Lab · Adovo Free Calculators (Strict CSP, Exact Integer Hamilton Allocation, Bilingual ZH/EN) */
(function () {
  "use strict";

  var WEIGHT_SCALE = 10000;
  var PARAM_IDS = ["aov", "cogs", "ship", "fee", "refund", "roas", "pBudget", "pDays", "pCac", "pShape"];

  function byId(id) { return document.getElementById(id); }
  function clearEl(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }

  function curveWeights(days, shape) {
    if (days <= 1) return [WEIGHT_SCALE];
    var out = [];
    for (var i = 0; i < days; i++) {
      if (shape === "flat") {
        out.push(WEIGHT_SCALE);
      } else if (shape === "ramp") {
        out.push(5500 + Math.floor((9000 * i) / (days - 1)));
      } else {
        var x = i / (days - 1);
        out.push(Math.max(1000, Math.round((Math.exp(-Math.pow((x - 0.5) / 0.24, 2) / 2) + 0.15) * WEIGHT_SCALE)));
      }
    }
    return out;
  }

  function hamiltonInt(totalCents, intWeights) {
    var sumW = intWeights.reduce(function (a, b) { return a + b; }, 0);
    var floors = [];
    var rems = [];
    var base = 0;
    for (var i = 0; i < intWeights.length; i++) {
      var prod = totalCents * intWeights[i];
      var q = Math.floor(prod / sumW);
      var r = prod % sumW;
      floors.push(q);
      base += q;
      rems.push({ r: r, w: intWeights[i], idx: i });
    }
    var leftover = totalCents - base;
    rems.sort(function (a, b) {
      if (b.r !== a.r) return b.r - a.r;
      if (b.w !== a.w) return b.w - a.w;
      return a.idx - b.idx;
    });
    for (var k = 0; k < leftover; k++) {
      floors[rems[k].idx] += 1;
    }
    return floors;
  }

  function rough(v) {
    var q = Math.max(0, Math.round(v));
    if (q < 15) return q;
    if (q < 50) return Math.round(q / 5) * 5;
    if (q < 200) return Math.round(q / 10) * 10;
    return Math.round(q / 25) * 25;
  }

  function renderSvgBars(dailyCents, isEn) {
    var svg = byId("calcSvg");
    if (!svg) return;
    clearEl(svg);
    var NS = "http://www.w3.org/2000/svg";
    var W = 520;
    var H = 150;
    var padL = 44;
    var padR = 10;
    var padT = 14;
    var padB = 22;
    var plotW = W - padL - padR;
    var plotH = H - padT - padB;
    var maxC = Math.max.apply(null, dailyCents.concat([1]));

    [0, 1].forEach(function (frac) {
      var y = padT + plotH * (1 - frac);
      var line = document.createElementNS(NS, "line");
      line.setAttribute("x1", String(padL));
      line.setAttribute("x2", String(W - padR));
      line.setAttribute("y1", y.toFixed(1));
      line.setAttribute("y2", y.toFixed(1));
      line.setAttribute("stroke", "#d7d4cb");
      svg.appendChild(line);

      var lbl = document.createElementNS(NS, "text");
      lbl.setAttribute("x", String(padL - 5));
      lbl.setAttribute("y", (y + 4).toFixed(1));
      lbl.setAttribute("text-anchor", "end");
      lbl.setAttribute("font-size", "10");
      lbl.setAttribute("fill", "#525750");
      lbl.textContent = "$" + Math.round((maxC * frac) / 100);
      svg.appendChild(lbl);
    });

    var n = Math.max(1, dailyCents.length);
    var step = plotW / n;
    var barW = Math.max(4, Math.min(28, step * 0.72));

    dailyCents.forEach(function (c, idx) {
      var overLock = idx > 0 && dailyCents[idx - 1] > 0 && ((c - dailyCents[idx - 1]) / dailyCents[idx - 1]) > 0.20;
      var h = Math.max(2, (c / maxC) * plotH);
      var x = padL + idx * step + (step - barW) / 2;
      var y = padT + plotH - h;
      var rect = document.createElementNS(NS, "rect");
      rect.setAttribute("x", x.toFixed(1));
      rect.setAttribute("y", y.toFixed(1));
      rect.setAttribute("width", barW.toFixed(1));
      rect.setAttribute("height", h.toFixed(1));
      rect.setAttribute("rx", "2");
      rect.setAttribute("fill", overLock ? "#8f540d" : "#1d6b41");
      var title = document.createElementNS(NS, "title");
      title.textContent = (isEn ? "Day " : "第 ") + (idx + 1) + (isEn ? ": $" : " 天：$") + (c / 100).toFixed(2) + (overLock ? " (>20%)" : "");
      rect.appendChild(title);
      svg.appendChild(rect);
    });
  }

  function init() {
    var root = byId("adovoCalcApp");
    if (!root) return;
    var isEn = root.dataset.lang === "en";

    function recalc() {
      var aov = Math.max(1, Number(byId("aov").value) || 180);
      var cogsPct = Math.min(95, Math.max(0, Number(byId("cogs").value) || 0));
      var ship = Math.max(0, Number(byId("ship").value) || 0);
      var feePct = Math.min(20, Math.max(0, Number(byId("fee").value) || 0));
      var refPct = Math.min(80, Math.max(0, Number(byId("refund").value) || 0));
      var claimedRoas = Math.max(0.1, Number(byId("roas").value) || 2.5);

      var netCash = aov * (1 - refPct / 100);
      var cogs = netCash * (cogsPct / 100);
      var fee = aov * (feePct / 100);
      var profit = netCash - cogs - ship - fee;
      var marginRatio = profit / aov;
      var beRoas = profit > 0 ? (aov / profit) : Infinity;
      var poas = profit > 0 ? (claimedRoas * marginRatio) : 0;

      byId("outProfit").textContent = (profit >= 0 ? "$" : "-$") + Math.abs(profit).toFixed(2);
      byId("outBeRoas").textContent = Number.isFinite(beRoas) ? (beRoas.toFixed(2) + "x") : (isEn ? "Unprofitable" : "每单负毛利");
      byId("outMaxCac").textContent = profit > 0 ? ("$" + profit.toFixed(2)) : "$0.00";
      byId("outPoas").textContent = poas.toFixed(2) + "x";

      var pv = byId("poasVerdict");
      if (profit <= 0) {
        pv.className = "aud-alert bad";
        pv.textContent = isEn
          ? "Negative unit margin: Before spending a cent on ads, refunds + COGS + shipping + gateway fees already exceed AOV. Fix pricing or unit costs first."
          : "单笔毛利为负：还没花一分钱广告费，退款 + 货品成本 + 运费 + 网关手续费已超过客单价，请先调整定价或成本结构。";
      } else if (poas < 1.0) {
        var lossPerOrder = (aov / claimedRoas) - profit;
        pv.className = "aud-alert bad";
        pv.textContent = isEn
          ? ("Losing money at " + claimedRoas.toFixed(1) + "x ROAS: True POAS is " + poas.toFixed(2) + "x (< 1.0x). Every order loses ~$" + lossPerOrder.toFixed(2) + " net cash. You need at least " + beRoas.toFixed(2) + "x verified NC-ROAS to break even.")
          : ("表观 " + claimedRoas.toFixed(1) + "x ROAS 实际在亏钱：真实净毛利回报 POAS 仅 " + poas.toFixed(2) + "x（< 1.0x），每成交一单净亏约 $" + lossPerOrder.toFixed(2) + "。新客实收 ROAS 至少需达到 " + beRoas.toFixed(2) + "x 才保本。");
      } else {
        pv.className = "aud-alert ok";
        pv.textContent = isEn
          ? ("Net-profit positive (" + poas.toFixed(2) + "x POAS): Clears your " + beRoas.toFixed(2) + "x break-even floor after COGS, shipping, fees, and " + refPct + "% refunds.")
          : ("新客首单净毛利为正（POAS " + poas.toFixed(2) + "x）：扣除货品成本、运费、手续费与 " + refPct + "% 退款后，高于 " + beRoas.toFixed(2) + "x 保本线。");
      }

      var budget = Math.max(50, Number(byId("pBudget").value) || 1500);
      var days = Math.min(30, Math.max(3, Math.round(Number(byId("pDays").value) || 14)));
      var cac = Math.max(1, Number(byId("pCac").value) || 55);
      var shape = byId("pShape").value;
      var totalCents = Math.round(budget * 100);
      var dailyCents = hamiltonInt(totalCents, curveWeights(days, shape));
      var sumCents = dailyCents.reduce(function (a, b) { return a + b; }, 0);

      var maxJump = 0;
      var warnDays = 0;
      for (var i = 1; i < dailyCents.length; i++) {
        if (dailyCents[i - 1] > 0) {
          var jump = ((dailyCents[i] - dailyCents[i - 1]) / dailyCents[i - 1]) * 100;
          if (jump > maxJump) maxJump = jump;
          if (jump > 20) warnDays += 1;
        }
      }
      renderSvgBars(dailyCents, isEn);

      var minPerChannel = cac * 3;
      var maxCh = Math.max(1, Math.min(4, Math.floor(budget / minPerChannel)));
      var expBase = budget / cac;
      byId("outMaxCh").textContent = budget < minPerChannel
        ? (isEn ? "0 (Raise budget)" : "0（低于起投线）")
        : (isEn ? (maxCh + (maxCh > 1 ? " channels" : " channel")) : ("最多 " + maxCh + " 个渠道"));
      byId("outRough").textContent = "≈ " + rough(expBase * 0.75) + "–" + rough(expBase * 1.25);
      byId("outDailyAvg").textContent = "$" + (sumCents / 100 / days).toFixed(2);
      byId("outMaxJump").textContent = "+" + maxJump.toFixed(1) + "%";

      var paceV = byId("paceVerdict");
      if (budget < minPerChannel) {
        paceV.className = "aud-alert bad";
        paceV.textContent = isEn
          ? ("Insufficient sample budget: Need at least $" + minPerChannel.toFixed(0) + " (3 × target NC-CAC) on one channel before testing.")
          : ("样本预算不足：单渠道至少需要 $" + minPerChannel.toFixed(0) + "（3 × 目标新客成本）才能跑出有效信号，请勿再拆分渠道。");
      } else if (warnDays > 0) {
        paceV.className = "aud-alert warn";
        paceV.textContent = isEn
          ? ("Learning-phase step notice: " + warnDays + " day(s) exceed the 20% daily step ceiling (amber bars). Extend duration or switch to Flat pacing.")
          : ("学习期步幅提醒：有 " + warnDays + " 天单日增幅超过 20% 学习期护栏（琥珀色柱），建议拉长测试天数或改用 Flat 匀速曲线。");
      } else {
        paceV.className = "aud-alert ok";
        paceV.textContent = isEn
          ? ("Exact Hamilton schedule: " + days + " daily integer allocations sum to $" + (sumCents / 100).toFixed(2) + " (0 drift). Cap active channels at " + maxCh + ".")
          : ("Hamilton 零漂移校验通过：" + days + " 天整数分摊总和精确等于 $" + (sumCents / 100).toFixed(2) + "，全部步幅在 20% 内，建议最多开 " + maxCh + " 个渠道。");
      }
    }

    PARAM_IDS.forEach(function (id) {
      byId(id).addEventListener("input", recalc);
      byId(id).addEventListener("change", recalc);
    });

    byId("copyShare").addEventListener("click", async function () {
      var q = new URLSearchParams();
      PARAM_IDS.forEach(function (id) { q.set(id, byId(id).value); });
      var url = window.location.origin + window.location.pathname + "?" + q.toString();
      try {
        await navigator.clipboard.writeText(url);
        byId("shareNote").textContent = (isEn ? "Copied shareable URL: " : "已复制可分享计算器链接：") + url;
      } catch (_e) {
        byId("shareNote").textContent = url;
      }
    });

    var qs = new URLSearchParams(window.location.search);
    PARAM_IDS.forEach(function (id) {
      if (qs.has(id)) byId(id).value = qs.get(id);
    });
    recalc();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
