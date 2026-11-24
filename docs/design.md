# Civic Data Kit: design

This file describes the look and feel of the Civic Data Kit apps. It stands alone: everything needed to build the look is written here or in the `design-reference/` folder beside it.

When the repository exists, keep this file as `docs/design.md` and the folder as `docs/design-reference/`.

## 1. Status

| Item | Status |
|---|---|
| The look, called **Friendly X-Ray**, in a dark and a light theme | Decided by the user after comparing four directions |
| Colours, typefaces, shapes and sizes in this file | Decided. They are taken from the designs the user chose. |
| Layout of the two designed screens | A starting point. Follow it unless the user says otherwise. |
| Wording shown in the designs | Sample copy only |
| Address and records shown in the designs | Invented sample data. Never ship it. |
| Logo | Placeholder: a house icon on a mint tile. Ask the user before treating it as final. |
| Inspection Finder, the map, and the empty, error and stale-data states | Not designed yet. See section 9. |

If this file and the build specification disagree, ask the user.

## 2. The idea

A blueprint of a building, drawn in a warm and friendly way.

- From the blueprint side: a simple building outline with a marker for each open record, a dot-grid ground, and monospace dates and numbers.
- From the friendly side: rounded cards, pill-shaped buttons, a soft rounded typeface, and plain sentences before any numbers.

The tone is a serious public-service tool. Nothing is spooky or alarming. Records are what the city reported, not a verdict.

## 3. Colour

### 3.1 Tokens

| Token | Used for | Dark theme | Light theme |
|---|---|---|---|
| `ground` | Page background | `#0B1611` | `#F1F7F3` |
| `ground-dot` | Dot grid on the page background | `#1B3024` | `#D3E3D9` |
| `card` | Cards, round icon buttons | `#13251C` | `#FFFFFF` |
| `inset` | City picker inside a card | `#0B1611` | `#F1F7F3` |
| `input-bg` | Text input | `#0B1611` | `#FFFFFF` |
| `input-border` | Text input border, 2 px | `#2F6B55` | `#7FB399` |
| `line` | Dividers inside cards | `#1E3A2C` | `#DDE7E0` |
| `text` | Main text | `#EEF6F0` | `#0F2118` |
| `text-muted` | Secondary text, placeholders | `#A8C0B2` | `#3F5548` |
| `action` | Main button fill | `#6EE7B7` | `#0B6B48` |
| `on-action` | Main button text and icon | `#06281C` | `#FFFFFF` |
| `link` | Links, small status icons | `#6EE7B7` | `#0B6B48` |
| `link-hover` | Link on hover | `#A7F3D0` | `#074A32` |
| `accent` | Logo tile, numbered bubbles | `#6EE7B7` | `#6EE7B7` |
| `on-accent` | Icon or number on `accent` | `#06281C` | `#06281C` |
| `open` | "Open" pill fill | `#FFD45C` | `#FFD45C` |
| `on-open` | "Open" pill text | `#3D2A00` | `#3D2A00` |
| `closed` | "Closed" pill fill | `#1E3A2C` | `#DDE7E0` |
| `on-closed` | "Closed" pill text | `#CFE3D6` | `#2F4638` |
| `marker` | Open-record dot on the building outline | `#FFD45C` | `#F2A900` |
| `marker-ring` | Ring around that dot | `#FFD45C` | `#9A6200` |
| `ai-panel` | AI summary panel fill | `#2A2410` | `#FFF4D6` |
| `on-ai-panel` | Text on the AI panel | `#FFF4D6` | `#2B2100` |
| `ai-icon` | Icon on the AI panel | `#FFD45C` | `#6B3A00` |
| `ai-chip` | Chips inside the AI panel | `#0B1611` | `#FFFFFF` |
| `on-ai-chip` | Chip text | `#FFF4D6` | `#0F2118` |
| `outline` | Building outline stroke | `#6EE7B7` | `#0B6B48` |
| `outline-inner` | Floor and column lines | `#2F6B55` | `#9CC7B0` |
| `outline-fill` | Inside of the main building | `#0F1F17` | `#FFFFFF` on the page, `#F1F7F3` on a card |
| `outline-far` | Neighbouring buildings' stroke | `#1E3A2C` | `#B5CFC0` |
| `chart-bar` | Chart bars | `#6EE7B7` | `#0B6B48` |

### 3.2 As CSS variables

```css
:root,
[data-theme="light"] {
  --ground: #F1F7F3;
  --ground-dot: #D3E3D9;
  --card: #FFFFFF;
  --inset: #F1F7F3;
  --input-bg: #FFFFFF;
  --input-border: #7FB399;
  --line: #DDE7E0;
  --text: #0F2118;
  --text-muted: #3F5548;
  --action: #0B6B48;
  --on-action: #FFFFFF;
  --link: #0B6B48;
  --link-hover: #074A32;
  --accent: #6EE7B7;
  --on-accent: #06281C;
  --open: #FFD45C;
  --on-open: #3D2A00;
  --closed: #DDE7E0;
  --on-closed: #2F4638;
  --marker: #F2A900;
  --marker-ring: #9A6200;
  --ai-panel: #FFF4D6;
  --on-ai-panel: #2B2100;
  --ai-icon: #6B3A00;
  --ai-chip: #FFFFFF;
  --on-ai-chip: #0F2118;
  --outline: #0B6B48;
  --outline-inner: #9CC7B0;
  --outline-far: #B5CFC0;
  --chart-bar: #0B6B48;
}

[data-theme="dark"] {
  --ground: #0B1611;
  --ground-dot: #1B3024;
  --card: #13251C;
  --inset: #0B1611;
  --input-bg: #0B1611;
  --input-border: #2F6B55;
  --line: #1E3A2C;
  --text: #EEF6F0;
  --text-muted: #A8C0B2;
  --action: #6EE7B7;
  --on-action: #06281C;
  --link: #6EE7B7;
  --link-hover: #A7F3D0;
  --accent: #6EE7B7;
  --on-accent: #06281C;
  --open: #FFD45C;
  --on-open: #3D2A00;
  --closed: #1E3A2C;
  --on-closed: #CFE3D6;
  --marker: #FFD45C;
  --marker-ring: #FFD45C;
  --ai-panel: #2A2410;
  --on-ai-panel: #FFF4D6;
  --ai-icon: #FFD45C;
  --ai-chip: #0B1611;
  --on-ai-chip: #FFF4D6;
  --outline: #6EE7B7;
  --outline-inner: #2F6B55;
  --outline-far: #1E3A2C;
  --chart-bar: #6EE7B7;
}
```

Map these variables into the styling system's theme. Components use tokens only, never raw colour values.

### 3.3 Page background

The dot grid is a repeating background on `ground`:

```css
background-color: var(--ground);
background-image: radial-gradient(var(--ground-dot) 1.2px, transparent 1.2px);
background-size: 22px 22px;
```

### 3.4 Themes

- Both themes are required.
- Assumption to confirm with the user: the theme follows the device setting and can also be switched by hand.
- The only shadow in the system is on the search card in the light theme: `0 1px 2px rgba(15, 33, 24, 0.06), 0 8px 24px rgba(15, 33, 24, 0.06)`. The dark theme uses no shadows.

## 4. Type

| Use | Typeface | Fallback |
|---|---|---|
| Headings, the app name, record titles | Nunito, weight 800 | system-ui, sans-serif |
| Body text, labels, buttons | DM Sans, weights 400, 500, 700 | system-ui, sans-serif |
| Dates and chart numbers | JetBrains Mono, weights 400, 500 | ui-monospace, monospace |

| Element | Typeface | Size / line height | Weight |
|---|---|---|---|
| Home headline | Nunito | 32 px / 1.1, letter spacing -0.01em | 800 |
| Report address | Nunito | 26 px / 1.1 | 800 |
| Plain-sentence heading | Nunito | 26 px / 1.15 | 800 |
| Section heading on the page | Nunito | 20 px / 1.3 | 800 |
| Card heading | Nunito | 18 px or 16 px / 1.3 | 800 |
| Record title | Nunito | 17 px / 1.3 | 800 |
| App name in the top bar | Nunito | 20 px | 800 |
| Screen title in the top bar | Nunito | 17 px | 800 |
| Intro paragraph | DM Sans | 16 px / 1.5 | 400 |
| Body text | DM Sans | 15 px / 1.5 | 400 |
| Main button | DM Sans | 17 px | 700 |
| Links and secondary actions | DM Sans | 14 px or 15 px | 700 |
| Pills | DM Sans | 14 px large, 12 px small | 700 |
| Field label, small text, disclaimers | DM Sans | 13 px / 1.5 | 700 for labels, 400 otherwise |
| Dates, chart numbers and year labels | JetBrains Mono | 12 px / 1.4 | 400 |

Use balanced wrapping on headings and pretty wrapping on paragraphs where the browser supports it.

## 5. Shape, spacing and size

| Item | Value |
|---|---|
| Card corner radius | 24 px |
| Text input corner radius | 16 px |
| Logo tile corner radius | 14 px |
| Chart bar corner radius | 8 px |
| Buttons, pills, chips, city picker | Fully rounded |
| Round icon buttons | 44 px circle |
| Main button height | 56 px |
| Text input height | 52 px |
| City picker and "see all" row height | 48 px |
| Chip height | 44 px |
| Large pill height | 36 px |
| Smallest tappable size | 44 px |
| Reference phone width | 390 px |
| Home screen padding and gap | 20 px padding, 16 px between blocks |
| Report screen padding and gap | 12 px top, 20 px sides, 32 px bottom, 14 px between blocks |
| Card padding | 16 to 20 px |

On wider screens, keep the same single column centred. Do not stretch cards across the full width.

## 6. Elements

### 6.1 Icons

Simple line icons on a 24 px grid: 2 px stroke, round caps and joins, no fill. Icons used so far: house, map pin, chevron down, arrow right, arrow left, share, circled check, speech bubble, arrow up-right for "opens the official record". No emoji anywhere.

### 6.2 Building outline

This is the signature drawing. Keep it simple and geometric.

- A tall rectangle with rounded corners, stroke `outline` at 2 px, fill `outline-fill`.
- Horizontal floor lines and one or two vertical lines in `outline-inner` at 1.5 px with round caps.
- One marker per open record: a filled dot in `marker` with a ring in `marker-ring` at 1.5 px.
- On the home screen it sits between two smaller neighbouring buildings in `outline-far` and on a ground line.

Home screen version, dark theme, 350 by 150:

```html
<svg viewBox="0 0 350 150" width="350" height="150" aria-hidden="true">
  <rect x="40" y="70" width="60" height="72" rx="8" style="fill: #0B1611; stroke: #1E3A2C; stroke-width: 1.5"></rect>
  <rect x="250" y="50" width="60" height="92" rx="8" style="fill: #0B1611; stroke: #1E3A2C; stroke-width: 1.5"></rect>
  <rect x="115" y="14" width="120" height="128" rx="12" style="fill: #0F1F17; stroke: #6EE7B7; stroke-width: 2"></rect>
  <path d="M115 46h120M115 78h120M115 110h120M155 14v128M195 14v128" style="fill: none; stroke: #2F6B55; stroke-width: 1.5; stroke-linecap: round"></path>
  <path d="M16 142h318" style="fill: none; stroke: #2F6B55; stroke-width: 2; stroke-linecap: round"></path>
  <circle cx="135" cy="62" r="11" style="fill: none; stroke: #FFD45C; stroke-width: 1.5"></circle>
  <circle cx="135" cy="62" r="5" style="fill: #FFD45C"></circle>
</svg>
```

Report version, 104 by 140: one rectangle (`x="10" y="6" width="84" height="128" rx="10"`), three floor lines, one vertical line, and the markers.

Rules:

- On the home screen the drawing is decoration and is hidden from screen readers.
- On a report it carries a text alternative, for example "Building outline with three open records marked".
- The number of markers must equal the number of open records, up to a sensible maximum that still fits. Above that, show the maximum and rely on the count in the text.
- Marker positions are illustrative. They do not show where in the building a problem is. Do not imply that they do.

### 6.3 Top bar

- Home: logo tile (40 px, `accent`, house icon in `on-accent`) with the app name beside it, and a language pill at the right (44 px high, on `card`).
- Report: a round back button at the left, the screen title in the centre, a round share button at the right. Both buttons are 44 px circles on `card`.

### 6.4 Search card

A `card` holding, top to bottom with 12 px gaps:

1. City picker: 48 px pill on `inset`, map pin icon in `link`, city name, chevron.
2. "Address" label above a 52 px text input with a 2 px `input-border`.
3. Main button: 56 px pill in `action`, label "Check building" with an arrow.

### 6.5 Address card (report)

A `card` with the building outline at the left (104 px wide) and, at the right: the address as the heading, the city on the next line in `text-muted`, and a freshness line with a circled-check icon in `link`, for example "Loaded 2 days ago".

The designs also show a yellow "Sample data" pill here. It belongs to the mock-up only.

### 6.6 Plain-sentence card

A `card` with a large plain sentence as its heading, one supporting sentence in `text-muted`, and the counts as two pills beneath: "3 open" in `open`, "9 closed" in `closed`.

### 6.7 AI panel

A panel in `ai-panel` with:

- A label row: speech-bubble icon in `ai-icon`, then "AI summary. Check the records below."
- The summary text.
- Chips in `ai-chip`, one per theme found in the records, each linking to its records.

This warm colour is used for AI content and nothing else, so people learn to recognise it.

### 6.8 Chart card

A `card` titled "Reports by year". One column per year: the count in monospace above a rounded bar in `chart-bar`, and the year in monospace below in `text-muted`. Provide the same numbers as text for screen readers.

### 6.9 Record list

A page heading ("What is still open"), then one `card` holding the rows, separated by `line`. Each row, top to bottom:

1. A small pill ("Open" in `open`, or "Closed" in `closed`) and the date in monospace, `text-muted`.
2. The plain-language title.
3. The official wording in `text-muted`, introduced by "The city wrote:". The official wording itself is never changed.
4. A link, "See the official record", with the up-right arrow.

The last row of the card is a centred link, "See all 12 reports", 48 px high.

### 6.10 Questions card

A `card` titled "Ask the landlord". Each question has a 28 px numbered bubble in `accent` with the number in `on-accent`.

### 6.11 Footer text

No footer bar. Two lines of text at the end of the page:

- The disclaimer in `text-muted`: "These are the city's records. They are not a verdict, and this is not legal advice."
- One link in `link`: on the home screen, to the other app; on a report, to the method and sources page.

## 7. Screens as designed

### 7.1 Lease Check home

1. Top bar with logo, app name and language pill.
2. Building outline.
3. Headline: "See a building's bones before you sign."
4. Intro: "Type an address and see what the city has on record, in plain words."
5. Search card.
6. Footer text, pushed to the bottom of the screen.

### 7.2 Lease Check building report

1. Top bar with back, title and share.
2. Address card.
3. Plain-sentence card.
4. AI panel.
5. Chart card.
6. Record list.
7. Questions card.
8. Footer text.

The build specification lists more content for a report than these designs show: severity, complaints, the map, the comparison with similar buildings, and saving. Design those in the same look before building them, and show the user.

## 8. Accessibility

- Target: WCAG 2.2 level AA.
- Open and closed are never told apart by colour alone. Every pill carries its word.
- Every control is a real button, link or labelled input, reachable by keyboard, with a visible focus ring.
- Contrast for the values in section 3 was worked out by hand. Measure every text and control pair with an automated check. If a pair fails, adjust that token and tell the user.
- Respect the reduced-motion setting. The designs contain no animation.
- The chart and the building outline have text alternatives.

## 9. Not designed yet

Design each of these in this look and show the user before building it:

- Inspection Finder: home, business report, and "near me" with list and map.
- The map and its list twin.
- Glossary, Method and sources, and Saved screens.
- States: loading, empty, error, stale data, snapshot mode, AI switched off, AI reply rejected, offline.
- Severity labels and the comparison card.
- Search suggestions.
- Spanish, including longer text in buttons and pills.
- Print layout.
- A final logo.

## 10. Reference screens

The `design-reference/` folder holds the four chosen screens, each as an image and as a plain HTML file that opens in any browser:

| Screen | Image | HTML |
|---|---|---|
| Lease Check home, dark theme | `home-dark.png` | `home-dark.html` |
| Building report, dark theme | `report-dark.png` | `report-dark.html` |
| Lease Check home, light theme | `home-light.png` | `home-light.html` |
| Building report, light theme | `report-light.png` | `report-light.html` |

How to use them:

- Open the images first to see the approved look. They are 390 px wide screens drawn at double size, so each image is 780 px wide.
- Read the HTML files for exact sizes, spacing and colours. They are the source the values in this file were taken from.
- When a screen is built, compare it with its image side by side and fix any visible difference.
- They are static pictures of the design, written with inline styles. Do not copy their code structure into the product. Build real components that use the tokens.
- Their address and records are invented. Do not ship them or use them as test data for real cities.
- They load three typefaces from Google Fonts. In the product, serve the fonts in the way the build specification's privacy rules allow.
