# Unslop web audit

http://localhost:3000 — GraphGrep | 대화에서 지식으로

Measured at 390, 768, 1280 px. Checklist numbers in brackets.

## Layout at each width [#57]
- 390 px: no horizontal scroll
- 768 px: no horizontal scroll
- 1280 px: no horizontal scroll

## System census [#1-#5]

Every distinct value the page actually renders. A system shows up as few values used many times; slop shows up as many values used once.

| | distinct | values (most used first) |
|---|---|---|
| Font sizes | 5 | `14px` ×5 · `16px` ×3 · `20px` ×2 · `12px` ×2 · `36px` ×1 |
| Weights | 3 | `400` ×8 · `600` ×3 · `700` ×2 |
| Families | 1 | `Pretendard` ×13 |
| Text colors | 3 | `rgb(98, 110, 104)` ×7 · `rgb(32, 39, 36)` ×5 · `rgb(20, 125, 112)` ×1 |
| Backgrounds | 2 | `rgb(247, 248, 246)` ×2 · `rgb(255, 255, 255)` ×2 |
| Radii | 3 | `3.35544e+07px` ×4 · `8px` ×2 · `16px` ×1 |
| Shadows | 0 | — |
| Letter-spacing | 2 | `-0.5px` ×2 · `-0.9px` ×1 |
| Spacing (px) | 7 | `16` ×19 · `8` ×18 · `12` ×11 · `32` ×5 · `144` ×1 · `40` ×1 · `24` ×1 |

**Off-scale spacing** (scale: 0, 1, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96):

- `144px` ×1 — e.g. div.mx-auto.w-full.max-w-3xl "어떤 개념이 궁금한가요? 질문 하나에서 시작하는, 연결되는 지식. 질문 "

## Contrast [principle 5]

- No text below AA among the ones measurable (SVG text included, by its fill).

## Icons and graphics under 3:1 [principle 5, WCAG 1.4.11]

- none among icon-sized SVG (≤ 64 px). Larger graphics, images and icon fonts: check by eye.

## Focus [#53]

1 of 9 focusable elements look the same focused and unfocused:

- textarea "궁금한 내용을 입력하세요"

## Targets under 24×24 px

- a.sr-only.focus:not-sr-only.focus:absolute "질문 입력으로 건너뛰기" (1×1)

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

Left-aligned text blocks start on 4 distinct x positions at 1280 px; 4 are used by a single block. A composed page reuses a few rails; many one-off edges mean it was placed piece by piece. Draw them over the screenshot.

`0px` ×1 · `32px` ×1 · `272px` ×1 · `280px` ×1

## Text scale [#2]

- 12 of 12 text elements grow with the reader's text size (root doubled).

## Craft floor [#61-#63]

- color-scheme: **not set** (native controls and scrollbars won't follow dark mode)
- ::selection: browser default
- `transition: all`: none
- three dots instead of …: none

## Screenshots

- /Users/minsun/orca/workspaces/GRAPH_GREP/ui-unslop/.unslop/audit-home.json/w390.png
- /Users/minsun/orca/workspaces/GRAPH_GREP/ui-unslop/.unslop/audit-home.json/w768.png
- /Users/minsun/orca/workspaces/GRAPH_GREP/ui-unslop/.unslop/audit-home.json/w1280.png
- /Users/minsun/orca/workspaces/GRAPH_GREP/ui-unslop/.unslop/audit-home.json/w1280-grayscale.png (grayscale: does the hierarchy hold without color? [principle 2])
