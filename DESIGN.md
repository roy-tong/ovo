# OVO Lab — Brand & Visual System (Instrumental Futurism v2)

Scope: the whole OVO Lab web presence (`roy-tong.github.io/ovo/`) and its shared token contract with `roy-tong.github.io` (Personal + OVO Lab Research at `/academic/`) and `github.com/roy-tong`.

## Brand Architecture

- **Roy Tong** — Entrepreneur & Independent Researcher (`roy-tong.github.io`). Personal identity, long-term judgment, career arc, writing.
- **OVO Lab** — Independent Research & Product Lab (`roy-tong.github.io/ovo/`). Core institutional brand founded by Roy Tong.
  - **Pillar 1 · OVO Lab Research** (`/academic/`): Agent Economics, Agent Measurement, Agent Governance, AMSBench-R, independent verification standards.
  - **Pillar 2 · OVO Lab Ventures** (`/ovo/#ventures`): AI-Native Professional Services (`Beyond Assistance. Deliver Outcomes.`) — Verovo, Growovo, Askovo, Folovo (early preview), plus Vidovo (separately incubated engineering candidate).
  - **Shared Layer · Open Systems & Engineering** (`/ovo/#engineering`, `ovo-lab/`, `github.com/roy-tong`): Task Contracts, Proof Bundles, Skills, MCP, CLI, browser WASM verifier.

## Visual Direction: Instrumental Futurism

Precision scientific instrumentation meets architectural typography and verifiable delivery records.

| Token | Value | Use |
| --- | --- | --- |
| `--brand-obsidian` | `#0C0E0D` | Core institutional ground, dark instrument bands, header, footer |
| `--brand-mineral` | `#E8E9E2` | Reading surface ground |
| `--brand-sheet` | `#F5F6F1` | Elevated evidence sheets, folios, work orders |
| `--brand-phosphor` | `#C5ED70` | Primary brand accent on Obsidian surfaces & focal reticle |
| `--brand-phosphor-ink` | `#345412` | Accessible phosphor ink on Mineral/Sheet surfaces |
| `--brand-titanium` | `#89918B` | Secondary instrumentation & metadata on Obsidian |
| `--brand-signal` | `#EF714B` | Risk, action, alert on Obsidian (`#B53D1B` on Mineral) |
| Product inks | `#B84C30` `#4D733B` `#3B5394` `#85455E` `#2B6E78` | Askovo, Growovo, Verovo, Folovo, Vidovo accents |

## Core Brand Assets

1. **OVO Orbital Mark** (`assets/orbital-mark.svg`): Twin interlocking optical lenses (Research + Ventures) aligned across a calibrated meridian axis with cardinal orbital ticks and a Phosphor verification node.
2. **Signature Motion**: Restrained optical convergence on load (`align-left` / `align-right`, `cubic-bezier(.16, 1, .3, 1)`), sheet transitions, disabled under `prefers-reduced-motion: reduce`.
3. **Editorial Typography**: `Archivo` Variable (architectural display + readable UI) + `Geist Mono` (identifiers, telemetry, statuses, receipts) + system CJK (`PingFang SC` / `Hiragino Sans GB` / `Microsoft YaHei`).
4. **Evidence Visualization**: 5-stage verifiable delivery pipeline (`Question → Design → Verification → Execution → Acceptance`), public receipt register, and product-specific evidence specimen strips.

## Rules & Guards

- Keep `OVO Lab` and verbatim brand/product slogans synced with `01-AI资料/族级文档/族级治理/OVO品牌术语表-v1-20261129.json` (`test_brand_glossary_consistency.py`).
- Preserve Folovo early-preview and Vidovo engineering-candidate boundaries (`assets/check_public.py`).
- Preserve explicit independence between OVO Lab Research standards and Verovo.
- Keep X (`@elliwoodtong`) and Discord (`https://discord.gg/UqrM8MCXb`) across all footers.
