# Design: kit-ui

## Overview

kit-ui adds the five shared screens to `@civic-data-kit/ui`, in `skeleton/ui/src/screens/`. Each app's routes are thin page files that hand a screen the app's configuration, its wording and the city bundles read at build time. In the browser, the screens create the live driver from those bundles and read the city's portals directly. The apps are static exports (docs/decisions/014), so every page is a file, and a report page reads its place from its address.

Design goals:

- **The live driver is enough.** With every feature switch off, both apps do everything build-spec sections 2.4 and 2.5 ask for that needs no other service, with no back end. A part behind a switch that is off is not rendered, its code is not loaded and it makes no request.
- **Adding a city is adding files.** The apps read `cities/` when they are built. A new city needs no change in an app folder or in the skeleton.
- **Honest states.** Every screen shows loading, stale data, snapshot mode, offline and incomplete reports in words. No screen says that no records were found unless every source was read in full.
- **Thin apps.** App folders hold configuration, routes and wording. Everything shared is in the skeleton: screens, report parts, the build-time reader and the test harness.
- **Small and testable.** Each screen turns driver results into a view with pure functions that property tests cover, and renders that view with design-system components.
- **Checked on the real build.** The end-to-end journeys run on each app's static build, with recorded portal responses and a fixed clock, after every task. The same journeys run against the deployed apps and the real portals on request.

Screens and states that docs/design.md does not design are built in the approved look from the design-system tokens and components, and are listed in PLAN.md under "Needs you" for the owner's later review (decision 013, lead engineer's decision 8). They are described under "Screen designs" below.

## Architecture

```mermaid
flowchart LR
  subgraph Build["next build (Node, once per app)"]
    R["route file<br/>apps/&lt;app&gt;/app/**/page.tsx"] --> S["@civic-data-kit/ui/server<br/>loadAppBundles(app)"]
    S --> CC["@civic-data-kit/core/cities<br/>listCityKeys, loadCity, readJson"]
    CC --> FILES["cities/&lt;city&gt;/city.json,<br/>*.mapping.json, glossary.json,<br/>snapshots/*.json"]
  end
  R -- "props: config, wording,<br/>city bundles (JSON)" --> SC["screen (client component)<br/>skeleton/ui/src/screens"]
  SC --> V["view functions<br/>(pure, property-tested)"]
  SC --> DS["design-system components<br/>skeleton/ui/src/components"]
  SC --> D["useDriver: parseLiveCity,<br/>createLiveDriver,<br/>memorySnapshotStore"]
  D --> AD["@civic-data-kit/adapters<br/>(browser-safe entry)"]
  AD --> P["city portals"]
  SC -. "switch on only, dynamic import" .-> OPT["AI client, Ask client,<br/>map, warehouse driver"]
```

The build writes one HTML file per route into `apps/<app>/out/`. Each page holds its city bundles in its payload, so a page needs no further request for city files. The bundled snapshots are the fallback when a portal does not answer.

### Files

```
skeleton/ui/
├─ package.json                exports gain "./server" and "./app.css" (C38); dependency @civic-data-kit/adapters (C37)
├─ server/
│  └─ index.ts                 loadAppBundles: Node-only build-time reader (outside src)
├─ src/
│  ├─ app.css                  @import "tailwindcss"; @import "./styles/index.css"; for the apps' PostCSS
│  ├─ screens/
│  │  ├─ index.ts              public exports of the screens
│  │  ├─ config.ts             AppConfig, AppConfigSchema, isOn
│  │  ├─ app-messages.ts       AppMessages: the shape of each app's wording
│  │  ├─ document.tsx          KitDocument: <html>, <head> with THEME_SCRIPT, <body>
│  │  ├─ shell.tsx             AppShell: page, skip link, top bars, notices slot, footer
│  │  ├─ data.tsx              useCities, useDriver, useOnline
│  │  ├─ address.ts            reportHref, parseReportQuery, base64url
│  │  ├─ home.tsx              HomeScreen
│  │  ├─ report.tsx            ReportScreen and the report parts registry
│  │  ├─ report/               one file per report part (address, summary, records, sources, …)
│  │  ├─ glossary.tsx          GlossaryScreen
│  │  ├─ method.tsx            MethodScreen
│  │  ├─ saved.tsx             SavedScreen
│  │  ├─ optional/             code loaded only when its switch is on (ai, ask, map, warehouse)
│  │  └─ logic/                search.ts, report-view.ts, notices.ts, freshness.ts, records.ts,
│  │                           datasets.ts, saved-store.ts, share.ts, print-view.ts, method-view.ts
│  └─ messages/                the screen.* keys join en.ts, es.ts, keys.ts and review.ts (C40)
├─ test/screens/               Node unit and property tests of the logic and of screens rendered to markup
└─ e2e/
   ├─ playwright.config.ts     both apps: build, serve out/, three browsers at two sizes
   ├─ serve-out.ts             a strict static server for an app's out/ folder
   ├─ fixtures.ts              Playwright fixtures: portal replay, record and fault modes, clock, axe, requests
   ├─ portal.ts                matching and saving recorded responses (the adapters' FixtureSchema)
   ├─ screens.ts               side-by-side screenshots and layout measurements
   ├─ lease-check/             the Lease Check journeys (spec 5)
   ├─ inspection-finder/       the Inspection Finder journeys (spec 6)
   └─ recordings/<app>/<journey>/   recorded responses and meta.json (time recorded, mappings)
apps/<app>/                    the files of the app specs: app/layout.tsx, app/page.tsx, app/report/page.tsx,
                               app/method/page.tsx, app/glossary/page.tsx, app/saved/page.tsx, app.config.ts,
                               messages/en.ts, messages/es.ts, next.config.ts, postcss.config.mjs,
                               package.json, tsconfig.json
```

Screens are client components (`"use client"`), like the components. They import no `next/*` module, so links are plain anchors, and every navigation loads the next page (C39).

## App configuration (`src/screens/config.ts`)

```ts
export const FEATURE_SWITCHES = ["warehouse", "ai.explain", "ai.ask", "map", "comparison", "lang.es"] as const;
export type FeatureSwitch = (typeof FEATURE_SWITCHES)[number];

export type ReportPart =
  | "address" | "summary" | "ai" | "ask" | "timeline-years" | "timeline-history"
  | "open-records" | "records" | "map" | "questions" | "comparison"
  | "latest-inspection" | "serious" | "sources";

export interface AppConfig {
  app: App;                                   // core's "lease-check" | "inspection-finder"
  siteUrl: string;                            // the app's public https address, for link previews
  otherAppUrl: string;                        // the footer link on Home
  switches: Record<FeatureSwitch, boolean>;
  services: {                                 // required only when the matching switch is on
    warehouseUrl?: string; explainUrl?: string; askUrl?: string; mapStyleUrl?: string;
  };
  report: { parts: ReportPart[] };            // the app's report, in order
  search: { placeKind: "building" | "business" };
}
export const AppConfigSchema: z.ZodType<AppConfig>;
export function isOn(config: AppConfig, name: FeatureSwitch): boolean;
```

- `AppConfigSchema` is strict. Every URL is an absolute `https` URL. A switch that is on requires its service: `warehouse` and `comparison` need `warehouseUrl`, `ai.explain` needs `explainUrl`, `ai.ask` needs `askUrl`, `map` needs `mapStyleUrl` (requirement 2.3). `comparison` without `warehouse` fails, because the comparison comes from the warehouse (decision 13 of portal-adapters). Each part appears once. The route validates the config when the page is built, so an invalid config fails `next build` with the field named.
- `isOn` is the only way a screen reads a switch. A part behind a switch is rendered only when `isOn` is true, and its code sits in `src/screens/optional/`, loaded with a dynamic `import()` inside that branch, so nothing of it is loaded or requested when the switch is off (requirement 2.4, property KU2).
- For the deadline run both apps set every switch to `false` (decision 013) and leave `services` empty.

## App wording (`src/screens/app-messages.ts`)

Screens show two kinds of text. Text the screens show on their own ("Saved places", "Link copied.", "Where this comes from") lives in the `skeleton/ui` catalogues under `screen.*` keys (C40). Text that differs per app arrives from the app's `messages/en.ts` and `messages/es.ts`, typed by `AppMessages`:

```ts
type Text = string | Plural;                  // Plural is design-system's plural message
export interface AppMessages {
  appName: string; description: string;      // top bar, page titles, link previews
  otherApp: { prompt: string; name: string }; // "Checking a restaurant instead?", "Open Inspection Finder"
  home: { headline: string; intro: string; searchLabel: string; searchPlaceholder: string;
          searchSubmit: string; resultsHeading: string };
  report: { title: string; sentence: Text; sentenceNoneOpen: string; supporting: Text;
            openHeading: string; noneOpen: string; allHeading: string; seeAll: Text };
  datasets: Partial<Record<string, string>>;  // dataset key → the app's name for it, optional per key
  parts?: Record<string, Record<string, Text>>; // wording of the app's own parts (questions, inspections)
}
```

The same placeholders and plural rules as the design-system catalogues apply, and a unit test in each app spec checks that `en.ts` and `es.ts` have the same keys and placeholders (design-system property DS11 applied to app wording).

**Dataset names.** `datasetName(messages, city, mapping)` gives `messages.datasets[datasetKey]` when the app names the dataset, and otherwise "{city} {kind} records" from the catalogue, for example "New York City violation records". A new city therefore needs no app change (requirement 9.4, requirement 3.5).

## City data at build time (`server/index.ts`, C38)

```ts
export interface CityBundle {
  key: string;
  city: unknown;                                  // city.json as read
  mappings: unknown[];                            // the app's mapping files, in datasetKey order
  glossary: GlossaryEntry[];                      // reviewed entries for those datasets only
  snapshots: Array<{ name: string; json: unknown }>;   // snapshot files of those datasets
}
export function loadAppBundles(app: App, root?: string): CityBundle[];   // root defaults to findRepoRoot(process.cwd())
```

1. `listCityKeys(root)` gives every city folder with a `city.json`. For each, `loadCity(root, key)` reads and validates the city, the glossary and the mapping files. A city whose `apps` does not list the app is left out (requirement 3.1).
2. The mappings kept are those whose `app` is the app (lead engineer's decision 6). Lease Check keeps `housing-violations` and `housing-complaints` for New York, and Inspection Finder keeps `restaurant-inspections`.
3. Glossary entries are kept when `reviewed` is true and their `datasetKey` is one of the kept mappings (requirement 3.3). Unreviewed drafts never reach the browser.
4. Snapshot files are read with `readJson` from `snapshotFiles` when their name starts with `<datasetKey>.` of a kept mapping.
5. `parseLiveCity(city, mappings)` must succeed, and at least one mapping must be kept. Otherwise `loadAppBundles` throws an `Error` that lists each problem with its file, so `next build` fails (requirement 3.4).
6. Cities are returned in key order. The function is synchronous, reads only files under `cities/`, and makes no request.

Route files call it in their server component and pass the result as props. Server components run during `next build` in a static export (K1), so the reading happens once per build and the browser never asks for city files (requirement 3.6).

## The driver in the browser (`src/screens/data.tsx`)

```ts
export function useCities(bundles: readonly CityBundle[]): LiveCity[];         // parseLiveCity per bundle, memoised
export function useDriver(bundles: readonly CityBundle[], config: AppConfig): DataDriver;
export function useOnline(): boolean;                                           // navigator.onLine and its events
```

- `useDriver` creates one driver per page load: `createLiveDriver({ cities, snapshots: memorySnapshotStore(files) })`, where `files` are every bundle's snapshots with their city key. The driver uses its default interactive retry policy (15-second time-out, one retry) and its 15-minute metadata cache (portal-adapters "Live driver").
- Every call passes `app: config.app`, so the driver reads only the app's datasets in that city (requirement 4.2).
- **Warehouse switch on** (later task): the warehouse driver from spec 12 is loaded from `optional/warehouse.ts` and wrapped so that any failure to reach `warehouseUrl` falls back to the live driver for that call (requirement 4.4).
- Results are checked before rendering: places with core's `PlaceSchema`, records with `CivicRecordSchema`, the summary with `SummarySchema`. A result that fails is treated as an error (requirement 4.5). This guards the screens against a driver defect, not against portal data, which the normaliser already checked.

## Report address (`src/screens/address.ts`)

```ts
export interface ReportTarget { city: string; placeId: string; match?: Record<string, Equals[]> }
export function reportHref(target: ReportTarget): string;      // "/report/?city=…&place=…[&m=…]"
export function parseReportQuery(search: string): ReportTarget | undefined;
export function encodeMatch(match: Record<string, Equals[]>): string;   // base64url of UTF-8 JSON, no padding
export function decodeMatch(text: string): Record<string, Equals[]> | undefined;
```

- `reportHref` builds the query with `URLSearchParams`. `m` is added only when the place ID's scheme is `addr` (`parsePlaceId`) and the hit has a match (lead engineer's decision 4, portal-adapters decision 12). The trailing slash in `/report/` matches the static export's `report/index.html` with `trailingSlash: true` (K2).
- `encodeMatch` writes `JSON.stringify(match)` as UTF-8 with `TextEncoder`, then base64 with `btoa`, and swaps `+` and `/` for `-` and `_` and drops `=`. `decodeMatch` reverses it with `atob` and a fatal `TextDecoder`, parses the JSON, and returns `undefined` on any failure.
- `parseReportQuery` accepts exactly the keys `city`, `place` and `m`, each at most once. It checks the target with portal-adapters' `ReadPlaceInputSchema` (with the app filled in), so a link the driver would refuse is refused before any request (requirement 5.5). Property KU1 checks that `parseReportQuery(reportHref(t))` equals `t` for any valid target.
- Nothing else enters the address: no search text, no tracking parameter (requirements 5.6, 26.6).

## Shell (`document.tsx`, `shell.tsx`)

- `KitDocument({ locale, children })` renders `<html lang={locale}>`, a `<head>` holding design-system's `THEME_SCRIPT` before the styles, and `<body>`. The app's `app/layout.tsx` imports `@civic-data-kit/ui/app.css` and `@civic-data-kit/ui/fonts`, exports the page metadata (title template, description, preview image) and renders `KitDocument`. The metadata option names are read from the Next.js 15 documentation in task 5.1.
- `AppShell({ variant, title?, share?, children })` renders the design-system `Page` (home or report spacing), a skip link to `#main` (S9), the top bar, a notices slot, `<main id="main">` and the `Footer`.
  - Home top bar: `AppMark` with the app name, and the `LanguageSwitch` only when `lang.es` is on (requirement 24.3).
  - Every other screen: a back `IconButton` that links to Home with the current city (`/?city={key}`), the screen title in the centre, and on reports the share `IconButton` (design.md 6.3).
  - Footer: the fixed disclaimer, one link (Home: "{prompt} {name}" to `otherAppUrl`; other screens: "How this works and where the data comes from" to `/method/`), the city's disclaimer introduced by "The city wrote:" and its terms link on Home, reports and Glossary (N22), and the `ThemeSwitch` (requirement 28).
- `useOnline` drives the offline notice in the notices slot on every screen (requirement 18).

## Home screen (`home.tsx`, `logic/search.ts`)

Layout of design.md 7.1: top bar, home drawing (`BuildingOutline variant="home"`), headline, intro, `SearchCard`, a link to Method and sources (build-spec 12.2), and the footer at the bottom of the screen.

```ts
export const SUGGEST_MIN_CHARS = 3, SUGGEST_DELAY_MS = 300, SUGGEST_LIMIT = 8, RESULTS_LIMIT = 20;
type SearchView =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; hits: PlaceHit[]; notices: Notice[]; searchedInFull: boolean }
  | { status: "unavailable" };
export function searchNotices(datasets: readonly DatasetState[]): { notices: Notice[]; searchedInFull: boolean };
export function latestOnly<T>(): { begin(): number; accept(ticket: number, value: T): T | undefined };
```

- The city picker lists every bundle's city by name. `?city=` selects a city of the app; otherwise the first by name.
- Typing: once the trimmed text has at least 3 characters and 300 ms pass without a key, the screen calls `driver.search({ city, app, text, limit: 8 })`. `latestOnly` hands each call a ticket and accepts only the newest, so a slow answer never replaces a newer one (requirement 6.4, property KU10). The search box shows the states of N11.
- Choosing a suggestion opens `reportHref({ city, placeId, match })` for the hit (requirement 6.5).
- Submitting searches with `limit: 20` and shows the results list (S1). Each row links to its report address.
- `searchNotices` derives the notices from the dataset states: snapshot (any `read: "snapshot"`), stale (any `stale`), and "searched in part" for datasets with `covered: false`, named. `searchedInFull` is true when every dataset is covered. With no hits and `searchedInFull`, the list says "No place matches what you typed." and the fixed empty-state sentence. Without `searchedInFull` it names the sources searched in part and never says that no records were found (requirements 6.7, 6.8).
- A failed `Result` from the driver (refused input) shows the "suggestions unavailable" state of N11, and the input and button keep working (requirement 6.9).

The search text is sent only to the city's portal through the driver, and never written to an address (requirement 29.4).

## Report screen (`report.tsx`, `report/`, `logic/report-view.ts`)

### Phases

1. **First render**, on the server at build time and in the browser before effects: the shell with the loading state (N15). The static HTML therefore shows "Loading the records." and hydrates without mismatch.
2. **Read the address** in an effect from `window.location.search` and `hash`, with `parseReportQuery`. An address that fails gives the link-not-found state (S7) and no request.
3. **Read the place** with `driver.readPlace({ city, app, placeId, match })`. A failed `Result` also gives the link-not-found state. A thrown error gives the error state (N14) with "Try again", which repeats step 3.
4. **Render** the view of the report.

`popstate` repeats steps 2 to 4, so the browser's back and forward buttons show the right report.

### The report view

```ts
export interface ReportView {
  place?: Place;
  freshness?: Freshness;                         // design-system Freshness
  coverage: Coverage;                            // design-system Coverage
  notices: Notice[];                             // stale, snapshot, incomplete, address spelling
  counts?: { open: number; closed: number; other: number; mostRecent?: { id: string; eventDate: string } };
  severityRows: SeverityRow[];                   // design-system severity-rows.ts
  rows: RecordView[];                            // every record, newest first, then by id
  openRows: RecordView[];                        // status "open", same order
  sources: SourceView[];                         // one per dataset of the app
}
export function reportView(report: PlaceReport, ctx: { city: LiveCity; glossary: GlossaryEntry[]; messages: AppMessages; locale: Locale }): ReportView;
```

- **Counts** come from `report.summary`: `open`, `closed`, `other = total - open - closed`, and `mostRecent`. The severity rows come from the records with design-system's `severityRows`. Property KU3 checks that every count shown equals the summary and that the severity rows add up to it.
- **Freshness** is `{ loadedAt: summary.dataLoadedAt, stale: report.stale, snapshotTakenAt }`, where `snapshotTakenAt` is the earliest `snapshotTakenAt` of the covered datasets read from a snapshot (requirement 9.2, property KU9). Without a summary there is no badge.
- **Coverage** is `{ complete: true, datasets }` exactly when `report.complete`, with each dataset's name and freshness; otherwise `{ complete: false }` with `covered` per dataset.
- **Notices** (`logic/notices.ts`): stale when `report.stale`; snapshot when any dataset has `read: "snapshot"`, with that dataset's date; incomplete when `report.complete` is false and the report has records, naming the datasets with `covered: false`; and the address-spelling note when any dataset carries the problem `address-spelling` (requirement 14.4). Property KU6 checks each notice against the dataset states.
- **Record views**: each record with its dataset's name and the reviewed glossary entry for its `datasetKey` and `category` (core's `findEntry`, which skips unreviewed entries), ordered newest first by `eventDate`, then by `id`.
- **Sources**: one `SourceView` per `DatasetState`: the dataset's name, `source.landingUrl`, how it was read (live, a saved copy from {date}, or not read), `loadedAt`, `stale`, and the mapping's `notice`.

### Parts

The screen renders the top bar, the notices and the footer always, and the app's `config.report.parts` in order. A part behind a switch renders only when the switch is on (`isOn`).

| Part | Shows | Component | Switch | Owner |
|---|---|---|---|---|
| `address` | Address, or trade name and address; locality; freshness badge; save and print actions (S2) | `AddressCard`, `Chip` | | kit-ui |
| `summary` | Plain sentence from the app's wording, supporting sentence, open, closed and other pills, most recent date, counts by severity, "See the sources" link | `PlainSentenceCard` | | kit-ui |
| `ai` | AI summary in its states | `AiPanel` | `ai.explain` | kit-ui |
| `ask` | Question field and answers (S6) | `AiPanel` colours, `SearchBox`-style field, `Button` | `ai.ask` | kit-ui |
| `timeline-years` | "Reports by year" | `YearChart` | | kit-ui |
| `timeline-history` | Dated events, newest first | `HistoryTimeline` | | kit-ui |
| `open-records` | Open records, newest first, and "See all {n} reports" | `RecordList` | | kit-ui |
| `records` | Every record with filters | `RecordFilters`, `RecordList`, `GlossaryPopover` | | kit-ui |
| `map` | The place on the map and its list twin | `MapWithList` | `map` | kit-ui |
| `questions` | Questions to ask the landlord | `QuestionsList` | | lease-check |
| `comparison` | Comparison with similar-size buildings | `ComparisonCard` | `comparison` and `warehouse` | lease-check |
| `latest-inspection` | Latest inspection result as published | `LatestInspectionCard` | | inspection-finder |
| `serious` | Serious violations | `RecordList` | | inspection-finder |
| `sources` | Where this comes from (S10) | `Card`, `TextLink`, `FreshnessBadge` | | kit-ui |

Parts owned by an app spec are still written in `skeleton/ui/src/screens/report/`, because shared code lives in the skeleton (structure.md). The app spec defines their behaviour and writes them.

When the report has no records: with `coverage.complete`, the `EmptyState` of N13 replaces the summary and record parts and shows the fixed sentence with the datasets searched; otherwise the incomplete `EmptyState` with "Try again" (requirement 14, property KU5). When the report has no place, the address part is left out.

### Records

- `open-records` shows `openRows` under the app's `openHeading`, or the app's `noneOpen` sentence when there are none, then the row-end link "See all {n} reports" (`seeAll`) to `#all-records`.
- `records` is the section `#all-records`. It is shown when the address's hash is `#all-records`, after the row-end link is followed, or when the app's parts list `records` without `open-records`. When it is shown by a link, focus moves to its heading. It holds `RecordFilters` and `RecordList` over `rows`.
- Rows show the official wording by build-spec 12.6, with design-system's `officialWording`, and the glossary popover trigger when the row's entry is reviewed (C44).
- **Records behind a question or an AI sentence** (requirement 8.7): the link is `#records={base64url of the JSON list of record IDs}`. The records section then shows only those records, above them "Showing the {n} records behind this." and a "Show all records" button (S11). IDs not in the report are ignored.
- Property KU4: with no filter, the full list has exactly one row per record, and every row links to its record's `sourceUrl`.

### Page title and announcements

After the report renders, `document.title` becomes "{address or trade name} · {report title} · {app name}", and a polite live region says "The report is shown." (requirement 7.9). Notices that appear later are status messages (design-system requirement 10.5).

## Glossary screen (`glossary.tsx`)

Top bar with back and the title "What the records mean"; the city picker; then, per dataset of the chosen city with reviewed entries, a section with the dataset's name and one row per entry: the plain explanation in the active language, then "The city's standard wording for this type of record:" and the source text unchanged (S3). Entries come only from the bundle, which holds reviewed entries only (requirement 10, property KU12). With none: "No plain explanations have been reviewed for {city} yet. Records still show the city's own wording."

## Method and sources screen (`method.tsx`, `logic/method-view.ts`)

Cards in this order (S4):

1. **How the data is loaded**: the app reads each record from the city's open-data portal when the page asks for it; when the portal does not answer within 15 seconds, after one retry, the app shows a saved copy and its date; a source that cannot be read leaves the report marked incomplete, and an incomplete report never says that nothing was found; data counts as out of date after the number of days each source lists below.
2. **What severity means**: the shared levels (High, Medium, Low, Information, Not rated) in plain words; then per city and dataset, from the mapping's `severity` block: for `map`, each of the city's labels and the shared level it is shown at; for `none`, that the city's records are not rated and the city's own label is shown as published. Each city is a separate list, and no sentence compares cities (requirement 11.2).
3. **Sources**, per city: each dataset's name, a link to `source.landingUrl`, "The city expects to update it {daily}", "It counts as out of date after {n} days", the first year, and the notice introduced by "The city wrote:".
4. **How the comparison works**, only when `comparison` and `warehouse` are on (requirement 11.5). Its text comes with the comparison statistic of spec 10.
5. **Terms of use**, per city: "The city wrote:" with the disclaimer unchanged, and "{city}'s terms of use" as a link.

## Saved places (`saved.tsx`, `logic/saved-store.ts`)

```ts
export interface SavedPlace { city: string; placeId: string; match?: Record<string, Equals[]>; address: string; tradeName?: string; savedAt: string }
export const savedKey = (app: App) => `cdk-saved:${app}`;   // localStorage key, one list per app
export function readSaved(storage: Storage | undefined, app: App): { ok: true; places: SavedPlace[] } | { ok: false };
export function toggleSaved(storage: Storage | undefined, app: App, place: SavedPlace): { ok: true; saved: boolean } | { ok: false };
```

- The stored value is `{ "version": 1, "places": [...] }`, checked with a strict zod schema. A place is one entry per `city` and `placeId`. `toggleSaved` adds it with the current time or removes it.
- If storage throws or holds a value that fails the schema, both functions return `{ ok: false }`, the screen says "Saving is not available in this browser.", and the stored value is left as it was (requirement 12.5).
- The report's save action (S2) is a toggle chip, "Save" or "Saved" with the check icon. The Saved screen lists places newest first with the address or trade name, the city's name, "Saved {date}", a "See the report" link to `reportHref` and a "Remove" button (S5). Empty: "No places are saved in this browser. Open a report and choose Save."
- Property KU8 covers the round trip, toggling twice, invalid stored values and the fields kept.

## Sharing (`logic/share.ts`)

The report's share button calls `navigator.share({ title, url })` when the browser has it. Otherwise it calls `navigator.clipboard.writeText(url)` and a status message says "Link copied." If neither works, a field below the top bar shows the address, selected, with the label "Copy this link" (requirement 26). The address is `location.href` without the hash.

Every page has the app's description and preview image in its metadata (requirement 26.4). The preview image is a static file made from the home drawing and the app's name, served by the app. Report pages with their own description and image (requirement 26.5) need server rendering and are built with the Git-connected Amplify app of the `infrastructure` spec (decision 014, C41).

## Print (`logic/print-view.ts`)

The report's print action calls `window.print()`. The report is wrapped in design-system's `PrintLayout` with the app name, the place, the freshness and the city's terms. In print media every record of the report is printed, whatever the filters or the focused records, each with its source address written out, followed by the sources list. Controls, the map and parts behind switches that are off do not print, and AI text prints only with its label (requirement 27, property KU11).

## Optional parts

Each is built behind its switch, in `src/screens/optional/`, after the service it needs exists. Until then the switch stays off.

- **AI summary** (`ai.explain`, spec 14): after the report renders, the screen asks the explain service at `explainUrl` for the place's summary in the active locale and shows `AiPanel` in its loading, ready, rejected and unavailable states. The checker of build-spec 13.3 runs in the service; the panel's own guard (design-system DS15) shows only sentences that cite records of the place. A rejected reply shows the rejected state, and the plain-sentence card is the standard summary. The report never waits for it (requirement 19).
- **Ask** (`ai.ask`, spec 16): a card in the AI colours with the label "AI summary. Check the records below.", a labelled field "Ask about this building", an "Ask" button, and the answer with links to the records it cites. "I can't tell from these records." when the records do not answer. Questions and answers live in component state only (requirement 20, S6).
- **Map** (`map`, specs 8 and 11): `MapWithList` with `styleUrl: mapStyleUrl`, centred on the place or the city's `mapCentre`. Without the switch, the list twin alone is shown where a part lists places (requirement 21).
- **Comparison** (`comparison` and `warehouse`, specs 10 and 12): the warehouse driver supplies a `ComparisonView` for buildings in cities that publish unit counts; `ComparisonCard` renders nothing without it (requirement 22).
- **Warehouse** (`warehouse`, spec 12): see "The driver in the browser".

## Languages

- With `lang.es` off, pages are English, `<html lang="en">`, and no language switch is rendered (requirement 24.3).
- With `lang.es` on (later task), Spanish pages have their own addresses, `/es/`, `/es/report/` and so on, so that each static page has the right `lang` in its HTML and the language switch is a plain link with `hreflang` (design-system requirement 23.1). The route layout that gives two root documents is open question 2.
- Every string comes from the catalogues. The design-system check for hard-coded strings is extended to `src/screens/` (requirement 24.1). Dates and numbers use the design-system `format/` functions.

## Screen designs (built in the approved look, for the owner's later review)

These screens and states have no design in docs/design.md. They are built from the design-system tokens and components only, follow the shared rules of design-system "New designs for review", and are listed in PLAN.md under "Needs you" (decision 013). The Spanish wording is drafted with the `lang.es` task and marked for review.

| # | Design | Look | Wording (English) |
|---|---|---|---|
| S1 | Search results list (Home) | Below the search card: the app's heading at `--text-section`, then one card with rows divided by `line`, as N10's list rows: the name at `--text-record` (address, or trade name for a business), the address or locality at `--text-meta` in `text-muted`, and a 44 px "See the report" action link. Notices above the card. | App heading ("Places that match"); "No place matches what you typed." with the fixed empty-state sentence; "Only part of these sources could be searched: {datasets}." |
| S2 | Report actions | A row under the address card with two 44 px chips on `inset`: "Save" (toggle; chosen: `action` fill with the check icon, "Saved") and "Print". | "Save", "Saved", "Print" |
| S3 | Glossary screen | Report top bar (back, title). City picker pill as in the search card, on a card. Per dataset: the dataset name at `--text-section`, then a card with rows: the plain explanation at `--text-body`, then the standard-wording label at 13 px weight 700 in `text-muted` and the source text at `--text-official`. | "What the records mean", "The city's standard wording for this type of record:", the empty sentence of requirement 10.3 |
| S4 | Method and sources screen | Report top bar. One card per section of "Method and sources screen", headings at `--text-card-lg`, body at `--text-body`, lists as description lists with labels at `--text-small` weight 700 in `text-muted`. Links as action links. | "How the data is loaded", "What severity means", "Sources", "How the comparison works", "Terms of use", and the sentences above |
| S5 | Saved screen | Report top bar. One card with rows: name at `--text-record`, city at `--text-meta` in `text-muted`, "Saved {date}" at `--text-mono`, "See the report" action link, a 44 px "Remove" text button. Empty and unavailable states as cards with one sentence. | "Saved places", "Saved {date}", "Remove", the sentences of "Saved places" |
| S6 | Ask card | `ai-panel` fill with the AI label row; a 52 px field with a 2 px `input-border` on `ai-chip`; the main button "Ask"; the answer at `--text-body` with "See {count} records" links as N12. | "Ask about this building", "Ask", "I can't tell from these records.", "Answers are not available right now." |
| S7 | Link not found | As N14, with the heading "This link does not point to a place we can show." and the body "It may be incomplete or out of date. You can search for the place again." and the main button "Go to the start" linking to Home. | as given |
| S8 | Report without a place | The address card is left out; the empty or incomplete state is the first card under the notices. | |
| S9 | Skip link | Visually hidden until focused; then a 44 px pill on `card` at the top left with the focus ring. | "Skip to the main content" |
| S10 | Sources part | A card titled "Where this comes from" at `--text-card-lg`; one row per dataset: name at `--text-body` weight 700, "Read from the city just now", "A saved copy from {date}" or "Could not be read", "Loaded {time}" at `--text-mono`, "See the city's page" action link, and the notice in an `inset` box introduced by "The city wrote:". | as given |
| S11 | Focused records | Above the record card: "Showing the {n} records behind this." at 13 px in `text-muted`, and a 44 px "Show all records" link button. | as given |
| S12 | Offline, link copied, saving unavailable | N16 notices and status messages in the same look. | "Link copied.", "Copy this link", "Saving is not available in this browser." |

The Inspection Finder screens and parts are designed in the `inspection-finder` spec from the same parts.

## Error handling

- The build fails, with the file and the problem named, when a city's files fail validation, an app's configuration fails `AppConfigSchema`, or an app's wording misses a key.
- A report address that cannot be read, or that the driver refuses, shows S7 and makes no request.
- Portal problems never become errors on screen: the driver turns them into snapshot reads or uncovered datasets, and the screens show the matching notices and states.
- A thrown error while reading shows N14 with "Try again". No code, stack or technical message is shown, and nothing is logged (requirement 15.3).
- Storage that throws, for the theme or saved places, means "not available", and nothing is overwritten.

## Testing strategy

### Node tests (`skeleton/ui/test/screens/`, project `ui`)

- **Boundaries (C37).** The design-system boundary test changes: files under `src/components/` import nothing from `@civic-data-kit/adapters`; no file under `src/` imports `@civic-data-kit/adapters/node`, `@civic-data-kit/core/cities`, `next/` or `node:`, or uses `process.`, `require(`, `Buffer` or `__dirname`; `server/` is the only place that may import `@civic-data-kit/core/cities`.
- **No hard-coded strings** in `src/screens/*.tsx` and `src/screens/report/*.tsx`, with the design-system scan.
- **Logic.** Unit tests and properties KU1 to KU12 run against the functions in `src/screens/logic/`, `address.ts` and `config.ts`, and against screens rendered to static markup with `react-dom/server` for given driver results. The city bundle (KU7) is tested on temporary `cities/` folders built in the test.
- **Switches (KU2, static part).** For every one of the 64 combinations of switches, each screen rendered to markup contains a switched part exactly when its switch is on, and a scan checks that `src/screens/optional/` is reached only through dynamic `import()`.

### End-to-end tests (`skeleton/ui/e2e/`, `pnpm test:e2e`)

- **Builds.** `pnpm test:e2e` runs `turbo run build` for both apps (outputs `apps/*/out/**`, cached) and then Playwright with `skeleton/ui/e2e/playwright.config.ts`.
- **Serving.** Two `webServer` entries (K5) run `tsx skeleton/ui/e2e/serve-out.ts apps/<app>/out --port <port>` on fixed ports, 4310 for Lease Check and 4320 for Inspection Finder. `serve-out.ts` serves a file that exists, `index.html` for a path that ends in `/`, and otherwise `404.html` with status 404. It never falls back to another page, so a wrong link fails.
- **Projects.** Per app: Chromium, Firefox and WebKit at 390 by 844 and 1280 by 800 (build-spec 16.1), each with the app's `baseURL`.
- **Portal replay.** A Playwright fixture routes every request on the browser context (K7). Requests to the page's origin continue. Requests to a portal origin of the app's mappings are answered from the journey's recordings when method, origin, path and the multiset of query parameters match a recording (the matching rule of the adapters' `fake-fetch.ts`, with the adapters' `FixtureSchema`). Any other request is aborted and fails the test with its URL (requirement 31.2).
- **Faults.** The same fixture can hold every portal response until the test releases it (loading), abort every portal request (portal not responding, so the driver reads the bundled snapshots), answer from recordings of a place with no rows (empty), or set the context offline (offline).
- **Clock.** In replay, `page.clock.setFixedTime` pins `Date` to the journey's `recordedAt` from `meta.json`, which keeps timers running (K6), so the driver's time-outs work and freshness reads the same on every run (requirement 31.3).
- **Recording** (`pnpm test:e2e:record`, by hand, with the network). Runs the journeys on the local build with the fixture in record mode: each portal request goes to the real portal with `route.fetch()`, and the response is saved as a recording with the headers the adapters' recorder keeps, after refusing any token. `meta.json` holds `recordedAt` and, per recording, the mapping file it belongs to (found by the source ID in the request path), so `pnpm check:privacy` can check it (C43). Run `pnpm test:live` first, as tech.md asks before recording fixtures.
- **Live** (`pnpm test:e2e:live <url>`). Sets the base URL to the deployed app, installs no replay and no clock, and runs the journeys whose assertions hold on any data: counts equal the rows shown, every row links to an `https` official record, the freshness badge shows a time, the footer and the city's terms are present, and the fault journeys still hold because the fixture injects the faults on the deployed page. Assertions on exact recorded values are tagged `@replay` and skipped from the live run's selection with `--grep-invert @replay` (no test is skipped in `pnpm verify`).
- **Accessibility.** axe with the design-system tags on every screen and state of every journey, in every project, with no rule disabled (requirement 23.7). Keyboard journeys: Tab order, the skip link, the combo box, filters, popover, share, save and print buttons, focus never trapped. Reflow at 320 by 640 and text spacing as design-system requirement 26.6 and 26.8.
- **Requests.** Every request goes to the page's origin or to a portal of the app's mappings; with every switch off, no request goes to any other origin (requirement 4.3, property KU2, dynamic part).
- **The look.** `screens.ts` shoots Home and the report at 390 by 844 and device scale factor 2 in both themes and writes each beside its reference image into `docs/reports/screens/<app>/index.html`, for the side-by-side comparison of requirement 30.2. It also measures the designed elements in the DOM (card radius 24 px, main button 56 px, input 52 px, city picker 48 px, icon buttons 44 px, page padding and gaps of design.md section 5, the 390 px column) and fails on a difference (requirement 30.3).
- **Visual baselines.** Every report state of the replayed journeys is compared with `toHaveScreenshot` baselines per project and platform, with the tolerance rule of design-system "Visual tests" (requirement 31.7). Linux baselines come from the manual workflow of design-system task 20.4, extended to these tests.

## Correctness properties

| ID | Property | Kind | Requirements |
|---|---|---|---|
| KU1 | Report address round trip. For any city key, place ID the driver accepts and match (only for `addr:` IDs), `parseReportQuery(reportHref(t))` equals `t`; `m` is present exactly when the ID is `addr:` and a match is given; the address has no other key; any change to a valid address that the driver would refuse makes `parseReportQuery` return undefined. | fast-check | 5.1 to 5.6 |
| KU2 | Switches. For any combination of the six switches, each screen renders a switched part exactly when its switch is on (for the comparison, when both switches are on); with every switch off, the journeys make requests only to the page's origin and the app's portals. | fast-check over markup; Playwright | 2.4, 2.5, 4.3, 19.1, 20.1, 21.1, 22.1, 24.3 |
| KU3 | Counts. For any report, the open, closed and other counts and the most recent date shown equal the summary; the severity rows' counts add up to the open and closed totals; the plain sentence's number equals the open count. | fast-check | 7.2 to 7.5 |
| KU4 | Every record, every link. For any report, the unfiltered full list has exactly one row per record, newest first; every row links to its record's `sourceUrl`; the open list holds exactly the open records. | fast-check | 8.1 to 8.3 |
| KU5 | No false "nothing found". For any report, the fixed empty-state sentence appears exactly when the report is complete and has no records; an incomplete report names every dataset with `covered: false`. | fast-check | 14.1, 14.2, 25.3 |
| KU6 | Notices. For any dataset states, the stale notice appears exactly when a covered dataset is stale; the snapshot notice exactly when a dataset was read from a snapshot, with that snapshot's date; the incomplete notice exactly when the report is not complete and holds records; the address-spelling note exactly when a dataset has that problem. | fast-check | 14.3, 14.4, 16.1 to 16.3, 17.1, 17.2 |
| KU7 | City bundle. For any set of city folders, `loadAppBundles(app)` returns exactly the cities whose `apps` lists the app, exactly their mappings for the app, only reviewed glossary entries of those datasets, and exactly the snapshot files of those datasets; an invalid city fails with its file named. | fast-check over temporary folders | 3.1 to 3.4 |
| KU8 | Saved places. For any list of places and toggles, reading after writing gives the same list; toggling twice restores it; a stored value that fails the schema is reported and left unchanged; no field other than those of `SavedPlace` is stored. | fast-check | 12.1 to 12.5 |
| KU9 | Freshness. For any report, the badge's load time is the earliest `loadedAt` of the covered datasets, it is stale exactly when the report is stale, and its snapshot date is the earliest snapshot date of the covered datasets read from a snapshot. | fast-check | 9.2, 16.2, 17.2 |
| KU10 | Latest text wins. For any sequence of typed texts and any order of their answers, the suggestions shown are those of the latest text, or the loading state while it is pending. | fast-check | 6.4 |
| KU11 | Print. For any report and any filter or focus state, the print view holds every record once with its source address written out, the footer disclaimer and the city's terms, and no control. | fast-check over markup | 27.2 to 27.4 |
| KU12 | Glossary screen. For any glossary, the screen shows exactly the reviewed entries of the app's datasets, with source text equal to the entry's. | fast-check | 10.1, 10.2 |

## Decisions

Task 21.2 writes these as `docs/decisions/015-kit-ui-screens-and-data.md`.

1. **Screens in `skeleton/ui/src/screens/`** (lead engineer, 3 December 2026, decision 1). Screens may use the browser-safe adapters entry; components may not (C37).
2. **Static Next.js apps** (decision 2, docs/decisions/014). Next.js 15.5.29, app router, `output: "export"` and `trailingSlash: true`, so `/report/` is `report/index.html` (K1, K2), with `transpilePackages` for the three workspace packages (K4). Routes are thin.
3. **City data at build time** (decision 3). `loadAppBundles` in the Node-only `./server` entry (C38) reads the files, keeps the cities whose `apps` lists the app, and passes JSON to the screens, which build the live driver with `memorySnapshotStore`.
4. **Report address** (decision 4). `/report/?city={key}&place={placeId}`, plus `&m=` with base64url JSON of the hit's match for `addr:` places only. Read on the client. Saved places in local storage only.
5. **Feature switches** (decision 5). One object in each `app.config.ts`. All off for the deadline run. A part behind a switch that is off is not rendered and makes no request.
6. **Datasets per app** (decision 6). Lease Check reads mappings whose `app` is `lease-check`; Inspection Finder those with `inspection-finder`.
7. **Comparison** (decision 7). Hidden when the `comparison` or the `warehouse` switch is off (portal-adapters decision 13).
8. **Undesigned screens** (decision 8). Built in the approved look and listed in PLAN.md "Needs you" (decision 013).
9. **Verification** (decision 9). End-to-end journeys on the static builds in `pnpm verify` with recorded responses; `pnpm test:e2e:live <url>` against the deployed apps; side-by-side comparison with the reference images at 390 px in both themes (C42, C43).
10. **Deployment** (decision 10). `scripts/deploy-app.ts <app>`, written and run in the app specs.
11. **Plain links** (C39). No client router; each navigation loads the next page.
12. **Search timing.** Suggestions after 3 characters and 300 ms, at most 8; results at most 20; only the latest answer is shown. These keep requests to the city's portal low without an app token and match the 5.5 visible rows of N11.
13. **Dataset names** fall back to "{city} {kind} records", so a new city needs no app wording.
14. **The glossary popover in record rows** (C44).
15. **App stylesheet.** `@civic-data-kit/ui/app.css` imports Tailwind CSS and the kit's styles, so each app's PostCSS builds the same CSS from one import (C38).
16. **Checks at build time, in the screens** (decided while building tasks 2 and 6, 4 December 2026). `checkAppConfig` (in `config.ts`) and `checkAppWording` (in `app-messages.ts`) throw with every field named. Screens call them while rendering, so `next build`'s prerender fails on an invalid configuration or wording, and route files stay a single call.
17. **Optional report wording** (task 2.2). `AppMessages.report` keys that only the `open-records` part shows (`sentenceNoneOpen`, `supportingNoneClosed`, `openHeading`, `noneOpen`, `seeAll`) are optional, and `checkAppWording` requires them when an app lists that part; Inspection Finder has no such part. `supportingNoneClosed` is added because the DS11 rules allow only the plural forms a locale uses, and English never selects a "zero" form.
18. **Bundles validate the whole city** (task 3.1). A city whose `city.json` lists the app fails the build when any of its files fails `loadCity`, `parseLiveCity` or the mapping file-name rule, including a mapping of the other app, because the city's files are one unit (as `loadLiveCity` treats them).
19. **`parseReportQuery(search, app)`** (task 4.2) takes the app, because the target is checked with `ReadPlaceInputSchema`, which needs it. `decodeMatch` accepts only dataset keys as match keys.
20. **Shell variants** (task 5.1). `AppShell` has the variants `home` and `screen` (every other screen, with report spacing); the screen title is the page's one `h1`. The offline notice from `useOnline` is in the shell's notices slot on every screen; task 17.1 adds its journey.
21. **App tests in the skeleton** (lease-check and inspection-finder task 1.2). The unit tests of each app's `app.config.ts` and wording live in `skeleton/ui/test/apps/`, because app folders hold only configuration, routes and wording (decision 2).
22. **Report title** (task 2.3). The report's document title joins "{place} · {title} · {app}" in code, with no catalogue key, because the Spanish key would equal the English one.
23. **Timeline parts** (task 15.1, `src/screens/report/timeline.tsx`). `timeline-years` draws `YearChart` with the kit's title `screen.report.byYear` ("Reports by year", Spanish draft "Informes por año" marked for review), because the part's text is the same for every app; with an empty `byYear` it draws nothing. `timeline-history` takes its heading from the app's wording, `parts.history.heading`, which `checkAppWording` requires when the app lists the part, because each app names its own events. A dated event is the place's records of one date, built with `inspectionsOf` (the same grouping as the latest inspection, inspection-finder decision 2): its texts are the results as published, or, when the city published none that day, the distinct reviewed plain titles of its records; its grades as published; "{count} records" (`history.records`); and the official record of the first of its records by id. Both parts count as record parts, so the empty or incomplete state takes their place when there are no records.24. **Saved-places store** (task 12.1, `logic/saved-store.ts`). `toggleSaved(storage, app, place, now = new Date())` takes the place without `savedAt` and the time, so the property test fixes the clock; `isSaved` answers the report's chip. The stored value is also refused when a place in it is one the driver would not read for the app (`ReadPlaceInputSchema`), so a saved row never links to a refused report. A failed write, a read that throws and a value that fails the schema all answer `{ ok: false }` and write nothing.
25. **Report actions** (task 12.3, S2, `report/actions.tsx`). The Save chip is a React Aria `ToggleButton` (`aria-pressed`), disabled until local storage has been read after hydration. While saving is not available, the chip is left out and the N16 notice `saving-unavailable` takes its place under the row. The Saved screen is reached from a "Saved places" action link on Home, under the link to Method and sources (an addition the designs do not show, listed for review). After "Remove", focus moves to the next row's report link, or to `main` when the list is empty.
26. **Shared address** (task 13.1). The address shared is `reportHref(target)` on `location.origin`, which equals `location.href` without the hash for every report the screen shows, and can hold nothing but `city`, `place` and `m`. A share sheet closed by the user (`AbortError`) does nothing more; any other share failure falls back to the clipboard. "Link copied." is the N16 notice `link-copied`; the copy field is a region named "Copy this link", selected and focused. Neither prints.
27. **Preview image** (task 13.2). Next.js 15's file convention `app/opengraph-image.png` with `opengraph-image.alt.txt` (https://nextjs.org/docs/15/app/api-reference/file-conventions/metadata/opengraph-image, read 4 December 2026) adds `og:image` with its type, size and text, and `twitter:image`, to every page; the layouts add `openGraph` (type, site name, title, description, `en_US`) and `twitter` (`summary_large_image`). `skeleton/ui/scripts/preview-image.ts` writes each image, 1200 by 630, from the app's built Home page (app mark and home drawing, light theme).
28. **Print** (task 14.1). The report is wrapped in `PrintLayout`, whose printed parts (header, every record with its address written out, footer with the disclaimer, the city's terms and the sources) are drawn only while printing: from `beforeprint` (committed with `flushSync`, so they exist before the browser lays out the page) to `afterprint`, and while print media applies. So the screen never holds a hidden second copy of the records. The screen's `open-records`, `records` and `sources` parts, the top bar, the actions, the theme switch, the copy field, the empty state's "Try again" and the shell's footer carry `print:hidden`. `PrintLayout` (design-system task 18.1) takes `records`, `recordsHeading`, `sources` and `printing` beside the props of design-system design "Print layout".
29. **Long renders in property tests** (task 12). The render properties KU3 and KU6 have a 60-second limit, as KU4 already had: rendering the whole report 200 times took over 5 seconds while other jobs ran on the same machine.

## Verified facts

| # | Fact | Source | Checked (UTC, 2026-12-04) |
|---|---|---|---|
| K1 | With `output: 'export'`, `next build` writes an `out` folder of HTML, CSS and JavaScript. Server components run during the build. Client components are prerendered, so browser APIs such as `window` and `localStorage` must be used only in the browser, for example in `useEffect`. Not supported: dynamic routes without `generateStaticParams`, route handlers that read the request, cookies, rewrites, redirects, headers, middleware, image optimisation with the default loader, server actions. | https://nextjs.org/docs/15/app/guides/static-exports | 02:29Z |
| K2 | `trailingSlash: true` makes `/about` redirect to `/about/`, and with `output: "export"` the page `/about` is written as `/about/index.html`. | https://nextjs.org/docs/15/app/api-reference/config/next-config-js/trailingSlash | 02:32Z |
| K3 | In a statically rendered route, `useSearchParams` makes the client tree up to the nearest `Suspense` boundary render on the client, and the build fails if it is used without one. The screens read `window.location` in an effect instead, because `skeleton/ui` imports no `next/*`. | https://nextjs.org/docs/15/app/api-reference/functions/use-search-params | 02:29Z |
| K4 | `transpilePackages: [...]` in the Next.js config transpiles and bundles local workspace packages. | https://nextjs.org/docs/15/app/api-reference/config/next-config-js/transpilePackages | 02:32Z |
| K5 | Playwright's `webServer` takes an array of servers, each with `command`, `url`, `cwd`, `env`, `name`, `timeout` and `reuseExistingServer`; `use.baseURL` sets the base for `page.goto`. | https://playwright.dev/docs/test-webserver | 02:31Z |
| K6 | `page.clock.setFixedTime` fixes `Date.now()` and `new Date()` while timers keep running. | https://playwright.dev/docs/clock | 02:31Z |
| K7 | `browserContext.route()` and `page.route()` intercept requests; `route.fulfill()` answers without the network, `route.abort()` fails the request, `route.continue()` passes it on, and `route.fetch()` gets the real response. Glob patterns must match the whole URL. | https://playwright.dev/docs/network | 02:34Z |

Facts relied on from approved specs: Next.js 15.5.29 accepts React 19 (design-system V2); Tailwind CSS 4 with `@tailwindcss/postcss` in Next.js (design-system V7); the Amplify manual deployment commands (docs/decisions/014). Not yet verified, and checked in the task that uses them: the option names of the Next.js Metadata API (task 5.1), and that Amplify serves `report/index.html` for `/report/` (the first deployment in each app spec checks it).

## Open questions

Each has the recommended answer, which this design follows until the lead engineer decides otherwise.

1. **Where the end-to-end journeys live.** Decision 2 lists exactly what an app folder holds, and test files are not on the list. Recommended: the harness and both apps' journeys in `skeleton/ui/e2e/`, as above, with one Playwright config that builds and serves both apps. The alternative, `apps/<app>/e2e/` with a config per app, is the usual Next.js layout but adds files to the app folders.
2. **Spanish page addresses.** A static export writes one `<html lang>` per root layout, so Spanish pages need their own root layout to be right in the HTML. Recommended, for the `lang.es` task: two root layouts in route groups, `app/(en)/…` for the English pages at their current addresses and `app/es/…` for the Spanish ones, each Spanish route a one-line call of the same screen with the Spanish locale. This adds files to decision 2's list, so it waits for the lead engineer. The alternative, a `?lang=es` query read on the client, ships English HTML to Spanish readers until the script runs.

**Decided by the lead engineer on 3 December 2026:** the recommended answer to each question above. Chicago is added by following build-spec section 19 by hand (files under `cities/chicago` only), because spec 7 itself comes after both apps are live (decision 013).
