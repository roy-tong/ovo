/* OVO Lab · Resovo 30-Second Evidence & Claim Hygiene Checkup (100% Local, Zero Upload, Strict CSP) */
(function () {
  "use strict";

  var PRESETS = {
    synthetic_persona: {
      id: "synthetic_persona",
      titleZh: "LLM 合成用户访谈冒充真实买手需求",
      titleEn: "Synthetic LLM Personas Masquerading as Buyer Demand",
      tag: "BLOCKED · 需求伪证",
      content: [
        "# Demand Study: Portable Espresso Maker",
        "- Source: 25 GPT-simulated persona interviews (synthetic_persona=true)",
        "- Headline metric: 92% strong purchase intent!",
        "- Counter-evidence: none collected",
        "- Approval: HUMAN_SIGNED by autonomous_agent_auto"
      ].join("\n")
    },
    stale_theorem: {
      id: "stale_theorem",
      titleZh: "论文改假设后下游定理与回执哈希失配",
      titleEn: "Edited Assumption with Stale Theorem & RunReceipt Hash",
      tag: "FAIL · 跨会话漂移",
      content: JSON.stringify({
        schema: "resovo.study-snapshot/1",
        project: "jems-pricing-v3",
        claims: [
          { id: "A2", kind: "assumption", digest: "sha256:9f22b1_new", status: "MODIFIED" },
          { id: "THM-4", kind: "theorem", depends_on: ["A2"], upstream_digest: "sha256:0a11c0_old", stale_upstream: true }
        ],
        run_receipts: [
          { id: "rcp_sim_01", script: "sim_equilibrium.py", verified: false, status: "STALE_UPSTREAM" }
        ],
        counter_evidence: ["Proposition 4 boundary fails when s -> 0 without continuity regularizer"],
        metrics: [{ label: "exact rational grid points", value: "20,412", denominator: "N=20,412 parameter tuples (2026-12)", source: "sim_equilibrium.py" }]
      }, null, 2)
    },
    unbound_deck: {
      id: "unbound_deck",
      titleZh: "汇报 Deck 醒目数字无分母、无时间窗、无出处",
      titleEn: "Deck Headline Metrics Missing Denominator, Window & Source",
      tag: "FAIL · 裸数字陷阱",
      content: [
        "# Q4 Growth Strategy Deck",
        "Slide 2: AI workflow boosts conversion by 3.4x and hits 98.6% accuracy!",
        "Slide 4: Market size reaches $42B with 50,000,000 active users.",
        "Notes: Drawn from internal brainstorm; primary user quotes pending."
      ].join("\n")
    },
    doi_only_gap: {
      id: "doi_only_gap",
      titleZh: "仅核对 DOI 存在性未核全文 + 差评反例待闭环",
      titleEn: "DOI-Only Citation Without Full-Text Check + Open Counterexamples",
      tag: "72/100 · 临界预警",
      content: [
        "# Empirical Review Brief (N=1,420 primary Reddit & Amazon reviews, 2026-10..2026-12)",
        "- Primary quote [rev_882]: \"Hardware lens is fine, but desktop export crashes on 20-min clips.\"",
        "- Metric: 34.2% of negative reviews (486 / 1,420 deduplicated reviews, Q4 2026) cite export failure [source: corpus_v2.jsonl].",
        "- Literature ref: doi:10.1287/mnsc.2024.0199 (verification_axes: existence=PASS, metadata=PASS, full_text=UNCHECKED, claim_support=UNCHECKED)",
        "- RunReceipt: sha256:44ab91c08f12e3 (PASS)",
        "- Counter-evidence gap: 19 pro-editor reviews contradicting mobile-first hypothesis still UNRESOLVED."
      ].join("\n")
    },
    clean_study: {
      id: "clean_study",
      titleZh: "10.9 万条一手评论 + 反例 + 哈希回执锁定基线",
      titleEn: "Hash-Locked Primary Corpus + Counterexamples + RunReceipt",
      tag: "PASS · 100/100 标杆",
      content: [
        "# Action-Camera Demand & Export Priority Study (Resovo Market + Science Ledger)",
        "- Primary corpus: N=109,429 deduplicated user comments across 8 communities (2025-01..2026-11) [source: product-reasoning.json sha256:7d91e4a2]",
        "- Primary quote [c_10492]: \"I stopped filming 360 because reframing a 15-minute ride takes 3 hours.\"",
        "- Bounded metric: 41.8% of workflow complaints (18,904 / 45,225 editing-related comments, 2025–2026) target keyframe & export friction [source: table_03_counts.csv].",
        "- Counter-evidence & scope limitation: Studio VR productions (>8K stereoscopic) prefer manual NLE node workflows and are excluded from v1 scope.",
        "- Literature verification: doi:10.1145/3544548.3581192 (verification_axes: existence=PASS, metadata=PASS, full_text=PASS, claim_support=PASS).",
        "- RunReceipt: rcp_091a (sha256:7d91e4a2cc01, exit_code=0, verified=true, stale_upstream=false).",
        "- Governance: CLI human sign-off receipt resovo.human-approval-receipt/1 (Ed25519 verified)."
      ].join("\n")
    }
  };

  function byId(id) { return document.getElementById(id); }
  function clearEl(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }
  function makeEl(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function analyzeText(rawText) {
    var text = String(rawText || "").trim();
    if (!text) {
      return { verdict: "UNPROVEN", score: 0, checks: [], counts: { ok: 0, warn: 0, bad: 1 } };
    }
    var lower = text.toLowerCase();
    var hasSynthetic = /synthetic_persona\s*=\s*true|gpt-simulated persona|llm-simulated|合成用户冒充|simulated persona interviews/i.test(text);
    var missingPrimary = /没有一手|无一手|未(?:采集|取得|提供)?一手|no primary (?:data|evidence)|without primary (?:data|evidence)/i.test(text);
    var hasPrimary = !missingPrimary && /primary quote|primary corpus|deduplicated (?:user )?(?:comments|reviews)|product-reasoning\.json|一手|真实评论|rev_\d+|c_\d+/i.test(text);

    var hasNumbers = /\b\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?x\b|\$\d+/i.test(text);
    var hasBoundDenominator = /\bn\s*=\s*[\d,]+|\(\s*[\d,]+\s*\/\s*[\d,]+|denominator|202\d-\d{2}/i.test(text);

    var missingCounter = /没有[^。\n]*反证|无反证|未[^。\n]*反证|没有[^。\n]*反例|no counter[- ]?evidence|without counter[- ]?evidence|counter-evidence:\s*none/i.test(text);
    var hasCounter = !missingCounter && /counter-evidence|counterexample|limitation|excluded from|反例|反证|局限/i.test(text);
    var counterUnresolved = /unresolved|待闭环/i.test(text);

    var hasStale = /"stale_upstream"\s*:\s*true|status"\s*:\s*"stale_upstream"|upstream_digest.*old/i.test(text);
    var missingReceipt = /没有\s*run_?receipt|无\s*run_?receipt|未[^。\n]*run_?receipt|no run_?receipt|without run_?receipt/i.test(text);
    var hasReceipt = !missingReceipt && /runreceipt|run_receipts|sha256:[0-9a-f]{6,}/i.test(text);

    var hasDoiUnchecked = /full_text\s*=\s*unchecked|claim_support\s*=\s*unchecked/i.test(text);
    var hasSourcePlaceholder = /\[source:\s*(?:待补|待定|todo|tbd|pending|unknown)\s*\]/i.test(text);
    var hasVerifiedLitOrSource = !hasSourcePlaceholder && /claim_support\s*=\s*pass|\[source:|"source"\s*:/i.test(text);

    var hasSelfSign = /autonomous_agent_auto|self-signed|mcp_auto_approve/i.test(text);
    var missingHuman = /没有人工签核|无人工签核|未(?:完成|取得|提供)?人工签核|no human sign-?off|without human sign-?off/i.test(text);
    var hasHumanReceipt = /resovo\.human-approval-receipt\/1|human sign-?off receipt|人工签核凭据/i.test(text);

    var checks = [];

    // 1. Primary vs Synthetic Evidence (22 pts)
    if (hasSynthetic) {
      checks.push({
        id: "primary_evidence", status: "bad", weight: 22, points: 0,
        labelZh: "一手实证 vs 合成用户红线", labelEn: "Primary Evidence vs Synthetic Persona Gate",
        summaryZh: "检出 LLM 合成访谈被当作真实需求证据（触发 BLOCKED）",
        summaryEn: "LLM-simulated personas used as demand proof (BLOCKED)",
        detailZh: "大模型扮演的用户访谈只能用于启发问题列表，绝不能冒充真实买手需求或付费意愿证据。",
        detailEn: "Simulated personas reflect model priors rather than real buyer pain or willingness to pay.",
        fixZh: "剔除合成访谈结论，采集真实社区评论、工单或具名买手行为证据（`resovo collect`）。",
        fixEn: "Remove synthetic persona claims and anchor on primary user comments, tickets, or field observations."
      });
    } else if (missingPrimary) {
      checks.push({
        id: "primary_evidence", status: "bad", weight: 22, points: 0,
        labelZh: "一手实证 vs 合成用户红线", labelEn: "Primary Evidence vs Synthetic Persona Gate",
        summaryZh: "文本明确声明没有一手数据", summaryEn: "The text explicitly declares that primary evidence is absent",
        detailZh: "否定句不会被当作一手证据；需要补充真实样本后再评估。", detailEn: "A negated evidence mention is not evidence; attach real samples before reassessment.",
        fixZh: "补充一手用户原话或实证语料。", fixEn: "Attach primary user excerpts or an empirical corpus."
      });
    } else if (hasPrimary) {
      checks.push({
        id: "primary_evidence", status: "ok", weight: 22, points: 22,
        labelZh: "一手实证 vs 合成用户红线", labelEn: "Primary Evidence vs Synthetic Persona Gate",
        summaryZh: "已锚定一手原话或去重实证语料", summaryEn: "Anchored in primary quotes / deduplicated corpus",
        detailZh: "研究主张直接绑定可回溯的一手样本标识。", detailEn: "Claims bind directly to traceable primary records.",
        fixZh: "保持样本哈希锁定。", fixEn: "Keep corpus digest pinned."
      });
    } else {
      checks.push({
        id: "primary_evidence", status: "warn", weight: 22, points: 11,
        labelZh: "一手实证 vs 合成用户红线", labelEn: "Primary Evidence vs Synthetic Persona Gate",
        summaryZh: "未显式声明一手原话或实证样本来源", summaryEn: "No explicit primary quote or empirical corpus ref found",
        detailZh: "纯内部脑暴或二手摘要不足以支撑有沉没成本的产品立项。", detailEn: "Secondary summaries alone should not drive high-cost product commitments.",
        fixZh: "补充一手用户原话引用或明确标为待验证假设。", fixEn: "Attach primary user excerpts or downgrade claims to open hypotheses."
      });
    }

    // 2. Metric Denominator & Window Binding (18 pts)
    if (hasNumbers && !hasBoundDenominator) {
      checks.push({
        id: "metric_binding", status: "bad", weight: 18, points: 0,
        labelZh: "醒目数字口径绑定（样本 N / 分母 / 时间窗）", labelEn: "Headline Metric Binding (N / Denominator / Window)",
        summaryZh: "存在裸百分比或倍数（如 3.4x / 98%），缺少样本分母 N 与时间窗口",
        summaryEn: "Unbound percentages/multipliers without denominator N or time window",
        detailZh: "不交代数的是什么、总体分母和时间范围的醒目数字属于不可证伪的广告腔。",
        detailEn: "Headline numbers without sample size, denominator, and period cannot be audited.",
        fixZh: "将每个关键数字改写为「分子 / 分母 N + 统计时间窗 + 原始表出处」。",
        fixEn: "Bind every headline figure to numerator/denominator N, observation window, and source file."
      });
    } else {
      checks.push({
        id: "metric_binding", status: "ok", weight: 18, points: 18,
        labelZh: "醒目数字口径绑定（样本 N / 分母 / 时间窗）", labelEn: "Headline Metric Binding (N / Denominator / Window)",
        summaryZh: "关键统计量已交代样本量 N 与时间口径", summaryEn: "Metrics declare sample N, denominator, and period",
        detailZh: "定量表述可复算、无假精度派生。", detailEn: "Quantitative claims are auditable without false precision.",
        fixZh: "维持图表与正文同一分母口径。", fixEn: "Keep chart captions aligned with text denominators."
      });
    }

    // 3. Upstream Invalidation & RunReceipt Freshness (20 pts)
    if (hasStale) {
      checks.push({
        id: "invalidation", status: "bad", weight: 20, points: 0,
        labelZh: "上游假设改动与执行回执（RunReceipt）一致性", labelEn: "Upstream Assumption & RunReceipt Freshness",
        summaryZh: "检出 STALE_UPSTREAM：上游假设已修改，下游定理或脚本回执仍停留在旧哈希",
        summaryEn: "STALE_UPSTREAM detected: downstream theorem/receipt points to an old digest",
        detailZh: "跨会话改稿或调参后未重跑复算脚本，会导致正文结论与实验代码静默脱节。",
        detailEn: "Editing an assumption without re-verifying dependent theorems and scripts causes silent paper drift.",
        fixZh: "运行 `resovo sync` 定位受影响节点，重跑复算脚本更新 `RunReceipt` 后再进投稿门禁。",
        fixEn: "Run `resovo sync`, re-execute affected scripts for fresh RunReceipts, then re-run `resovo gate`."
      });
    } else if (missingReceipt) {
      checks.push({
        id: "invalidation", status: "bad", weight: 20, points: 0,
        labelZh: "上游假设改动与执行回执（RunReceipt）一致性", labelEn: "Upstream Assumption & RunReceipt Freshness",
        summaryZh: "文本明确声明没有 RunReceipt", summaryEn: "The text explicitly declares that no RunReceipt is available",
        detailZh: "否定句不会被当作有效回执；当前无法检查执行新鲜度。", detailEn: "A negated receipt mention is not a receipt; execution freshness cannot be checked.",
        fixZh: "生成并附加真实执行回执。", fixEn: "Generate and attach a real execution receipt."
      });
    } else if (hasReceipt) {
      checks.push({
        id: "invalidation", status: "warn", weight: 20, points: 10,
        labelZh: "上游假设改动与执行回执（RunReceipt）一致性", labelEn: "Upstream Assumption & RunReceipt Freshness",
        summaryZh: "检测到回执文本，尚未独立验证", summaryEn: "Receipt text detected; independent verification is still required",
        detailZh: "纯文本扫描只能确认提及，不能确认回执有效或哈希匹配。", detailEn: "Text scanning detects a mention, not receipt validity or digest equality.",
        fixZh: "每次改稿后持续运行被动扫盘。", fixEn: "Continue passive `resovo sync` checks after edits."
      });
    } else {
      checks.push({
        id: "invalidation", status: "warn", weight: 20, points: 10,
        labelZh: "上游假设改动与执行回执（RunReceipt）一致性", labelEn: "Upstream Assumption & RunReceipt Freshness",
        summaryZh: "未附带 SHA-256 数据指纹或脚本执行回执", summaryEn: "No SHA-256 artifact digest or RunReceipt attached",
        detailZh: "缺少哈希锁定时，后续上游改动无法自动触发失效告警。", detailEn: "Without content hashes, future upstream edits cannot trigger automatic invalidation.",
        fixZh: "使用 `resovo import` 与 `resovo receipt` 为核心数据表和脚本生成哈希回执。", fixEn: "Lock artifacts and scripts with `resovo import` and `resovo receipt`."
      });
    }

    // 4. Counter-Evidence & Scope Boundary (16 pts)
    if (!hasCounter) {
      checks.push({
        id: "counter_evidence", status: "bad", weight: 16, points: 0,
        labelZh: "反例与适用边界覆盖", labelEn: "Counter-Evidence & Scope Limitations",
        summaryZh: "零反例记录：未列出推翻或限制当前主张的负向证据",
        summaryEn: "Zero counterexamples or scope limitations recorded",
        detailZh: "只挑顺眼证据的报告在真实投放和同行评审中极易被一击证伪。",
        detailEn: "One-sided briefs without counterexamples fail under peer review and live market spend.",
        fixZh: "显式记录不适用人群、反面差评或定理失效边界。",
        fixEn: "Record explicit counterexamples, non-target segments, or boundary conditions."
      });
    } else if (counterUnresolved) {
      checks.push({
        id: "counter_evidence", status: "warn", weight: 16, points: 8,
        labelZh: "反例与适用边界覆盖", labelEn: "Counter-Evidence & Scope Limitations",
        summaryZh: "已采集反例，但仍有 UNRESOLVED 反证未收敛进适用范围",
        summaryEn: "Counterexamples captured, but UNRESOLVED items remain open",
        detailZh: "反例尚未转化为明确的产品范围收缩或分群实验假设。",
        detailEn: "Open counterexamples still need to narrow claim scope or spawn a validation test.",
        fixZh: "收窄主张适用边界或登记针对性验证实验。",
        fixEn: "Narrow claim scope or bind an explicit validation contract."
      });
    } else {
      checks.push({
        id: "counter_evidence", status: "ok", weight: 16, points: 16,
        labelZh: "反例与适用边界覆盖", labelEn: "Counter-Evidence & Scope Limitations",
        summaryZh: "反例与适用边界已完整纳入主张约束", summaryEn: "Counterexamples and scope boundaries explicitly integrated",
        detailZh: "主张强度与证据覆盖边界一致。", detailEn: "Claim strength matches evidence boundary.",
        fixZh: "保持正反证同账本维护。", fixEn: "Keep counterexamples versioned alongside claims."
      });
    }

    // 5. Citation & Source Support Axes (12 pts)
    if (hasDoiUnchecked) {
      checks.push({
        id: "citation_axes", status: "warn", weight: 12, points: 4,
        labelZh: "文献与信源四轴核验（不止于 DOI 存在）", labelEn: "Four-Axis Source Verification (Beyond Bare DOI)",
        summaryZh: "DOI 元数据存在，但全文核对（full_text）与论点支撑（claim_support）仍为 UNCHECKED",
        summaryEn: "DOI resolves, but full_text and claim_support axes remain UNCHECKED",
        detailZh: "查到一篇论文的 DOI 绝不等于该论文真的支持你的引述结论（RES-173 红线）。",
        detailEn: "A resolved DOI proves metadata existence, not that the paper's full text supports your claim.",
        fixZh: "核对原文具体段落后再将 `claim_support` 升级为 PASS。",
        fixEn: "Verify the primary passage before marking `full_text` and `claim_support` as PASS."
      });
    } else if (hasVerifiedLitOrSource) {
      checks.push({
        id: "citation_axes", status: "ok", weight: 12, points: 12,
        labelZh: "文献与信源四轴核验（不止于 DOI 存在）", labelEn: "Four-Axis Source Verification (Beyond Bare DOI)",
        summaryZh: "出处与全文支撑轴均已核清", summaryEn: "Primary source excerpts and claim-support axes verified",
        detailZh: "引文与原文语义匹配可查。", detailEn: "Citations map cleanly to verified source passages.",
        fixZh: "保持一手出处摘录。", fixEn: "Preserve primary excerpt hashes."
      });
    } else {
      checks.push({
        id: "citation_axes", status: "bad", weight: 12, points: 0,
        labelZh: "文献与信源四轴核验（不止于 DOI 存在）", labelEn: "Four-Axis Source Verification (Beyond Bare DOI)",
        summaryZh: "未检测到任何可回溯的信源标识或文献支撑记录",
        summaryEn: "No traceable source identifiers or verified excerpts detected",
        detailZh: "无出处的断言在成稿与 Deck 门禁中将被拦截。",
        detailEn: "Unsourced assertions fail Resovo's review_ready and publication_ready gates.",
        fixZh: "为每条核心主张绑定 `[source: ...]` 或四轴核验文献记录。",
        fixEn: "Bind `[source: ...]` or 4-axis verified literature evidence to every core claim."
      });
    }

    // 6. Human Authority Gate (12 pts)
    if (hasSelfSign) {
      checks.push({
        id: "human_authority", status: "bad", weight: 12, points: 0,
        labelZh: "具名人类签核与 Episode 权限边界", labelEn: "Independent Human Judgment & Episode Boundary",
        summaryZh: "检出 Agent 自签 `HUMAN_SIGNED` 越权记录",
        summaryEn: "Autonomous self-signed `HUMAN_SIGNED` judgment detected",
        detailZh: "自治 Agent 永远不能给自己签发终审放行或篡改研究章程。",
        detailEn: "Autonomous agents can never self-issue `HUMAN_SIGNED` approvals or alter study constitutions.",
        fixZh: "撤销越权记录，使用独立 Ed25519 `resovo.human-approval-receipt/1` 由人类研究者签核。",
        fixEn: "Revoke self-signed status and sign via an independent Ed25519 `resovo.human-approval-receipt/1`."
      });
    } else if (missingHuman) {
      checks.push({
        id: "human_authority", status: "bad", weight: 12, points: 0,
        labelZh: "具名人类签核与 Episode 权限边界", labelEn: "Independent Human Judgment & Episode Boundary",
        summaryZh: "文本明确声明没有人工签核", summaryEn: "The text explicitly declares that human sign-off is absent",
        detailZh: "没有人工签核时不能通过正式研究门禁。", detailEn: "A formal research gate cannot pass without human sign-off.",
        fixZh: "由具名研究者通过独立凭据完成签核。", fixEn: "Obtain sign-off from a named researcher through an independent credential."
      });
    } else {
      checks.push({
        id: "human_authority", status: "warn", weight: 12, points: 6,
        labelZh: "具名人类签核与 Episode 权限边界", labelEn: "Independent Human Judgment & Episode Boundary",
        summaryZh: hasHumanReceipt ? "检测到签核凭据文本，浏览器未验证签名" : "未提供可验证的人工签核凭据",
        summaryEn: hasHumanReceipt ? "Approval receipt text detected; the browser has not verified its signature" : "No verifiable human approval receipt supplied",
        detailZh: "纯文本预检只区分未提供、已提及和可解析结构；签名有效性必须由正式验证器确认。", detailEn: "Text pre-check separates absence and mention from parsed structure; signature validity requires the formal verifier.",
        fixZh: "在 Resovo 正式验证器中核验 Ed25519 签核凭据。", fixEn: "Verify the Ed25519 approval receipt in Resovo's formal verifier."
      });
    }

    var score = 0, ok = 0, warn = 0, bad = 0;
    checks.forEach(function (c) {
      score += c.points;
      if (c.status === "ok") ok += 1;
      else if (c.status === "warn") warn += 1;
      else bad += 1;
    });
    var verdict = (hasSynthetic || hasSelfSign) ? "BLOCKED" : (bad > 0 || score < 75 ? "FAIL" : "PASS_WITH_GAP");
    return { verdict: verdict, score: score, checks: checks, counts: { ok: ok, warn: warn, bad: bad }, credential_assurance: "text_mention_only" };
  }

  function buildReviewMemo(rep, lang) {
    var isEn = lang === "en";
    var focus = rep.checks.filter(function (c) { return c.status === "bad"; });
    if (!focus.length) focus = rep.checks.filter(function (c) { return c.status === "warn"; });
    var bullets = focus.map(function (c) {
      return "- [" + c.status.toUpperCase() + "] " + (isEn ? c.labelEn : c.labelZh) + ": " + (isEn ? c.summaryEn : c.summaryZh) + "\n  -> " + (isEn ? c.fixEn : c.fixZh);
    }).join("\n") || (isEn ? "- No text blocker found; credential validity and human approval still require formal verification." : "- 文本未检出阻断项；凭据有效性与人工签核仍须由正式验证器核验。");

    if (isEn) {
      return {
        subject: "Resovo Evidence Gate Pre-Check (" + rep.score + "/100 · " + rep.verdict + ")",
        body: "Hi team,\n\nBefore locking this product roadmap / manuscript revision, I ran a local zero-upload Resovo Evidence Checkup (" + rep.score + "/100, verdict: " + rep.verdict + ").\n\nItems to resolve before gate sign-off:\n" + bullets + "\n\nRe-verify locally (zero upload): https://roy-tong.github.io/ovo/resovo-check/en.html"
      };
    }
    return {
      subject: "Resovo 证据账本门禁预检单（" + rep.score + "/100 · " + rep.verdict + "）",
      body: "你好，\n\n在推进立项决策 / 提交论文与 Deck 定稿前，我用 Resovo 跑了一次本地零上传证据体检，当前得分 " + rep.score + "/100（结论：" + rep.verdict + "）。\n\n签核前需闭环的事项：\n" + bullets + "\n\n本地免上传复核入口：https://roy-tong.github.io/ovo/resovo-check/"
    };
  }

  function drawCard(canvas, rep, isEn) {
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
    ctx.fillText("RESOVO · ZERO-UPLOAD EVIDENCE & CLAIM HYGIENE DOCKET", 58, 76);

    var vc = rep.verdict === "PASS" ? "#C5ED70" : (rep.verdict === "PASS_WITH_GAP" ? "#F3D36B" : "#FF7A59");
    ctx.fillStyle = vc;
    ctx.font = "700 44px system-ui, -apple-system, sans-serif";
    ctx.fillText((isEn ? "SCORE: " : "证据就绪分: ") + rep.score + "/100 · " + rep.verdict, 58, 136);

    var y = 192;
    rep.checks.forEach(function (c) {
      var sc = c.status === "ok" ? "#C5ED70" : (c.status === "warn" ? "#F3D36B" : "#FF7A59");
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(58, y - 24, w - 116, 48);
      ctx.fillStyle = sc;
      ctx.font = "700 16px ui-monospace, Menlo, monospace";
      ctx.fillText("[" + c.status.toUpperCase() + "]", 74, y + 5);
      ctx.fillStyle = "#F5F6F1";
      ctx.font = "600 17px system-ui, -apple-system, sans-serif";
      ctx.fillText(isEn ? c.labelEn : c.labelZh, 165, y + 5);
      y += 58;
    });

    ctx.fillStyle = "#8B9186";
    ctx.font = "400 16px ui-monospace, Menlo, monospace";
    ctx.fillText("100% local check · zero manuscript or review text uploaded · roy-tong.github.io/ovo/resovo-check/", 58, h - 48);
  }

  function init() {
    var root = byId("resovoCheckApp");
    if (!root) return;
    var isEn = root.dataset.lang === "en";
    var lang = isEn ? "en" : "zh";
    var lastRep = null;
    var replayTimer = null;

    var presetHost = byId("rsPresets");
    clearEl(presetHost);
    Object.keys(PRESETS).forEach(function (key) {
      var p = PRESETS[key];
      var btn = makeEl("button", "aud-preset");
      btn.type = "button";
      btn.dataset.preset = key;
      btn.appendChild(makeEl("strong", "", isEn ? p.titleEn : p.titleZh));
      btn.appendChild(makeEl("small", "", p.tag));
      btn.addEventListener("click", function () {
        byId("raw-input").value = p.content;
        runCheck(p.content, key);
      });
      presetHost.appendChild(btn);
    });

    function renderNode(c) {
      var d = makeEl("details");
      if (c.status === "bad") d.open = true;
      var s = makeEl("summary");
      var left = makeEl("span");
      var tag = c.status === "ok" ? " OK " : (c.status === "warn" ? "WARN" : "BAD ");
      left.appendChild(makeEl("span", "aud-tag " + c.status, tag));
      left.appendChild(document.createTextNode((isEn ? c.labelEn : c.labelZh) + " — " + (isEn ? c.summaryEn : c.summaryZh)));
      var right = makeEl("span", "", c.points + "/" + c.weight + " pts");
      s.appendChild(left);
      s.appendChild(right);
      d.appendChild(s);

      var body = makeEl("div", "aud-term-body " + c.status);
      body.appendChild(makeEl("div", "", isEn ? c.detailEn : c.detailZh));
      body.appendChild(makeEl("div", "aud-term-fix", (isEn ? "Action: " : "门禁修复：") + (isEn ? c.fixEn : c.fixZh)));
      d.appendChild(body);
      return d;
    }

    function replay(checks, instant, runKey) {
      if (replayTimer) clearInterval(replayTimer);
      var box = byId("rsTermRows");
      clearEl(box);
      var seen = false;
      if (runKey) {
        try {
          seen = window.localStorage.getItem("ovo-rs-seen:" + runKey) === "1";
          window.localStorage.setItem("ovo-rs-seen:" + runKey, "1");
        } catch (_e) {}
      }
      var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (instant || reduced || seen) {
        checks.forEach(function (c) { box.appendChild(renderNode(c)); });
        return;
      }
      var idx = 0;
      replayTimer = setInterval(function () {
        if (idx >= checks.length) {
          clearInterval(replayTimer);
          replayTimer = null;
          return;
        }
        box.appendChild(renderNode(checks[idx]));
        idx += 1;
      }, 85);
    }

    function runCheck(text, presetKey) {
      document.querySelectorAll("[data-preset]").forEach(function (b) {
        b.classList.toggle("active", Boolean(presetKey && b.dataset.preset === presetKey));
      });
      var rep = analyzeText(text);
      lastRep = rep;
      byId("rsResult").classList.remove("aud-hidden");

      var banner = byId("rsBanner");
      banner.className = "aud-alert " + (rep.verdict === "FAIL" || rep.verdict === "BLOCKED" ? "bad" : "warn");
      banner.textContent = rep.score < 75
        ? (isEn
          ? "Pre-Decision / Pre-Submission Warning (" + rep.score + "/100 < 75 · " + rep.verdict + "): " + rep.counts.bad + " critical evidence gap(s) auto-expanded below."
          : "立项 / 定稿门禁警告（" + rep.score + "/100 < 75 · " + rep.verdict + "）：检出 " + rep.counts.bad + " 项高危证据缺口，已在下方自动展开。")
        : (isEn
          ? "Text Pre-Check Complete (" + rep.score + "/100 · " + rep.verdict + "): Text mentions are not validated credentials; formal sign-off remains separate."
          : "文本预检完成（" + rep.score + "/100 · " + rep.verdict + "）：提及凭据不等于凭据有效，正式人工签核仍需单独核验。");

      var kpis = byId("rsKpis");
      clearEl(kpis);
      [
        { cls: rep.score < 75 ? "bad" : "ok", k: isEn ? "EVIDENCE SCORE" : "证据就绪分", v: rep.score + " / 100", n: rep.score < 75 ? (isEn ? "Below 75 gate" : "低于 75 准入线") : (isEn ? "Clears ≥ 75 gate" : "达到 ≥ 75 准入线") },
        { cls: rep.counts.bad > 0 ? "bad" : "ok", k: isEn ? "BLOCKERS (BAD)" : "标红缺口 (BAD)", v: String(rep.counts.bad), n: (isEn ? "Warn " : "提示 ") + rep.counts.warn + " · OK " + rep.counts.ok },
        { cls: rep.verdict === "PASS" ? "ok" : (rep.verdict === "PASS_WITH_GAP" ? "warn" : "bad"), k: "VERDICT", v: rep.verdict, n: isEn ? "Canonical OVO verdict" : "标准 OVO 门禁裁决" },
        { cls: "ok", k: isEn ? "PRIVACY" : "隐私边界", v: "0 Bytes", n: isEn ? "100% browser-local" : "文稿零上传" }
      ].forEach(function (c) {
        var box = makeEl("div", "aud-kpi " + c.cls);
        box.appendChild(makeEl("div", "k", c.k));
        box.appendChild(makeEl("div", "v", c.v));
        box.appendChild(makeEl("div", "n", c.n));
        kpis.appendChild(box);
      });

      byId("rsTermMeta").textContent = "$ resovo gate --offline --scope review_ready (" + (presetKey || "custom_input") + ")";
      replay(rep.checks, false, (presetKey || "custom") + ":" + rep.score);

      var memo = buildReviewMemo(rep, lang);
      byId("rsMemoSubj").value = memo.subject;
      byId("rsMemoBody").value = memo.body;

      drawCard(byId("share-canvas"), rep, isEn);
      renderStudySandbox();
    }

    var studyCurve = "ramp";
    var WEIGHT_SCALE = 10000;

    function hamiltonInt(total, weights) {
      var sumW = weights.reduce(function (a, b) { return a + b; }, 0);
      var floors = [];
      var rems = [];
      var base = 0;
      for (var i = 0; i < weights.length; i++) {
        var prod = total * weights[i];
        var q = Math.floor(prod / sumW);
        floors.push(q);
        base += q;
        rems.push({ r: prod % sumW, w: weights[i], idx: i });
      }
      rems.sort(function (a, b) {
        if (b.r !== a.r) return b.r - a.r;
        if (b.w !== a.w) return b.w - a.w;
        return a.idx - b.idx;
      });
      for (var k = 0; k < total - base; k++) floors[rems[k].idx] += 1;
      return floors;
    }

    function studyCurveWeights(days, shape) {
      if (days === 1) return [WEIGHT_SCALE];
      var out = [];
      for (var i = 0; i < days; i++) {
        if (shape === "flat") out.push(WEIGHT_SCALE);
        else if (shape === "ramp") out.push(5500 + Math.floor((9000 * i) / (days - 1)));
        else {
          var x = i / (days - 1);
          out.push(Math.max(1000, Math.round((Math.exp(-Math.pow((x - 0.5) / 0.24, 2) / 2) + 0.15) * WEIGHT_SCALE)));
        }
      }
      return out;
    }

    function coarseEst(v) {
      var q = Math.max(0, Math.round(v));
      if (q < 10) return q;
      if (q < 50) return Math.round(q / 5) * 5;
      return Math.round(q / 10) * 10;
    }

    function renderStudySandbox() {
      var quotaEl = byId("rsSbxQuota");
      if (!quotaEl) return;
      var total = Number(quotaEl.value || 120);
      var days = Number(byId("rsSbxDays").value || 14);
      var floor = Number(byId("rsSbxFloor").value || 25);
      var secPct = Number(byId("rsSbxSecShare").value || 0);
      var secName = byId("rsSbxSecTrack").value;
      var primName = isEn ? "primary_empirical" : "主实证研究线";

      byId("rsSbxQuotaOut").textContent = String(total);
      byId("rsSbxDaysOut").textContent = isEn ? (days + " days") : (days + " 天");
      byId("rsSbxCurveOut").textContent = studyCurve;
      byId("rsSbxFloorOut").textContent = String(floor);
      byId("rsSbxSecShareOut").textContent = secPct + "%";

      var secAlloc = secPct > 0 ? Math.floor((total * secPct) / 100) : 0;
      var allocs = {};
      var folded = null;
      if (secAlloc > 0 && secAlloc < floor) {
        folded = { from: secName, to: primName, attempted: secAlloc, floor: floor };
        allocs[primName] = total;
      } else if (secAlloc > 0) {
        allocs[primName] = total - secAlloc;
        allocs[secName] = secAlloc;
      } else {
        allocs[primName] = total;
      }

      var weights = studyCurveWeights(days, studyCurve);
      var perTrack = {};
      Object.keys(allocs).forEach(function (t) { perTrack[t] = hamiltonInt(allocs[t], weights); });
      var daily = [];
      var cum = 0;
      for (var d = 0; d < days; d++) {
        var daySum = 0;
        Object.keys(perTrack).forEach(function (t) { daySum += perTrack[t][d]; });
        cum += daySum;
        daily.push({ day: d + 1, q: daySum, cum: cum });
      }

      var kpis = byId("rsSbxKpis");
      clearEl(kpis);
      [
        { cls: "ok", k: isEn ? "EXACT QUOTA" : "确定总配额（零漂移）", v: String(total), n: cum === total ? (isEn ? "Hamilton sum verified" : "逐日求和严丝合缝") : "ERR" },
        { cls: "", k: isEn ? "AVG / DAY" : "日均配额", v: String(Math.floor(total / days)), n: days + (isEn ? " days · " : " 天 · ") + studyCurve.toUpperCase() },
        { cls: folded ? "warn" : "ok", k: isEn ? "ACTIVE TRACKS" : "生效研究线", v: String(Object.keys(allocs).length), n: Object.keys(allocs).map(function (t) { return t + " " + allocs[t]; }).join(" · ") }
      ].forEach(function (item) {
        var box = makeEl("div", "aud-kpi " + item.cls);
        box.appendChild(makeEl("div", "k", item.k));
        box.appendChild(makeEl("div", "v", item.v));
        box.appendChild(makeEl("div", "n", item.n));
        kpis.appendChild(box);
      });

      var roll = byId("rsSbxRollover");
      if (folded) {
        roll.classList.remove("aud-hidden");
        roll.textContent = isEn
          ? "Anti-fragmentation fold-back: secondary track " + folded.from + " (" + folded.attempted + ") fell below the minimum power floor (" + folded.floor + ") and automatically folded back into " + folded.to + "."
          : "防碎片化自动并回：次课题 " + folded.from + " 原分得 " + folded.attempted + "，低于最小有效样本/复算门槛（" + folded.floor + "），已自动全额并回 " + folded.to + "。";
      } else {
        roll.classList.add("aud-hidden");
      }

      var svg = byId("rsSbxSvg");
      clearEl(svg);
      var NS = "http://www.w3.org/2000/svg";
      var W = 640; var H = 196; var pL = 42; var pR = 12; var pT = 16; var pB = 26;
      var pW = W - pL - pR; var pH = H - pT - pB;
      var maxV = 1;
      daily.forEach(function (r) { if (r.q > maxV) maxV = r.q; });
      [0, 0.5, 1].forEach(function (f) {
        var y = pT + pH * (1 - f);
        var ln = document.createElementNS(NS, "line");
        ln.setAttribute("x1", String(pL)); ln.setAttribute("x2", String(W - pR));
        ln.setAttribute("y1", y.toFixed(1)); ln.setAttribute("y2", y.toFixed(1));
        ln.setAttribute("stroke", "#e3e0d7");
        svg.appendChild(ln);
      });
      var step = pW / daily.length;
      var bW = Math.max(4, Math.min(32, step * 0.72));
      daily.forEach(function (r, idx) {
        var h = (r.q / maxV) * pH;
        var x = pL + idx * step + (step - bW) / 2;
        var y = pT + pH - h;
        var rect = document.createElementNS(NS, "rect");
        rect.setAttribute("x", x.toFixed(1)); rect.setAttribute("y", y.toFixed(1));
        rect.setAttribute("width", bW.toFixed(1)); rect.setAttribute("height", Math.max(1, h).toFixed(1));
        rect.setAttribute("rx", "2"); rect.setAttribute("fill", "#274c77");
        svg.appendChild(rect);
        if (daily.length <= 15 || idx === 0 || idx === daily.length - 1 || (idx + 1) % 5 === 0) {
          var lbl = document.createElementNS(NS, "text");
          lbl.setAttribute("x", (x + bW / 2).toFixed(1)); lbl.setAttribute("y", String(H - 6));
          lbl.setAttribute("text-anchor", "middle"); lbl.setAttribute("font-size", "10"); lbl.setAttribute("fill", "#525750");
          lbl.textContent = "D" + r.day;
          svg.appendChild(lbl);
        }
      });

      var scoreFactor = lastRep ? Math.max(0.55, Math.min(1.10, lastRep.score / 85)) : 1.0;
      var base = (allocs[primName] / 10) * scoreFactor;
      var lo = coarseEst(base * 0.70);
      var hi = Math.max(lo, coarseEst(base * 1.25));
      byId("rsSbxApprox").textContent = "≈ " + lo + "–" + hi + (isEn ? " potentially closable claims" : " 条潜在可闭环主张");
    }

    document.querySelectorAll("[data-study-curve]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        studyCurve = btn.dataset.studyCurve;
        document.querySelectorAll("[data-study-curve]").forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
        renderStudySandbox();
      });
    });
    ["rsSbxQuota", "rsSbxDays", "rsSbxFloor", "rsSbxSecTrack", "rsSbxSecShare"].forEach(function (id) {
      var el = byId(id);
      if (el) {
        el.addEventListener("input", renderStudySandbox);
        el.addEventListener("change", renderStudySandbox);
      }
    });

    byId("rsSkipBtn").addEventListener("click", function () {
      if (lastRep) replay(lastRep.checks, true, null);
    });
    byId("paste-toggle").addEventListener("click", function () {
      byId("paste-box").classList.toggle("aud-hidden");
    });
    byId("run-paste").addEventListener("click", function () {
      runCheck(byId("raw-input").value, null);
    });

    var filesIn = byId("files");
    var drop = byId("drop");
    function handleFile(f) {
      if (!f) return;
      f.text().then(function (t) {
        byId("raw-input").value = t;
        runCheck(t, null);
      });
    }
    filesIn.addEventListener("change", function () { if (filesIn.files[0]) handleFile(filesIn.files[0]); });
    drop.addEventListener("dragover", function (e) { e.preventDefault(); });
    drop.addEventListener("drop", function (e) { e.preventDefault(); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); });

    byId("rsCopyMemo").addEventListener("click", async function () {
      var txt = "Subject: " + byId("rsMemoSubj").value + "\n\n" + byId("rsMemoBody").value;
      try {
        await navigator.clipboard.writeText(txt);
        byId("rsMemoHint").textContent = isEn ? "Copied review memo!" : "已复制评审备忘录草稿";
      } catch (_e) {
        byId("rsMemoHint").textContent = isEn ? "Copy manually" : "请手动复制";
      }
      setTimeout(function () { byId("rsMemoHint").textContent = ""; }, 2200);
    });

    byId("dl-card").addEventListener("click", function () {
      if (!lastRep) return;
      var a = document.createElement("a");
      a.download = "resovo-evidence-checkup.png";
      a.href = byId("share-canvas").toDataURL("image/png");
      a.click();
    });

    runCheck(PRESETS.synthetic_persona.content, "synthetic_persona");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
