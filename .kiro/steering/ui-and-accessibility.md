---
inclusion: fileMatch
fileMatchPattern: ["**/*.tsx"]
---

# User interface and accessibility

Source: docs/build-spec.md section 12 and docs/design.md. Read docs/design.md and the reference screens in `docs/design-reference/` before any interface work. Open the PNG images first to see the approved look (390 px screens drawn at double size), and read the HTML files for exact sizes and colours. When a screen is built, compare it with its image side by side and fix any visible difference. If the build specification and docs/design.md disagree, ask the user.

## The look: Friendly X-Ray

A blueprint of a building, drawn in a warm and friendly way. Blueprint side: a simple building outline with a marker per open record, a dot-grid ground, monospace dates and numbers. Friendly side: rounded cards, pill-shaped buttons, a soft rounded typeface, plain sentences before numbers. The tone is a serious public-service tool. Nothing is spooky or alarming.

- Both themes, dark and light, are required.
- The theme follows the device setting and the user can switch it (build-spec 12.8). docs/design.md section 3.4 still lists this as an assumption, so confirm it with the user before building the switch.
- Components use tokens only, never raw colour values. Map the CSS variables into the Tailwind theme.
- The reference screens are static pictures with inline styles. Do not copy their code structure. Their address and records are invented: never ship them or use them as test data.

## Colour tokens

| Token | Used for | Dark | Light |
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

- Page background: `ground` with a dot grid, `radial-gradient(var(--ground-dot) 1.2px, transparent 1.2px)` at `22px 22px`.
- The only shadow is on the search card in the light theme: `0 1px 2px rgba(15, 33, 24, 0.06), 0 8px 24px rgba(15, 33, 24, 0.06)`. The dark theme has no shadows.
- The `ai-panel` colours are used for AI content and nothing else.
- The CSS variable blocks for both themes are in docs/design.md section 3.2. Copy values from there.

## Type

| Use | Typeface | Fallback |
|---|---|---|
| Headings, the app name, record titles | Nunito 800 | system-ui, sans-serif |
| Body text, labels, buttons | DM Sans 400, 500, 700 | system-ui, sans-serif |
| Dates and chart numbers | JetBrains Mono 400, 500 | ui-monospace, monospace |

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

- Balanced wrapping on headings, pretty wrapping on paragraphs where supported.
- Do not load fonts from Google Fonts or another third party at runtime. Serve them in a way that meets the privacy rules (no third-party trackers, build-spec section 15).

## Shape, spacing and size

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

On wider screens keep the same single column centred. Do not stretch cards across the full width.

## Elements

- **Icons.** Line icons on a 24 px grid, 2 px stroke, round caps and joins, no fill. Used so far: house, map pin, chevron down, arrow right, arrow left, share, circled check, speech bubble, arrow up-right ("opens the official record"). No emoji anywhere.
- **Building outline.** Rounded rectangle, `outline` stroke 2 px, `outline-fill` inside; floor lines and one or two vertical lines in `outline-inner` at 1.5 px with round caps; one marker per open record: a `marker` dot with a 1.5 px `marker-ring`. On home it sits between two smaller neighbours in `outline-far` on a ground line (350 by 150). The report version is 104 by 140. SVG for both is in docs/design.md section 6.2.
  - On the home screen it is decoration and hidden from screen readers (`aria-hidden="true"`).
  - On a report it has a text alternative, for example "Building outline with three open records marked".
  - The number of markers equals the number of open records, up to a maximum that still fits. Above that, show the maximum and rely on the count in the text.
  - Marker positions are illustrative. Never imply they show where a problem is.
- **Top bar.** Home: 40 px `accent` logo tile with the house icon in `on-accent`, app name beside it, 44 px language pill on `card` at the right. Report: 44 px round back button at the left, screen title in the centre, 44 px round share button at the right, both on `card`.
- **Search card.** A `card` with 12 px gaps: 48 px city picker pill on `inset` (map pin in `link`, city name, chevron); "Address" label above a 52 px input with a 2 px `input-border`; 56 px main button in `action`, "Check building" with an arrow.
- **Address card.** Building outline at the left (104 px wide); address as the heading, city below in `text-muted`, freshness line with a circled-check icon in `link` ("Loaded 2 days ago"). The yellow "Sample data" pill in the designs is mock-up only. Never ship it.
- **Plain-sentence card.** A large plain sentence as the heading ("3 things are still open here."), one supporting sentence in `text-muted`, then the counts as pills: "3 open" in `open`, "9 closed" in `closed`.
- **AI panel.** Fill `ai-panel`. Label row: speech-bubble icon in `ai-icon`, then "AI summary. Check the records below." Then the summary text, with each sentence linked to its records. Then chips in `ai-chip`, one per theme, each linking to its records.
- **Chart card.** Titled "Reports by year". One column per year: count in monospace above a rounded `chart-bar` bar, year in monospace below in `text-muted`. Provide the same numbers as text for screen readers.
- **Record list.** Page heading ("What is still open"), then one `card` with rows separated by `line`. Each row: a small "Open" or "Closed" pill and the date in monospace `text-muted`; the plain-language title; the official wording in `text-muted` introduced by "The city wrote:" (never changed); a "See the official record" link with the up-right arrow. Last row: a centred 48 px link, "See all 12 reports".
  - "The city wrote:" shows the record's `description` when it has one.
  - Otherwise it shows the reviewed glossary `sourceText` for the record's category, labelled as the city's standard wording for that type of record.
  - When neither exists, there is no "The city wrote:" line. The row keeps only the plain-language title, if it is reviewed, and the link to the official record.
- **Questions card.** Titled "Ask the landlord". Each question has a 28 px numbered bubble in `accent` with the number in `on-accent`.
- **Footer text.** No footer bar. Two lines at the end of every page: the disclaimer in `text-muted` ("These are the city's records. They are not a verdict, and this is not legal advice.") and one link in `link` (home: to the other app; report: to the method and sources page).
- **Logo.** Placeholder: a house icon on an `accent` tile. Ask the user before treating it as final.

## Designed screens

Only two Lease Check screens are designed. The designs' wording is sample copy.

- **Lease Check home:** top bar; building outline; headline "See a building's bones before you sign."; intro "Type an address and see what the city has on record, in plain words."; search card; footer text at the bottom of the screen.
- **Lease Check report:** top bar; address card; plain-sentence card; AI panel; chart card; record list; questions card; footer text.

## Not designed yet

Design each of these in the Friendly X-Ray look and show the user before building it:

- Inspection Finder: home, business report, and "near me" with list and map.
- The map and its list twin.
- Glossary, Method and sources, and Saved screens.
- States: loading, empty, error, stale data, snapshot mode, AI switched off, AI reply rejected, offline.
- Severity labels and the comparison card.
- Report content the designs do not show: severity, complaints, the map, the comparison with similar buildings, and saving.
- Search suggestions.
- Spanish, including longer text in buttons and pills.
- Print layout.
- A final logo.

## Design system components (`skeleton/ui`)

Search box with suggestions, freshness badge, severity tag, summary cards, timeline, record list with filters, record detail, map with list twin, glossary popover, AI panel, questions list, comparison card, empty state, error state, print layout, language switch, footer with disclaimer.

Every component has a Storybook story covering each of its states.

## Shared screens

| Screen | Content |
|---|---|
| Home | Search, city picker, one-line explanation, link to method |
| Report | Header, freshness badge, summary, AI panel, timeline, records, map, questions, sources |
| Glossary | Plain explanations beside official wording |
| Method and sources | How data is loaded, what severity means, how the comparison works, each city's terms |
| Saved | Places saved in this browser |

Each app composes these screens with its own configuration. App folders hold configuration, routes and app-specific wording, not copies of shared code.

## States every screen must handle

Loading. Empty. Error. Stale data. Snapshot mode. AI switched off. AI reply rejected by the checker. Map unavailable. Offline.

## Requirements

- WHEN a user selects a place, THE SYSTEM SHALL show the number of open and closed records, the most recent record date and the time the data was loaded.
- WHEN no records exist for a place, THE SYSTEM SHALL say that none were found and that this does not prove there are no problems.
- WHEN a dataset is older than its freshness threshold, THE SYSTEM SHALL show a stale-data notice on every screen that uses it.
- IF the data portal does not respond, THEN THE SYSTEM SHALL show the newest snapshot labelled with its date.
- WHILE AI features are switched off, THE SYSTEM SHALL provide every other feature unchanged.
- WHERE a city publishes no unit counts, THE SYSTEM SHALL omit the comparison statistic.

## Accessibility (WCAG 2.2 level AA)

- Full keyboard use. Every control is a real button, link or labelled input, with a visible focus ring.
- Open and closed are never told apart by colour alone. Every pill carries its word.
- Sufficient contrast. The token contrast was worked out by hand: measure every text and control pair with an automated check. If a pair fails AA, adjust that token and tell the user.
- Nothing tappable is smaller than 44 px.
- Respect reduced motion. The designs contain no animation.
- Screen-reader text for charts, the timeline and the building outline on reports.
- The map always has a list twin that carries everything the map shows.
- Test with axe in Playwright and in Storybook. Record results in `docs/reports/accessibility.md`.

## Languages

- English and Spanish message catalogues. No hard-coded user-facing strings.
- Format dates and numbers with the platform's international formatting (`Intl`).
- Mark Spanish interface text for human review.
- Label AI text in other languages as machine translated.

## Wording

Short sentences, common words, no jargon. Say "record", not "offence". Say what the city reported, not what is true. Never address or describe an owner. Every empty state includes the sentence "No records were found, and this does not prove there are no problems." (or its Spanish translation).

## Sharing and print

- Report pages are server-rendered at stable addresses with a preview image and description.
- A print stylesheet produces a clean report with source links written out.
- Save places in the browser only. "Near me" uses the browser's location only after the user asks, and never stores it.
