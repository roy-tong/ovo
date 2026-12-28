/* OVO Lab · Adovo Zero-Login Pre-Spend Audit & Hamilton Pacing Sandbox (Strict CSP, Zero Dependencies) */
(function () {
  "use strict";

  var SYMBOLS = { USD: "$", CNY: "¥", EUR: "€", GBP: "£" };
  var WEIGHT_SCALE = 10000;
  var DEEP_TIMEOUT_MS = 2600;

  var PRESETS = [
    {
      id: "shopify-dtc-bleed",
      brand: "TrailSpark Gear",
      tag: "DTC · Meta/TikTok",
      channel: "meta",
      currency: "USD",
      wasteBand: "≈ 25–35%",
      titleZh: "Shopify 跨境独立站（典型出血）",
      titleEn: "Shopify DTC Store (Classic Bleed)",
      url: "https://trailspark.example.com/products/ultralight-stove?utm_source=meta&fbclid=fb_991",
      checks: [
        { id: "tracking", labelZh: "UTM / Click-ID 跳转留存", labelEn: "UTM / Click-ID Redirect Preservation", status: "bad", weight: 18, ms: 2.1,
          summaryZh: "302 跳转剥离 fbclid 与 utm_content", summaryEn: "302 redirect strips fbclid & utm_content",
          detailZh: "2 次跳转后点击标识丢失，广告系列无法回传真实成交，算法被迫盲投。", detailEn: "Click IDs are dropped across 2 redirect hops, blinding platform optimization.",
          fixZh: "在 CDN/独立站重定向规则中透传全部查询参数并用 Adovo 探针复测。", fixEn: "Preserve query strings on CDN/storefront redirects and verify with Adovo probe." },
        { id: "http", labelZh: "着陆页 HTTP 与首包耗时", labelEn: "Landing HTTP & TTFB Latency", status: "warn", weight: 12, ms: 2.8,
          summaryZh: "HTTP 200 但 TTFB 1,840ms 偏慢", summaryEn: "HTTP 200 but slow 1,840ms TTFB",
          detailZh: "移动端信息流点击超过 1.5s 易流失 15–25% 访问。", detailEn: "Mobile feed clicks bounce heavily above 1,500ms TTFB.",
          fixZh: "开启边缘缓存、压缩首屏主图并移除阻塞脚本。", fixEn: "Enable edge caching, compress hero media, and remove render-blocking scripts." },
        { id: "stock", labelZh: "主推 SKU 库存熔断校验", labelEn: "Primary SKU Inventory Guard", status: "bad", weight: 16, ms: 1.9,
          summaryZh: "主推款 JSON-LD 标记 OutOfStock（已售罄）", summaryEn: "Primary SKU JSON-LD shows OutOfStock",
          detailZh: "此时投放会直接把预算烧进无法下单的断货商品页。", detailEn: "Running paid traffic to an out-of-stock PDP burns spend immediately.",
          fixZh: "切换在售 SKU 并开启 adovo guard 半夜断货自动暂停。", fixEn: "Switch to an in-stock SKU and enable adovo guard automatic stockout pause." },
        { id: "price", labelZh: "广告承诺与页面标价一致", labelEn: "Ad Promise vs Page Price Match", status: "bad", weight: 10, ms: 1.6,
          summaryZh: "广告标价与页面 Offer 价格不匹配", summaryEn: "Ad price mismatches landing Offer price",
          detailZh: "落地涨价会直接拉崩结账率并抬升售后拒付。", detailEn: "Price mismatch collapses checkout CVR and triggers chargebacks.",
          fixZh: "同步刷新广告文案、着陆页标价与 JSON-LD priceCurrency。", fixEn: "Align ad copy, landing price, and JSON-LD Offer priceCurrency." },
        { id: "msg", labelZh: "首屏痛点承接对齐", labelEn: "First-Fold Pain Message Match", status: "bad", weight: 12, ms: 2.0,
          summaryZh: "首屏匹配度仅 42%，缺少痛点证明", summaryEn: "42% first-fold match; missing proof",
          detailZh: "点击预期与首屏 H1 断层，3 秒跳失率偏高。", detailEn: "Ad hook does not appear in hero H1/CTA, causing rapid bounce.",
          fixZh: "用 Resovo 买手原话重写首屏标题与实测对比块。", fixEn: "Rewrite hero headline and comparison block using Resovo buyer language." },
        { id: "capi", labelZh: "CAPI 服务端去重 (event_id)", labelEn: "Server-Side CAPI Deduplication", status: "bad", weight: 10, ms: 1.7,
          summaryZh: "缺少浏览器与服务端 event_id 去重键", summaryEn: "Missing browser/server event_id dedup",
          detailZh: "双端重复计单导致平台 ROAS 虚高 2.1×。", detailEn: "Duplicate pixel + server events inflate claimed ROAS by 2.1x.",
          fixZh: "双端透传同一订单 event_id 并跑 7 天事件对账。", fixEn: "Pass identical order event_id across pixel and CAPI and reconcile 7 days." },
        { id: "net", labelZh: "退款核减与品牌词防截胡", labelEn: "Net-Cash Refund & Brand-Term Hygiene", status: "bad", weight: 12, ms: 1.8,
          summaryZh: "未核减退款/拒付且未排除品牌词", summaryEn: "No refund netting; brand terms unexcluded",
          detailZh: "老客搜品牌词与后续退款被算成广告净利。", detailEn: "Branded searches and refunded orders pollute reported ROAS.",
          fixZh: "启用 Adovo 三层归因账本（平台 / 站内 / 扣退款新客净毛利）。", fixEn: "Enable Adovo 3-tier attribution ledger (Platform / Observed / Verified POAS)." },
        { id: "mandate", labelZh: "预算红线与学习期 20% 锁", labelEn: "Mandate Cap & 20% Learning Lock", status: "bad", weight: 10, ms: 1.3,
          summaryZh: "未设 PAUSED 优先门禁与单组止损线", summaryEn: "Missing PAUSED-first gate & stop-loss cap",
          detailZh: "缺乏具名预算宪法与学习期步幅上限。", detailEn: "No signed budget ceiling or learning-phase step guardrail.",
          fixZh: "先在下方沙盘锁清整数预算，再用独立 CLI 签署 Mandate。", fixEn: "Lock exact integer budget in the sandbox below, then sign Mandate via CLI." }
      ]
    },
    {
      id: "oss-devtool-launch",
      brand: "VectorLite CLI",
      tag: "OSS · Google/X",
      channel: "x",
      currency: "USD",
      wasteBand: "≈ 20–30%",
      titleZh: "开源开发者工具（GitHub + Docs）",
      titleEn: "Open-Source DevTool (GitHub + Docs)",
      url: "https://vectorlite.example.dev/?utm_source=x&utm_campaign=launch_v2",
      checks: [
        { id: "tracking", labelZh: "UTM / Click-ID 跳转留存", labelEn: "UTM / Click-ID Preservation", status: "ok", weight: 18, ms: 1.4,
          summaryZh: "0 跳转，参数完整保留", summaryEn: "0 hops; all query params preserved", detailZh: "着陆页无中间重定向丢参。", detailEn: "Clean direct landing with zero dropped params.", fixZh: "保持当前路由配置。", fixEn: "Keep current routing." },
        { id: "http", labelZh: "着陆页 HTTP 与首包耗时", labelEn: "Landing HTTP & Latency", status: "ok", weight: 12, ms: 1.3,
          summaryZh: "HTTP 200 · 420ms", summaryEn: "HTTP 200 · 420ms", detailZh: "文档页加载迅速。", detailEn: "Fast docs page TTFB.", fixZh: "维持静态边缘缓存。", fixEn: "Maintain edge cache." },
        { id: "stock", labelZh: "转化入口可用性", labelEn: "Conversion Entry Availability", status: "ok", weight: 16, ms: 1.1,
          summaryZh: "安装命令与试用入口可用", summaryEn: "Install command & trial CTA live", detailZh: "核心转化路径可访问。", detailEn: "Core install path reachable.", fixZh: "持续监控下载链接。", fixEn: "Keep monitoring download links." },
        { id: "price", labelZh: "结构化元数据声明", labelEn: "Structured Metadata (JSON-LD)", status: "warn", weight: 10, ms: 1.5,
          summaryZh: "缺少 SoftwareApplication 结构化声明", summaryEn: "Missing SoftwareApplication JSON-LD", detailZh: "不利于 AI 检索与 GEO 精准引用。", detailEn: "Limits machine-readable GEO/AI indexing.", fixZh: "在页头补充标准 JSON-LD 声明。", fixEn: "Add SoftwareApplication JSON-LD." },
        { id: "msg", labelZh: "首屏痛点承接对齐", labelEn: "First-Fold Message Match", status: "bad", weight: 12, ms: 2.0,
          summaryZh: "广告承诺基准提速未在首屏给出可复现对比", summaryEn: "Benchmark claim missing reproducible proof above fold", detailZh: "开发者点击后看不到代码对比与 30 秒试跑，跳失率高。", detailEn: "Developers bounce when claims lack reproducible benchmarks.", fixZh: "首屏放可复制命令与实测对比表。", fixEn: "Place copyable CLI snippet and reproducible benchmark above the fold." },
        { id: "capi", labelZh: "转化回传与去重", labelEn: "Conversion Event & Dedup", status: "bad", weight: 10, ms: 1.8,
          summaryZh: "未配置激活事件与去重键", summaryEn: "No activation event or dedup key", detailZh: "只看点击数无法区分有效开发者激活。", detailEn: "Clicks alone cannot distinguish real activations.", fixZh: "绑定文档试跑/CLI 激活去重事件。", fixEn: "Track deduplicated CLI/docs activation events." },
        { id: "net", labelZh: "品牌词隔离与自然基线", labelEn: "Brand Negatives & Organic Baseline", status: "bad", weight: 12, ms: 1.7,
          summaryZh: "未排除项目名品牌词搜索", summaryEn: "Project name brand terms not excluded", detailZh: "搜索广告容易花钱买本来就会搜仓库名的自然流量。", detailEn: "Paid search cannibalizes organic repo searches.", fixZh: "添加精确匹配品牌词否定列表。", fixEn: "Add exact-match brand negative keywords." },
        { id: "mandate", labelZh: "预算红线与止损护栏", labelEn: "Mandate Cap & Stop-Loss", status: "bad", weight: 10, ms: 1.2,
          summaryZh: "尚未设定测试期日上限与止损线", summaryEn: "No test daily cap or stop-loss", detailZh: "开源项目买量预算紧凑，缺硬上限易超支。", detailEn: "Lean OSS budgets require strict daily caps.", fixZh: "在下方沙盘锁定 7–14 天整数预算。", fixEn: "Lock a 7–14 day exact integer budget in the sandbox below." }
      ]
    },
    {
      id: "wechat-mp-g3-leads",
      brand: "明理工业软件",
      tag: "CN · 公众号 G3",
      channel: "wechat_official",
      currency: "CNY",
      wasteBand: "≈ 18–28%",
      titleZh: "微信公众号 G3 私域留资",
      titleEn: "WeChat Official Account G3 Leads",
      url: "https://mp.weixin.qq.com/s/demo_g3_lead_article?utm_source=wechat_official",
      checks: [
        { id: "tracking", labelZh: "渠道参数与承接归因隔离", labelEn: "Channel Attribution Isolation", status: "bad", weight: 18, ms: 2.0,
          summaryZh: "缺少分文章/分人群专属加微活码隔离", summaryEn: "Missing isolated lead-code per article/audience", detailZh: "自然粉丝与付费进粉混在一起，无法算清真实留资单价。", detailEn: "Organic and paid leads mix together, hiding true CPL.", fixZh: "为每个测试组分配独立带参活码并扣除 7 天自然基线。", fixEn: "Assign dedicated tagged codes per arm and subtract 7-day organic baseline." },
        { id: "http", labelZh: "文章与表单可达性", labelEn: "Article & Form Reachability", status: "ok", weight: 12, ms: 1.3, summaryZh: "HTTP 200 · 610ms", summaryEn: "HTTP 200 · 610ms", detailZh: "页面加载稳定。", detailEn: "Stable page load.", fixZh: "持续监控外链状态。", fixEn: "Monitor landing links." },
        { id: "stock", labelZh: "线索承接 SLA 可用性", labelEn: "Lead Follow-Up SLA", status: "ok", weight: 16, ms: 1.2, summaryZh: "企微承接入口正常在线", summaryEn: "Enterprise WeChat entry active", detailZh: "承接入口畅通。", detailEn: "Entry reachable.", fixZh: "保持 15 分钟内响应。", fixEn: "Maintain 15-min SLA." },
        { id: "price", labelZh: "案例与报价口径一致", labelEn: "Offer & Case Consistency", status: "ok", weight: 10, ms: 1.1, summaryZh: "文章承诺与表单利益点一致", summaryEn: "Article offer matches lead form", detailZh: "转化预期连贯。", detailEn: "Consistent expectation.", fixZh: "保持一致。", fixEn: "Keep aligned." },
        { id: "msg", labelZh: "标题与前 300 字痛点钩子", labelEn: "Title & First-300-Char Hook", status: "warn", weight: 12, ms: 1.7, summaryZh: "首屏痛点可读但缺少具体对比数据", summaryEn: "Readable hook but lacks concrete proof", detailZh: "行业文章偏科普，留资转化率容易卡在 1% 以下。", detailEn: "Generic copy caps lead CVR below 1%.", fixZh: "在文中前 1/3 放真实客户省钱案例与领取清单。", fixEn: "Insert concrete customer proof in the first third." },
        { id: "capi", labelZh: "取关率与有效线索回传", labelEn: "Unfollow & Qualified Lead Feedback", status: "bad", weight: 10, ms: 1.6, summaryZh: "未核减 7 天取关与无效线索", summaryEn: "7-day unfollows & junk leads not deducted", detailZh: "只看新增关注会严重高估真实获客效率。", detailEn: "Raw follows overstate real qualified pipeline.", fixZh: "导入 7 天留存与有效线索表跑三层净归因。", fixEn: "Import 7-day retention & SQL CSV for 3-tier reconciliation." },
        { id: "net", labelZh: "自然基线扣除", labelEn: "Organic Baseline Subtraction", status: "bad", weight: 12, ms: 1.8, summaryZh: "未采集近 7 篇自然阅读与涨粉中位数", summaryEn: "No 7-post organic median baseline captured", detailZh: "无法区分投放带来的真实增量与自然传播。", detailEn: "Cannot separate incremental paid lift from organic baseline.", fixZh: "在 Adovo /pilot 第 2 步录入自然中位数基线。", fixEn: "Record organic median baseline in Adovo /pilot step 2." },
        { id: "mandate", labelZh: "单价红线与 2 分钟操作卡", labelEn: "Unit-Cost Cap & Operator Card", status: "bad", weight: 10, ms: 1.4, summaryZh: "尚未锁定最高可接受留资单价与止损线", summaryEn: "Max acceptable CPL & stop-loss unset", detailZh: "微信豆/腾讯广告无写接口，需要明确止损 SLA 与操作卡。", detailEn: "Manual execution requires clear stop-loss SLA and operator card.", fixZh: "在沙盘锁定整数预算并导出 2 分钟操作卡。", fixEn: "Lock integer budget and export 2-minute operator card." }
      ]
    },
    {
      id: "b2b-saas-stripe",
      brand: "LedgerPulse Cloud",
      tag: "SaaS · Google/Stripe",
      channel: "google",
      currency: "USD",
      wasteBand: "≈ 12–18%",
      titleZh: "出海 B2B SaaS（72 分临界警告）",
      titleEn: "Cross-Border B2B SaaS (Borderline 72/100)",
      url: "https://ledgerpulse.example.io/pricing?utm_source=google&gclid=Cj0KCQ_demo",
      checks: [
        { id: "tracking", labelZh: "UTM / gclid 跳转留存", labelEn: "UTM / gclid Preservation", status: "ok", weight: 18, ms: 1.4, summaryZh: "gclid 完整留存", summaryEn: "gclid fully preserved", detailZh: "无丢参。", detailEn: "No dropped keys.", fixZh: "维持。", fixEn: "Maintain." },
        { id: "http", labelZh: "定价页 HTTP 与速度", labelEn: "Pricing HTTP & Speed", status: "ok", weight: 12, ms: 1.3, summaryZh: "HTTP 200 · 540ms", summaryEn: "HTTP 200 · 540ms", detailZh: "加载健康。", detailEn: "Healthy TTFB.", fixZh: "维持。", fixEn: "Maintain." },
        { id: "stock", labelZh: "自助试用与 Stripe 结账可用", labelEn: "Trial & Stripe Checkout Live", status: "ok", weight: 16, ms: 1.2, summaryZh: "试用与结账流程正常", summaryEn: "Trial & checkout active", detailZh: "无阻断。", detailEn: "No blockers.", fixZh: "维持。", fixEn: "Maintain." },
        { id: "price", labelZh: "定价币种与结构化标记", labelEn: "Pricing & JSON-LD", status: "ok", weight: 10, ms: 1.1, summaryZh: "USD 定价清晰一致", summaryEn: "Clear USD pricing & JSON-LD", detailZh: "匹配良好。", detailEn: "Well matched.", fixZh: "维持。", fixEn: "Maintain." },
        { id: "msg", labelZh: "首屏痛点对齐", labelEn: "First-Fold Message Match", status: "warn", weight: 12, ms: 1.3, summaryZh: "首屏对齐度 74%（缺 ROI 量化证据）", summaryEn: "74% first-fold alignment (lacks ROI proof)", detailZh: "价值主张可读，但缺可核验客户账期对比。", detailEn: "Readable value prop, missing quantified proof.", fixZh: "补充具体对账案例。", fixEn: "Add concrete billing proof." },
        { id: "capi", labelZh: "Offline Conversion / CAPI 去重", labelEn: "Offline Conversion Dedup", status: "bad", weight: 10, ms: 1.9, summaryZh: "未把 Stripe 实付事件按 gclid 去重回传 Google Ads", summaryEn: "Stripe settled revenue not synced back by gclid", detailZh: "仅优化注册表单，容易买进大量零付费意向的免费试用号。", detailEn: "Optimizing raw signups attracts low-intent free trials.", fixZh: "导出成熟期后扣退款净毛利回传 Google 离线转化。", fixEn: "Export matured net-profit offline conversions to Google Ads." },
        { id: "net", labelZh: "退款核减与品牌词隔离", labelEn: "Refund Netting & Brand Negatives", status: "bad", weight: 12, ms: 1.8, summaryZh: "未核减 Stripe 退款且未加品牌词否定", summaryEn: "Stripe refunds & brand negatives missing", detailZh: "总分卡在 72/100（刚好低于 75 放行门槛），修完这两项即可过线。", detailEn: "Score sits at 72/100 (just under 75); fixing these crosses the launch gate.", fixZh: "接入 Stripe 退款对账并在搜索系列排除品牌词。", fixEn: "Enable Stripe refund netting and add brand-term negatives." },
        { id: "mandate", labelZh: "预算红线与学习期锁", labelEn: "Mandate & 20% Lock", status: "ok", weight: 10, ms: 1.4, summaryZh: "已设预算上限与 20% 单日步幅锁", summaryEn: "Budget cap & 20% daily step guard active", detailZh: "资金护栏已就绪。", detailEn: "Budget guardrails active.", fixZh: "保持人工独立审批。", fixEn: "Keep independent sign-off." }
      ]
    },
    {
      id: "apexrange-clean",
      brand: "ApexRange Global",
      tag: "PASS · 标杆基线",
      channel: "meta",
      currency: "USD",
      wasteBand: "≈ <5%",
      titleZh: "ApexRange 标杆独立站（达标放行）",
      titleEn: "ApexRange Flagship (Launch-Ready Baseline)",
      url: "https://us.apexrange.example.com/products/pro-rangefinder?utm_source=meta&fbclid=fb_ok_01",
      checks: [
        { id: "tracking", labelZh: "UTM / Click-ID 跳转留存", labelEn: "UTM / Click-ID Preservation", status: "ok", weight: 18, ms: 1.2, summaryZh: "全链路 0 丢参", summaryEn: "Zero dropped params", detailZh: "归因标识完整。", detailEn: "Attribution intact.", fixZh: "保持。", fixEn: "Maintain." },
        { id: "http", labelZh: "着陆页 HTTP 与首包耗时", labelEn: "Landing HTTP & Latency", status: "ok", weight: 12, ms: 1.1, summaryZh: "HTTP 200 · 380ms", summaryEn: "HTTP 200 · 380ms", detailZh: "响应极快。", detailEn: "Fast response.", fixZh: "保持。", fixEn: "Maintain." },
        { id: "stock", labelZh: "主推 SKU 库存状态", labelEn: "Primary SKU Inventory", status: "ok", weight: 16, ms: 1.0, summaryZh: "Schema.org InStock 在售", summaryEn: "Schema.org InStock verified", detailZh: "库存健康且接入巡检。", detailEn: "In stock with active guard.", fixZh: "保持。", fixEn: "Maintain." },
        { id: "price", labelZh: "标价与元数据一致", labelEn: "Price & Offer Match", status: "ok", weight: 10, ms: 1.0, summaryZh: "$229.00 USD 完全一致", summaryEn: "$229.00 USD matched", detailZh: "无承诺错配。", detailEn: "No mismatch.", fixZh: "保持。", fixEn: "Maintain." },
        { id: "msg", labelZh: "首屏痛点对齐", labelEn: "First-Fold Message Match", status: "ok", weight: 12, ms: 1.2, summaryZh: "痛点匹配度 92%", summaryEn: "92% message match", detailZh: "直连 Resovo 买手痛点正本。", detailEn: "Grounded in Resovo buyer pain spine.", fixZh: "保留对照组。", fixEn: "Keep as control." },
        { id: "capi", labelZh: "CAPI 去重校验", labelEn: "CAPI Deduplication", status: "ok", weight: 10, ms: 1.1, summaryZh: "event_id 匹配率达标", summaryEn: "event_id dedup verified", detailZh: "无重复计单。", detailEn: "Zero double-counting.", fixZh: "每周抽检。", fixEn: "Weekly spot check." },
        { id: "net", labelZh: "三层净现金与品牌词隔离", labelEn: "3-Tier Net Cash & Negatives", status: "ok", weight: 12, ms: 1.2, summaryZh: "Stripe 退款核减 + 品牌词否定就绪", summaryEn: "Stripe refund netting + brand negatives active", detailZh: "POAS 真实可核验。", detailEn: "Verified POAS ready.", fixZh: "按月导出给 Verovo。", fixEn: "Export monthly to Verovo." },
        { id: "mandate", labelZh: "预算红线与学习期锁", labelEn: "Mandate & 20% Lock", status: "ok", weight: 10, ms: 1.0, summaryZh: "PAUSED 优先 + 独立签字就绪", summaryEn: "PAUSED-first + independent sign-off ready", detailZh: "所有治理门禁全部通过。", detailEn: "All governance gates pass.", fixZh: "进入沙盘锁定日预算。", fixEn: "Proceed to sandbox." }
      ]
    }
  ];

  var TEMPLATES = {
    zh: [
      {
        id: "cold_email_zh",
        label: "中文体检前置冷邮件（品牌 / 增长负责人）",
        subject: "帮 {{brand}} 顺手跑了份 30 秒投放前体检（{{score}}/100，发现 {{bad_count}} 处易漏钱点）",
        body: "{{prospect}} 你好，\n\n看你们正在推 {{brand}}，顺手用开源工具 Adovo 对着陆页跑了一次只读预体检（无需账号权限），当前就绪度 {{score}}/100（估测可止损浪费区间 {{waste_band}}）。\n\n标红最急的问题：\n{{findings_bullets}}\n\n首要修复动作：{{top_fix}}\n\n免登录完整体检单与按天整数预算沙盘：{{audit_url}}\n\n如果这周准备开测投放，回个消息我可以按真实订单/退款口径免费帮跑一轮 7 天止血对账。\n\n— {{sender}}"
      },
      {
        id: "wechat_dm_zh",
        label: "微信 / 飞书短消息（熟人 / 私域）",
        subject: "微信私信 — {{brand}}（{{score}}/100）",
        body: "{{prospect}}，顺手用 Adovo 给 {{brand}} 跑了个只读投放前体检（{{score}}/100），最易漏钱点：{{top_issue}}。建议先做：{{top_fix}}。免注册体检页和预算沙盘：{{audit_url}}"
      }
    ],
    en: [
      {
        id: "cold_email_en",
        label: "Audit-First Cold Email (Founder / Growth Lead)",
        subject: "Quick 30s pre-spend audit for {{brand}} ({{score}}/100 — {{bad_count}} blockers)",
        body: "Hi {{prospect}},\n\nBefore reaching out, I ran a read-only pre-spend check on {{brand}} with Adovo (no login or ad-account access needed). Current readiness is {{score}}/100 (estimated avoidable waste band: {{waste_band}}).\n\nTop flagged blockers:\n{{findings_bullets}}\n\nFastest fix before scaling spend: {{top_fix}}\n\nFull no-login report + zero-float daily budget sandbox: {{audit_url}}\n\nHappy to run a 7-day net-cash reconciliation sample if useful—otherwise feel free to ignore.\n\nBest,\n{{sender}}"
      },
      {
        id: "x_dm_en",
        label: "X / Twitter Short Audit DM (OSS / DevTool)",
        subject: "X DM — {{brand}} ({{score}}/100)",
        body: "Hey {{prospect}} — love {{brand}}. Ran a 30s read-only pre-launch ad check: {{score}}/100 ({{bad_count}} red flag: {{top_issue}}). Fix: {{top_fix}}. Free no-login report + pacing sandbox: {{audit_url}}"
      }
    ]
  };

  function byId(id) { return document.getElementById(id); }
  function clearEl(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function makeEl(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function fmtMinor(minor, curr) {
    var sym = SYMBOLS[curr] || (curr + " ");
    return sym + (Number(minor || 0) / 100).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function hamiltonInt(totalMinor, intWeights) {
    var sumW = intWeights.reduce(function (a, b) { return a + b; }, 0);
    var floors = [];
    var rems = [];
    var base = 0;
    for (var i = 0; i < intWeights.length; i++) {
      var prod = totalMinor * intWeights[i];
      var q = Math.floor(prod / sumW);
      var r = prod % sumW;
      floors.push(q);
      base += q;
      rems.push({ r: r, w: intWeights[i], idx: i });
    }
    var leftover = totalMinor - base;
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

  function curveWeights(days, curve) {
    if (days === 1) return [WEIGHT_SCALE];
    var out = [];
    for (var i = 0; i < days; i++) {
      if (curve === "flat") {
        out.push(WEIGHT_SCALE);
      } else if (curve === "ramp") {
        out.push(5500 + Math.floor((9000 * i) / (days - 1)));
      } else {
        var x = i / (days - 1);
        var w = Math.max(1000, Math.round((Math.exp(-Math.pow((x - 0.5) / 0.24, 2) / 2) + 0.15) * WEIGHT_SCALE));
        out.push(w);
      }
    }
    return out;
  }

  function coarseRound(v) {
    var q = Math.max(0, Math.round(v));
    if (q < 15) return q;
    if (q < 50) return Math.round(q / 5) * 5;
    if (q < 200) return Math.round(q / 10) * 10;
    if (q < 1000) return Math.round(q / 25) * 25;
    return Math.round(q / 50) * 50;
  }

  function init() {
    var root = byId("adovoAuditApp");
    if (!root) return;
    var isEn = root.dataset.lang === "en";
    var state = { current: null, curve: "ramp", replayTimer: null, deepTimer: null };

    function scorePreset(preset) {
      var total = 0;
      var ok = 0;
      var warn = 0;
      var bad = 0;
      preset.checks.forEach(function (c) {
        if (c.status === "ok") { total += c.weight; ok += 1; }
        else if (c.status === "warn") { total += Math.round(c.weight * 0.5); warn += 1; }
        else { bad += 1; }
      });
      return { score: total, ok: ok, warn: warn, bad: bad };
    }

    function renderCheckRow(c) {
      var d = makeEl("details");
      if (c.status === "bad") d.open = true;
      var s = makeEl("summary");
      var left = makeEl("span");
      var tagTxt = c.status === "ok" ? " OK " : (c.status === "warn" ? "WARN" : "BAD ");
      left.appendChild(makeEl("span", "aud-tag " + c.status, tagTxt));
      left.appendChild(document.createTextNode((isEn ? c.labelEn : c.labelZh) + " — " + (isEn ? c.summaryEn : c.summaryZh)));
      var pts = c.status === "ok" ? c.weight : (c.status === "warn" ? Math.round(c.weight * 0.5) : 0);
      var right = makeEl("span", "", pts + "/" + c.weight + " pts · " + c.ms + "ms");
      s.appendChild(left);
      s.appendChild(right);
      d.appendChild(s);

      var body = makeEl("div", "aud-term-body " + c.status);
      body.appendChild(makeEl("div", "", isEn ? c.detailEn : c.detailZh));
      body.appendChild(makeEl("div", "aud-term-fix", (isEn ? "Fix: " : "修复动作：") + (isEn ? c.fixEn : c.fixZh)));
      d.appendChild(body);
      return d;
    }

    function replayChecks(preset, instant) {
      if (state.replayTimer) clearInterval(state.replayTimer);
      var box = byId("audTermRows");
      clearEl(box);
      byId("audTermMeta").textContent = "$ adovo audit --preset " + preset.id + " (browser deterministic · <2ms)";
      var seenKey = "ovo-adovo-seen:" + preset.id;
      var seenBefore = false;
      try { seenBefore = window.localStorage.getItem(seenKey) === "1"; window.localStorage.setItem(seenKey, "1"); } catch (_e) {}
      var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (instant || reduced || seenBefore) {
        preset.checks.forEach(function (c) { box.appendChild(renderCheckRow(c)); });
        return;
      }
      var i = 0;
      state.replayTimer = setInterval(function () {
        if (i >= preset.checks.length) {
          clearInterval(state.replayTimer);
          state.replayTimer = null;
          return;
        }
        box.appendChild(renderCheckRow(preset.checks[i]));
        i += 1;
      }, 85);
    }

    function runDeepReviewSimulation(preset) {
      if (state.deepTimer) clearTimeout(state.deepTimer);
      var pill = byId("audDeepPill");
      var body = byId("audDeepBody");
      pill.textContent = isEn ? "RACING (2.6s ceiling)..." : "竞速中 (上限 2.6s)...";
      body.textContent = isEn
        ? "Deterministic score is already live. Running non-blocking async qualitative review check..."
        : "确定性分数已毫秒输出；正在后台非阻塞拉取慢速定性评审...";
      state.deepTimer = setTimeout(function () {
        var bads = preset.checks.filter(function (c) { return c.status === "bad"; });
        pill.textContent = isEn ? "UNCHECKED · OFFLINE FALLBACK (260ms)" : "UNCHECKED · 离线降级 (260ms)";
        body.textContent = bads.length > 0
          ? (isEn
            ? "Static browser mode skips external LLM calls (never blocks or fabricates). Fix the " + bads.length + " auto-expanded BAD blockers above first, or run `adovo serve` locally for live HTTP probe + async LLM race."
            : "纯前端静态页零外发请求（绝不阻塞或编造 LLM 结论）。请先修复上方自动展开的 " + bads.length + " 项 BAD 阻塞项，或本机运行 `adovo serve` 启用真实 HTTP 探针与 2.6s 异步评审竞速。")
          : (isEn
            ? "All deterministic checks passed. Ready to lock an exact integer daily schedule in the sandbox below."
            : "全部确定性检查项已通过，可直接在下方单屏沙盘锁定整数预算计划。");
      }, 260);
    }

    function refreshOutreach() {
      if (!state.current) return;
      var preset = state.current;
      var stats = scorePreset(preset);
      var bads = preset.checks.filter(function (c) { return c.status === "bad"; });
      var focus = bads.length ? bads : preset.checks.filter(function (c) { return c.status === "warn"; });
      var top = focus[0] || preset.checks[0];
      var bullets = focus.slice(0, 3).map(function (c) {
        return "- [" + (isEn ? c.labelEn : c.labelZh) + "] " + (isEn ? c.summaryEn : c.summaryZh);
      }).join("\n") || (isEn ? "- All deterministic checks passed." : "- 全部确定性体检项通过。");

      var vars = {
        brand: preset.brand,
        prospect: byId("audProspect").value.trim() || (isEn ? "there" : "团队负责人"),
        score: String(stats.score),
        bad_count: String(stats.bad),
        waste_band: preset.wasteBand,
        top_issue: isEn ? top.summaryEn : top.summaryZh,
        top_fix: isEn ? top.fixEn : top.fixZh,
        findings_bullets: bullets,
        audit_url: byId("audShareUrl").value.trim() || window.location.href,
        sender: byId("audSender").value.trim() || "Roy · OVO Lab"
      };

      function sub(s) {
        Object.keys(vars).forEach(function (k) {
          s = s.split("{{" + k + "}}").join(vars[k]);
        });
        return s;
      }

      byId("audSubjPrev").textContent = "Subject: " + sub(byId("audTplSubj").value);
      byId("audBodyPrev").textContent = sub(byId("audTplBody").value);
    }

    function renderSandbox() {
      var curr = byId("sbxCurr").value;
      var primary = byId("sbxPrim").value;
      var secondary = byId("sbxSec").value;
      var totalMajor = Number(byId("sbxBudget").value || 1500);
      var days = Number(byId("sbxDays").value || 14);
      var cacMajor = Number(byId("sbxCac").value || 50);
      var secPct = Number(byId("sbxSecShare").value || 0);

      var totalMinor = Math.round(totalMajor * 100);
      var cacMinor = Math.round(cacMajor * 100);
      var minThresh = cacMinor * 3;

      byId("sbxBudgetOut").textContent = fmtMinor(totalMinor, curr);
      byId("sbxDaysOut").textContent = isEn ? (days + " days") : (days + " 天");
      byId("sbxCurveOut").textContent = state.curve;
      byId("sbxCacOut").textContent = fmtMinor(cacMinor, curr);
      byId("sbxSecShareOut").textContent = secPct + "%";

      var allocs = {};
      var folded = null;
      var secMinor = (secPct > 0 && secondary !== primary) ? Math.floor((totalMinor * secPct) / 100) : 0;
      if (secMinor > 0 && secMinor < minThresh) {
        folded = { from: secondary, to: primary, attempted: secMinor, min: minThresh };
        allocs[primary] = totalMinor;
      } else if (secMinor > 0) {
        allocs[primary] = totalMinor - secMinor;
        allocs[secondary] = secMinor;
      } else {
        allocs[primary] = totalMinor;
      }

      var weights = curveWeights(days, state.curve);
      var perCh = {};
      Object.keys(allocs).forEach(function (ch) {
        perCh[ch] = hamiltonInt(allocs[ch], weights);
      });
      var daily = [];
      var cum = 0;
      var maxStep = 0;
      var lockDays = 0;
      for (var d = 0; d < days; d++) {
        var daySum = 0;
        Object.keys(perCh).forEach(function (ch) { daySum += perCh[ch][d]; });
        cum += daySum;
        var stepPct = null;
        if (d > 0 && daily[d - 1].spend > 0) {
          stepPct = Math.round(((daySum - daily[d - 1].spend) * 1000) / daily[d - 1].spend) / 10;
          if (stepPct > maxStep) maxStep = stepPct;
          if (stepPct > 20) lockDays += 1;
        }
        daily.push({ day: d + 1, spend: daySum, cum: cum, stepPct: stepPct });
      }

      // Render KPIs
      var kpis = byId("sbxKpis");
      clearEl(kpis);
      [
        { cls: "ok", k: isEn ? "COMMITTED BUDGET" : "确定总预算（零漂移）", v: fmtMinor(totalMinor, curr), n: cum === totalMinor ? (isEn ? "Exact Hamilton sum verified" : "逐日求和严丝合缝") : "ERR" },
        { cls: "", k: isEn ? "AVG / DAY" : "日均支出", v: fmtMinor(Math.floor(totalMinor / days), curr), n: days + (isEn ? " days · " : " 天 · ") + state.curve.toUpperCase() },
        { cls: folded ? "warn" : "ok", k: isEn ? "ACTIVE CHANNELS" : "生效渠道", v: String(Object.keys(allocs).length), n: Object.keys(allocs).map(function (c) { return c + " " + fmtMinor(allocs[c], curr); }).join(" · ") },
        { cls: lockDays > 0 ? "warn" : "ok", k: isEn ? "MAX DAY JUMP" : "最大日增幅", v: "+" + maxStep.toFixed(1) + "%", n: isEn ? "Learning lock ceiling: 20%" : "学习期护栏上限 20%" }
      ].forEach(function (item) {
        var box = makeEl("div", "aud-kpi " + item.cls);
        box.appendChild(makeEl("div", "k", item.k));
        box.appendChild(makeEl("div", "v", item.v));
        box.appendChild(makeEl("div", "n", item.n));
        kpis.appendChild(box);
      });

      var rollBox = byId("sbxRollover");
      if (folded) {
        rollBox.classList.remove("aud-hidden");
        rollBox.textContent = isEn
          ? "Anti-fragmentation fold-back: secondary " + folded.from + " (" + fmtMinor(folded.attempted, curr) + ") fell below the 3x NC-CAC threshold (" + fmtMinor(folded.min, curr) + ") and was automatically rolled back into primary " + folded.to + "."
          : "防碎片化自动并回：次渠道 " + folded.from + " 原分得 " + fmtMinor(folded.attempted, curr) + "，低于 3× 目标新客成本门槛（" + fmtMinor(folded.min, curr) + "），已自动并回主渠道 " + folded.to + "。";
      } else {
        rollBox.classList.add("aud-hidden");
      }

      // Deterministic-only SVG chart
      var svg = byId("sbxSvg");
      clearEl(svg);
      var NS = "http://www.w3.org/2000/svg";
      var W = 640; var H = 196; var pL = 50; var pR = 12; var pT = 16; var pB = 26;
      var pW = W - pL - pR; var pH = H - pT - pB;
      var maxV = 1;
      daily.forEach(function (r) { if (r.spend > maxV) maxV = r.spend; });
      [0, 0.5, 1].forEach(function (f) {
        var y = pT + pH * (1 - f);
        var ln = document.createElementNS(NS, "line");
        ln.setAttribute("x1", String(pL)); ln.setAttribute("x2", String(W - pR));
        ln.setAttribute("y1", y.toFixed(1)); ln.setAttribute("y2", y.toFixed(1));
        ln.setAttribute("stroke", "#e3e0d7");
        svg.appendChild(ln);
        var tx = document.createElementNS(NS, "text");
        tx.setAttribute("x", String(pL - 6)); tx.setAttribute("y", (y + 4).toFixed(1));
        tx.setAttribute("text-anchor", "end"); tx.setAttribute("font-size", "10"); tx.setAttribute("fill", "#525750");
        tx.textContent = fmtMinor(Math.round(maxV * f), curr).replace(/\.00$/, "");
        svg.appendChild(tx);
      });
      var step = pW / daily.length;
      var bW = Math.max(4, Math.min(32, step * 0.72));
      daily.forEach(function (r, idx) {
        var h = (r.spend / maxV) * pH;
        var x = pL + idx * step + (step - bW) / 2;
        var y = pT + pH - h;
        var rect = document.createElementNS(NS, "rect");
        rect.setAttribute("x", x.toFixed(1)); rect.setAttribute("y", y.toFixed(1));
        rect.setAttribute("width", bW.toFixed(1)); rect.setAttribute("height", Math.max(1, h).toFixed(1));
        rect.setAttribute("rx", "2");
        rect.setAttribute("fill", (r.stepPct !== null && r.stepPct > 20) ? "#b53d1b" : "#0c0e0d");
        svg.appendChild(rect);
        if (daily.length <= 15 || idx === 0 || idx === daily.length - 1 || (idx + 1) % 5 === 0) {
          var lbl = document.createElementNS(NS, "text");
          lbl.setAttribute("x", (x + bW / 2).toFixed(1)); lbl.setAttribute("y", String(H - 6));
          lbl.setAttribute("text-anchor", "middle"); lbl.setAttribute("font-size", "10"); lbl.setAttribute("fill", "#525750");
          lbl.textContent = "D" + r.day;
          svg.appendChild(lbl);
        }
      });

      // Honest coarse estimate
      var scoreFactor = state.current ? Math.max(0.55, Math.min(1.15, scorePreset(state.current).score / 85)) : 1.0;
      var baseOut = (totalMinor / Math.max(1, cacMinor)) * scoreFactor;
      var lo = coarseRound(baseOut * 0.75);
      var hi = Math.max(lo, coarseRound(baseOut * 1.25));
      byId("sbxApprox").textContent = "≈ " + lo + "–" + hi + (isEn ? " potential verified new customers" : " 笔潜在净新客");

      var tb = byId("sbxTbody");
      clearEl(tb);
      daily.forEach(function (r) {
        var tr = makeEl("tr");
        tr.appendChild(makeEl("td", "", "Day " + r.day));
        tr.appendChild(makeEl("td", "", fmtMinor(r.spend, curr)));
        tr.appendChild(makeEl("td", "", fmtMinor(r.cum, curr)));
        tr.appendChild(makeEl("td", "", r.stepPct === null ? "—" : ((r.stepPct >= 0 ? "+" : "") + r.stepPct + "%")));
        tb.appendChild(tr);
      });
    }

    function selectPreset(preset) {
      state.current = preset;
      document.querySelectorAll(".aud-preset").forEach(function (b) {
        b.classList.toggle("active", b.dataset.id === preset.id);
      });
      var stats = scorePreset(preset);
      var banner = byId("audBanner");
      banner.className = "aud-alert " + (stats.score < 75 ? "bad" : "ok");
      banner.textContent = stats.score < 75
        ? (isEn
          ? "Pre-launch warning (" + stats.score + "/100 < 75): " + stats.bad + " blockers found for " + preset.brand + ". Fix red items before spending."
          : "投放前警告（" + stats.score + "/100 < 75）：" + preset.brand + " 存在 " + stats.bad + " 项标红阻塞项，请先修复再开投。")
        : (isEn
          ? "Pre-launch gate passed (" + stats.score + "/100 ≥ 75): " + preset.brand + " baseline is launch-ready."
          : "投放前门禁通过（" + stats.score + "/100 ≥ 75）：" + preset.brand + " 确定性基线达标，可进入下方沙盘锁定预算。");

      var kpis = byId("audKpis");
      clearEl(kpis);
      [
        { cls: stats.score < 75 ? "bad" : "ok", k: isEn ? "READINESS SCORE" : "确定性就绪分", v: stats.score + " / 100", n: stats.score < 75 ? (isEn ? "Below 75 warning gate" : "低于 75 警戒线") : (isEn ? "Clears ≥ 75 gate" : "通过 ≥ 75 门槛") },
        { cls: stats.bad > 0 ? "bad" : "ok", k: isEn ? "BAD BLOCKERS" : "标红阻塞项 (BAD)", v: String(stats.bad), n: "WARN " + stats.warn + " · OK " + stats.ok },
        { cls: "warn", k: isEn ? "AVOIDABLE WASTE BAND" : "估测可止损浪费", v: preset.wasteBand, n: isEn ? "Planning band (not guarantee)" : "规划估测（非承诺）" },
        { cls: "ok", k: isEn ? "CHANNEL · CURRENCY" : "渠道与币种", v: preset.channel, n: preset.currency + " · Zero-Login" }
      ].forEach(function (c) {
        var box = makeEl("div", "aud-kpi " + c.cls);
        box.appendChild(makeEl("div", "k", c.k));
        box.appendChild(makeEl("div", "v", c.v));
        box.appendChild(makeEl("div", "n", c.n));
        kpis.appendChild(box);
      });

      byId("sbxCurr").value = preset.currency;
      byId("sbxPrim").value = preset.channel;
      replayChecks(preset, false);
      runDeepReviewSimulation(preset);
      refreshOutreach();
      renderSandbox();
    }

    // Build preset chips
    var strip = byId("audPresets");
    clearEl(strip);
    PRESETS.forEach(function (p) {
      var btn = makeEl("button", "aud-preset");
      btn.type = "button";
      btn.dataset.id = p.id;
      btn.appendChild(makeEl("strong", "", isEn ? p.titleEn : p.titleZh));
      btn.appendChild(makeEl("small", "", p.tag + " · " + p.brand));
      btn.addEventListener("click", function () { selectPreset(p); });
      strip.appendChild(btn);
    });

    // Build outreach template selector
    var tpls = isEn ? TEMPLATES.en : TEMPLATES.zh;
    var tplSel = byId("audTplSel");
    clearEl(tplSel);
    tpls.forEach(function (t) {
      var opt = makeEl("option", "", t.label);
      opt.value = t.id;
      tplSel.appendChild(opt);
    });
    function applyTpl(id) {
      var found = tpls.find(function (t) { return t.id === id; }) || tpls[0];
      byId("audTplSubj").value = found.subject;
      byId("audTplBody").value = found.body;
      refreshOutreach();
    }
    tplSel.addEventListener("change", function (e) { applyTpl(e.target.value); });
    ["audProspect", "audSender", "audShareUrl", "audTplSubj", "audTplBody"].forEach(function (id) {
      byId(id).addEventListener("input", refreshOutreach);
    });
    byId("audSkipBtn").addEventListener("click", function () {
      if (state.current) replayChecks(state.current, true);
    });
    byId("audCopyBtn").addEventListener("click", async function () {
      var txt = byId("audSubjPrev").textContent + "\n\n" + byId("audBodyPrev").textContent;
      try {
        await navigator.clipboard.writeText(txt);
        byId("audCopyHint").textContent = isEn ? "Copied!" : "已复制外联草稿";
      } catch (_e) {
        byId("audCopyHint").textContent = isEn ? "Copy manually from preview" : "请从预览区手动复制";
      }
      setTimeout(function () { byId("audCopyHint").textContent = ""; }, 2200);
    });

    document.querySelectorAll("[data-curve]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.curve = btn.dataset.curve;
        document.querySelectorAll("[data-curve]").forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
        renderSandbox();
      });
    });
    ["sbxCurr", "sbxPrim", "sbxSec", "sbxBudget", "sbxDays", "sbxCac", "sbxSecShare"].forEach(function (id) {
      byId(id).addEventListener("input", renderSandbox);
      byId(id).addEventListener("change", renderSandbox);
    });

    applyTpl(tpls[0].id);
    selectPreset(PRESETS[0]);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
