# Accessibility report

How the design system meets WCAG 2.2 level AA. The contrast table is written by `skeleton/ui/scripts/contrast-report.ts` from `tokens.css`, and a test (`skeleton/ui/test/contrast.test.ts`) fails if the table here differs from the values that ship.

## Contrast

Ratios use the WCAG 2.2 formula (V29 in the design-system spec). Minimums: 4.5:1 for text, 3:1 for the edge of a control, a focus ring or a graphic needed to understand content. Ratios are compared without rounding and shown to two decimals.

### Adjusted tokens

One token failed a required pair as designed: `input-border`, the edge of the text input (pairs P22 and P23). It was changed by the smallest lightness step that passes (change C29). The maintainer sees the original and the adjusted value side by side in task 6 of the spec.

| Token | Theme | Original | Adjusted | Ratios before | Ratios after |
|---|---|---|---|---|---|
| `input-border` | dark | `#2F6B55` | `#34775E` | card 2.56, input-bg 2.95 | card 3.01, input-bg 3.47 |
| `input-border` | light | `#7FB399` | `#61A181` | card 2.38, input-bg 2.38 | card 3.03, input-bg 3.03 |

<!-- contrast-table:start -->
### Required pairs

| # | Foreground | Background | Where | Minimum | Dark | Light |
|---|---|---|---|---|---|---|
| P1 | `text` | `ground` | Text on the page | 4.5 | 16.78 | 15.46 |
| P2 | `text` | `card` | Text in cards | 4.5 | 14.57 | 16.79 |
| P3 | `text` | `inset` | City picker text, chevron | 4.5 | 16.78 | 15.46 |
| P4 | `text` | `input-bg` | Typed text | 4.5 | 16.78 | 16.79 |
| P5 | `text` | `ground-dot` | Text over a dot of the grid | 4.5 | 12.76 | 12.60 |
| P6 | `text-muted` | `ground` | Intro, footer | 4.5 | 9.54 | 7.43 |
| P7 | `text-muted` | `card` | Secondary text in cards | 4.5 | 8.29 | 8.06 |
| P8 | `text-muted` | `inset` | Secondary text on inset | 4.5 | 9.54 | 7.43 |
| P9 | `text-muted` | `input-bg` | Placeholder | 4.5 | 9.54 | 8.06 |
| P10 | `text-muted` | `ground-dot` | Secondary text over a dot | 4.5 | 7.26 | 6.05 |
| P11 | `on-action` | `action` | Main button label and arrow | 4.5 | 10.37 | 6.54 |
| P12 | `link` | `ground` | Links on the page | 4.5 | 12.12 | 6.02 |
| P13 | `link` | `card` | Links and status icons in cards | 4.5 | 10.52 | 6.54 |
| P14 | `link` | `ground-dot` | Links over a dot | 4.5 | 9.22 | 4.91 |
| P15 | `link-hover` | `ground` | Hovered links | 4.5 | 14.40 | 9.50 |
| P16 | `link-hover` | `card` | Hovered links in cards | 4.5 | 12.51 | 10.32 |
| P17 | `on-accent` | `accent` | Logo icon, bubble numbers | 4.5 | 10.37 | 10.37 |
| P18 | `on-open` | `open` | "Open" pill | 4.5 | 9.69 | 9.69 |
| P19 | `on-closed` | `closed` | "Closed" pill | 4.5 | 9.20 | 8.07 |
| P20 | `on-ai-panel` | `ai-panel` | AI text | 4.5 | 14.11 | 14.51 |
| P21 | `on-ai-chip` | `ai-chip` | AI chips | 4.5 | 16.85 | 16.79 |
| P22 | `input-border` | `card` | Text input edge in the search card | 3 | 3.01 | 3.03 |
| P23 | `input-border` | `input-bg` | Text input edge, inner side | 3 | 3.47 | 3.03 |
| P24 | `focus` | `ground` | Focus ring on the page | 3 | 12.12 | 6.02 |
| P25 | `focus` | `card` | Focus ring in cards | 3 | 10.52 | 6.54 |
| P26 | `focus` | `inset` | Focus ring on inset | 3 | 12.12 | 6.02 |
| P27 | `focus` | `ai-panel` | Focus ring in the AI panel | 3 | 10.14 | 5.97 |
| P28 | `focus` | `ground-dot` | Focus ring over a dot | 3 | 9.22 | 4.91 |
| P29 | `action` | `card` | Chosen chip, main button edge | 3 | 10.52 | 6.54 |
| P30 | `outline` | `card` | Report building outline | 3 | 10.52 | 6.54 |
| P31 | `marker-ring` | `outline-fill-card` | Marker on the report outline | 3 | 12.06 | 4.69 |
| P32 | `marker-ring` | `outline-fill` | Marker on an outline on the page | 3 | 12.06 | 5.10 |
| P33 | `chart-bar` | `card` | Chart bars | 3 | 10.52 | 6.54 |
| P34 | `ai-icon` | `ai-panel` | AI label icon | 3 | 10.91 | 8.59 |

### Measured and reported, not required

| Foreground | Background | Dark | Light | Why not required |
|---|---|---|---|---|
| `line` | `card` | 1.30 | 1.27 | Dividers are decoration. Each row is also separated by space and its own pill. |
| `inset` | `card` | 1.15 | 1.09 | The city picker is identified by its text and its chevron (P3). |
| `closed` | `card` | 1.30 | 1.27 | A pill is not a control, and its word carries its meaning (P19). |
| `open` | `card` | 11.32 | 1.42 | The same. |
| `ai-chip` | `ai-panel` | 1.19 | 1.10 | Chips are links identified by their text (P21). |
| `accent` | `card` | 10.52 | 1.52 | Bubbles carry their number in text (P17). The logo is exempt as a logotype. |
| `marker` | `outline-fill-card` | 12.06 | 1.85 | The ring identifies the marker (P31), and the count is in text. |
| `outline-inner` | `outline-fill-card` | 2.73 | 1.73 | Floor and column lines are decoration. |
| `outline-far` | `ground` | 1.49 | 1.53 | The neighbouring buildings are decoration on the home screen. |
<!-- contrast-table:end -->

## Other checks

Each check below is added to this report by the task that builds it (task 19.7 completes it): Storybook axe runs, the Playwright axe suite, keyboard and focus tests, target size, reflow, text spacing and reduced motion.
