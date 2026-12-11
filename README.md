# OVO Lab

> 分类：商业项目｜状态：当前推进｜最后整理：2026-12-09
> 一句话：OVO Lab 族官网静态站；版本由仓库管理。

**Beyond Assistance. Deliver Outcomes.** 不止于辅助，交付业务结果。四个专业服务方向，外加独立孵化的空间摄影产品 Vidovo：

| 产品 | 你会得到什么 | 当前状态 |
| --- | --- | --- |
| [Askovo](https://github.com/roy-tong/Askovo) | 一手研究证据、反证和可复审的产品决定 | 专项研究；可委托范围按验证阶段开放 |
| [Growovo](https://github.com/roy-tong/Growovo) | 授权内的 B2B 获客、合格商机、跟进记录和完整成本 | 挑战实验 |
| [Verovo](https://github.com/roy-tong/Verovo) | 单账期 AI 支出核验、任务经济性与持续支出管理 | 首发验证 |
| [Folovo](https://github.com/roy-tong/Folovo) | 行业信号、证据简报与专业内容 | early preview；暂不可委托 |
| [Vidovo](https://github.com/roy-tong/Vidovo) | 全景素材发现、空间摄影与剪辑 | 独立孵化；工程候选 |

**官网**：[中文](https://roy-tong.github.io/ovo/) · [English](https://roy-tong.github.io/ovo/en.html) · [案例与 Demo](https://roy-tong.github.io/ovo/cases.html) · [不用安装先看结果](https://roy-tong.github.io/ovo/start.html)

**关注进展：** [X @elliwoodtong](https://x.com/elliwoodtong) · [加入 OVO Lab Discord](https://discord.gg/UqrM8MCXb)

公共入口规则：每个公开 HTML 页脚都必须保留 X `@elliwoodtong` 与 OVO Lab Discord 两条链接；新增顶层或产品页时一并复制。

Stable：Askovo `2.36.0`、Growovo `1.16.0`、Verovo `1.10.0`。没有独立 Preview 版本时不再展示第二个安装渠道。Folovo 处于 early preview，v0.21.0，已发布 PyPI `folovo==0.21.0`，源码 tag 仍可用。Vidovo 处于工程候选，v1.10.0，PyPI 已发布 `vidovo==1.10.0`。`versions.json` 仍是三个可委托产品的版本事实源（单一 stable 渠道），安装块由 `python3 assets/sync_versions.py` 同步；Folovo / Vidovo 的版本以各自仓库 tag 为准。产品级入口为 `/askovo/`、`/growovo/`、`/verovo/`、`/folovo/`、`/vidovo/`，Agent 任务清单为 `agent-tools.json`。本地 Demo 使用合成数据，公开案例链接原始来源。这里展示产品机制与实际交付，不把它写成外部采用证明。

## Folovo 场景入口 / Folovo scenario entries

`agent-tools.json` 是三个场景的机器可读正本，产品页、README、llms 与 Folovo Skill/MCP 使用同一组 ID。

- `direct-polish`：CLI `folovo start <article> --intent polish` → `folovo_draft`（`action=confirm_task`）→ `folovo_apply`；最终批准、独立盲评和直接采用仍未验收。
- `open-host-collaboration`：CLI `context` / `prompt` / `apply` 与 MCP `folovo_context` / `folovo_apply`；独立跨宿主与具名结果验收仍待完成。
- `creative-deck-delivery`：CLI `folovo deck --tier creative` / `--creative-file` 与 MCP `folovo_export`；静态 HTML、`pending_visual_qa`、无 PPTX，视觉 QA/真实盲评/采用仍未验收。

Folovo 仍是 early preview，L2/L3 未通过，not a delegated service，也不进入 `versions.json`。

## 本地预览

双语静态 HTML、本地字体、CSS 和 JavaScript，无需构建：

```bash
python3 -m http.server 4173 --bind 127.0.0.1
```

发布前检查中英文文案、产品切换、案例筛选、Demo 输出、命令复制、移动导航和所有链接。

全站共用一套视觉系统：`assets/ovo.css` 管首页与内页，`assets/home.js` 管首页产品切换，`assets/fonts/Archivo-Variable.woff2` 提供拉丁展示字体。规则记录在 [`DESIGN.md`](DESIGN.md)，改版面前先读它。

---

## OVO Lab in English

**Beyond Assistance. Deliver Outcomes.** Delegate AI spend verification, B2B sales development, empirical research and professional content, then review the business result. Four professional services, plus one separately incubated spatial cinematography product:

| Product | What you get |
| --- | --- |
| [Askovo](https://github.com/roy-tong/Askovo) | Primary research evidence, counterevidence and reviewable product decisions |
| [Growovo](https://github.com/roy-tong/Growovo) | Authorized B2B acquisition, qualified opportunities, follow-up records and full cost |
| [Verovo](https://github.com/roy-tong/Verovo) | One-period AI-spend audits, task economics and managed spend review |
| [Folovo](https://github.com/roy-tong/Folovo) | Industry signals, evidence briefs and professional content; early preview |
| [Vidovo](https://github.com/roy-tong/Vidovo) | Panoramic discovery, spatial cinematography and editing; engineering candidate |

**Website**: [English](https://roy-tong.github.io/ovo/en.html) · [中文](https://roy-tong.github.io/ovo/) · [Cases & demos](https://roy-tong.github.io/ovo/en-cases.html) · [See results before installing](https://roy-tong.github.io/ovo/en-start.html)

**Follow the build:** [X @elliwoodtong](https://x.com/elliwoodtong) · [Join the OVO Lab Discord](https://discord.gg/UqrM8MCXb)

Stable: Askovo `2.36.0`, Growovo `1.16.0` and Verovo `1.10.0`. No separate Preview channel is shown when the versions match. Folovo is in early preview at v0.21.0 and installs from PyPI (`folovo==0.21.0`); the source tag remains available. Vidovo is an engineering candidate at v1.10.0 published on PyPI as `vidovo==1.10.0`. `versions.json` remains the release source for the three delegable products; run `python3 assets/sync_versions.py` to synchronize marked install blocks. Folovo and Vidovo versioning follows their repository tags. Product entries live under `/askovo/`, `/growovo/`, `/verovo/`, `/folovo/` and `/vidovo/`; `agent-tools.json` describes real first tasks. Local demos use synthetic data and public cases link to their sources. This demonstrates product mechanisms and deliverables, not external adoption.

Run the same preview command above, then check both languages, product switching, filters, demo output, copy actions, mobile navigation and links before publishing.

The whole site shares one visual system: `assets/ovo.css` for both homepages and every inner page, `assets/home.js` for the homepage folio switch, and `assets/fonts/Archivo-Variable.woff2` for the Latin display face. The rules live in [`DESIGN.md`](DESIGN.md); read it before changing a surface.
