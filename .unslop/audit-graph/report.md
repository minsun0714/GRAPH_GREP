# Unslop web audit

http://localhost:3000/graph — GraphGrep | 대화에서 지식으로

Measured at 390, 1280 px. Checklist numbers in brackets.

## Layout at each width [#57]
- 390 px: no horizontal scroll
- 1280 px: no horizontal scroll

## System census [#1-#5]

Every distinct value the page actually renders. A system shows up as few values used many times; slop shows up as many values used once.

| | distinct | values (most used first) |
|---|---|---|
| Font sizes | 4 | `16px` ×3 · `14px` ×3 · `20px` ×1 · `24px` ×1 |
| Weights | 4 | `600` ×3 · `400` ×3 · `700` ×1 · `500` ×1 |
| Families | 1 | `Pretendard` ×8 |
| Text colors | 3 | `rgb(98, 110, 104)` ×4 · `rgb(32, 39, 36)` ×3 · `rgb(255, 255, 255)` ×1 |
| Backgrounds | 2 | `rgb(247, 248, 246)` ×1 · `rgb(20, 125, 112)` ×1 |
| Radii | 1 | `8px` ×2 |
| Shadows | 0 | — |
| Letter-spacing | 0 | — |
| Spacing (px) | 7 | `24` ×6 · `16` ×5 · `8` ×3 · `48` ×2 · `145` ×2 · `20` ×2 · `32` ×2 |

- ⚠ 4 weights: two (plus one for numbers) are enough [#2]

**Off-scale spacing** (scale: 0, 1, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96):

- `145px` ×2 — e.g. section.mx-auto.my-auto.w-full "학습을 이어가려면 로그인해 주세요 로그인하면 대화와 연결된 개념을 나만의"

## Contrast [principle 5]

- No text below AA among the ones measurable (SVG text included, by its fill).

## Icons and graphics under 3:1 [principle 5, WCAG 1.4.11]

- none among icon-sized SVG (≤ 64 px). Larger graphics, images and icon fonts: check by eye.

## Focus [#53]

All 3 focusable elements checked change when focused.

## Targets under 24×24 px

- a.text-xl.font-bold "GraphGrep." (109×23)

## Reading [#27, #28]

- line length within ~85 characters

## Text drawn under 11 px [#2]

- none at any width (SVG text measured at its drawn size)

## Empty blocks [#35]

- none

## Emoji in visible text [#33, #45]

- none

## Gradient text and glows [#30, #32, #55]

- none

## Left edges [#43]

Left-aligned text blocks start on 2 distinct x positions at 1280 px; 1 are used by a single block. A composed page reuses a few rails; many one-off edges mean it was placed piece by piece. Draw them over the screenshot.

`416px` ×4 · `584px` ×1

## Text scale [#2]

- 8 of 8 text elements grow with the reader's text size (root doubled).

## Craft floor [#61-#63]

- color-scheme: **not set** (native controls and scrollbars won't follow dark mode)
- ::selection: browser default
- `transition: all`: none
- three dots instead of …: none

## Screenshots

- /Users/minsun/orca/workspaces/GRAPH_GREP/ui-unslop/.unslop/audit-graph/w390.png
- /Users/minsun/orca/workspaces/GRAPH_GREP/ui-unslop/.unslop/audit-graph/w1280.png
- /Users/minsun/orca/workspaces/GRAPH_GREP/ui-unslop/.unslop/audit-graph/w1280-grayscale.png (grayscale: does the hierarchy hold without color? [principle 2])
