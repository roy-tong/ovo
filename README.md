# OVO Lab

**Beyond Assistance. Deliver Outcomes.** 不止于辅助，交付业务结果。把产品研究、增长运营、内容与文档生产和 AI 经济管理交给专业服务，只验收业务结果。四个独立开源产品：

| 产品 | 你会得到什么 |
| --- | --- |
| [Askovo](https://github.com/roy-tong/Askovo) | 真实研究证据、反证和可复审的产品决定 |
| [Growovo](https://github.com/roy-tong/Growovo) | 授权内的持续运营、业务回执和后续行动 |
| [Verovo](https://github.com/roy-tong/Verovo) | 任务级经济记录、独立账单核验与工具价值比较 |
| [Folovo](https://github.com/roy-tong/Folovo) | 直接润色、开放宿主协作、平台成稿与创意静态 HTML；early preview |

**官网**：[中文](https://roy-tong.github.io/ovo/) · [English](https://roy-tong.github.io/ovo/en.html) · [案例与 Demo](https://roy-tong.github.io/ovo/cases.html) · [不用安装先看结果](https://roy-tong.github.io/ovo/start.html)

**关注进展：** [X @elliwoodtong](https://x.com/elliwoodtong) · [加入 OVO Lab Discord](https://discord.gg/UqrM8MCXb)

公共入口规则：每个公开 HTML 页脚都必须保留 X `@elliwoodtong` 与 OVO Lab Discord 两条链接；新增顶层或产品页时一并复制。

Stable：Askovo `2.29.0`、Growovo `1.7.1`、Verovo `1.3.1`；Preview 与 Stable 同版。Folovo 处于 early preview，v0.11.1，从 Git tag 安装，尚未发布 PyPI 包。`versions.json` 仍是三个可委托产品的版本事实源，安装块由 `python3 assets/sync_versions.py` 同步；Folovo 的版本以仓库 tag 为准。产品级入口为 `/askovo/`、`/growovo/`、`/verovo/`、`/folovo/`，Agent 任务清单为 `agent-tools.json`。本地 Demo 使用合成数据，公开案例链接原始来源。这里展示产品机制与实际交付，不把它写成外部采用证明。

## Folovo 场景入口 / Folovo scenario entries

`agent-tools.json` 是三个场景的机器可读正本，登记入口、预期输出、测试与证据/状态引用及尚未完成的验收。The same IDs are used on the product pages and in the Folovo Skill/MCP documentation.

- `direct-polish`：已有文章用 `--intent polish` / `folovo_start`，再由 `folovo_confirm_task` 确认任务，提交草稿并进入审查；最终批准、独立盲评和直接采用仍未验收。Final human approval, independent blind review and direct-use adoption remain open.
- `open-host-collaboration`：用 `context` / `prompt` / `apply` 或 `folovo_context` / `folovo_apply` 协作；产物绑定上下文版本，旧稿不能绕过审查。Independent cross-host and named outcome acceptance remain open.
- `creative-deck-delivery`：用 `deck --tier creative` 与 `--creative-file` / `folovo_deck` 交付标记 `pending_visual_qa` 的静态 HTML；没有 PPTX，视觉 QA、真实盲评和采用仍待完成。The actual evaluation entry is `folovo evaluation prepare` or `folovo_evaluation_prepare`; preparation alone is not review or adoption.

Folovo 仍是 early preview，L2/L3 未通过，不进入委托入口，也不加入 `versions.json`。Folovo remains in early preview, has not passed L2/L3, is not delegated and stays out of `versions.json`.

## 本地预览

双语静态 HTML、本地字体、CSS 和 JavaScript，无需构建：

```bash
python3 -m http.server 4173 --bind 127.0.0.1
```

发布前检查中英文文案、产品切换、案例筛选、Demo 输出、命令复制、移动导航和所有链接。

全站共用一套视觉系统：`assets/ovo.css` 管首页与内页，`assets/home.js` 管首页产品切换，`assets/fonts/Archivo-Variable.woff2` 提供拉丁展示字体。规则记录在 [`DESIGN.md`](DESIGN.md)，改版面前先读它。

---

## OVO Lab in English

**Beyond Assistance. Deliver Outcomes.** Delegate product research, growth operations, content production and AI economics, then review the business result. Four independent open-source products:

| Product | What you get |
| --- | --- |
| [Askovo](https://github.com/roy-tong/Askovo) | Real research evidence, counterevidence and reviewable product decisions |
| [Growovo](https://github.com/roy-tong/Growovo) | Authorized continuous operations, business receipts and next actions |
| [Verovo](https://github.com/roy-tong/Verovo) | Task-level economic records, independent bill audits and tool-value comparisons |
| [Folovo](https://github.com/roy-tong/Folovo) | Direct polish, open host collaboration, platform drafts and creative static HTML; early preview |

**Website**: [English](https://roy-tong.github.io/ovo/en.html) · [中文](https://roy-tong.github.io/ovo/) · [Cases & demos](https://roy-tong.github.io/ovo/en-cases.html) · [See results before installing](https://roy-tong.github.io/ovo/en-start.html)

**Follow the build:** [X @elliwoodtong](https://x.com/elliwoodtong) · [Join the OVO Lab Discord](https://discord.gg/UqrM8MCXb)

Stable: Askovo `2.29.0`, Growovo `1.7.1` and Verovo `1.3.1`. Preview uses the same versions. Folovo is in early preview at v0.11.1 and installs from its Git tag; no PyPI package yet. `versions.json` remains the release source for the three delegable products; run `python3 assets/sync_versions.py` to synchronize marked install blocks. Folovo versioning follows its repository tags. Product entries live under `/askovo/`, `/growovo/`, `/verovo/` and `/folovo/`; `agent-tools.json` describes real first tasks. Local demos use synthetic data and public cases link to their sources. This demonstrates product mechanisms and deliverables, not external adoption.

Run the same preview command above, then check both languages, product switching, filters, demo output, copy actions, mobile navigation and links before publishing.

The whole site shares one visual system: `assets/ovo.css` for both homepages and every inner page, `assets/home.js` for the homepage folio switch, and `assets/fonts/Archivo-Variable.woff2` for the Latin display face. The rules live in [`DESIGN.md`](DESIGN.md); read it before changing a surface.
