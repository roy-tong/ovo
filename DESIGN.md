# OVO Lab — homepage design system

Scope: the whole site (2026-12). `assets/ovo.css` carries both homepages and every inner page, so the
world below is the one to extend, not re-invent. Copy facts live in the pages and in
`../01-族级文档/族级治理/OVO品牌术语表-v1-20261129.json`; this file covers form, not claims.

## Thesis

A services firm is only as good as what it hands back. The homepage is a delivery desk: a docket on
top, a register of delivered jobs, four service folios, a work order. Nothing is presented as a
promise before it is presented as a record.

## Palette

| Token | Value | Use |
| --- | --- | --- |
| `--ink` | `#12130c` | Hero, loop, close, footer ground |
| `--paper` | `#f2f0e7` | Page ground (cool form stock, not cream) |
| `--paper-2` / `--paper-3` | `#e6e3d4` / `#d6d2bf` | Stacked sheets behind the docket |
| `--sheet` | `#faf8ef` | Any sheet that carries content |
| `--rule` / `--rule-dark` | `#c9c5b2` / `#3a3c30` | Hairlines on paper / ink |
| `--muted` | `#5a5a4c` | Secondary text on paper (~6:1) |
| `--muted-dark` | `#bdbaa7` | Secondary text on ink (~9:1) |
| `--signal` | `#e5582b` | Display accent on ink only |
| `--signal-ink` | `#a3361a` | Stamp, labels and small accent text on paper |
| product inks | `#a8492f` `#4c6a3c` `#3d5188` `#7a4258` | 6px folio top bar, active index number |

Signal is a stamp colour, not a UI tint: it appears in the display line, one stamp, one active state
per group. Never as a background wash.

## Type

Two families, no third.

- **Archivo** variable (`assets/fonts/Archivo-Variable.woff2`, wght 100–900, wdth 62–125) carries
  display, text and UI. Display uses `font-stretch:116%` at weight 800; body stays at 100%/400.
- **Geist Mono** (`GeistMono-Variable.woff2`) carries data only: serials, field labels, column
  headers, prompts, the seal's arc text. Never prose.

Scale: h1 `clamp(40px,6.05vw,88px)` / inner h1 `clamp(34px,4.6vw,64px)` / h2 `clamp(33px,4vw,62px)` /
h3 `clamp(25px,2.55vw,38px)` / body 17px/1.65 / labels 10–10.5px, `letter-spacing:.09em`, uppercase.
Display tracking never exceeds `-.028em`. Body measure 54–58ch.

Chinese falls back from Archivo to `PingFang SC` / `Microsoft YaHei` at weight 400/700, line-height
1.14 for the hero and 1.16 for section headings, and tracking around `-.012em`; never reuse the Latin
`-.028em` on CJK.

`assets/social-preview.png` is a 1200×630 render of the same cover: seal, slogan, service line,
Chinese slogan.

## Components

- **Masthead** — seal mark, `ovo lab` wordmark, 78px, hairline under. Wordmark and links are the only
  Latin text at weight 800 outside headings.
- **Delivery docket** — three file tabs over a sheet; two paper layers offset 9px/17px behind it.
  Fields use `dt` mono labels + `dd` prose. A revision hides behind `<details>`. The stamp reads
  `SPECIMEN` because the content is sample data; a real case links to its public record instead.
- **Register** — four columns: figure / job / what came back / receipt. The figure is the row's
  anchor (tabular numerals, 44px). Hover paints a paper band, no border tricks.
- **Folio index + panel** — four services on the left, one sheet on the right. Active index item is a
  pulled tab (sheet ground, 14px inline bleed, shadow). Panel carries a 6px product-ink top bar and a
  `For / Bring / Take away` spec table. Without JS all four panels render stacked.
- **Job loop** — four numbered steps on ink. Numbering is used here because the sequence is the
  content.
- **Work order** — service ticks, three mode buttons, and a perforated ticket with the generated
  prompt and a copy action. The ticket is a template, never a running service.
- **Seal** — double ring, chevron, arc text `OVO LAB` / `AI-NATIVE SERVICES`. The small mark drops the
  inner ring for legibility under 32px.

### Inner pages

One layer serves cases, journal, about, start and the four product pages; the markup was not rebuilt.

- **Page title** — full-width block with a 2px ink rule under it. No eyebrow above the heading; the
  kicker markup still exists on the page but is hidden. Any block that directly follows loses its own
  top border so the rule never doubles.
- **Filters and rows** — filters are 3px-radius chips with an ink active state. Case rows are two
  columns (story + dark demo), essays are `190px / 1fr` (product + headline over description), quick
  rows put copy at left and one or two terminals at right (`grid-column:2`).
- **Terminal panels** — `--ink-2` ground, mono prompt at 12.5px, vermilion section labels, paper links.
  The sample-output line keeps ≈9:1 contrast.
- **Manifesto** — 44rem measure, 17.5px/1.85, headings at 27px; the reading surface stays paper.
- **Footer** — same ink bar as the homepage, seal mark at 24px, product links right-aligned. Brand
  names keep their casing; only metadata goes mono.

## Motion

One load moment: headline and body rise (700/800ms, `cubic-bezier(.16,1,.3,1)`), the stamp presses
(500ms), sheets slide in on switch (340ms). Nothing animates on hover except colour and a 1px rule.
All motion is off under `prefers-reduced-motion: reduce`.

## Breakpoints

- `1080px` — hero stacks, register becomes 2 columns, folio index becomes 2×2, order stacks.
- `760px` — masthead becomes two rows, folio index single column, seal moves above the close copy.
- `560px` — display sizes drop, spec rows stack label-over-value, mode buttons go full width, the
  sheet stack and the `01 / 04` counter are dropped.

## Rules

- No kicker or eyebrow above a heading. The heading carries its own weight.
- Mono is for data, code and measurement only.
- Every number on the page must be traceable to a public record; sample data is labelled `SPECIMEN`.
- Every service entry keeps the same three-row promise: who it is for, what you bring, what you take
  away.
- Keep the four product slogans verbatim (brand glossary test), and keep the public footer links to
  X and Discord.
