# Design: design-system

## Overview

`@civic-data-kit/ui` lives in `skeleton/ui`. It holds the design tokens, the theme, the typefaces, the components of build-spec section 12.1 and the building outline drawing, with a Storybook story for every state and the checks that prove the look and its accessibility. Spec 4, `kit-ui`, composes the screens from these components.

Design goals:

- **The look as designed.** Every colour, typeface, size and shape comes from docs/design.md and the reference HTML files. Colours live in one stylesheet and nowhere else. Tailwind's own palette is removed, so a colour outside the tokens cannot be written by accident.
- **Accessible by construction.** Controls are built on React Aria Components, which provide the keyboard patterns and roles. Every state carries words and icons, never colour alone. Every pair of colours is measured.
- **Private.** Fonts are bundled with the app. No component, story or test makes a request to another origin, except the map's style URL when the map is shown. Storybook's telemetry is off.
- **Honest wording.** Components show official text unchanged, never show an unreviewed glossary entry, and never say that no records were found when a report is not complete.
- **Small and readable.** One package, one stylesheet of tokens, one component per file, pure logic in small modules that property tests cover. Optional parts stay optional: the map code loads only when the map is shown, and nothing depends on the AI panel.
- **Checked on every task.** `pnpm verify` runs the story tests in four theme and language combinations, the Playwright accessibility suite in three browsers, and the visual tests.

## Architecture

```mermaid
flowchart LR
  KUI["kit-ui screens (spec 4)"] --> UI["@civic-data-kit/ui<br/>components"]
  UI --> RAC["react-aria-components<br/>combo box, select, popover,<br/>toggle and radio groups"]
  UI --> CORE["@civic-data-kit/core<br/>types only"]
  UI -. "dynamic import, map shown only" .-> ML["maplibre-gl"]
  UI --> CSS["styles/index.css<br/>tokens, theme, base, print"]
  CSS --> TW["Tailwind CSS 4<br/>(processed by the app or Storybook)"]
  UI --> FONTS["fonts.ts<br/>@fontsource packages"]
  SB["Storybook 10<br/>react-vite"] --> UI
  VT["Vitest story projects<br/>4 x theme and locale"] --> SB
  PW["Playwright test:ui<br/>static Storybook"] --> SB
```

### Files

```
skeleton/ui/
├─ package.json               exports ".", "./styles.css", "./fonts"; peer react, react-dom, tailwindcss
├─ tsconfig.json              lib ES2023 and DOM, jsx react-jsx
├─ vitest.config.ts           project "ui": Node unit and property tests, test/**/*.test.{ts,tsx}
├─ vitest.stories.config.ts   the four story projects (theme x locale), Chromium through Playwright
├─ playwright.config.ts       pnpm test:ui against the static Storybook
├─ token-adjustments.json     contrast adjustments: original value, new value, ratios (outside src)
├─ README.md                  what the package is, commands, typefaces and licences
├─ licenses/                  nunito-OFL.txt, dm-sans-OFL.txt, jetbrains-mono-OFL.txt
├─ .storybook/
│  ├─ main.ts                 framework @storybook/react-vite, addons a11y and vitest, telemetry off
│  ├─ preview.tsx             globals theme and locale, the decorator, a11y parameters
│  ├─ preview.css             @import "tailwindcss"; @import "../src/styles/index.css";
│  └─ static/map-style.json   a style with one background layer, for map stories and tests
├─ scripts/storybook.ts       runs the Storybook CLI with STORYBOOK_DISABLE_TELEMETRY=1
├─ src/
│  ├─ index.ts                public exports
│  ├─ fonts.ts                imports the Fontsource CSS for each weight used
│  ├─ provider.tsx            UiProvider and useUi: locale, messages, clock
│  ├─ types.ts                Freshness, RecordView, Coverage and the other prop shapes
│  ├─ icons.tsx               the icon set
│  ├─ styles/
│  │  ├─ index.css            imports the four files below; @source "../"
│  │  ├─ tokens.css           the only file with colour values
│  │  ├─ theme.css            @theme: tokens, type, radii and spacing into Tailwind's namespaces
│  │  ├─ base.css             ground and dot grid, focus ring, reduced motion, wrapping, MapLibre controls
│  │  └─ print.css            @media print rules that hold no colour values
│  ├─ theme/                  resolve.ts (resolveTheme), store.ts (local storage), script.ts (THEME_SCRIPT)
│  ├─ messages/               keys.ts, en.ts, es.ts, review.ts (Spanish review marks), format.ts
│  ├─ format/                 dates.ts, numbers.ts (Intl)
│  ├─ logic/                  outline-layout.ts, year-chart.ts, filters.ts, severity-rows.ts,
│  │                          official-wording.ts, map-features.ts, contrast.ts
│  └─ components/             one file per component and its *.stories.tsx
├─ stories/                   foundations.stories.tsx (tokens with measured ratios, type, icons);
│                             data.ts (invented places, records and glossary entries with fixed dates)
├─ design-review/             mock-up stories for task 6, removed in task 21.4
└─ test/
   ├─ *.test.ts(x)            Node unit tests
   ├─ *.property.test.ts(x)   fast-check properties, one file per property
   ├─ stories-setup.ts        checks run after every story test: DS2 and the Spanish-text check
   ├─ e2e/                    Playwright specs
   └─ visual/
      ├─ reference/           byte-identical copies of the four reference images
      ├─ reference.stories.tsx the two designed screens composed from components, test only
      └─ baselines/           screenshot baselines, per project and platform
docs/reports/accessibility.md checks, results, the contrast table and fixes
```

Components are client components (each file starts with `"use client"`), because they read the locale and messages from `UiProvider` and most are built on React Aria hooks. They still render on the server in Next.js (V22). No file imports `next/*`: links take an `href`, and every navigation is a plain link that loads the next page; kit-ui does not set React Aria's `RouterProvider` (kit-ui C39).

## Stack and versions

Every version was read from the npm registry on 2026-11-26 (V1 to V30). Each was published more than a day before the check, so pnpm's `minimumReleaseAge` of 1 440 minutes accepts it (V28). Vite 8.4.0, published that morning, is not used: the workspace already resolves Vite 8.3.8 through Vitest.

| Package | Version | Role | Facts |
|---|---|---|---|
| `react`, `react-dom` | 19.3.1 | Components. Peer range `^19.0.0`, which Next.js 15.5.29 accepts | V1, V2 |
| `@types/react`, `@types/react-dom` | 19.3.3, 19.3.0 | Types | V1 |
| `react-aria-components` | 1.22.1 | Accessible primitives (choice below) | V21, V22 |
| `tailwindcss`, `@tailwindcss/vite` | 4.3.5 | Styling. The Vite plugin for Storybook; apps use `@tailwindcss/postcss` (kit-ui) | V3 to V7 |
| `maplibre-gl` | 6.19.0 | The map, loaded on demand | V24 |
| `@fontsource/nunito`, `@fontsource/dm-sans`, `@fontsource/jetbrains-mono` | 5.3.0 | Self-hosted typefaces | V25, V26 |
| `storybook`, `@storybook/react-vite`, `@storybook/addon-a11y`, `@storybook/addon-vitest` | 11.0.2 | Catalogue, axe in stories, stories as Vitest tests | V8 to V14, decision 009 |
| `vite` | the workspace's 8.3.8 | Storybook's builder | V15, V16 |
| `@vitejs/plugin-react` | 6.3.0 | Only if the installed `@storybook/react-vite` preset needs it. Task 5.1 reads the preset and records the answer | V16 |
| `vitest`, `@vitest/browser`, `@vitest/browser-playwright` | 5.1.2 (workspace upgrade from 5.1.1) | Story projects in Chromium. `@vitest/browser-playwright` requires exactly the installed Vitest version | V15 |
| `@playwright/test` | 1.65.2 | `pnpm test:ui` | V17, V18 |
| `@axe-core/playwright` | 4.14.1 | axe in Playwright | V19, V20 |
| `fast-check`, `zod` | the workspace's | Properties; prop validation where props come from data | |

No new `allowBuilds` entry is needed. A trial install of exactly this set with pnpm 11.17.0, outside the repository, stopped only for `esbuild@0.28.2`, which the workspace already allows. Playwright's browsers are installed by `playwright install`, not by a package script (V17, V27).

### Primitives library

Two options were compared for the parts that need keyboard patterns and roles: the search box with suggestions, the city picker, the glossary popover, the filters and the theme switch.

| Need | React Aria Components 1.22.1 | Radix Primitives (`radix-ui` 1.8.1) |
|---|---|---|
| Search box with suggestions | `ComboBox`, with listbox, popover and the combo box keyboard pattern (V21) | No combo box. None of its packages is one, and its combobox page answers 404 (V23). The kit would have to write one. |
| City picker | `Select` | `Select` |
| Glossary popover | `DialogTrigger`, `Popover`, `Dialog` with focus moved in and back | `Popover`, `Dialog` |
| Filters, theme switch | `ToggleButtonGroup`, `RadioGroup` | `ToggleGroup`, `RadioGroup` |
| Spanish and locale handling | `I18nProvider`, built-in strings in more than 30 languages, `useLocale` (V22) | None built in |
| Server rendering in Next.js app router | Documented: `lang` on `<html>`, `I18nProvider` in a client provider (V22) | Supported |
| Styling | Unstyled, states as data attributes | Unstyled, states as data attributes |
| Licence | Apache-2.0 | MIT |

**Chosen: React Aria Components.** The search box is the first control every user touches, and only React Aria provides an accessible combo box, so the kit does not have to write and maintain its own. Its locale support covers Spanish without extra code. Apache-2.0 is compatible with this MIT project as a dependency.

### Test tools

- **Storybook's Vitest addon** turns every story into a Vitest test in a real Chromium, through Playwright, without a running Storybook, and runs the accessibility addon's axe checks with them (V9, V10). The Jest-based test runner needs a running Storybook and was not chosen (V11).
- **Playwright** runs against the static Storybook build, served by `vite preview` (V16), for what the story tests do not cover: three browsers, phone and desktop sizes, keyboard journeys, target sizes, reflow, print, network requests and screenshots.
- **Node tests** in the `ui` project cover tokens, contrast, catalogues, licences and every pure function, and render components to static markup with `react-dom/server` for structural properties. No DOM emulation library is added.

## Tokens and themes

### `tokens.css`

The one file that holds colour values. Its light and dark blocks copy docs/design.md section 3.2 value for value, and add the four tokens of C28. The device-setting block repeats the dark block, and the print block repeats the light block, because a printed report always uses the light theme (requirement 22.1). Property DS3 checks that the copies are identical and that every value equals docs/design.md section 3.1.

```css
/* Colour tokens. Values from docs/design.md section 3.2 and change C28. No other file holds a colour value. */
:root,
[data-theme="light"] {
  color-scheme: light;
  --ground: #F1F7F3;
  /* ... every light value of docs/design.md section 3.2, in its order ... */
  --chart-bar: #0B6B48;
  --outline-fill: #FFFFFF;          /* design.md 3.1: on the page */
  --outline-fill-card: #F1F7F3;     /* design.md 3.1: on a card (C28) */
  --outline-ground: #7FB399;        /* reference HTML, home ground line (C28) */
  --focus: #0B6B48;                 /* the value of --link (C28, open question 1) */
  --search-shadow: 0 1px 2px rgba(15, 33, 24, 0.06), 0 8px 24px rgba(15, 33, 24, 0.06);
}

[data-theme="dark"] {
  color-scheme: dark;
  --ground: #0B1611;
  /* ... every dark value ... */
  --outline-fill: #0F1F17;
  --outline-fill-card: #0F1F17;
  --outline-ground: #2F6B55;
  --focus: #6EE7B7;
  --search-shadow: none;
}

/* No choice saved: follow the device setting. The block equals the dark block. */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { color-scheme: dark; /* ... the dark block again ... */ }
}

/* Paper is always light. The block equals the light block. */
@media print {
  :root, [data-theme] { color-scheme: light; /* ... the light block again ... */ }
}
```

Selector order and specificity give the rule of requirement 3: with no `data-theme`, the light block applies, and the media block (specificity of two pseudo-classes) overrides it on a dark device; `data-theme="light"` removes the media block; `data-theme="dark"` comes after the light block and wins.

The `light-dark()` CSS function would need each value once, but it is newer than the browsers some renters' phones run, and a browser without it would show no colours at all. The repeated blocks work in every browser, and DS3 keeps them equal.

### Tailwind mapping (`theme.css`)

Theme variables, their namespaces and the `initial` reset come from the Tailwind CSS 4 documentation (V4).

```css
@theme {
  --color-*: initial;   /* removes the default palette (V4) */
  --shadow-*: initial;  /* removes the default shadows */
}
@theme inline {
  /* "inline", because each value refers to a variable that changes with the theme (V4) */
  --color-ground: var(--ground);
  --color-card: var(--card);
  /* ... one line for every token of tokens.css ... */
  --shadow-search: var(--search-shadow);
}
@theme {
  --font-heading: "Nunito", system-ui, sans-serif;
  --font-body: "DM Sans", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
  /* type styles, radii and spacing: see "Type, shape and spacing" */
}
```

Components then write `bg-card`, `text-text-muted`, `border-input-border`, `font-heading`, `text-headline`, `rounded-card` and so on. No component needs Tailwind's `dark:` variant, because the variables change with the theme. `index.css` holds `@source "../"`, so an app that imports `@civic-data-kit/ui/styles.css` also generates the classes used in the package (V6): Tailwind does not scan `node_modules` or ignored files on its own.

Apps import the styles after Tailwind: `@import "tailwindcss"; @import "@civic-data-kit/ui/styles.css";`, processed by `@tailwindcss/postcss` in Next.js (V7, kit-ui's work) and by `@tailwindcss/vite` in Storybook.

### Page background and shadow

`base.css` gives the page surface the dot grid of docs/design.md section 3.3 (`radial-gradient(var(--ground-dot) 1.2px, transparent 1.2px)` at `22px 22px` on `var(--ground)`). The search card uses `shadow-search`, which is the designed shadow in the light theme and `none` in the dark theme. No other element has a shadow.

### Theme resolution

```ts
export type ThemeChoice = "device" | "light" | "dark";
export const THEME_STORAGE_KEY = "cdk-theme";

/** The theme to set on <html>: "light" or "dark" when a valid choice is saved, undefined to follow the device. */
export function resolveTheme(saved: string | null | undefined): "light" | "dark" | undefined;
```

- The switch writes `light` or `dark` to `localStorage[THEME_STORAGE_KEY]` and sets `document.documentElement.dataset.theme`. Choosing the device setting removes both, so CSS follows the device again, including later changes.
- `THEME_SCRIPT` is a short string for kit-ui to place in the document head before the styles are applied. It reads the key inside `try`, and sets `data-theme` only for `light` or `dark`. It is built from the same constants as `resolveTheme`, and DS10 runs it in a Node `vm` context against `resolveTheme` for generated inputs.
- Nothing else is stored. The choice is not sent anywhere. Storage that throws (private modes, blocked storage) means "follow the device".

## Typefaces

`src/fonts.ts` imports exactly these Fontsource stylesheets, as Fontsource documents for static faces (V25):

```ts
import "@fontsource/nunito/800.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
```

- Each stylesheet declares the faces with `font-display: swap` and one `unicode-range` per subset, so the browser downloads only the subsets a page uses (V25). Latin covers English and Spanish letters, and Latin Extended is there for names of streets and businesses.
- The app bundler (Next.js, or Vite in Storybook) copies the `woff2` and `woff` files into the app build and serves them from the app's origin. No request goes to Google Fonts or any other font service (requirement 4.1, DS18).
- Static faces were chosen over Fontsource's variable packages, which Fontsource recommends when many weights are used (V25). The design uses six fixed faces, the reference screens loaded fixed weights, and the Latin files are small: 16 520 bytes for Nunito 800, 14 200 for DM Sans 400 and 21 168 for JetBrains Mono 400 (V25).
- Licence: all three are under the SIL Open Font License 1.1, with no Reserved Font Name (V26). The licence lets the fonts be bundled with software if each copy carries the copyright notice and the licence. `skeleton/ui/licenses/` holds the three `LICENSE` files of the installed packages, byte for byte, a test checks that they still match the installed packages, and `skeleton/ui/README.md` lists each typeface with its version, its upstream source (googlefonts/nunito, googlefonts/dm-fonts, JetBrains/JetBrainsMono, through google/fonts) and its licence. Kit-ui serves the three texts with the app.
- Fallbacks are those of docs/design.md section 4: `system-ui, sans-serif` for Nunito and DM Sans, `ui-monospace, monospace` for JetBrains Mono.

## Type, shape and spacing

Sizes are in rem on a 16 px root, so text follows the browser's text size setting (WCAG 1.4.4) and the reference rendering is unchanged at the default size. The values come from docs/design.md sections 4 and 5, and from the reference HTML where section 4 is silent (C34).

| Theme variable | Typeface | Size / line height | Weight | Used for |
|---|---|---|---|---|
| `--text-headline` | Nunito | 2rem (32) / 1.1, letter spacing -0.01em | 800 | Home headline |
| `--text-address` | Nunito | 1.625rem (26) / 1.1 | 800 | Report address |
| `--text-sentence` | Nunito | 1.625rem (26) / 1.15 | 800 | Plain-sentence heading |
| `--text-section` | Nunito | 1.25rem (20) / 1.3 | 800 | Section heading on the page |
| `--text-card-lg` | Nunito | 1.125rem (18) / 1.3 | 800 | Card heading, large |
| `--text-card` | Nunito | 1rem (16) / 1.35 | 800 | Card heading, small (C34) |
| `--text-record` | Nunito | 1.0625rem (17) / 1.3 | 800 | Record title |
| `--text-app-name` | Nunito | 1.25rem (20) | 800 | App name |
| `--text-screen-title` | Nunito | 1.0625rem (17) | 800 | Screen title |
| `--text-intro` | DM Sans | 1rem (16) / 1.5 | 400 | Intro paragraph; input and city picker text (picker 500) |
| `--text-body` | DM Sans | 0.9375rem (15) / 1.5 | 400 | Body text |
| `--text-body-tight` | DM Sans | 0.9375rem (15) / 1.45 | 400 | Question text (C34) |
| `--text-meta` | DM Sans | 0.9375rem (15) / 1.4 | 400 | City line under the address (C34) |
| `--text-button` | DM Sans | 1.0625rem (17) | 700 | Main button |
| `--text-link` | DM Sans | 0.875rem (14) | 700 | Links, language pill, large pills, bubble numbers |
| `--text-link-lg` | DM Sans | 0.9375rem (15) | 700 | "See all" row |
| `--text-chip` | DM Sans | 0.8125rem (13) | 700 | Chips |
| `--text-small` | DM Sans | 0.8125rem (13) / 1.5 | 400 or 700 | Labels (700), disclaimers and small text (400) |
| `--text-official` | DM Sans | 0.8125rem (13) / 1.45 | 400 | "The city wrote:" lines (C34) |
| `--text-fresh` | DM Sans | 0.8125rem (13) / 1.4 | 500 | Freshness line (C34) |
| `--text-pill-sm` | DM Sans | 0.75rem (12) / 1.5 | 700 | Small pills (C34) |
| `--text-mono` | JetBrains Mono | 0.75rem (12) / 1.4 | 400 | Dates, chart numbers, years |

Radii: `--radius-card` 1.5rem (24), `--radius-input` 1rem (16), `--radius-logo` 0.875rem (14), `--radius-bar` 0.5rem (8), `--radius-pill` 9999px.

Sizes and spacing, as `--spacing-*` theme variables (V4) where Tailwind's 4 px scale does not already give the value: button 56, input 52, row 48 (city picker and "see all"), chip and icon button 44, large pill 36, bubble 28, logo tile 40, report outline 104 wide; home page padding 20 and gap 16; report page padding 12 top, 20 sides, 32 bottom and gap 14; card padding 16, 18 or 20; search card gap 12; the reference's inner gaps of 10, 8, 6 and 4; large pill padding 0 by 14; small pill padding 3 by 10.

The page column is at most 390 CSS pixels wide, padding included, and centred (docs/design.md section 5). Headings use `text-wrap: balance` and paragraphs `text-wrap: pretty`, where supported.

## Icons

`src/icons.tsx` draws each icon as an inline SVG on a 24 by 24 view box, `fill: none`, `stroke: currentColor`, round caps and joins, with the stroke width of the reference HTML: 2 for house, map pin, chevron down, share, speech bubble; 2.25 for arrow right, arrow left, circled check and arrow up-right. The paths are copied from the reference HTML. Icons are `aria-hidden` unless they are the only content of a control, which then has its own accessible name. New icons (N24) are drawn the same way after the maintainer approves them. No icon library is added, and no emoji is used.

## Messages and formatting

```ts
export type Locale = "en" | "es";
type Plural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Catalogue = Record<MessageKey, string | Plural>;
export function t(locale: Locale, key: MessageKey, params?: Record<string, string | number>): string;
```

- `messages/en.ts` and `messages/es.ts` hold every string the components show on their own, and, under keys that start with `screen.`, every string the kit-ui screens show on their own, with the same parity tests, plural forms and review marks (kit-ui C40). App-specific text (headings such as "Ask the landlord", button labels such as "Check building", question wording, plain sentences, dataset names) arrives in props, from the apps' catalogues (open question 5).
- A message is text with `{name}` placeholders, or a plural object chosen by `Intl.PluralRules(locale).select(count)`. Spanish uses the categories the platform reports for it, so DS11 reads the required forms from `Intl` itself.
- `messages/review.ts` lists every Spanish key with the role of its reviewer, or `null` while it waits for review. Every Spanish string starts as `null` (requirement 6.3). Spec 17 adds the review workflow.
- `format/` wraps `Intl.DateTimeFormat`, `Intl.RelativeTimeFormat` and `Intl.NumberFormat`. Formatting locales are `en-US` and `es-US` (open question 6). A calendar date `YYYY-MM-DD` is formatted with `timeZone: "UTC"` from a UTC midnight, so the day never shifts. A load time is described relative to `now` from `UiProvider` and is clamped at zero, so it never reads as in the future (DS12).
- `UiProvider` also renders React Aria's `I18nProvider` with the same locale (V22).

Fixed text, used exactly (plain-language.md). The Spanish texts are drafts for human review.

| Key | English | Spanish draft |
|---|---|---|
| `empty.none` | No records were found, and this does not prove there are no problems. | No se encontraron registros, y esto no prueba que no haya problemas. |
| `ai.label` | AI summary. Check the records below. | Resumen de IA. Revise los registros de abajo. |
| `footer.disclaimer` | These are the city's records. They are not a verdict, and this is not legal advice. | Estos son los registros de la ciudad. No son un veredicto, y esto no es asesoría legal. |
| `fresh.snapshot` | Snapshot from {date} | Copia guardada del {date} |

Other groups: `status.*`, `count.open` and `count.closed` (plural), `severity.*` and `severity.cityLabel`, `record.*` ("The city wrote:", "The city's standard wording for this type of record:", "See the official record", the kind names), `fresh.*`, `notice.*`, `search.*`, `filters.*`, `chart.*`, `outline.*`, `ai.*`, `empty.*`, `error.*`, `loading.*`, `map.*`, `comparison.*`, `print.*`, `glossary.*`, `theme.*`, `language.*`, `footer.*`. The English wording of each is in the component sections and in "New designs for review".

## Components

### Shared prop shapes (`src/types.ts`)

Components take domain shapes from `@civic-data-kit/core` (`Place`, `CivicRecord`, `Summary`, `GlossaryEntry`, `Severity`, `Status`, `RecordKind`) and the small shapes below. They do not import from `@civic-data-kit/adapters`: `Freshness` has the fields of the live driver's `DatasetState`, so kit-ui passes those values through.

```ts
/** When the data behind a figure was loaded. */
export interface Freshness {
  loadedAt: string;           // ISO date-time with an offset
  stale: boolean;
  snapshotTakenAt?: string;   // set when the data comes from a snapshot
}

/** One record with what a row or detail view needs to show it. */
export interface RecordView {
  record: CivicRecord;
  glossaryEntry?: GlossaryEntry;   // the entry for record.datasetKey and record.category; ignored unless reviewed
  datasetName: string;             // the app's name for the dataset, in the active language
}

/** Which datasets were read for a report: drives the empty state (requirement 21). */
export type Coverage =
  | { complete: true; datasets: Array<{ name: string; freshness: Freshness }> }
  | { complete: false; datasets: Array<{ name: string; covered: boolean; freshness?: Freshness }> };
```

No prop holds a person's name. `Place.tradeName` is a business trade name (domain model).

### Inventory

| Component | Build-spec 12.1 item | Designed in | States (each has a story) | Requirements |
|---|---|---|---|---|
| `Page`, `Card`, `Button`, `IconButton`, `TextLink`, `Chip`, `StatusPill`, `AppMark`, `Notice` | (foundations) | design.md 5, 6.3, 6.6, 6.9, 6.11; N2, N16, N23 | each variant, hover, focus, pressed; pills open, closed, other, with and without count, large and small | 2.7, 5, 8 |
| `BuildingOutline` | (signature drawing) | design.md 6.2 | home; report with 0, 1, 3, 8, 9 and 250 open, on page and on card | 7 |
| `SearchCard` (`CityPicker`, `SearchBox`) | search box with suggestions | design.md 6.4; N11 | idle, typing, loading, suggestions for buildings, suggestions for businesses, no match, unavailable, city list open, long Spanish | 9 |
| `FreshnessBadge` | freshness badge | design.md 6.5; N17 | fresh, stale, snapshot | 10 |
| `Notice` kinds | (states, 12.3) | N16 | stale, snapshot, offline, map unavailable, incomplete | 10 |
| `SeverityTag` | severity tag | N1 | each shared level with and without a city label; unknown with a city label; unknown without (renders nothing) | 11 |
| `AddressCard`, `PlainSentenceCard`, `LatestInspectionCard` | summary cards | design.md 6.5, 6.6; N3, N4 | with records, none open, severity breakdown, business with result and grade, result only, grade only, several results and grades (C47), stale | 12 |
| `YearChart`, `HistoryTimeline` | timeline | design.md 6.8; N5, N6 | one year, five years, gaps, many years (scrolls), all zero; history with 1 and 12 events | 13 |
| `RecordFilters`, `RecordList`, `RecordRow` | record list with filters | design.md 6.9; N7 | each wording case of 12.6, filters chosen, filters leaving none, long official text, Spanish | 14 |
| `RecordDetail` | record detail | N8 | violation, complaint, inspection with grade and score, closed, no wording | 15 |
| `GlossaryPopover` | glossary popover | N9 | closed, open, long text, no reviewed entry (renders nothing) | 16 |
| `MapWithList` (`PlaceMap`, `PlaceList`) | map with list twin | N10 | map and list, place selected, map unavailable, map switched off, distances, no places | 17 |
| `AiPanel` | AI panel | design.md 6.7; N12 | loading, ready, ready and machine translated, rejected, unavailable; switched off renders nothing | 18 |
| `QuestionsList` | questions list | design.md 6.10 | one question, several, with links | 19 |
| `ComparisonCard` | comparison card | N18 | lower, equal and higher than typical; no comparison renders nothing | 20 |
| `EmptyState`, `ErrorState`, `LoadingState` | empty state, error state | N13 to N15 | none found (complete), incomplete, error, loading | 21 |
| `PrintLayout` | print layout | N19 | report on screen and in print media | 22 |
| `LanguageSwitch` | language switch | design.md 6.3; N20 | English page, Spanish page | 23 |
| `ThemeSwitch` | (12.8) | N21 | device, light, dark chosen | 3 |
| `Footer` | footer with disclaimer | design.md 6.11; N22 | home link, report link, with the city's terms, Spanish | 24 |
| `UiProvider` | | | en, es | 6 |

Designed parts are built from the reference HTML. Parts marked N are built only after the maintainer approves them in task 6.

### Foundation elements

- **Page** (`variant: "home" | "report"`): `ground` with the dot grid, one centred column at most 390 px, padding and gap of design.md section 5. Text colour `text`, body typeface DM Sans.
- **Card** (`padding: 16 | 18 | 20`, `elevated?: boolean`): `card` fill, `radius-card`. `elevated` adds `shadow-search` and is used by the search card only.
- **Button**: the main button, a 56 px pill in `action` with `on-action` text at `--text-button`, an optional trailing arrow-right icon (20 px, stroke 2.25). A `button` element, or a link styled the same when it navigates (the reference's "Check building" is a link to the report; kit-ui chooses).
- **IconButton** (`icon`, `label`): a 44 px circle on `card` with a 20 px icon in `text` and an accessible name from `label`. Back and share in the report top bar.
- **TextLink** (`kind: "inline" | "action" | "official" | "row-end"`): `link` colour, `link-hover` on hover. Inline links in a sentence are underlined, which tells them apart from text by more than colour (WCAG 1.4.1). Action links ("See the official record", with the arrow up-right) are 44 px high and not underlined. The row-end link ("See all 12 reports") is a centred 48 px row with a `line` divider above. Official links carry a visually hidden ", on the city's website" from the catalogue.
- **Chip** (`href`): a 44 px pill, `--text-chip`, padding 0 by 14. In the AI panel it uses `ai-chip` and `on-ai-chip`. Filter and theme chips are toggles (N7, N21).
- **StatusPill** (`status`, `count?`, `size: "large" | "small"`): large is 36 px with padding 0 by 14 at `--text-link`; small is `--text-pill-sm` with padding 3 by 10. Open: `open` and `on-open`. Closed: `closed` and `on-closed`. Other: N2. The text is always the word, with the count when given ("3 open", "Open").
- **AppMark** (`appName`): the 40 px `accent` logo tile with the 22 px house icon in `on-accent` and the app name at `--text-app-name`, 10 px apart. The tile is the placeholder logo (design.md 6.3).
- **Notice** (`kind`, plus the values its wording needs): N16.

The focus ring of every control is a 2 px solid `focus` outline at a 2 px offset, shown on keyboard focus (`:focus-visible`, React Aria's `data-focus-visible`), following the control's radius (N23). `base.css` removes the browser's default ring only where this ring replaces it. Under `prefers-reduced-motion: reduce`, `base.css` sets every transition and animation to none, and the designs have no animation in any case.

### Building outline

```ts
type BuildingOutlineProps =
  | { variant: "home" }                                                     // decoration, aria-hidden
  | { variant: "report"; openCount: number; surface: "page" | "card" };    // role="img" with a text alternative
```

`logic/outline-layout.ts` holds the geometry, copied from the reference HTML:

- **Home** (350 by 150): neighbours `x=40 y=70 w=60 h=72 rx=8` and `x=250 y=50 w=60 h=92 rx=8` in `outline-far` at 1.5 px on `ground`; the main building `x=115 y=14 w=120 h=128 rx=12` in `outline` at 2 px on `outline-fill`; floor and column lines `M115 46h120M115 78h120M115 110h120M155 14v128M195 14v128` in `outline-inner` at 1.5 px, round caps; the ground line `M16 142h318` in `outline-ground` at 2 px; and the reference's three markers at (135, 62), (175, 94) and (215, 62), ring radius 11 at 1.5 px in `marker-ring`, dot radius 5 in `marker`. The home drawing is fixed decoration and takes no count.
- **Report** (104 by 140): `x=10 y=6 w=84 h=128 rx=10` in `outline` at 2 px on `outline-fill-card` (on a card) or `outline-fill` (on the page); lines `M10 38h84M10 70h84M10 102h84M52 6v128` in `outline-inner` at 1.5 px. The grid has two columns (x 10 to 52 and 52 to 94) and four floors (y 6, 38, 70, 102, 134), so eight cells with centres x in {31, 73} and y in {22, 54, 86, 118}. Markers have ring radius 10 at 1.5 px and dot radius 4.5. A ring 21.5 px across fits a cell 42 by 32 px.
- **Marker order** (column, floor from the top): (0, 1), (1, 2), (0, 3), (1, 0), (0, 2), (1, 3), (0, 0), (1, 1). The first three are the reference's (31, 54), (73, 86) and (31, 118). The report drawing shows the first `min(n, 8)` cells of this order (C35).
- **Text alternative**, from the catalogue: "Building outline with no open records marked" (0), "Building outline with 1 open record marked", "Building outline with {n} open records marked" (2 to 8), and "Building outline with {shown} of {n} open records marked" (more than 8, with {shown} the number of markers drawn). The count in the plain-sentence card carries the full number in text.
- Nothing near the drawing says where a record is. Marker positions are the same for the same count and carry no meaning (design.md 6.2).

### Search card

```ts
type SuggestionState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; places: Place[] }      // an empty list is "no match"
  | { status: "unavailable" };

interface SearchCardProps {
  cities: Array<{ key: string; name: string }>;
  cityKey: string;
  onCityChange(key: string): void;
  label: string; placeholder: string; submitLabel: string;   // app text, for example "Address", "Check building"
  placeKind: "building" | "business";
  suggestions: SuggestionState;
  onTextChange(text: string): void;   // kit-ui debounces and searches
  onChoose(place: Place): void;
  onSubmit(text: string): void;
}
```

- Layout of design.md 6.4 and the reference HTML: an elevated card with padding 16 and gaps of 12. The city picker is React Aria `Select`, drawn as a 48 px pill on `inset` with the 20 px map pin in `link`, the city name at 16 px weight 500 and the 18 px chevron in `text`. The field is React Aria `ComboBox`: the label at `--text-small` weight 700 with 4 px left padding, 6 px above a 52 px input with a 2 px `input-border` and `radius-input`, padding 0 by 16, text at 16 px, placeholder in `text-muted`. Then the main button.
- `maxLength` is 100 (requirement 9.6). The input keeps focus while the list is open, and the combo box gives Down Arrow, Up Arrow, Enter and Escape their pattern (V21).
- Suggestions show `address` and `locality` for a building, and `tradeName` above `address` for a business (N11). A polite live region says "{count} suggestions" or the state's wording. The suggestion list's look and its states are N11.

### Freshness badge and notices

- `FreshnessBadge({ freshness })`: the designed line of design.md 6.5, a 16 px circled check (stroke 2.25) in `link` and "Loaded {relative time}" at `--text-fresh`. The relative time is inside a `time` element whose `dateTime` is `loadedAt`. The accessible name adds the exact date and time. The stale and snapshot states are N17.
- `Notice` kinds and wording are N16. A notice that appears after the first render is a `role="status"` region, so screen readers announce it.

### Severity tag

`SeverityTag({ severity, cityLabel? })` shows the shared severity's word and, beside it, "City's label: {cityLabel}" with the label unchanged. The tag has one look for every level (N1). It never shows another city's label or any comparison. With `unknown` and no city label it renders nothing.

### Summary cards

- `AddressCard({ place, openCount, freshness })`: the grid of design.md 6.5 (104 px outline column, 16 px gap, padding 18), the report outline on a card, `place.address` at `--text-address` as the page's first heading, `place.locality` at `--text-meta` in `text-muted`, and the freshness badge. For a business, `place.tradeName` is the heading and the address takes the second line. The "Sample data" pill of the designs is not built.
- `PlainSentenceCard({ sentence, supporting, summary, severityRows? })`: design.md 6.6 with padding 20 and gap 10. The app writes the sentences from the summary ("3 things are still open here."). The pills show `summary.open` and `summary.closed`. The most recent record date comes from `summary.mostRecent`. `severityRows(records)` in `logic/severity-rows.ts` builds the breakdown (N3): one row per shared severity that has records, with open and closed counts and the distinct city labels at that level, sorted by label.
- `LatestInspectionCard({ inspection: { eventDate, results, grades, sourceUrl }, freshness })`: N4 as changed by inspection-finder C47. `results` and `grades` are the distinct values the city published for that date, in the order of the records; every one is shown exactly as published, and the card never picks one.

### Timeline

- `YearChart({ title, byYear })` draws design.md 6.8 with `logic/year-chart.ts`: columns for every year from the earliest to the latest in `byYear` (years with no entry count 0), ascending; bar height `round(60 x count / max)` px with `radius-bar` in `chart-bar`; counts above in `--text-mono`; years below in `--text-mono` and `text-muted`; a grid of equal columns with 10 px gaps in an 84 px tall area. With 0 everywhere no bar is drawn and the counts read 0. The bars and labels are `aria-hidden`, and a visually hidden `table` with the title as its caption lists each year and count. When the columns would be narrower than 28 px, the chart scrolls inside its card (N5).
- `HistoryTimeline({ title, items })`: an ordered list, newest first by `eventDate`, of dated events (N6). Each item shows its date, `result` or the reviewed title, the grade when present, and the official record link.

### Records

- `logic/official-wording.ts`:

```ts
type OfficialWording =
  | { kind: "description"; text: string }        // record.description, unchanged
  | { kind: "standard"; text: string }           // reviewed glossaryEntry.sourceText, unchanged
  | { kind: "none" };
export function officialWording(view: RecordView): OfficialWording;
export function recordTitle(view: RecordView, locale: Locale): { text: string; reviewed: boolean };
```

  `officialWording` follows build-spec 12.6: the description when present; otherwise the `sourceText` of the entry when it is reviewed; otherwise none. `recordTitle` returns the reviewed entry's `plain[locale]`, otherwise the kind's name from the catalogue ("Violation", "Complaint", "Inspection", "Service request", "Permit"). An entry with `reviewed: false` is ignored everywhere (DS14).
- `RecordRow(view)`: design.md 6.9 and the reference HTML. Rows have gap 4 and padding 12 / 0 / 4, divided by 1 px `line`. Line 1: small status pill, the date in `--text-mono` and `text-muted`, and the severity tag where requirement 11 shows one, wrapping as needed. Line 2: the title at `--text-record`. Line 3: "The city wrote:" and the description, or "The city's standard wording for this type of record:" and the source text, at `--text-official` in `text-muted`, or no line. Line 4: "See the official record" with the 16 px arrow up-right, to `record.sourceUrl`.
- `RecordList({ heading, rows, end? })`: the section heading at `--text-section` with 4 px left padding, then one card with padding 6 by 16 holding the rows, then the optional row-end link ("See all 12 reports", app text).
- `RecordFilters({ records, value, onChange })` with `logic/filters.ts`:

```ts
export interface FilterValue { status: "all" | Status; kind: "all" | RecordKind; severity: "all" | Severity }
export function filterOptions(records: readonly CivicRecord[]): { status: Status[]; kind: RecordKind[]; severity: Severity[] };
export function filterRecords(records: readonly CivicRecord[], value: FilterValue): CivicRecord[];   // keeps input order
export function optionCount(records: readonly CivicRecord[], value: FilterValue, change: Partial<FilterValue>): number;
```

  Each group is a React Aria `ToggleButtonGroup` with single selection, shown only when its records have more than one value. Each choice reads "{word} ({count})", the count from `optionCount`. A polite live region says "Showing {shown} of {total} records" after each change. The look and the no-match message are N7.
- `RecordDetail({ view, freshness })`: N8.
- `GlossaryPopover({ entry })`: React Aria `DialogTrigger`, `Button`, `Popover` and `Dialog`. It renders nothing unless `entry.reviewed` is true. The look is N9.

### Map with list twin

```ts
interface MapPlace { place: Place; href: string; openCount?: number; closedCount?: number; distanceMeters?: number }
interface MapWithListProps {
  map?: { styleUrl: string; center: [lon: number, lat: number]; zoom: number };   // absent: map switched off
  places: MapPlace[];
  selectedId?: string;
  onSelect(placeId: string): void;
}
```

- `logic/map-features.ts` turns `places` into the marker list and the list rows from the same function, so the two cannot disagree (DS16). Places without coordinates appear in the list and get no marker; the list says so in a visually hidden note.
- `PlaceList` always renders first, as the list twin. `PlaceMap` renders only when `map` is given, and imports `maplibre-gl` and its stylesheet with a dynamic `import()` in an effect, so no map code or request exists when the map is switched off (requirement 17.5).
- The map is created with `container`, `style: styleUrl`, `center`, `zoom`, `keyboard: true` (default), `cooperativeGestures: true`, so one-finger scrolling moves the page on phones, and a `locale` patch with the catalogue's strings for MapLibre's own controls (V24). The map container has `role="region"` and the label "Map of the places in the list below".
- Markers are `Marker` objects with their own element (V24): the outline drawing's marker (dot in `marker`, ring in `marker-ring`). The marker element is `aria-hidden` and not focusable, because the list row is the keyboard and screen-reader path to the same place. Choosing a marker calls `onSelect`. Choosing "Show on map" in a row selects and centres it, with the camera jumping instead of flying when the user asks for reduced motion.
- If the `Map` constructor throws `GPUInitializationError`, or the map fires `error` before its first `load`, the map area shows the map-unavailable state and the list stays (V24, requirement 17.4).
- `base.css` restyles MapLibre's attribution and control elements with tokens, so DS2 holds for them too. The canvas is excluded from DS2.
- The look of markers, the selected state, rows and the unavailable state is N10.

### AI panel

```ts
type AiPanelState =
  | { state: "loading" }
  | { state: "ready"; sentences: Array<{ text: string; recordIds: string[] }>; themes: Array<{ label: string; recordIds: string[] }>; machineTranslated?: boolean }
  | { state: "rejected" }
  | { state: "unavailable" };
type AiPanelProps = AiPanelState & { placeRecordIds: readonly string[]; recordHref(recordId: string): string };
```

- design.md 6.7 and the reference HTML: `ai-panel` fill, `on-ai-panel` text, padding 18, gap 10; the label row with the 18 px speech bubble in `ai-icon` and "AI summary. Check the records below." at 13 px weight 700 / 1.4; the summary at `--text-body`; chips in `ai-chip` and `on-ai-chip`, 44 px, `--text-chip`, wrapping with 8 px gaps.
- A sentence or chip is shown only when every ID it cites is in `placeRecordIds` and it cites at least one (DS15). The checker of build-spec 13.3 already rejects other replies; this is a second guard in the display.
- Each sentence links to its records (N12). The other states are N12. When AI is switched off, kit-ui does not render the panel, and no other component reads AI data.

### Questions list

`QuestionsList({ heading, questions: Array<{ text: string; href?: string }> })`: design.md 6.10, a card with padding 18 and gap 10, the heading at `--text-card-lg`, then an `ol` whose items have a 28 px `accent` bubble with the number in `on-accent` at 14 px weight 700 (the bubble is `aria-hidden`, the list numbering is native), 12 px gap, text at `--text-body-tight`. When `href` is given, the text is a link to the records behind the question. Kit-ui writes each question from the `Question` rule ID and its numbers (decision 002).

### Comparison card

```ts
interface ComparisonView {
  cityName: string;
  sizeBand: { min: number; max?: number };   // apartments; no max for the top band
  placePerUnit: number;                      // the building's violations per apartment
  typicalPerUnit: number;                    // the middle value of the band in the same city
  methodHref: string;
}
```

`ComparisonCard({ comparison?: ComparisonView })` renders nothing without a comparison. The shape is proposed here for specs 10 and 12 to produce (open question 4). The look and wording are N18. It never shows another city, a rank or a score.

### Empty, error and loading states

- `EmptyState({ coverage })` shows `empty.none` and the list of datasets searched with when each was loaded only when `coverage.complete` is true. Otherwise it shows the incomplete wording and names the datasets that could not be read (DS13). Kit-ui decides when to show it: a place with no records.
- `ErrorState({ onRetry })` and `LoadingState()` follow N14 and N15.

### Print layout

`PrintLayout({ appName, place, freshness, cityTerms, children })` wraps a report. On screen it shows only `children`. In print media (N19) it adds a header and a footer, and `print.css` hides controls, removes the dot grid, writes out link addresses and avoids page breaks inside records. The light theme comes from the print block of `tokens.css`.

### Language switch, theme switch and footer

- `LanguageSwitch({ href, target })`: the 44 px pill on `card` of design.md 6.3, padding 0 by 16, `--text-link`, text "Español" or "English" with `lang` set to the target language, `hreflang` on the link, and the accessible name "Switch language to Spanish" or "Cambiar el idioma a inglés" from the page's catalogue.
- `ThemeSwitch()`: React Aria `RadioGroup` with the three choices of requirement 3.2, writing through `theme/store.ts`. The look is N21.
- `Footer({ link, cityTerms?, languageSwitch? })`: design.md 6.11, the disclaimer at `--text-small` in `text-muted` and one link, then the additions of N22. On the home page the link sits in a sentence ("Checking a restaurant instead? Open Inspection Finder"), so it is an underlined inline link (C36).

## New designs for review

These are the parts that docs/design.md section 9 lists as not designed, plus the details this spec needs that the design does not give (focus ring, icons, the theme switch). Each is drawn in the Friendly X-Ray look with existing tokens only, the designed shapes and sizes, and wording that follows plain-language.md. Task 6 builds them as Storybook mock-ups, in both themes and both languages, at 390 and 320 px, and stops for the maintainer. Spanish wording is drafted in task 4 and marked for review. Nothing here is built as a component before it is approved.

Shared rules for all of them:

- Colours are tokens only. No new colour. `open` (yellow) stays the colour of "Open" and the markers, so no other state uses it. The `ai-panel` colours stay for AI content.
- Every state is told by words and an icon, never by colour alone.
- Every target is at least 44 by 44 px, except a link inside a sentence.
- Cards use `card`, `radius-card` and padding 16 to 20. No shadow except the search card's.
- Text in Spanish may be longer. The main button's label may wrap to two lines and the button grows from its 56 px minimum. Pills never wrap their text; the row of pills wraps instead. Chip labels may wrap, and the chip grows from 44 px.

| # | Design | Look | Wording (English) | States |
|---|---|---|---|---|
| N1 | Severity tag | A 24 px pill with no fill, a 1.5 px `text-muted` border and `text-muted` text at `--text-pill-sm`, padding 2 by 10. The same for every level. The city's label follows on the same line at 12 px weight 400 in `text-muted`. | "High", "Medium", "Low", "Information", "Not rated". "City's label: {label}", with the label as published. | Level and city label; level only; `unknown` with a city label shows the city's label alone; `unknown` without one shows nothing. |
| N2 | Status "other" | The small and large pill shapes in `inset` fill with `text` text. | "Other status", "{count} other status" | Small, large, with count |
| N3 | Severity breakdown | Inside the plain-sentence card, below the pills: a 1 px `line` divider, the label "By severity" at `--text-small` weight 700 in `text-muted`, then one row per level with records: the word at `--text-body` and the city's labels at 13 px in `text-muted` on the left, small "{n} open" and "{n} closed" pills on the right. Order: high, medium, low, information, not rated. | "By severity" | Several levels; one level; only unknown (no breakdown shown, the pills suffice) |
| N4 | Latest inspection card (businesses) | A card with padding 20: "Latest inspection" at `--text-small` weight 700 in `text-muted`; the date at `--text-mono`; "Result as the city published it:" at 13 px in `text-muted`, then each result on its own line at `--text-section`; each grade as "Grade: {grade}" in a large pill on `inset` with `text`, the pills wrapping; the freshness badge; "See the official record" (C47). | "Latest inspection", "Result as the city published it:", "Grade: {grade}" | Result and grade; result only; grade only; several results and grades (C47); stale |
| N5 | Reports by year, many years | The designed chart. When columns would be narrower than 28 px, the chart area scrolls sideways inside the card, with a visible 2 px `focus` ring when focused and the label "Reports by year. Scroll sideways to see every year." A year with no records shows "0" and a 2 px `line` baseline. | as given | 1, 5, 12 and 25 years; years with zero |
| N6 | History timeline (inspection history) | A card with the heading at `--text-card-lg`, then an ordered list on a 2 px `line` rail at the left. Each item has a 12 px circle with a 2 px `outline` stroke and `card` fill on the rail, the date at `--text-mono` in `text-muted`, the result or title at `--text-body`, the grade as a small pill on `inset`, and "See the official record". Newest first. | The heading comes from the app ("Inspection history") | 1 event; 12 events; events without grade |
| N7 | Record filters | Above the record card, one group per filter: the label at `--text-small` weight 700 in `text-muted`, then chips with 8 px gaps that wrap. A chip is 44 px, padding 0 by 14, `--text-chip`, `inset` fill with `text`. A chosen chip has `action` fill, `on-action` text and a 16 px check icon before the word. Below the groups, "Showing {shown} of {total} records" at 13 px in `text-muted`. When nothing matches, the record card holds "None of this place's records match these filters." and a "Clear filters" link button. | "Status", "All ({n})", "Open ({n})", "Closed ({n})", "Kind", "Violations ({n})", "Complaints ({n})", "Severity", "Showing {shown} of {total} records", "None of this place's records match these filters.", "Clear filters" | Default; one filter chosen; two chosen; none match; Spanish |
| N8 | Record detail | A card with padding 20: the title at `--text-record`; the status pill and severity tag on one wrapping row; a description list with labels at `--text-small` weight 700 in `text-muted` and values at `--text-body` (dates at `--text-mono`); the official wording in an `inset` box with `radius-input` and padding 12; then "See the official record". | "Reported", "Closed", "Severity", "Kind of record", "Category", "Result", "Grade", "Score", "Dataset", "Loaded" | Open violation; closed complaint; inspection with result, grade and score; no wording |
| N9 | Glossary popover | Trigger: a 44 px text button "What this means" at `--text-link` in `link` with a 16 px info icon. Popover: `card` fill, a 2 px `input-border` border, `radius-card`, padding 16, at most 350 px wide, no shadow. A header row with the plain title at `--text-card` and a 44 px round close button on `inset`; the explanation at `--text-body`; "The city's standard wording for this type of record:" at 13 px weight 700 in `text-muted`, then the source text at `--text-official` in `text-muted`. | "What this means", "Close" | Closed; open; long text |
| N10 | Map with list twin | A card with padding 8 holding the map in a 240 px area with `radius-input`. Markers: the outline marker at 24 px (dot in `marker`, ring in `marker-ring`). The selected marker has a 3 px `outline` ring. The attribution control in `card` with `text-muted` text and `link` links. Under the map, the list in a card with rows like record rows: the name at `--text-record` (trade name, or address for a building), the address at `--text-meta` in `text-muted`, small open and closed pills when given, the distance at `--text-mono` ("0.3 mi"), a row link "See the report" and a 44 px "Show on map" text button. A selected row has a 3 px `outline` bar at its left and "Selected" in its accessible name. Map unavailable: the 240 px area becomes an `inset` box with a 24 px map pin in `text-muted` and the text "The map could not be shown. The list below has every place." at `--text-body`. No places: "No places were found here. Try a wider area or another search." | as given; "Map of the places in the list below" for the map's label | Map and list; selected; unavailable; switched off (list only); distances; no places; Spanish |
| N11 | Search suggestions | A list under the input, as wide as the input: `card` fill, a 2 px `input-border` border, `radius-input`, at most five and a half rows tall, then it scrolls. Options are at least 48 px with padding 10 by 16: the address at 16 px weight 500 in `text`, the locality at 13 px in `text-muted`. For businesses, the trade name at `--text-card` above the address at 13 px. The option under the keyboard has `inset` fill and a 3 px `focus` bar on its left edge. Status rows in the same list at 13 px in `text-muted`. | "Looking up addresses.", "No address matches what you typed. Check the spelling, or type the house number and the street.", "Suggestions are not available right now. You can still check the address.", and for businesses "Looking up places." and "No business or address matches what you typed." Screen readers hear "{count} suggestions". | Loading; buildings; businesses; no match; unavailable; long Spanish |
| N12 | AI panel states | Ready: as designed, and each sentence is followed by an underlined link in `on-ai-panel` at 13 px weight 700, "See {count} records", to the first record cited. Machine translated: a 24 px pill "Machine translated" in `ai-chip` and `on-ai-chip` at the end of the label row. Loading: the label row, then "Writing a summary from the records." with no animation. Rejected: the speech icon and "AI summary not shown" at 13 px weight 700, then "An AI summary was written, but it did not pass our checks, so it is not shown. Everything else on this page comes straight from the city's records." Unavailable: the same row and "The AI summary is not available right now." Switched off: no panel at all. | as given; "See 1 record", "See {count} records" | Ready; machine translated; loading; rejected; unavailable |
| N13 | Empty state | A card with padding 20 holding the report outline with no markers at the left, as in the address card. Complete: the heading is the fixed sentence at `--text-section`, then "We searched these city records:" and one line per dataset, "{dataset}, loaded {time}", at 13 px in `text-muted`. Incomplete: the heading "Some of the city's records could not be read.", then "We will not say there are no records until every source has been read.", one line per dataset, "{dataset}: read, loaded {time}" or "{dataset}: could not be read", and a "Try again" link button. | the fixed sentence; as given | Complete; incomplete; Spanish |
| N14 | Error state | A card with padding 20: a 24 px alert icon in `text`, the heading "This could not be loaded." at `--text-section`, "Please try again. If it keeps happening, the city's service may be down, so try again later." at `--text-body` in `text-muted`, and the main button "Try again". No error code. | as given | Error; Spanish |
| N15 | Loading state | The cards of the screen drawn as `inset` blocks with `radius-input`: a 24 px block at 60 % width for a heading, two 15 px blocks for lines, two 36 by 80 px blocks for pills. No animation. A polite live region says "Loading the records." | "Loading the records." | Loading |
| N16 | Notices | A card with padding 16, a 2 px `text-muted` border and `radius-card`, a 20 px icon in `text`, the title at 15 px weight 700, the body at `--text-small` in `text-muted`. Placed above the first card of the screen. Icons: clock (stale), archive box (snapshot), cloud with a line through it (offline), alert (incomplete). | Stale: "This data may be out of date." / "The city last updated it {time}. We loaded it {time}." Snapshot: "The city's data service did not answer." / "This shows a saved copy. Snapshot from {date}." Offline: "You are offline." / "This shows what was loaded before. Some parts may be missing." Incomplete: "Some sources could not be read." / "{datasets}. The counts on this page leave those sources out." | Each kind; Spanish |
| N17 | Freshness badge states | Fresh as designed. Stale: the clock icon in `text` and "Loaded {time}. It may be out of date." Snapshot: the archive icon in `text` and "Snapshot from {date}". | as given | Fresh; stale; snapshot |
| N18 | Comparison card | A card with padding 18: the heading "Compared with similar buildings" at `--text-card-lg`; "This building has {x} violations per apartment. The typical building in {city} with {band} apartments has {y}." at `--text-body`; two rows, "This building" and "Typical building of this size", each with a 12 px tall `chart-bar` bar with `radius-bar`, widths in proportion to the larger value, and the value at `--text-mono`; then "How this is worked out" as an action link to the method. | as given; "{min} to {max} apartments", "{min} or more apartments" | Lower, equal and higher than typical; Spanish |
| N19 | Print layout | Light theme, no dot grid, no shadows, white page. A header with the app name, the address, "Printed {date}" and "Data loaded {time}". Every record in full, each kept on one page where it fits, with the address of every link written out after it in 12 px. Hidden: search, filters, chips, buttons, the language and theme switches and the map. AI text only with its label. A footer with the disclaimer, the city's disclaimer and terms, and a list of sources with their addresses. | "Printed {date}", "Data loaded {time}", "Sources" | Report on paper; Spanish |
| N20 | Language switch placement | Home: the designed pill in the top bar. Report and other screens: the same pill in the footer, next to the theme switch, because the report's top bar holds back, title and share. | "Español" (lang `es`), "English" (lang `en`) | English page; Spanish page |
| N21 | Theme switch | In the footer: the label "Theme" at `--text-small` weight 700 in `text-muted`, then a radio group of three chips as in N7 (chosen chip in `action` with a check icon). | "Theme", "Device", "Light", "Dark" | Each choice; keyboard |
| N22 | Footer additions | After the designed two lines: "The city wrote: {disclaimer}" at `--text-small` in `text-muted` (plain-language.md introduces every official text this way; task 4.1), then "{city}'s terms of use" as an underlined link; then the theme switch and, off the home page, the language switch. | as given | Home; report with city terms; Spanish |
| N23 | Focus ring | A 2 px solid `focus` outline, 2 px outside the control, following its radius, on keyboard focus. | | Each control focused, both themes |
| N24 | New icons | Same grid, strokes and caps as the designed icons: alert (circle with an exclamation mark), clock, archive box, cloud with a line through it, info (circle with "i"), close (x), check, and for the theme switch sun, moon and phone. | | Each icon, both themes |
| N25 | Input border change | The search card with the original and the adjusted `input-border` side by side in both themes, with the measured ratios. | | Both themes |
| N26 | Spanish lengths | Spanish versions of the search card, pills, chips, the main button, notices, the record row and the footer, at 390 and 320 px, applying the shared rules above. | | Both widths, both themes |

When the maintainer approves a design, task 7 adds its colour pairs to the pair table (for example `text-muted` on `card` for the severity tag border), and task 6.3 records any change the maintainer asks for in "Decisions on the open questions" below.

## Contrast

### Method

- `logic/contrast.ts` computes relative luminance and the contrast ratio exactly as WCAG 2.2 defines them: sRGB channels divided by 255, linearised with the 0.04045 threshold, `L = 0.2126 R + 0.7152 G + 0.0722 B`, and `(L1 + 0.05) / (L2 + 0.05)` with the lighter colour first (V29). Ratios are compared without rounding (V29, the 1.4.11 note). The report shows them rounded to two decimals.
- Minimums: 4.5:1 for text, 3:1 for large-scale text (at least 18 pt, or 14 pt bold: 24 px, or about 18.66 px bold), and 3:1 for the visual information that identifies a control or its state, for focus indicators, and for graphics required to understand content (WCAG 2.2 success criteria 1.4.3 and 1.4.11, V29). Every text pair below is held to 4.5:1, even where the text is large.
- Pairs are measured where the colours actually meet in the design: text on its background, a control's identifying edge against what is next to it, a focus ring against the surfaces it can sit on, and a graphic's required part against its background. A pair that is decoration, or a control or graphic whose meaning is carried by text, is measured and reported as "not required", with the reason.
- The test reads the values from `tokens.css`, so the table always reflects what ships.

### Pair table

Pre-measured on 2026-11-26 from docs/design.md section 3.1, with the formula above (V31). Task 3.2 measures again in the test and writes the table into `docs/reports/accessibility.md`.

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
| P22 | `input-border` | `card` | Text input edge in the search card | 3 | **2.56** | **2.38** |
| P23 | `input-border` | `input-bg` | Text input edge, inner side | 3 | **2.95** | **2.38** |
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

Measured and reported, not required:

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

### Adjustment rule and the pre-check result

When a required pair fails, its token changes by the smallest step that passes every required pair the token is in: HSL lightness in steps of 0.1 percentage point, away from the backgrounds it is measured against, hue and saturation unchanged, each step rounded to 8-bit sRGB. The value one step closer to the original must fail (DS5). The change is recorded in `skeleton/ui/token-adjustments.json`, outside `src`, with the original value, the new value and every ratio, and is shown to the maintainer in task 6 (N25).

The pre-check found one failing token, `input-border`, in both themes (P22, P23):

| Theme | Original | Ratio against `card` | Proposed | Ratio against `card` / `input-bg` |
|---|---|---|---|---|
| Dark | `#2F6B55` (HSL lightness 30.2 %) | 2.56 | `#34775E` (33.5 %) | 3.01 / 3.47 |
| Light | `#7FB399` (60.0 %) | 2.38 | `#61A181` (50.7 %) | 3.03 / 3.03 |

The ground line of the home drawing keeps the original values through `outline-ground` (C28), so the decoration does not change. `outline-inner`, which shares the dark value `#2F6B55`, is a separate token and does not change.

## Testing strategy

### Node project `ui` (`skeleton/ui/vitest.config.ts`)

Picked up by the root `vitest.config.ts` through `skeleton/*/vitest.config.ts`.

- **Token parity (DS3).** Parses the table of docs/design.md section 3.1 and every block of `tokens.css`, and checks each token and theme against it, allowing only the entries of `token-adjustments.json` and the C28 tokens. Checks that the device-setting block equals the dark block and the print block equals the light block.
- **No raw colours (DS1).** Scans every `.ts`, `.tsx` and `.css` file under `skeleton/ui/src` except `tokens.css` for hex colours (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa` not followed by a letter or digit), the functions `rgb`, `rgba`, `hsl`, `hsla`, `hwb`, `lab`, `lch`, `oklab`, `oklch`, `color` and `color-mix`, Tailwind arbitrary colour forms (`-[#`, `-[rgb`, `-(color:`), and, in CSS files, CSS named colours other than `transparent` and `currentColor`. It also checks that `theme.css` resets `--color-*` and `--shadow-*`.
- **Contrast (DS4, DS5).** Tests `contrast.ts` with fast-check (symmetry, range 1 to 21, black on white is 21, a colour on itself is 1), then measures every pair of the pair table from `tokens.css` in both themes and checks its minimum, checks each adjustment's minimality, and checks that the generated table between `<!-- contrast-table:start -->` and `<!-- contrast-table:end -->` in `docs/reports/accessibility.md` equals the computed one.
- **Catalogues (DS11).** Same keys, same placeholders, all plural forms from `Intl.PluralRules(locale).resolvedOptions().pluralCategories`, every Spanish key present in `review.ts`, the fixed texts exactly as in plain-language.md, and `t()` leaving no `{...}` behind for generated parameters.
- **No hard-coded strings.** Scans `src/components/*.tsx` (not stories) for JSX text that holds a letter, and for string literals given to `aria-label`, `title`, `alt` and `placeholder`. Every such text must come from `t()` or props. The Spanish-text check in the story projects (below) backs this up at runtime.
- **Fonts and licences.** `fonts.ts` imports exactly the six stylesheets; each file in `licenses/` equals the `LICENSE` of the installed package and contains "SIL Open Font License, Version 1.1"; no file in `skeleton/ui` holds `fonts.googleapis.com` or `fonts.gstatic.com`.
- **Reference copies.** The SHA-256 of each file in `test/visual/reference/` equals its original in `docs/design-reference/` (requirement 28.2).
- **Invented content kept out.** No file under `skeleton/ui/src` contains the reference screens' invented address ("123 Sample St"), their invented record texts, or "Sample data" (requirement 29.4).
- **Boundaries.** No file in `src` imports `node:`, `next/`, `@civic-data-kit/adapters/node` or `@civic-data-kit/core/cities`, or uses `process.`, `require(`, `Buffer` or `__dirname`. Files in `src/components` import nothing from `@civic-data-kit/adapters`; screens in `src/screens` may import its main entry. `server/` is the only place in the package that imports `@civic-data-kit/core/cities` (kit-ui C37, C38).
- **Pure logic and structure.** Unit tests and the properties DS6 to DS17 run against the functions in `logic/`, `theme/`, `format/` and `messages/`, and against components rendered to static markup with `react-dom/server`.

### Story projects (`skeleton/ui/vitest.stories.config.ts`)

Four Vitest projects run every story as a test in Chromium through `@vitest/browser-playwright`, with Storybook's `storybookTest` plugin (V10, V15): `ui-stories-light-en`, `ui-stories-dark-en`, `ui-stories-light-es` and `ui-stories-dark-es`. Each pins the `theme` and `locale` globals with the plugin's `initialGlobals` (V10). The root `vitest.config.ts` lists them, with the projects syntax taken from the installed Vitest types. `.storybook/preview.tsx` sets `parameters.a11y.test` to `"error"` and `parameters.a11y.options.runOnly` to the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` and `best-practice` (V9, V20), so any violation fails the run. The decorator sets `data-theme` and `lang` on the document element and wraps the story in `UiProvider` with a fixed clock.

`test/stories-setup.ts` runs after every story test:

- **Token colours only (DS2).** Walks every element in the story root except `canvas`, reads the computed `color`, `background-color`, each border colour whose border width is above 0, `outline-color` when an outline is drawn, `fill` and `stroke` of SVG elements when not `none`, `text-decoration-color` when a decoration is drawn, the colours in `box-shadow` and in `background-image` gradients, and the `::placeholder` colour of inputs. Each must equal a token value of the active theme, read from the document's custom properties, or be fully transparent, or be the shadow colour of `search-shadow`.
- **No English in Spanish (requirement 6.7).** In the two Spanish projects, no text node, `aria-label`, `title` or `alt` equals an English catalogue value whose Spanish value differs. Stories pass Spanish app text in the Spanish projects.
- **Server rendering (requirement 1.5).** Each story is also rendered with `renderToString` from `react-dom/server` and hydrated with `hydrateRoot`; any hydration error or mismatch fails the test.

Interactions are tested in each story's `play` function with Storybook's testing utilities: typing and choosing a suggestion, opening and closing the popover, changing filters and checking the count, choosing a theme, choosing a place in the list and on the map.

### Playwright suite (`pnpm test:ui`, `skeleton/ui/playwright.config.ts`)

`pnpm test:ui` builds the static Storybook (`storybook build`) and runs Playwright. The config's `webServer` serves the build with `vite preview --outDir storybook-static --port <fixed> --strictPort` (V16). Tests read the list of stories from the story index that the build writes (task 5.3 reads its name and format from the build output) and open each as `iframe.html?id={id}&viewMode=story&globals=theme:{theme};locale:{locale}`, the URL form the preview reads (V12).

Projects: Chromium, Firefox and WebKit at a phone size (390 by 844) and a desktop size (1280 by 800). Checks:

- **axe** with `@axe-core/playwright`, `withTags` of the six tags above (V19, V20), for every story, both themes and both languages. No violation is allowed, and no rule is disabled.
- **Keyboard and focus.** For each interactive story: Tab reaches every control in visual order, Shift+Tab returns, Enter and Space operate buttons, the combo box, select, popover, radio and toggle groups follow their keyboard patterns, Escape closes and focus returns, and no control traps focus. On focus, the computed outline is 2 px solid in the `focus` value with a 2 px offset, and the focused control is not hidden behind other content (WCAG 2.4.11).
- **Target size.** Every link, button and form control has a box at least 44 by 44 px, except links whose parent is running text (C36).
- **Reflow.** At 320 by 640, in both languages, `document.documentElement.scrollWidth` is at most 320, outside the map and a chart's scroll area (WCAG 1.4.10, V29).
- **Text spacing.** With the WCAG 1.4.12 values applied by a style tag (line height 1.5, paragraph spacing 2 em, letter spacing 0.12 em, word spacing 0.16 em), no text is clipped and the reflow check still holds.
- **Reduced motion.** With `reducedMotion: "reduce"`, every element's computed transition and animation durations are 0, and the map's camera moves without animation.
- **Requests (DS18).** Every request made while a story loads and is used goes to the Storybook origin. The map stories use `.storybook/static/map-style.json`, a style with one background layer, so they request nothing else. A story that needs a failing style uses a path that does not exist on the same origin.
- **Print.** With print media, the print layout story hides the controls, writes out every link's address, uses the light tokens and shows no dot grid.
- **WebGL.** The first run records in the Kiro log which browsers create a map context headless. The map story's assertions are then fixed per browser: the map draws where a context exists, and the unavailable state shows where it does not. In both cases the list is complete.

### Visual tests

**Reference comparison** (requirement 28.1 to 28.3, 28.5). Project `reference`, Chromium only, device scale factor 2:

- `test/visual/reference.stories.tsx` composes the Lease Check home and building report from the components, with the reference screens' invented sample content and the "Sample data" pill drawn in test code only. These stories are tagged `reference`, live outside `src`, and are never exported.
- The home is shot at 390 by 844 and the report at 390 by 1840, the size of each reference screen (780 by 1688 and 780 by 3680 pixels at scale 2), in each theme.
- `toHaveScreenshot` compares with `test/visual/reference/{home,report}-{dark,light}.png` through `pathTemplate`, with `animations: "disabled"` and `caret: "hide"` (V18). The project sets `updateSnapshots: "none"`, and the hash test fails `pnpm verify` if a copy is ever rewritten.
- **Negative controls.** The same stories, each with one change injected by a style tag: `--card` and `--ground` swapped; the search card or address card moved down 4 px; card radius 16 instead of 24; the dot grid removed; the three typefaces replaced by their fallbacks. Each must fail the comparison.
- **Tolerance.** Task 20.2 sets `threshold` and `maxDiffPixelRatio` to the strictest values with which all four comparisons pass and every negative control fails, and records both in the config and the Kiro log, with the diff images. If no pair of values does both, the task stops and shows the diffs to the maintainer.
- The adjusted `input-border` (C29) differs from the reference images. Its pixels are part of the measured difference and are named in the log.

**Component baselines** (requirement 28.4). Every story, both themes, English, in Chromium, Firefox and WebKit at phone size and in Chromium at desktop size, plus the Spanish stories of requirement 25.4. `snapshotPathTemplate` is `test/visual/baselines/{projectName}/{platform}/{arg}{ext}` (V18), because rendering differs between browsers and operating systems. Windows baselines are recorded on the development machine. Linux baselines, which CI needs, are produced by a manual workflow (open question 8).

### Offline and repeatable

No test in `pnpm verify` uses the network beyond the local preview server. Stories use invented data with fixed dates and a fixed clock from `UiProvider`. Property tests use fast-check with at least 200 runs each, one file per property, named after it.

## Correctness properties

| ID | Property | Kind | Requirements |
|---|---|---|---|
| DS1 | No raw colours. No file under `skeleton/ui/src` other than `tokens.css` holds a colour value, and Tailwind's default palette and shadows are reset. | Static scan | 2.3, 2.4 |
| DS2 | Token colours only. For every story in both themes, every colour painted by an element (outside the map canvas) is a token value of the active theme, transparent, or the search shadow's colour. | Story projects | 2.5 |
| DS3 | Token parity. Every token in every block of `tokens.css` equals docs/design.md section 3.1, except the recorded adjustments and the C28 tokens; the device block equals the dark block; the print block equals the light block. | Unit | 2.1, 2.2, 2.6 |
| DS4 | Contrast. The contrast function is symmetric, lies in [1, 21], gives 21 for black on white and 1 for a colour on itself, for any two colours; every pair of the pair table meets its minimum in both themes. | fast-check and unit | 27.1, 27.2 |
| DS5 | Minimal adjustment. Each adjusted token passes every required pair it is in, and the value one lightness step closer to its original fails at least one. | Unit | 27.3 |
| DS6 | Outline markers. For any n from 0 to 10 000 and either surface, the report drawing has exactly min(n, 8) markers, each centred in a different cell inside the building, in the fixed order; the same n gives identical markup; the text alternative states n, and 8 when n is above 8; the home drawing is `aria-hidden`. | fast-check | 7.2 to 7.6 |
| DS7 | Words, not colour alone. For any status, count and locale, a status pill's text contains that locale's word for the status, and open, closed and other give different words; for any severity and city label, a severity tag's text contains the level's word, or renders nothing for `unknown` with no label; a chosen filter or theme chip contains the check icon and its word. | fast-check | 8.2, 11.1, 11.4, 14.6 |
| DS8 | Year chart. For any `byYear`, the chart has one column per year from the earliest to the latest, ascending, with count labels equal to the data and 0 for missing years; bar heights equal round(60 x count / max); the screen-reader table lists the same years and counts. | fast-check | 13.1, 13.2 |
| DS9 | Filters. For any records and filter value, `filterRecords` returns exactly the records that match every chosen value, in input order; `filterOptions` offers exactly the values present; each choice's count equals the length of the result it would give. | fast-check | 14.5 |
| DS10 | Theme resolution. For any saved value, `resolveTheme` gives `light` or `dark` exactly when that is the saved value, and undefined otherwise; `THEME_SCRIPT`, run in a `vm` context with that value, a device setting and storage that may throw, sets `data-theme` to the same result and touches nothing else. | fast-check | 3.1, 3.5, 3.6 |
| DS11 | Catalogues. English and Spanish have the same keys and placeholders, every plural form the locale uses, and a review mark for every Spanish key; for any parameters, `t()` leaves no placeholder behind. | Unit and fast-check | 6.2, 6.3, 6.4 |
| DS12 | Formatting. For any calendar date and any `timeZone` of the platform, the formatted date shows the same year, month and day (read back with `formatToParts`); for any load time and clock, the relative time is never in the future. | fast-check | 6.5, 6.6, 10.1 |
| DS13 | Empty state. For any coverage, the empty state shows the no-records sentence exactly when `complete` is true, and otherwise names every dataset that was not covered and never shows the sentence. | fast-check | 21.1, 21.2 |
| DS14 | Official wording. For any record and glossary entry, `officialWording` gives the description when there is one, else the source text of a reviewed entry, else none; the text shown equals its source exactly; an unreviewed entry never changes the row, the title or the popover. | fast-check | 14.2, 14.3, 14.4, 16.3 |
| DS15 | AI display. For any panel state and record IDs, every sentence and chip shown cites at least one record, every cited ID is in `placeRecordIds`, and every link points to a cited record; the label is present whenever AI text is shown. | fast-check | 18.1, 18.2 |
| DS16 | List twin. For any places, the list has one row per place, every marker has a row with the same place ID, and every value a marker shows appears in its row; the list is the same with the map shown, unavailable or switched off. | fast-check | 17.1, 17.2, 17.4, 17.5 |
| DS17 | Summary counts. For any records, the counts the summary cards show equal `summarise`'s, and the severity rows' open and closed counts add up to the summary's open and closed totals. | fast-check | 12.3, 12.5 |
| DS18 | No other origin. While any story loads and is used, every request goes to the page's origin. | Playwright | 4.1, 17.8, 29.1 |

## Error handling

- Components never throw for bad data from props. Props that come from data (records, places, summaries) are typed with core's types, and kit-ui validates data with core's zod schemas before rendering. A component given an empty list shows its empty wording.
- A glossary entry that is not reviewed is treated as absent. An AI sentence citing an unknown record is not shown.
- The map turns every failure (no GPU context, style error, lost context that cannot be restored) into the unavailable state and keeps the list.
- Storage errors in the theme switch mean "follow the device".
- Components write no logs (requirement 29.5).

## Decisions

Task 21.2 writes each group as a record in `docs/decisions/`. Task 7.4 writes record 010, because the token changes are approved in task 6.

1. **The stack** (`docs/decisions/009`). React 19 with React Aria Components as the primitives library (comparison above), Tailwind CSS 4 with the tokens as CSS variables, Storybook 10 with the `react-vite` framework, and MapLibre GL JS loaded on demand. All components are client components and import nothing from `next/*`.
2. **Tokens, themes, typefaces and contrast** (`010`). One token stylesheet, copied from design.md and checked against it (DS3). Tailwind's default palette and shadows removed. Themes by CSS, with the device setting as the default and a three-way switch saved in local storage (C30). Static Fontsource faces bundled with the app, with their licences (C31). The C28 tokens. Contrast pairs, minimums and the adjustment rule, and the approved values for `input-border` (C29).
3. **Sizes in rem on a 16 px root**, so that text follows the browser's text size, with the reference rendering unchanged at the default size (in `010`).
4. **Wording** (`010`). `skeleton/ui` holds the strings its components show, in English and Spanish, with Spanish marked for review; apps pass their own text as props; `Intl` formatting with `en-US` and `es-US` (open questions 5 and 6).
5. **Testing** (`011`). Storybook's Vitest addon in four projects (two themes by two languages) with axe as errors; Playwright on the static Storybook in three browsers at two sizes for axe, keyboard, focus, target size, reflow, text spacing, reduced motion, print and requests; `pnpm verify` runs both (C33, open question 7). No DOM emulation library: Node tests render to static markup, and behaviour is tested in real browsers.
6. **Visual tests** (`011`). The reference comparison against hash-checked copies, never rewritten, with a tolerance proven by negative controls; component baselines per browser and platform (open question 8).
7. **The building outline** (`010`). The report drawing holds 8 markers at most, in a fixed order whose first three are the reference's (C35). The home drawing is fixed decoration.
8. **Target size** (`010`). 44 px for every target except a link inside a sentence (C36).
9. **Invented reference content** (`011`). The reference screens' sample address, records and "Sample data" pill appear only in `test/visual/`, for the comparison, and a test keeps them out of `src` (open question 12).
10. **Telemetry off** (`009`). `core.disableTelemetry` in `.storybook/main.ts`, and `STORYBOOK_DISABLE_TELEMETRY=1` set by `scripts/storybook.ts`, in `vitest.stories.config.ts` and in CI, because only the environment variable also stops the boot event (V14).
11. **The designs approved in task 6** (`012`), written after the review.

## Verified facts

Every version, option and behaviour this design depends on, with where it was read and when. Every time is on 2026-11-26 (UTC). Registry facts come from `pnpm view` against the npm registry. "Trial install" means an install of the chosen set with pnpm 11.17.0 in a temporary folder outside the repository, removed afterwards; nothing in the repository changed.

| # | Fact | Source | Checked (UTC) |
|---|---|---|---|
| V1 | `react` and `react-dom` 19.3.1 are the latest, published 2026-10-14T16:47:15Z and 16:49:10Z. `@types/react` 19.3.3, `@types/react-dom` 19.3.0. | https://registry.npmjs.org/react, https://registry.npmjs.org/react-dom, https://registry.npmjs.org/@types/react, https://registry.npmjs.org/@types/react-dom | 22:23:04Z, 22:26:55Z |
| V2 | `next` latest is 16.4.6. The newest stable 15.x is 15.5.29 (published 2026-11-03T18:36:52Z, tag `backport`). Its peers: `react` and `react-dom` `^18.2.0 \|\| 19.0.0-rc-de68d2f4-20241204 \|\| ^19.0.0`. So React 19.3.1 works with Next.js 15. | https://registry.npmjs.org/next | 22:23:15Z to 22:23:25Z |
| V3 | `tailwindcss`, `@tailwindcss/vite` and `@tailwindcss/postcss` 4.3.5 (MIT, published 2026-11-06). `@tailwindcss/vite` peers `vite` `^5.2.0 \|\| ^6 \|\| ^7 \|\| ^8`. | https://registry.npmjs.org/tailwindcss, https://registry.npmjs.org/@tailwindcss/vite, https://registry.npmjs.org/@tailwindcss/postcss | 22:23:04Z, 22:23:42Z, 22:26:55Z |
| V4 | Tailwind 4 design tokens are theme variables in `@theme`. Namespaces include `--color-*`, `--font-*`, `--text-*` (with `--text-{name}--line-height`, `--letter-spacing` and `--font-weight`), `--font-weight-*`, `--tracking-*`, `--leading-*`, `--breakpoint-*`, `--spacing-*`, `--radius-*` and `--shadow-*`. `--color-*: initial` removes a whole default namespace. `@theme inline` is needed when a theme variable refers to another variable. Theme variables must be top level, not inside selectors or media queries. | https://tailwindcss.com/docs/theme, https://tailwindcss.com/docs/font-size | 22:25:05Z to 22:26:55Z; 22:30:34Z to 22:39:44Z |
| V5 | The `dark` variant uses `prefers-color-scheme` by default and can be driven by an attribute with `@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));`. Not needed here, because the tokens switch. | https://tailwindcss.com/docs/dark-mode | 22:25:05Z to 22:26:55Z |
| V6 | Tailwind does not scan `.gitignore`d files or `node_modules`. `@source "<path>"` registers sources relative to the stylesheet. | https://tailwindcss.com/docs/detecting-classes-in-source-files | 22:28:51Z to 22:30:22Z |
| V7 | Vite: `@tailwindcss/vite` as a plugin and `@import "tailwindcss";`. Next.js: `tailwindcss`, `@tailwindcss/postcss` and `postcss`, with `"@tailwindcss/postcss": {}` in `postcss.config.mjs`. | https://tailwindcss.com/docs/installation/using-vite, https://tailwindcss.com/docs/installation/framework-guides/nextjs | 22:28:51Z to 22:30:22Z |
| V8 | `storybook`, `@storybook/react-vite`, `@storybook/addon-a11y` and `@storybook/addon-vitest` 11.0.2 (MIT, published 2026-11-27). `@storybook/react-vite` peers `vite` `^6.3.0 \|\| ^7 \|\| ^8` and React 18 to 19; `storybook` `^11.0.2`. `@storybook/addon-vitest` peers `vitest`, `@vitest/browser` and `@vitest/browser-playwright` `^4.0.0 \|\| ^5.0.0`; `storybook` `^11.0.2`. `@storybook/addon-a11y` depends on `axe-core` `^4.2.0`. Upgraded from 10.6.9 (the spec's original verified version) per `docs/decisions/009`. | https://registry.npmjs.org/storybook, https://registry.npmjs.org/@storybook/react-vite, https://registry.npmjs.org/@storybook/addon-vitest, https://registry.npmjs.org/@storybook/addon-a11y | 2026-11-27 |
| V9 | The accessibility addon is built on axe-core. `parameters.a11y.test` is `'off'`, `'todo'` or `'error'`; with `'error'`, violations fail the test in the UI and in CLI/CI under the Vitest addon. Default rules: WCAG 2.0 and 2.1 A and AA plus best practices; `runOnly` changes the rule set, for example to WCAG 2.2 AA. The `region` rule is off by default. The installed types declare `type A11yTest = 'off' \| 'todo' \| 'error'`. | https://storybook.js.org/docs/writing-tests/accessibility-testing; trial install, `@storybook/addon-a11y` types | 22:25:05Z to 22:26:55Z |
| V10 | The Vitest addon needs a Vite-based framework and Vitest 3.0 or later, turns stories into tests in Vitest browser mode with Playwright's Chromium, and is configured with `storybookTest` from `@storybook/addon-vitest/vitest-plugin`, whose options are `configDir`, `storybookScript`, `storybookUrl`, `tags` and `initialGlobals` ("testing every story in a specific theme ... multiple Vitest projects, each pinning a different global value"). With Vitest 4 or later, use a separate test project. | https://storybook.js.org/docs/writing-tests/integrations/vitest-addon; trial install, `@storybook/addon-vitest` 10.6.9 `dist/vitest-plugin` types | 22:25:05Z to 22:26:55Z |
| V11 | `@storybook/test-runner` 0.26.1 runs on Jest and needs a running or published Storybook; the Vitest addon does not. | https://registry.npmjs.org/@storybook/test-runner; the comparison table in V10's page | 22:23:04Z, 22:25:05Z to 22:26:55Z |
| V12 | Globals are declared with `globalTypes` and a `toolbar` in `.storybook/preview`, read by decorators from `context.globals`, and can be pinned per story. The preview reads a `globals` URL parameter with the same parser as `args` (`parseArgsParam`, `key:value` pairs). | https://storybook.js.org/docs/essentials/toolbars-and-globals; trial install, `storybook/dist/preview/runtime.js` 10.6.9 | 22:28:51Z to 22:30:22Z; 22:30:34Z to 22:39:44Z |
| V13 | `@storybook/react-vite`'s `typescript.reactDocgen` defaults to `'react-docgen'`; `'react-docgen-typescript'` uses the TypeScript compiler API. `typescript` 7.0.2 has no `main` or `types` and exports only `.`, `./package.json` and `./unstable/*`, so the default must stay. | Trial install: `@storybook/react-vite` types, `typescript/package.json` | 22:30:34Z to 22:39:44Z |
| V14 | Storybook collects telemetry by default. Opt out with `core.disableTelemetry: true`, the `--disable-telemetry` flag or `STORYBOOK_DISABLE_TELEMETRY`. A boot event is sent before `main.ts` is read, so only the environment variable stops it. | https://storybook.js.org/docs/configure/telemetry | 22:30:34Z to 22:39:44Z |
| V15 | `vitest` 5.1.2 (published 2026-11-25T11:52:10Z); `@vitest/browser` and `@vitest/browser-playwright` 5.1.2 (the workspace will be upgraded from 5.1.1 to 5.1.2). Vitest peers `vite` `^6.4.0 \|\| ^7.0.0 \|\| ^8.0.0` and `@vitest/browser-playwright` at its own exact version; `@vitest/browser-playwright` 5.1.2 peers `vitest` `5.1.2` exactly and depends on `@vitest/browser` 5.1.2. The provider is `playwright(options)`; browser options include `provider`, `instances` and `headless`. | https://registry.npmjs.org/vitest, https://registry.npmjs.org/@vitest/browser-playwright; `pnpm-lock.yaml`; trial install types | 22:23:04Z, 22:26:55Z, 22:25:05Z to 22:30:22Z |
| V16 | `vite` 8.4.0 was published 2026-11-26T10:59:36Z, less than a day before the check; 8.3.8 on 2026-11-11T02:49:46Z. `vite preview [root]` takes `--outDir <dir>`, `--port` and `--strictPort`. `@vitejs/plugin-react` 6.3.0 (published 2026-11-09) peers `vite` `^8.0.0`. `storybook build` takes `--output-dir` and `--config-dir`. | https://registry.npmjs.org/vite, https://registry.npmjs.org/@vitejs/plugin-react; `vite preview --help` and `storybook build --help` in the trial install | 22:23:42Z, 22:24:29Z, 22:26:55Z, 22:30:34Z to 22:39:44Z |
| V17 | `@playwright/test` and `playwright` 1.65.2 (Apache-2.0, latest 2026-11-27). Browsers are installed with `playwright install` (`--with-deps` adds system packages for CI; `--only-shell` for headless-only Chromium), not when the package is installed. | https://registry.npmjs.org/@playwright/test, https://playwright.dev/docs/browsers | 22:23:04Z, 22:26:55Z, 22:30:22Z to 22:30:34Z |
| V18 | `toHaveScreenshot` compares with pixelmatch; `threshold` (0 strict to 1 lax, default 0.2), `maxDiffPixels` and `maxDiffPixelRatio`; baselines are named by browser and platform because rendering differs between them; `snapshotPathTemplate` with `{testDir}`, `{arg}`, `{ext}`, `{platform}`, `{projectName}`, and a per-assertion `pathTemplate`; `updateSnapshots` is `"all" \| "changed" \| "missing" \| "none" \| "default"`; screenshot options include `animations` and `caret`. | https://playwright.dev/docs/test-snapshots; trial install, `playwright/types/test.d.ts` | 22:27:15Z to 22:28:50Z |
| V19 | `@axe-core/playwright` 4.14.1 (MPL-2.0, published 2026-11-24T15:59:38Z) peers `playwright-core` 1.0.0 or later. `AxeBuilder` has `include`, `exclude`, `withTags`, `withRules`, `disableRules`, `options` and `analyze`. `axe-core` 4.14.1 (2026-11-16). | https://registry.npmjs.org/@axe-core/playwright, https://playwright.dev/docs/accessibility-testing; trial install types | 22:23:42Z, 22:26:55Z, 22:27:15Z to 22:28:50Z |
| V20 | axe-core rule tags: `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`. | https://raw.githubusercontent.com/dequelabs/axe-core/develop/doc/API.md | 22:27:15Z to 22:28:50Z |
| V21 | `react-aria-components` 1.22.1 (Apache-2.0, published 2026-10-09T20:23:49Z) peers React 16.8 to 19. It exports `ComboBox`, `Select`, `ListBox`, `Popover`, `Dialog`, `DialogTrigger`, `Button`, `Link`, `ToggleButton`, `ToggleButtonGroup`, `Checkbox`, `CheckboxGroup`, `RadioGroup`, `Switch`, `Disclosure`, `I18nProvider`, `useLocale` and `RouterProvider`, with subpath imports such as `react-aria-components/ComboBox`. The combo box combines a text input with a listbox and filters options as the user types. | https://registry.npmjs.org/react-aria-components, https://react-aria.adobe.com/ComboBox; trial install, `dist/types/exports/index.d.ts` | 22:23:42Z, 22:26:55Z to 22:27:14Z, 22:27:15Z to 22:28:50Z |
| V22 | With the Next.js app router: set `lang` and `dir` on `<html>` from the user's language, and render `I18nProvider locale={lang}` in a client provider (examples start with `"use client"`). React Aria ships localised strings for more than 30 languages; `@react-aria/optimize-locales-plugin` can trim them (Next.js 15.4 or later). | https://react-aria.adobe.com/frameworks | 22:27:15Z to 22:28:50Z |
| V23 | `radix-ui` 1.8.1 (MIT) depends on one package per primitive (dialog, popover, select, toggle-group, radio-group, tooltip and others); none is a combo box. https://www.radix-ui.com/primitives/docs/components/combobox answers HTTP 404. | https://registry.npmjs.org/radix-ui, https://www.radix-ui.com/primitives/docs/overview/introduction | 22:26:56Z to 22:27:14Z |
| V24 | `maplibre-gl` 6.19.0 (BSD-3-Clause, published 2026-11-17T12:22:13Z), ES module `dist/maplibre-gl.mjs`, types `dist/maplibre-gl.d.ts`, stylesheet `dist/maplibre-gl.css`, no install script. `MapOptions` include `container`, `style` (a style object or a URL to one), `center` (longitude first), `zoom`, `interactive`, `keyboard` (default true), `cooperativeGestures`, `locale` (a patch of the UI strings), `attributionControl`, `maxBounds` and `transformRequest`. The `Map` constructor throws `GPUInitializationError` when it cannot create a GPU context; the map fires `webglcontextlost` and `webglcontextrestored`; `Marker` takes an `element`. | https://registry.npmjs.org/maplibre-gl, https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/MapOptions/; trial install, `maplibre-gl.d.ts` | 22:23:42Z, 22:26:55Z, 22:27:15Z to 22:28:50Z |
| V25 | `@fontsource/nunito`, `@fontsource/dm-sans` and `@fontsource/jetbrains-mono` 5.3.0, licence `OFL-1.1`, each with a `LICENSE` file, `metadata.json` naming `https://github.com/google/fonts` as the source, a `{weight}.css` per weight with `font-display: swap` and one `unicode-range` face per subset, and `woff2` and `woff` files. Weights: Nunito 200 to 900, DM Sans 100 to 900, JetBrains Mono 100 to 800. Subsets include `latin` and `latin-ext` for all three. Latin `woff2` sizes: Nunito 800 16 520 bytes, DM Sans 400 14 200, JetBrains Mono 400 21 168. Fontsource documents importing `@fontsource/<id>/<weight>.css` for static faces and recommends variable packages when many weights are needed. | https://registry.npmjs.org/@fontsource/nunito and the two others; trial install; https://fontsource.org/docs/getting-started/install | 22:23:42Z, 22:24:29Z to 22:25:04Z, 22:25:05Z |
| V26 | The licences upstream. Nunito: "Copyright 2014 The Nunito Project Authors (https://github.com/googlefonts/nunito)". DM Sans: "Copyright 2014 The DM Sans Project Authors (https://github.com/googlefonts/dm-fonts)". JetBrains Mono: "Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)". Each is the SIL Open Font License 1.1 with no Reserved Font Name. Condition 2: the fonts may be bundled with software if each copy contains the copyright notice and the licence, as text files or readable metadata. The Fontsource `LICENSE` files carry the same notices. | https://raw.githubusercontent.com/google/fonts/main/ofl/nunito/OFL.txt, https://raw.githubusercontent.com/google/fonts/main/ofl/dmsans/OFL.txt, https://raw.githubusercontent.com/JetBrains/JetBrainsMono/master/OFL.txt | 22:24:29Z to 22:25:04Z |
| V27 | pnpm `allowBuilds` maps package matchers to `true` or `false`; unlisted packages with build scripts are unreviewed, and with `strictDepBuilds` (default true) the install fails with `ERR_PNPM_IGNORED_BUILDS`. The trial install of every package in "Stack and versions" stopped only for `esbuild@0.28.2`, which `pnpm-workspace.yaml` already allows. Playwright, Tailwind, Storybook, MapLibre, Fontsource and React Aria ran no install script. | https://pnpm.io/settings/build; trial install | 22:23:43Z to 22:24:29Z |
| V28 | pnpm's `minimumReleaseAge` defaults to 1 440 minutes. In the trial install, pinning `vite` 8.4.0 made pnpm add `minimumReleaseAgeExclude: [vite@8.4.0]` to the workspace file by itself. | https://pnpm.io/settings/dependency-resolution; trial install | 22:24:29Z to 22:26:55Z |
| V29 | WCAG 2.2: contrast ratio `(L1 + 0.05) / (L2 + 0.05)`; relative luminance `0.2126 R + 0.7152 G + 0.0722 B` with channels linearised at the 0.04045 threshold; large-scale text is at least 18 point, or 14 point bold. 1.4.3: 4.5:1, or 3:1 for large-scale text; logotypes are exempt. 1.4.11: 3:1 for the visual information needed to identify controls and their states, and for graphics needed to understand content; ratios are thresholds and are not rounded; a boundary is not needed when text or an icon identifies the control; focus indicators need sufficient contrast. 1.4.10: no scrolling in two dimensions at 320 CSS pixels wide, except content that needs two-dimensional layout, such as maps. 2.5.8: targets at least 24 by 24 CSS pixels, with an exception for targets in a sentence. New in 2.2 at AA: 2.4.11 Focus Not Obscured (Minimum), 2.5.7, 2.5.8 and 3.3.8. | https://www.w3.org/TR/WCAG22/, https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html, https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html, https://www.w3.org/WAI/WCAG22/Understanding/reflow.html, https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | 22:27:15Z to 22:28:50Z; 22:39:45Z to 22:45:46Z |
| V30 | Engines: `vite` 8.3.8 needs Node `^20.19.0 \|\| >=22.12.0`; `vitest` 5.1.2 `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0`; `@playwright/test` 1.65.1 `>=20`. Node 24 meets all three. | https://registry.npmjs.org/vite, https://registry.npmjs.org/vitest, https://registry.npmjs.org/@playwright/test | 22:30:22Z |
| V31 | The pre-measured ratios of the pair table and the proposed `input-border` values, computed with V29's formula from docs/design.md section 3.1 in a one-off calculation that was not saved. | docs/design.md section 3.1 | 22:28:50Z to 22:30:22Z |
| V32 | The reference HTML: sizes and spacing of every designed element, the home ground line in `#2F6B55` (dark) and `#7FB399` (light), the outline geometry and marker radii, chart bars proportional to the counts with the tallest 60 px in an 84 px area, the 16 px card heading at line height 1.35, and the fonts loaded from Google Fonts with Nunito at 700, 800 and 900 (only 800 is used). The four PNG files are 780 by 1688 (home) and 780 by 3680 (report). | `docs/design-reference/*.html` and `*.png` in the repository | 22:21Z to 22:23Z |

## Open questions

Each question has the recommended answer. The lead engineer took every recommended answer as the decision (see below). The maintainer approves the spec as a whole, including these decisions, and the review in task 6 can still change the ones about looks.

1. **Focus ring colour.** docs/design.md section 8 asks for a visible focus ring and names no colour. Recommended: a `focus` token with the values of `link` (dark `#6EE7B7`, light `#0B6B48`), drawn as a 2 px solid outline 2 px outside the control. It measures at least 4.91:1 against every surface it can sit on (P24 to P28), and it reuses an existing colour.
2. **The input border.** `input-border` fails 3:1 in both themes (P22, P23). Recommended: approve the smallest lightness change (dark `#34775E`, light `#61A181`, final values from task 3.2), shown side by side in task 6 (N25). The alternative, giving the input a fill that contrasts with the card, changes the designed look more.
3. **What "timeline" means.** Build-spec section 12.1 lists a timeline; the design shows a "Reports by year" chart; Inspection Finder asks for an "inspection history timeline". Recommended: the `YearChart` for Lease Check and the `HistoryTimeline` list (N6) for Inspection Finder, both delivered here; the apps choose.
4. **The comparison data.** Build-spec section 9.6 defines the statistic in words, and spec 10 (`sql-models`) computes it. Recommended: this spec defines the display shape `ComparisonView` (building's violations per apartment, the typical value of the same city's size band, the band, the city, the method link), and specs 10 and 12 produce it. The card renders nothing without it.
5. **Who owns the strings.** Specs 4 and 17 both cover build-spec section 12.5. Recommended: `skeleton/ui` owns the English and Spanish strings its components show, with typed keys and review marks; app text arrives as props from the apps' catalogues; spec 17 adds the review workflow and machine-translation labels and keeps these keys.
6. **Formatting locales.** Recommended: `en-US` and `es-US`, because every city in the build specification is in the United States, so dates, numbers and miles follow US conventions in both languages.
7. **`pnpm verify` runs the Playwright suite.** It makes every task's check longer, and it is the only way the accessibility and visual checks run after every task, as build-spec section 16.4 asks. Recommended: yes.
8. **Linux screenshot baselines.** CI runs on Linux, rendering differs by platform, and the repository is not yet on GitHub (PLAN.md). Recommended: commit Windows baselines in task 20.3, and add a manual workflow that records Linux baselines as a downloadable artifact; the maintainer runs it once the repository is published and commits the files (task 20.4, marked "Needs the maintainer"). The reference comparison does not need per-platform files.
9. **The theme switch.** Recommended: three choices (Device, Light, Dark) as a radio group in the footer (N21), so that the user can return to the device setting and the top bar stays as designed.
10. **AI states.** Recommended: when AI is switched off, no panel at all; when the checker rejects a reply, a short note in the panel that the summary was not shown (N12). Build-spec section 13.3 shows the standard summary in that case, which the plain-sentence card already is.
11. **The city's disclaimer and terms.** Product rule: show each city's own disclaimer and terms of use. Recommended: in the footer of report pages (N22), and on the Method and sources page (kit-ui).
12. **Invented reference content in tests.** docs/design.md says never to ship the reference screens' invented address and records, or use them as test data for real cities. Recommended: use them only in the test-only reference stories, because the comparison needs the same content as the images, and keep them out of `src` with a test (requirement 29.4).

## Decisions on the open questions

The lead engineer took the recommended answer to each of questions 1 to 12 above, on 2026-11-26. Questions 1, 2, 9, 10 and 11 are about looks, so the maintainer's review in task 6 can change them; task 6.3 records any change here, with the parts of the spec that apply it.

### Decisions made while building tasks 8 and 9 (deadline run, decision 013)

Decision 013 replaced the task 6 review stop for this run. Tasks 8 and 9 build these N designs in the approved look, exactly as "New designs for review" describes them, and the maintainer still reviews each one later (PLAN.md "Needs you"): N2 (the "other" status pill), N16 (notices), N20 (language switch placement), N21 (theme switch), N22 (footer additions), N23 (focus ring) and N24 (new icons). Tasks 6 and 7 stay unticked. The lead engineer decided the points below within the spec's intent. The maintainer's review can change any of them.

1. **N24 icon drawings.** The new icons are drawn on the 24 px grid with round caps and joins and no fill, at stroke 2. The plain check uses 2.25, the same as the check inside the designed circled check. The paths are in `skeleton/ui/src/icons.tsx`, and the foundations story shows them beside the designed icons.
2. **Two type utilities.** `--text-card` and `--text-link` share their names with the colour tokens `card` and `link`, so Tailwind resolves `text-card` and `text-link` to colours and never reaches the sizes. `theme.css` adds the utilities `type-card` and `type-link`, which apply those two theme variables with Tailwind's own fallbacks. The theme variable names stay as in "Type, shape and spacing".
3. **Language switch name (requirement 23.1).** axe's `label-content-name-mismatch` rule (WCAG 2.5.3, label in name) fails an `aria-label` that leaves out the visible text. So the accessible name is the visible name, marked with its `lang`, followed by visually hidden text in the page's language: "Español Switch language to Spanish". The switch is a plain link, because React Aria's `Link` drops `hreflang`, and changing the language loads the whole page anyway.
4. **Standalone footer links.** The report footer link and the city's terms link are alone on their line, not inside a sentence, so they get the 44 px target (C36). They stay underlined, as the reference images show. The home link ends a sentence, so it is an underlined inline link.
5. **Hover and pressed looks.** No token exists for hover or pressed fills, so: the main button underlines its label on hover and moves down 1 px when pressed; the round icon button takes the `inset` fill on hover and press; chips and the language pill underline on hover; text links change to `link-hover`, as designed.
6. **Theme switch chips (N21).** The chosen chip shows the check icon before its word, as N21 says. The other two chips show their own N24 icon (phone, sun, moon). The two chips not chosen use the `card` fill instead of N7's `inset`, because the switch sits on the page ground in the footer, and in the light theme `inset` equals `ground`, so those chips would have no visible edge. The server renders "Device" as chosen because it cannot read the browser's storage. The saved choice is shown right after hydration, and the page's colours are right before that, from `THEME_SCRIPT`.
7. **Map-unavailable notice (requirement 10.4).** N16 gives no wording for it. The notice uses the map pin icon and the N10 sentence "The map could not be shown. The list below has every place." as its title, with no body. The snapshot notice writes the snapshot's date and time.
8. **Numbers in messages (requirement 6.5).** `useUi().t` writes numeric parameters with the locale's `Intl.NumberFormat`, so a pill reads "1,234 open". `t()` itself is unchanged when it is called without a formatter.
9. **Focus ring rule (N23).** `base.css` no longer sets `border-radius: inherit` on `:focus-visible`, because that changed a pill's radius to its parent's while focused. An outline already follows the element's own radius. The rule also applies to `[data-focus-visible]`, so the theme switch's chips, whose radio input is visually hidden, show the ring on the chip. `base.css` also sets `::placeholder` to `text-muted`, as the reference HTML does, because Tailwind's default placeholder colour is not a token.
10. **Package exports.** Besides the components, `src/index.ts` exports `UiProvider`, `useUi`, the locale types, `THEME_SCRIPT`, `THEME_STORAGE_KEY`, `resolveTheme` and the icon set, because no component works without the provider and kit-ui needs the head script.
11. **Building outline at narrow widths (task 9).** The home drawing is 350 by 150 in the 390 px column. In a narrower column it scales down with the column's width and keeps its proportions, so a 320 px screen needs no sideways scrolling (requirement 26.6). The report drawing keeps its 104 by 140 size. A count that is not a whole number of at least 0 is drawn as its whole part, and anything that is not a finite number as 0, so bad data never throws.

### Decisions made while building tasks 12 to 14 (deadline run, decision 013)

Decision 013 replaced the task 6 review stop for this run. Tasks 12 to 14.4 build N1 (severity tag), N3 (severity breakdown), N4 (latest inspection card, as changed by inspection-finder C47), N5 (reports by year, many years), N6 (history timeline) and N7 (record filters) in the approved look, exactly as "New designs for review" describes them. The maintainer still reviews each one later (PLAN.md "Needs you"). The lead engineer decided the points below within the spec's intent. The maintainer's review can change any of them.

1. **Unknown severity with a city label (N1, DS7).** N1 says that `unknown` with a city label shows the city's label alone, so no "Not rated" pill is drawn in that case. DS7 checks that case as N1 states it: the text holds the city's label unchanged and not the word "Not rated". Every other level shows its word in the tag.
2. **Severity tag for screen readers.** The tag's word is preceded by a visually hidden "Severity:" from the catalogue (`severity.hidden`), so a screen reader hears "Severity: High" and not a bare "High" after the date.
3. **Freshness line in the summary cards.** `FreshnessBadge` belongs to task 11, which another job builds in parallel. The address card and the latest inspection card draw the designed line themselves with `FreshnessLine` (in `address-card.tsx`): fresh, stale and snapshot of N17, with the `time` element and the exact date and time for screen readers. The snapshot date is written as a date and time, as the snapshot notice writes it. Once `FreshnessBadge` exists, the cards can use it instead.
4. **Other status in the plain-sentence card.** Open and closed pills are always shown. When the summary has records with another status (`total` above `open + closed`, as in Inspection Finder's New York records), an "other status" pill (N2) follows, as kit-ui's summary part and inspection-finder's design ask. The severity rows carry an `other` count for the same reason, and its pill shows only when it is above 0. Open and closed in the rows still add up to the summary's totals (DS17).
5. **Most recent record date (requirement 12.2).** Below the pills: "Most recent record:" at `--text-small` in `text-muted` (`summary.mostRecent`), then the date in a `time` element at `--text-mono` in `text`. Nothing is shown when the summary has no records.
6. **City labels in the breakdown (N3).** One label reads "City's label: {label}"; several read "City's labels: {labels}", joined with commas, unchanged, in code-unit order so the server and the browser agree. The "By severity" label is an `h3` under the card's `h2`, and the rows are a list.
7. **Latest inspection card (N4, C47).** The card takes `{ inspection: { eventDate, results, grades, sourceUrl }, freshness }` and shows every result and every grade exactly as given, in order, each grade as "Grade: {grade}" in a large `inset` pill. It ends with "See the official record", as inspection-finder's design lists. "Latest inspection" is the card's `h2`, drawn at the N4 label size. Inspection-finder task 9.3 wrote C47 into requirement 12.4, the inventory, the "Summary cards" entry and N4.
8. **Business in the address card.** For a business, the trade name is the `h1`, then the address and the locality on separate lines in `text-muted`, so no punctuation is written by the component.
9. **Year chart with no years.** With an empty `byYear` the chart renders nothing, because a place with no records gets the empty state (kit-ui). With every count 0 the columns, the "0" labels and the baselines are drawn, as designed.
10. **When the chart scrolls (N5).** Columns are `minmax(28px, 1fr)`, so they share the card's width and stop shrinking at 28 px. The scroll area becomes a labelled `region` with `tabIndex=0` only when its content is wider than the area, measured after hydration and on resize. A chart that fits is not an extra tab stop. The server renders the area without a tab stop, so server and browser markup agree.
11. **History items (N6).** `HistoryTimeline` takes `items: { id, eventDate, texts, grades?, recordCount?, sourceUrl }[]`. `texts` holds the results as published, or the record's reviewed title. `recordCount` shows "{count} records" (`history.records`), which inspection-finder's design asks for. Items on the same date keep their order.
12. **Record rows.** The title is a paragraph at `--text-record`, as in the reference HTML, and `RecordList` puts each row in a list item, so screen readers hear the number of rows. A glossary entry written for another dataset or category is treated as absent, like an unreviewed one (DS14).
13. **Record list states.** `RecordList` takes `emptyText`, the app's sentence for a list with no rows when no filter is chosen ("Nothing is open here."), and `onClearFilters`, which turns an empty list into N7's no-match message with "Clear filters". Clearing moves focus to the list's heading, because the button goes away with the message.
14. **Filter chips (N7).** Each group is React Aria's `ToggleButtonGroup` with single selection and `disallowEmptySelection`, which React Aria renders as a radio group: Tab enters the group, the arrow keys move between chips, and Enter or Space chooses. Chips not chosen use the `card` fill instead of N7's `inset`, for the reason of decision 6 above: the filters sit on the page ground, where `inset` equals `ground` in the light theme.
15. **A chosen filter stays visible.** A group is shown when its records have more than one value, or when a value other than "All" is chosen in it. A chosen value that the records do not have keeps its chip, with its count (0), so a choice is always visible and can be undone.
16. **Story wording and the Spanish check.** The Spanish-text check reads the English "{min} to {max}" (`comparison.bandRange`) as any text with " to " in it. The invented city wording in these stories avoids " to ". Real city wording on a Spanish page would trip the check, which belongs to another job's task; this is reported, not changed here.
17. **Glossary popover in rows (kit-ui C44).** C44 adds the "What this means" trigger to `RecordRow`. It needs `GlossaryPopover` from task 14.5, so it is left for that task.

### Decisions made while building tasks 10, 11 and 16 (deadline run, decision 013)

Decision 013 replaced the task 6 review stop for this run. Tasks 10, 11 and 16 build N11 (search suggestions), N13 (empty state), N14 (error state), N15 (loading state) and N17 (freshness badge states) in the approved look, exactly as "New designs for review" describes them, and use N16 (notices) as tasks 8 and 9 built it. The maintainer still reviews each one later (PLAN.md "Needs you"). The lead engineer decided the points below within the spec's intent. The maintainer's review can change any of them.

1. **Suggestions come from the app.** `SearchBox` gives the combo box controlled `items`, so React Aria does not filter them (its state skips the filter when `items` is given). `SuggestionState`, `suggestionMessage` and `suggestionText` live in `src/logic/suggestions.ts`. The list may be empty while it is open (`allowsEmptyCollection`) in every state but idle, so the loading, no-match and unavailable rows of N11 show in the list (React Aria's `renderEmptyState`). Because suggestions arrive after the text that asked for them, the field opens the list when they arrive, while the input has focus and the user has not pressed Escape or chosen a suggestion since typing.
2. **Choosing and submitting.** Choosing a suggestion calls `onChoose`; the text the combo box then writes into the input is not reported as typing. Enter with an open list and no suggestion under the keyboard submits the form, so one Enter checks the typed text in every state (React Aria keeps an open list's Enter from submitting, so the field calls `requestSubmit`). The main button is the form's submit button, and `SearchCard` reads the text from the form field, so it works with no suggestions at all (requirement 9.5).
3. **The card stays readable while the list is open.** React Aria's combo box hides everything outside the input and the list with `aria-hidden` while the list is open, which hid the city picker, the main button and the live region of the card while they stayed focusable (axe `aria-hidden-focus`). The card's form carries `data-react-aria-top-layer`, which the installed React Aria (`ariaHideOutside`) keeps visible. The list is not modal, so this matches the combo box pattern. Content outside the card is still hidden while the list is open; kit-ui screens should check that with their own axe runs.
4. **City picker name.** The design shows no label above the city pill, so the picker has a visually hidden label "City" (`search.city`, new key, Spanish "Ciudad"); the button reads "Exampleton City". The city list has the suggestion list's look, and the chosen city carries the check icon, so it is not told by fill alone.
5. **List height and the option under the keyboard (N11).** "Five and a half rows" is read as five and a half of the two-line options the list shows (about 64 px each), so the suggestion list is at most 22 rem tall; the one-line city list is at most 16.5 rem (5.5 × 48 px). The option under the keyboard has the `inset` fill and the 3 px `focus` bar on its left; the browser focus ring is switched off on options and on the list itself, because the scrolling list would clip it and the bar already marks the option.
6. **Freshness badge.** A relative time ("2 days ago") is followed by the exact date and time in visually hidden text in parentheses, which is the badge's accessible text (requirement 10.1). A snapshot wins over stale, and its `{date}` is the exact date and time, as the snapshot notice writes it. The address card's `FreshnessLine` (decision 3 of tasks 12 to 14) can be replaced by `FreshnessBadge` by that task's owner.
7. **A notice that appears later (requirement 10.5).** `Notice` already renders `role="status"` (task 8). The `play` test is the story "Report/FreshnessBadge / Notice Added After Render": the badge turns stale after the first render, the stale notice is added, and the test finds it by its status role.
8. **Empty state.** `EmptyState` takes an optional `onRetry`; the incomplete state shows the "Try again" link button only when it is given, because a button with no action would be dishonest. A dataset that was read but has no load time reads "{dataset}: read" (`empty.datasetReadNoTime`, new key). A complete coverage with no datasets shows the fixed sentence without the "We searched these city records:" line. The heading is an `h2`, and the card is a section named by it.
9. **Error and loading wording.** `ErrorState` uses the catalogue wording that the plain-language review of task 4.1 settled ("Please try again. If this keeps happening, try again later."), not N14's longer draft, and its heading and message are a status message so they are heard when they replace loading content. `LoadingState` takes no props and draws one card of blocks; kit-ui repeats it for more cards.
10. **Story checks reach overlays.** `test/story-checks.ts` gains `overlayRoots`: every element with `data-trigger` that React Aria portals to the body (an open suggestion list or city list) is checked by DS2 and the Spanish-text check together with its own element. Proved by a temporary inline colour on the options, which failed "Suggestions For Buildings" with "DS2 (overlay): ... rgb(18, 52, 86) ... is not a token colour"; removed afterwards. axe already scans the whole body (`@storybook/addon-a11y` uses `document.body` as its context).