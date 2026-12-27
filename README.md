# OVO Lab

> 分类：商业项目｜状态：当前推进｜最后整理：2026-12-27
> 一句话：OVO Lab 统一官网静态站（三大核心主线 Verovo / Adovo / Resovo + 独立创作者开源支线 Vidovo）。

**Beyond Assistance. Deliver Outcomes.** 不止于辅助，交付业务结果。2026-12-27 完成产品深度整合后，聚焦 **3 个核心主线产品** 与 **1 个独立创作者支线产品**：

| 轨道与产品 | 你会得到什么 | 当前状态 |
| --- | --- | --- |
| **主线 1 · [Verovo](https://github.com/roy-tong/Verovo)** | 单账期 AI 账单核验、五态 Proof Bundle 交付核验、任务经济性（CPAO）与零买榜费工具/内容优选 | 开源旗舰（466★）；首发商业验证 |
| **主线 2 · [Adovo](https://github.com/roy-tong/Adovo)** | 全渠道商业增长：国内外 11 渠道买量策略、日常授权社媒与 B2B 外联（合并自 Growovo）、营销创意与承接页门禁（合并自 Folovo 营销侧）及三层净毛利对账 | preview；GitHub Release 安装；外部客户 L3 未过，不宣称可委托 |
| **主线 3 · [Resovo](https://github.com/roy-tong/Resovo)** | 统一实证与科研工作台：一手商业用户研究与需求验证（合并自 Askovo）、7 原语科研防漂移内核，以及多源行业信号简报与静态 HTML Deck 编译（合并自 Folovo 研究侧） | 研究主线与事实源头 |
| **独立支线 · [Vidovo](https://github.com/roy-tong/Vidovo)** | 空间摄影与全景智能剪辑（内置确定性时间线与重投影引擎 UEP），输出 MP4 与 CapCut / Premiere / Resolve 工程 | 独立创作者开源支线；工程候选 |

**官网**：[中文](https://roy-tong.github.io/ovo/) · [English](https://roy-tong.github.io/ovo/en.html) · [案例与 Demo](https://roy-tong.github.io/ovo/cases.html) · [快速上手](https://roy-tong.github.io/ovo/start.html)

**关注进展：** [X @elliwoodtong](https://x.com/elliwoodtong) · [加入 OVO Lab Discord](https://discord.gg/UqrM8MCXb)

公共入口规则：每个公开 HTML 页脚都必须保留 X `@elliwoodtong` 与 OVO Lab Discord 两条链接；新增顶层或产品页时一并复制。

## 版本同步与兼容归档说明

正式产品入口收敛为 `/verovo/`、`/adovo/`、`/resovo/` 与独立支线 `/vidovo/`（浏览器离线校验位于 `/verify/`）；原 `/askovo/`、`/growovo/`、`/folovo/`、`/ovo-lab/` 保留为整合跳转与兼容归档页，避免历史链接失效。

当前发布通道与兼容包版本（由 `versions.json` 与 `python3 assets/sync_versions.py` 自动同步）：Verovo `<!--OVO:verovo-ver-->2.1.2<!--/OVO:verovo-ver-->`、Adovo preview v<!--OVO:adovo-ver-->2.1.5<!--/OVO:adovo-ver-->、Vidovo 独立支线工程候选 v<!--OVO:vidovo-ver-->1.25.6<!--/OVO:vidovo-ver-->（PyPI `<!--OVO:vidovo-pin-->vidovo==1.25.6<!--/OVO:vidovo-pin-->`）；已并入主线的兼容历史包 Askovo `<!--OVO:askovo-ver-->2.41.1<!--/OVO:askovo-ver-->`、Growovo `<!--OVO:growovo-ver-->1.20.4<!--/OVO:growovo-ver-->`、Folovo early preview v<!--OVO:folovo-ver-->1.6.6<!--/OVO:folovo-ver-->（PyPI `<!--OVO:folovo-pin-->folovo==1.6.6<!--/OVO:folovo-pin-->`）与内部共享运行时 `ovo-lab` `<!--OVO:ovo-lab-ver-->1.10.1<!--/OVO:ovo-lab-ver-->`。Agent 任务清单为 `agent-tools.json`。本地 Demo 使用合成数据，公开案例链接原始来源。

## 历史 Folovo 场景兼容映射（已并入 Adovo / Resovo）

`agent-tools.json` 保留原三个场景 ID 的兼容声明（原 Folovo 处于 early preview，L2/L3 未通过，not a delegated service）：

- `direct-polish`：CLI `folovo start <article> --intent polish` → `folovo_draft`（`action=confirm_task`）→ `folovo_apply`；最终批准、独立盲评和直接采用仍未验收。
- `open-host-collaboration`：CLI `context` / `prompt` / `apply` 与 MCP `folovo_context` / `folovo_apply`；独立跨宿主与具名结果验收仍待完成。
- `creative-deck-delivery`：CLI `folovo deck --tier creative` / `--creative-file` 与 MCP `folovo_export`；静态 HTML、`pending_visual_qa`、无 PPTX，视觉 QA/真实盲评/采用仍未验收。

## 本地预览

```bash
python3 -m http.server 4173 --bind 127.0.0.1
```

全站共用一套视觉系统：`assets/ovo.css` 管首页与内页，`assets/home.js` 管产品面板切换。规则见 [`DESIGN.md`](DESIGN.md)。

---

## OVO Lab in English

**Beyond Assistance. Deliver Outcomes.** Consolidated into **three core product lines** plus **one independent spatial-video creator track**:

| Track & Product | What you get |
| --- | --- |
| **Core 1 · [Verovo](https://github.com/roy-tong/Verovo)** | Buyer-side AI bill audits, five-state Proof Bundle verification, task economics (CPAO), and zero-kickback tool/content routing |
| **Core 2 · [Adovo](https://github.com/roy-tong/Adovo)** | Full-channel commercial growth: 11-channel paid playbooks, organic social & B2B outreach (merged from Growovo), creative/lander gates, and net-cash verification |
| **Core 3 · [Resovo](https://github.com/roy-tong/Resovo)** | Unified empirical & scientific research: primary user/market research (merged from Askovo), 7-primitive scientific continuity kernel, and sourced briefs & HTML decks (merged from Folovo) |
| **Creator Track · [Vidovo](https://github.com/roy-tong/Vidovo)** | Spatial cinematography and panoramic video editing (with built-in deterministic UEP engine) for MP4 and CapCut / Premiere / Resolve timelines |

**Website**: [English](https://roy-tong.github.io/ovo/en.html) · [中文](https://roy-tong.github.io/ovo/) · [Cases & demos](https://roy-tong.github.io/ovo/en-cases.html) · [Get started](https://roy-tong.github.io/ovo/en-start.html)

**Follow the build:** [X @elliwoodtong](https://x.com/elliwoodtong) · [Join the OVO Lab Discord](https://discord.gg/UqrM8MCXb)
