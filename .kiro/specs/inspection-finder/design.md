# Design: inspection-finder

## Overview

Inspection Finder is a static Next.js 15.5.29 export in `apps/inspection-finder`, built the same way as Lease Check (lease-check design.md). Its route files hand the kit-ui screens the app's configuration, its wording and the city bundles read from `cities/` at build time. In the browser, the screens build the live driver and read the city's inspection datasets straight from the city's portal. The build is published to the Inspection Finder Amplify app with `pnpm deploy:app inspection-finder` (docs/decisions/014).

Design goals:

- **As the city published it.** The latest inspection shows every result and grade the city published for that date, unchanged. Nothing is turned into a score or a verdict.
- **Nothing shared lives here.** The app folder holds configuration, routes and wording (lead engineer's decision 2). The three report parts only Inspection Finder uses are written in `skeleton/ui/src/screens/report/`.
- **Works with every switch off.** For the deadline run, the app searches by name or address, reports and shows every state on the live driver alone (decision 013).
- **One family with Lease Check.** No Inspection Finder screen is designed in docs/design.md, so every screen takes the layout of the designed Lease Check screens and the design-system components, and is listed in PLAN.md under "Needs you" for the owner's later review (decision 013, lead engineer's decision 8).

## Architecture

The architecture is Lease Check's (lease-check design.md "Architecture"), with these differences: `loadAppBundles("inspection-finder")` keeps the mappings whose `app` is `inspection-finder` (lead engineer's decision 6), so New York gives `restaurant-inspections` (`43nn-pn8j`, keyed by `camis`); the report parts are those below; and the app is published to the Amplify app `d2hc4syzeeboag`.

### Files

```
apps/inspection-finder/
├─ package.json          name @civic-data-kit/inspection-finder; the same dependencies and versions as Lease Check
├─ next.config.ts        as Lease Check
├─ postcss.config.mjs    as Lease Check
├─ tsconfig.json         as Lease Check
├─ app.config.ts         the AppConfig below
├─ messages/en.ts        the AppMessages below
├─ messages/es.ts        Spanish drafts, marked for review (task 13)
└─ app/
   ├─ layout.tsx, page.tsx, report/page.tsx, method/page.tsx, glossary/page.tsx, saved/page.tsx   (as Lease Check)
skeleton/ui/src/screens/report/
├─ latest-inspection.tsx the latest inspection part (this spec)
├─ serious.tsx           the serious violations part (this spec)
└─ inspections.ts        inspectionsOf: records grouped into inspections (this spec)
skeleton/ui/src/screens/near-me.tsx   the near-me part of Home (this spec), rendered only when the driver offers it
skeleton/ui/e2e/inspection-finder/    the journeys (this spec), recordings under skeleton/ui/e2e/recordings/inspection-finder/
```

The configuration files of the two apps are the same apart from names, because both are static exports of the same screens. They are configuration, not shared code, so each app keeps its own (requirement 1.1).

## Configuration (`app.config.ts`)

```ts
const config: AppConfig = {
  app: "inspection-finder",
  siteUrl: "https://main.d2hc4syzeeboag.amplifyapp.com",
  otherAppUrl: "https://main.d1fslx9m5womam.amplifyapp.com",
  switches: { warehouse: false, "ai.explain": false, "ai.ask": false, map: false, comparison: false, "lang.es": false },
  services: {},
  report: { parts: ["address", "latest-inspection", "summary", "ai", "serious", "timeline-history", "records", "sources"] },
  search: { placeKind: "business" },
};
```

- The report has no `open-records`, `questions`, `ask`, `comparison` or `map` part, because build-spec 2.5 asks for none of them. `questionsFor` gives businesses no questions (decision 002).
- Each part joins the list in the task that builds it. The deadline build lists `address`, `summary`, `records` and `sources`.
- `ai.ask` and `comparison` stay off in this app whatever their services, because it has no part for them.

## Wording (`messages/en.ts`)

| Key | English |
|---|---|
| `appName` | Inspection Finder |
| `description` | Look up a restaurant's city inspection records in plain words. Free to use, with no sign-in. |
| `otherApp.prompt`, `otherApp.name` | Checking a building before you rent? · Open Lease Check |
| `home.headline` | See what the inspectors found before you eat. |
| `home.intro` | Type a business name or an address and see what the city's inspectors recorded, in plain words. |
| `home.searchLabel`, `home.searchPlaceholder`, `home.searchSubmit` | Business name or address · Start typing a name or an address · Check inspections |
| `home.resultsHeading` | Places that match |
| `report.title` | Inspection check |
| `report.sentence` | one: "The city has 1 inspection record for this place." other: "The city has {count} inspection records for this place." |
| `report.sentenceNoneOpen` | (not used: the report has no open-records part) |
| `report.supporting` | "The most recent inspection was on {date}." |
| `report.allHeading` | All records |
| `datasets.restaurant-inspections` | Restaurant inspections |
| `parts.latest.heading`, `parts.latest.result`, `parts.latest.grade` | Latest inspection · Result as the city published it: · Grade: {grade} |
| `parts.serious.heading` | Serious violations |
| `parts.serious.none` | None of these records are marked as serious by the city. |
| `parts.history.heading`, `parts.history.count` | Inspection history · one: "1 record" other: "{count} records" |
| `parts.glossaryLink` | What the codes mean |
| `parts.ai.heading` | Explain this record |
| `parts.nearMe.*` | "Near me", "Finding places near you.", "Your location was not shared, so places near you cannot be shown. You can still search by name or address.", "No places were found near you. Try a search by name or address.", "{distance} away" |

- `report.sentence` counts records, not violations: in New York a row is one violation cited at one inspection, or an inspection with none cited (the mapping's `notice`), so "records" is the true word.
- The labels "Latest inspection", "Result as the city published it:" and "Grade: {grade}" are the design-system's (N4). The other strings are drafts that follow plain-language.md, written for the owner's review with the screens.
- The Spanish drafts are written in task 13.1 and marked for review.

## Inspections (`skeleton/ui/src/screens/report/inspections.ts`)

```ts
export interface Inspection {
  eventDate: string;          // YYYY-MM-DD
  results: string[];          // distinct record.result values, in the order of the records
  grades: string[];           // distinct record.grade values, in the order of the records
  records: CivicRecord[];     // the business's records with this date, ordered by id
  sourceUrl: string;          // the sourceUrl of the first of them
}
export function inspectionsOf(records: readonly CivicRecord[]): Inspection[];   // newest first
export function seriousOf(records: readonly CivicRecord[]): CivicRecord[];      // severity "high", newest first, then by id
```

- An inspection is the records of one business with the same `eventDate` (glossary). New York publishes `inspection_type` on each row but the mapping does not read it, so two inspections on one day become one item with every result and grade of that day shown. Nothing is dropped and nothing is picked.
- Values are compared exactly as published. A record without `result` or `grade` adds nothing to those lists.
- Properties IF1 to IF3 check these functions.

## The report parts

- **`latest-inspection`** (`latest-inspection.tsx`): the first item of `inspectionsOf`, shown with the design-system `LatestInspectionCard` as changed by C47: "Latest inspection", the date, "Result as the city published it:" with each result, "Grade: {grade}" in a pill for each grade, the freshness badge, and "See the official record". With no records the part renders nothing, and the kit-ui empty or incomplete state takes its place (requirement 7, design F3).
- **`summary`**: the kit-ui part, with the business wording. Records in New York all have status `other`, because the mapping lists no open or closed values, so the pills read "0 open", "0 closed" and "{n} other status". The cross-product requirement asks for the open and closed counts, and kit-ui requirement 7.3 adds the other count, so the diner sees why open and closed are zero.
- **`serious`** (`serious.tsx`): `seriousOf(records)` in a `RecordList` under "Serious violations", each row with its severity tag and the city's label, for example "City's label: Critical". With none and a complete report: `parts.serious.none`. With none and an incomplete report: no sentence, and the incomplete notice stands (requirement 8, design F4).
- **`timeline-history`**: the kit-ui part over `inspectionsOf`, each item with its date, results, grades, "{count} records" and the official record link, newest first (requirement 9, design F5).
- **`records`**: the kit-ui full list with filters, with the glossary popover in rows (kit-ui C44) and a "What the codes mean" link to `/glossary/?city={key}` above it (requirement 10).
- **`ai`**: the kit-ui AI part with `parts.ai.heading`, after spec 14 (requirement 11).

Every record and every inspection links to its `sourceUrl`; in New York that is the record URL template of the mapping, the city's page for the business (`recordUrlTemplate`).

## Near me (`skeleton/ui/src/screens/near-me.tsx`)

Build-spec 2.5 asks for "near me" with a list and a map. The adapters have no search by location, and portal-adapters decision 11 gives its design to spec 11 (`search-and-geocode`). This spec builds the screen side, used once the driver offers it:

```ts
// added to the data driver by spec 11; the screen checks for it
nearby?(input: { city: string; app: App; lat: number; lon: number; limit: number }): Promise<Result<SearchResult>>;
```

- Home shows the "Near me" button only when `typeof driver.nearby === "function"` (requirement 5.1). The live driver of today has none, so the deadline build shows no button and makes no location request.
- Choosing it calls `navigator.geolocation.getCurrentPosition` once. The position is held in component state for that one search, passed to `nearby`, and never written to storage or to an address (requirement 5.2).
- Results: the design-system `MapWithList` with `map` given only when the `map` switch is on (`styleUrl: mapStyleUrl`, centred on the position), and the list twin always. Each row has the trade name, address, distance from the position ("0.3 mi", `Intl` with `en-US` units, design-system open question 6) and "See the report" (requirement 5.3, 5.4, design F6).
- Refused or failed location: `parts.nearMe` refusal sentence, and the search card stays as it was (requirement 5.5). No place found: the N10 "no places" state with the near-me wording (requirement 5.6).
- A Playwright journey checks that the browser's geolocation permission is requested only after the button is chosen, and that no storage key and no address holds a coordinate.

## Screen designs (built in the approved look, for the owner's later review)

Every Inspection Finder screen is built from the parts of the designed Lease Check screens and the design-system components, and listed in PLAN.md "Needs you" with its screenshots (decision 013).

| # | Design | Look |
|---|---|---|
| F1 | Home | Lease Check's Home (design.md 7.1) with the Inspection Finder name and wording: the logo tile and app name, the home drawing, the headline and intro, the search card with the business label and button, the footer prompt to Lease Check. |
| F2 | Business report | Lease Check's report (design.md 7.2) with these cards in order: the address card with the trade name as heading and the address as the second line (design-system `AddressCard` for a business), the latest inspection card, the plain-sentence card, the serious violations list, the inspection history card, "What the codes mean" and the full record list, the sources card, the footer. |
| F3 | Latest inspection with several results | N4 with each result on its own line under "Result as the city published it:", and one grade pill per grade, wrapping. |
| F4 | Serious violations | The record list of design.md 6.9 under the heading "Serious violations", rows with the severity tag (N1) on the first line. With none: a card holding the one sentence at `--text-body`. |
| F5 | Inspection history item | N6 with, after the grade pill, "{count} records" at 13 px in `text-muted`. |
| F6 | Near me | A secondary 44 px pill button "Near me" with the map pin icon under the search card; while locating, a status line; results as N10 (list, and the map when the switch is on). |

## End-to-end journeys (`skeleton/ui/e2e/inspection-finder/`)

As Lease Check's journeys (lease-check design.md "End-to-end journeys"), in every project, both themes, with axe on every state, and the places chosen in task 2.2 from the places of `cities/nyc/snapshots/restaurant-inspections.*.json`.

| Journey | Checks |
|---|---|
| `search.spec.ts` | Typing the start of a trade name and of an address both suggest the business with its trade name above its address; choosing opens its report address; submitting lists "Places that match" |
| `report.spec.ts` | Title "Inspection check"; the trade name as heading; open, closed and other counts equal the records; most recent date; every row links to the city's page for the business; freshness badge; sources; every portal request reads `restaurant-inspections` (IF4) |
| `states.spec.ts` | Loading, snapshot with its date, no records found, incomplete, stale, offline, link not found |
| `footer.spec.ts` | The fixed disclaimer, the footer link to Lease Check on Home and to Method and sources elsewhere, New York's disclaimer and terms |
| `look.spec.ts` | Home and the report at 390 px in both themes and at 1280 px: the layout measurements of kit-ui "The look", screenshots for the owner's review |
| `latest.spec.ts`, `serious.spec.ts`, `history.spec.ts`, `glossary.spec.ts`, `saved.spec.ts`, `share.spec.ts`, `print.spec.ts`, `near-me.spec.ts` | Written with their tasks after the deadline |

## Correctness properties

| ID | Property | Kind | Requirements |
|---|---|---|---|
| IF1 | Latest inspection. For any records of a business, the latest inspection's date is the greatest `eventDate`; its results and grades are exactly the distinct `result` and `grade` values of the records with that date, in record order, unchanged. | fast-check | 7.1 |
| IF2 | Serious violations. For any records, the serious list holds exactly the records with severity `high`, newest first, each once; the "none" sentence appears exactly when the list is empty and the report is complete. | fast-check | 8.1, 8.2, 8.3 |
| IF3 | Inspection history. For any records, there is one item per distinct `eventDate`, newest first; the items' record counts add up to the number of records; every record belongs to exactly one item. | fast-check | 9.1 |
| IF4 | Only Inspection Finder data. In every replayed journey, every portal request reads a dataset whose mapping `app` is `inspection-finder`. | Playwright | 3.2, 18.7 |
| IF5 | Wording parity. `messages/en.ts` and `messages/es.ts` have the same keys and placeholders, and every plural form `Intl.PluralRules` gives each locale. | Unit and fast-check | 14.1 |
| IF6 | Location only on request. In the near-me journey, no geolocation request happens before the button is chosen, and after it no storage entry and no address holds a coordinate. | Playwright | 5.2 |

The kit-ui properties KU1 to KU12 cover the screens as Inspection Finder composes them.

## Error handling

As kit-ui "Error handling" and lease-check "Error handling". A geolocation error is a plain message, never a code (requirement 5.5).

## Decisions

Task 17.2 writes these as `docs/decisions/017-inspection-finder.md`.

1. **The app folder** holds only the files of lead engineer's decision 2, configured as Lease Check's.
2. **An inspection is the records of one date**, so the latest result and the history show every value the city published for that date (C47).
3. **Serious means shared severity high**, with the city's label beside it.
4. **Near me waits for spec 11**: the button is shown only when the driver offers a search by location, so no switch is added.
5. **Saved is included**, as a shared screen of build-spec 12.2 with a route in decision 2.
6. **Journeys** in `skeleton/ui/e2e/inspection-finder/` (kit-ui open question 1).
7. **Same build settings and blocker as Lease Check** (task 1.1, 4 December 2026): `next.config.mjs` with `typescript.ignoreBuildErrors` and `eslint.ignoreDuringBuilds`, and `next build` stopped by Next.js's TypeScript 7 check (lease-check design.md decisions 7 and 8).
8. **Home wording after review** (task 1.3, `plain-language-reviewer`): the headline is "See what the city's inspectors recorded before you eat." instead of "… found …", which stated more than the records, and the intro is "Type a business name or an address to see the city's inspection records in plain words." Plural forms carry `{count}`.
9. **Serious part with none in an incomplete report** (task 10.1): the part draws nothing, neither heading nor card, so the incomplete notice stands alone and no empty card suggests a finding (requirement 8.3). `checkAppWording` requires `parts.serious.heading` and `parts.serious.none` as plain texts when an app lists the part. A city whose mapping has severity rule `none` (Chicago and Austin food) has only `unknown` records, so its serious list is always empty and a complete report shows `parts.serious.none`, as requirement 8.2 says. The `plain-language-reviewer` found that this sentence may read, in those cities, as if the city checked and found nothing serious; that finding waits for the owner in PLAN.md "Needs you" and is not changed here, because requirement 8.2 fixes the behaviour.
## Verified facts

This spec verifies nothing new. It relies on the facts of kit-ui (K1 to K7) and lease-check, the Amplify app address of docs/decisions/014, and `cities/nyc/restaurant-inspections.mapping.json` (dataset `43nn-pn8j`, key `camis`, severity from `critical_flag`, trade name from `dba`, record links from `recordUrlTemplate`).

## Open questions

Each has the recommended answer, which this design follows until the lead engineer decides otherwise.

1. **The driver's search by location.** "Near me" needs a method the data driver does not have (portal-adapters decision 11). Recommended: spec 11 adds an optional `nearby` method to the driver with the input above, and this spec's near-me tasks wait for it. No feature switch is added, because build-spec 14.3 lists the switches and this is a capability of the driver, not an optional module.
2. **Chicago.** As lease-check open question 2: added as files under `cities/chicago` before the deployment task, with no change here.

**Decided by the lead engineer on 3 December 2026:** the recommended answer to each question above. Chicago is added by following build-spec section 19 by hand (files under `cities/chicago` only), because spec 7 itself comes after both apps are live (decision 013).
