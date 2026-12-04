# Design: lease-check

## Overview

Lease Check is a static Next.js 15.5.29 export in `apps/lease-check`. Its route files hand the kit-ui screens the app's configuration, its wording and the city bundles read from `cities/` at build time. In the browser, the screens build the live driver and read the housing datasets of the chosen city straight from the city's portal. The build is published to the Lease Check Amplify app with a manual deployment (docs/decisions/014).

Design goals:

- **Nothing shared lives here.** The app folder holds configuration, routes and wording (lead engineer's decision 2). The two report parts that only Lease Check uses, questions and the comparison, are written in `skeleton/ui/src/screens/report/`, because shared code lives in the skeleton.
- **The designed look.** Home and the building report are the two screens docs/design.md designs. They are checked side by side against the reference images.
- **Works with every switch off.** For the deadline run, the app searches, reports, explains record types, asks no AI, and shows every state on the live driver alone (decision 013).
- **One command to publish.** `pnpm deploy:app lease-check` builds, zips and deploys, then checks the public address.

The Glossary, Method and sources, and Saved screens and every state are kit-ui's undesigned screens (kit-ui design.md "Screen designs"). They are built in the approved look and listed in PLAN.md under "Needs you" for the owner's later review (decision 013, lead engineer's decision 8).

## Architecture

```mermaid
flowchart LR
  subgraph App["apps/lease-check"]
    L["app/layout.tsx"] --> KD["KitDocument"]
    H["app/page.tsx"] --> HS["HomeScreen"]
    R["app/report/page.tsx"] --> RS["ReportScreen"]
    G["app/glossary/page.tsx"] --> GS["GlossaryScreen"]
    M["app/method/page.tsx"] --> MS["MethodScreen"]
    S["app/saved/page.tsx"] --> SS["SavedScreen"]
    CFG["app.config.ts"] & MSG["messages/en.ts, es.ts"] --> H & R & G & M & S
  end
  H & R & G & M --> B["@civic-data-kit/ui/server<br/>loadAppBundles('lease-check')"]
  B --> C["cities/nyc, cities/chicago<br/>(apps lists lease-check)"]
  RS --> Q["report/questions.tsx<br/>report/comparison.tsx"]
  RS --> D["live driver in the browser"] --> P["data.cityofnewyork.us and each city's portal"]
  OUT["out/"] --> DEP["scripts/deploy-app.ts"] --> AMP["Amplify app d1fslx9m5womam, branch main"]
```

### Files

```
apps/lease-check/
├─ package.json          name @civic-data-kit/lease-check; scripts build ("next build"), typecheck;
│                        dependencies next 15.5.29, react and react-dom 19.3.1, @civic-data-kit/ui, core and adapters (workspace:*);
│                        devDependencies tailwindcss and @tailwindcss/postcss 4.3.5, postcss, @types/react, @types/react-dom
├─ next.config.ts        output "export", trailingSlash true, transpilePackages for the three workspace packages
├─ postcss.config.mjs    plugins: { "@tailwindcss/postcss": {} }  (design-system V7)
├─ tsconfig.json         extends tsconfig.base.json, with the settings Next.js 15 requires
├─ app.config.ts         the AppConfig below
├─ messages/en.ts        the AppMessages below
├─ messages/es.ts        Spanish drafts, marked for review (task 13)
└─ app/
   ├─ layout.tsx         imports @civic-data-kit/ui/app.css and ./fonts; metadata; <KitDocument locale="en">
   ├─ page.tsx           <HomeScreen config messages bundles />
   ├─ report/page.tsx    <ReportScreen config messages bundles />
   ├─ method/page.tsx    <MethodScreen config messages bundles />
   ├─ glossary/page.tsx  <GlossaryScreen config messages bundles />
   └─ saved/page.tsx     <SavedScreen config messages bundles />
skeleton/ui/src/screens/report/
├─ questions.tsx         the questions part (this spec)
└─ comparison.tsx        the comparison part (this spec), loaded only when both switches are on
skeleton/ui/e2e/lease-check/      the journeys (this spec), recordings under skeleton/ui/e2e/recordings/lease-check/
scripts/deploy-app.ts             the deployment script (this spec; Inspection Finder uses it too)
```

A route file is a server component of the form:

```tsx
import { loadAppBundles } from "@civic-data-kit/ui/server";
import { ReportScreen } from "@civic-data-kit/ui";
import config from "../../app.config";
import messages from "../../messages/en";
export default function Page() {
  return <ReportScreen config={config} messages={messages} bundles={loadAppBundles(config.app)} />;
}
```

The versions of `postcss`, `@types/react` and `@types/react-dom` are read from the npm registry in task 1.1 and recorded in the Kiro log; `next` is 15.5.29 and React 19.3.1 (design-system V1, V2).

## Configuration (`app.config.ts`)

```ts
const config: AppConfig = {
  app: "lease-check",
  siteUrl: "https://main.d1fslx9m5womam.amplifyapp.com",
  otherAppUrl: "https://main.d2hc4syzeeboag.amplifyapp.com",
  switches: { warehouse: false, "ai.explain": false, "ai.ask": false, map: false, comparison: false, "lang.es": false },
  services: {},
  report: { parts: ["address", "summary", "ai", "ask", "timeline-years", "open-records", "records", "map", "questions", "comparison", "sources"] },
  search: { placeKind: "building" },
};
```

The parts follow docs/design.md section 7.2 (address card, plain-sentence card, AI panel, chart, record list, questions) with the parts the design does not show placed where they read best: Ask after the AI summary, the full list after the open records, the map after the records, the comparison after the questions, and the sources last. Each part joins the list in the task that builds it, so the list never names a part that does not exist yet. The deadline build lists `address`, `summary`, `open-records`, `records` and `sources`.

The two Amplify addresses are public and not secret (decision 014).

## Wording (`messages/en.ts`)

| Key | English |
|---|---|
| `appName` | Lease Check |
| `description` | Look up a building's city records in plain words before you sign a lease. Free to use, with no sign-in. |
| `otherApp.prompt`, `otherApp.name` | Checking a restaurant instead? · Open Inspection Finder |
| `home.headline` | See a building's bones before you sign. |
| `home.intro` | Type an address and see what the city has on record, in plain words. |
| `home.searchLabel`, `home.searchPlaceholder`, `home.searchSubmit` | Address · Start typing an address · Check building |
| `home.resultsHeading` | Buildings that match |
| `report.title` | Building check |
| `report.sentence` | one: "1 thing is still open here." other: "{count} things are still open here." |
| `report.sentenceNoneOpen` | Nothing on record is still open here. |
| `report.supporting` | one: "1 older one was closed. The most recent report was in {month}." other: "{count} older ones were closed. The most recent report was in {month}." zero closed: "None were closed. The most recent report was in {month}." |
| `report.openHeading` | What is still open |
| `report.noneOpen` | None of this building's records are open. |
| `report.seeAll` | one: "See the 1 report" other: "See all {count} reports" |
| `report.allHeading` | All records |
| `datasets.housing-violations`, `datasets.housing-complaints` | Housing violations · Housing complaints |
| `parts.questions.heading` | Ask the landlord |
| `parts.questions.open-serious` | one: "The city lists 1 serious record that is still open. What is being done about it?" other: "The city lists {count} serious records that are still open. What is being done about them?" |
| `parts.questions.open-other` | one: "The city lists 1 other record that is still open. Has it been fixed?" other: "The city lists {count} other records that are still open. Which of them have been fixed?" |
| `parts.questions.open-over-a-year` | one: "1 open record is more than a year old, from {oldestYear}. What is the plan for it?" other: "{count} open records are more than a year old, the oldest from {oldestYear}. What is the plan for them?" |
| `parts.questions.repeated-category` | "The city recorded {count} records in its category “{category}” in the last three years. Has the cause been fixed?" |
| `parts.questions.recent-complaints` | one: "The city received 1 complaint about this building in the last year. What was it about, and was it resolved?" other: "The city received {count} complaints about this building in the last year. What were they about, and were they resolved?" |
| `parts.ask.label` | Ask about this building |
| `parts.ai.heading` | Explain this building |
| `parts.comparison.heading` | Compared with similar buildings |

- The headline, intro, label, placeholder, button, title, "What is still open", "See all {count} reports", "Ask the landlord" and the footer prompt are the designs' sample copy (docs/design.md 7.1, 7.2 and the reference HTML), used because they follow the wording rules. `{month}` is the month and year of `summary.mostRecent`, formatted with `Intl` (design-system `format/`).
- The questions ask; they never judge or describe an owner (requirement 9.4, plain-language.md). `{category}` is the city's category text as published, because the reviewed plain explanations are sentences, not names. The thresholds behind the wording are decision 002's: more than 365 days, 1 095 days, at least 3 records, 365 days.
- The Spanish drafts are written in task 13.1 and marked for review.

## The questions part (`skeleton/ui/src/screens/report/questions.tsx`)

```ts
export function questionViews(questions: readonly Question[], messages: AppMessages, locale: Locale): Array<{ text: string; href: string }>;
```

- One item per `Question`, in the order `questionsFor` gives them (decision 002). The text is the app's wording for `ruleId` with `params`, chosen by `Intl.PluralRules` on `count`.
- `href` is `#records=` with the base64url JSON of the question's `recordIds` (kit-ui "Records"), so the records section shows exactly those records.
- `QuestionsList` renders them under `parts.questions.heading`. With no questions, the part renders nothing (requirement 9.5).
- Property LC1 checks that the list has one item per question, in order, with no placeholder left, and that each link decodes to exactly the question's record IDs.

## The comparison part (`skeleton/ui/src/screens/report/comparison.tsx`)

Rendered only when `isOn(config, "comparison") && isOn(config, "warehouse")`, the place has a `unitCount`, and the warehouse driver supplies a `ComparisonView` for the place (design-system open question 4). It lives in `optional/` and is imported only in that branch, so no code or request exists while either switch is off (requirement 10.1, property LC2). The card's method link goes to `/method/#comparison`. The live driver never supplies a comparison (portal-adapters decision 13). Its task waits for specs 10 and 12.

## Optional features

- **Explain this building** (`ai.explain`): the kit-ui AI part, with `parts.ai.heading` (kit-ui requirement 19). After spec 14.
- **Ask about this building** (`ai.ask`): the kit-ui Ask part (S6), with `parts.ask.label` (kit-ui requirement 20). After spec 16.
- **Map** (`map`): the kit-ui map part with the building as its one place (kit-ui requirement 21). After the map style exists (specs 8 and 11).
- **Spanish** (`lang.es`): `messages/es.ts` and the Spanish pages of kit-ui open question 2.

## Data in New York and Chicago

- New York (`cities/nyc`): `housing-violations` (`wvxf-dwi5`) and `housing-complaints` (`ygpa-z7cr`), both keyed by `hpd-building`, so a building's violations and complaints are read together and the report can be complete (portal-adapters "readPlace" step 1). Violations have no safe description column (`novdescription` is blocked), so a violation row shows the reviewed glossary wording for its order number when one exists (decision 004), and otherwise only its title and the official record link. Every New York glossary entry is still unreviewed (PLAN.md "Needs you"), so until a person reviews them, violation rows show the kind name "Violation" and the link to HPD's page.
- Chicago (`cities/chicago`): added as files only (requirement 3.4). Its datasets, names and identifier schemes come from its mapping files; this spec adds nothing for it. Open question 2.

## Deployment (`scripts/deploy-app.ts`)

```
pnpm deploy:app <lease-check | inspection-finder>
```

1. Checks the argument against the two app keys, and reads the Amplify app ID for it from a table in the script: `lease-check` → `d1fslx9m5womam`, `inspection-finder` → `d2hc4syzeeboag`, branch `main` (decision 014). The region comes from the AWS CLI's own configuration; the script names none.
2. Runs `pnpm --filter @civic-data-kit/<app> build`, and checks that `apps/<app>/out/index.html` and `out/report/index.html` exist.
3. Writes the zip of the contents of `out/` to the system's temporary folder, with paths relative to `out/` and forward slashes, so that `index.html` is at the zip's root. The zip library and its version are chosen and verified in task 7.1 (open question 3).
4. Runs `aws amplify create-deployment --app-id <id> --branch-name main` and reads `jobId` and `zipUploadUrl` from its JSON output (decision 014).
5. Uploads the zip to `zipUploadUrl` with an HTTP `PUT`.
6. Runs `aws amplify start-deployment --app-id <id> --branch-name main --job-id <jobId>`, then waits for the job to end, reading its status with the AWS CLI command for jobs. The command and its status values are read from the AWS CLI reference in task 7.1.
7. Checks the public address: `GET /`, `GET /report/?city=nyc&place=<a snapshot place>` and `GET /method/` answer 200 with HTML. This also checks that Amplify serves `report/index.html` for `/report/` (kit-ui "Verified facts", not yet verified).
8. Prints the job ID, the result and the public address, and never prints a key, a token, the upload URL or an account identifier (requirement 15.3).

Any failure stops the script with the step's name and exit code 1. A failed or stopped job leaves the previous deployment live (requirement 15.5). The script is run by hand after `pnpm verify` passes, under the owner's approval of decision 014. After it, `pnpm test:e2e:live https://main.d1fslx9m5womam.amplifyapp.com` runs.

## End-to-end journeys (`skeleton/ui/e2e/lease-check/`)

Each journey runs in every project of the kit-ui Playwright config (Chromium, Firefox and WebKit, phone and desktop), in both themes, with axe on every state. Recordings are made with `pnpm test:e2e:record` from the real New York portal. The places used are chosen in task 2.2 from the places of the committed snapshots, so the snapshot journeys show real saved rows, and recorded in the Kiro log with the evidence that they exist.

| Journey | Steps | Checks |
|---|---|---|
| `search.spec.ts` | Open Home; pick New York City; type the start of a snapshot place's address; choose the suggestion; then search again and submit | Suggestions show address and locality; the chosen suggestion opens its report address; results list under "Buildings that match" |
| `report.spec.ts` | Open the report of a building with open and closed records | Title "Building check"; open and closed pills equal the records' statuses; severity rows with the city's labels (class A, B, C, I) add up; most recent date equals the newest record; every row links to an `https` official record; freshness badge with the recorded time; sources list with both datasets |
| `states.spec.ts` | Hold portal responses; abort them; replay a building with no rows; abort them for a place the snapshots do not hold; pin the clock past the stale threshold; set offline; open a broken address | Loading state; "Snapshot from {date}" with the snapshots' date, 2026-11-26, and the snapshot notice; the fixed empty sentence with both datasets listed; incomplete state with no empty sentence and "Try again"; stale notice and badge; offline notice; link-not-found state |
| `footer.spec.ts` | Open Home, a report and Method and sources | The fixed disclaimer, the right footer link, New York's disclaimer after "The city wrote:" and its terms link |
| `look.spec.ts` | Home and the report at 390 px in both themes, and at 1280 px | Side-by-side page against the reference images; the layout measurements of kit-ui "The look"; the column stays 390 px wide and centred at 1280 px |
| `saved.spec.ts`, `share.spec.ts`, `print.spec.ts`, `questions.spec.ts`, `timeline.spec.ts`, `glossary.spec.ts` | Written with their tasks after the deadline | Save and remove; share sheet or copied link; print media with every record and source written out; questions linked to their records; the chart's numbers equal `byYear`; only reviewed entries |

The live run checks what holds on any data: counts equal the rows shown, every row links to an `https` official record, the badge shows a time, and the footer and terms are present. Exact recorded values are tagged `@replay`.

### Known differences from the reference images

The comparison of task 5.1 will show these, which are not defects: the language pill is absent while `lang.es` is off; the AI panel is absent while `ai.explain` is off; the "Sample data" pill is a mock-up element that never ships; the address, counts, records and chart hold real recorded data instead of the invented sample; the questions card holds the questions of the recorded records, each a link to its records in `link` at weight 700 and at least 44 px high (design-system requirement 19.2), where the reference shows plain sample text (the chart joined in task 11, the questions in task 12). Every other visible difference is fixed.

## Correctness properties

| ID | Property | Kind | Requirements |
|---|---|---|---|
| LC1 | Questions. For any building and records, the questions shown are exactly `questionsFor`'s, in its order, each worded for its rule with no placeholder left, and each links to exactly its `recordIds`. | fast-check | 9.1, 9.2, 9.3, 9.5 |
| LC2 | Comparison hidden. For any switch combination, place and warehouse answer, the comparison card appears exactly when `comparison` and `warehouse` are on, the place has a unit count and a comparison is supplied; otherwise no comparison code is loaded. | fast-check over markup | 10.1, 10.2, 10.3 |
| LC3 | Wording parity. `messages/en.ts` and `messages/es.ts` have the same keys and placeholders, every plural form `Intl.PluralRules` gives each locale, and a wording for each of the five question rules of decision 002. | Unit and fast-check | 12.1, 13.3 |
| LC4 | Only Lease Check data. In every replayed journey, every portal request reads a dataset whose mapping `app` is `lease-check`. | Playwright | 3.2 |

The kit-ui properties KU1 to KU12 cover the screens as Lease Check composes them.

## Error handling

As kit-ui "Error handling". In addition: the build fails if `app.config.ts` or the wording fails validation; `deploy-app.ts` stops at the first failing step, names it, and changes nothing in the repository.

## Decisions

Task 17.2 writes these as `docs/decisions/016-lease-check.md`.

1. **The app folder** holds only the files of lead engineer's decision 2.
2. **The report parts** are the order above, following docs/design.md 7.2.
3. **Wording**: the designs' sample copy where it follows the wording rules; questions that ask and never judge; the category as the city published it.
4. **Comparison** behind `comparison` and `warehouse` (decision 7, C46).
5. **Deployment** with `scripts/deploy-app.ts` and the manual deployment of decision 014 (decision 10, C45).
6. **Journeys** in `skeleton/ui/e2e/lease-check/` (kit-ui open question 1).
7. **`next.config.mjs`, not `next.config.ts`** (task 1.1, 4 December 2026). Next.js 15.5.29 loads a TypeScript config file through the TypeScript compiler API, which TypeScript 7 does not have: `next build` failed with "Failed to load next.config.ts … TypeError: Cannot read properties of undefined (reading 'fileExists')". The JavaScript file holds the same options, typed with a JSDoc `import("next").NextConfig`.
8. **Next.js's own checks are off, and the build is still blocked** (task 1.1, open question 1). Following the recorded answer, `typescript.ignoreBuildErrors: true` (https://nextjs.org/docs/15/app/api-reference/config/next-config-js/typescript) and `eslint.ignoreDuringBuilds: true` (the workspace has no ESLint, and the lint step loads the same API) are set, and `pnpm typecheck` runs the TypeScript 7 compiler on the app. `next build` still stops: its TypeScript setup check, which runs for any project with a `tsconfig.json` or a `.ts` file in `app/`, rejects TypeScript 7 outright ("TypeScript 7.0.2 is not supported by this version of Next.js …"). There is no option to skip it, so the build cannot run, and the lead engineer decides how to proceed (PLAN.md "Needs you").
9. **Deployment checks** (task 7.1). `deploy-app.ts` checks every page the build wrote (each `index.html` in `out/`) instead of naming `report/index.html` and `method/index.html`, so it works before and after those pages exist, and it also checks that every stylesheet the home page links and every font those stylesheets use answer 200 from the same origin. Every AWS CLI call uses `--query` to read only `jobId`, `zipUploadUrl` or the job status, so no ARN or account identifier is read; CLI error text is printed with ARNs, 12-digit numbers and signed URLs removed.
10. **Wording after review** (task 1.3, `plain-language-reviewer`). `report.supporting` is "The city lists {count} record(s) here as closed. The most recent record is from {month}." and `report.supportingNoneClosed` is "The city lists no records here as closed. The most recent record is from {month}.", because "older ones were closed" stated more than the city reports. Every plural form carries `{count}` (DS11 rules), so the "one" forms read "{count} thing is still open here." and render as the design's "1 thing …".
11. **Question wording after review** (task 12.1, `plain-language-reviewer`). Every plural form carries `{count}` (as decision 10). `open-other` reads "The city lists {count} open record(s) that (is/are) not marked serious. …", because "other" had nothing to refer to when no `open-serious` question is shown. `open-over-a-year` reads "The city lists {count} open record(s) that (is/are) more than a year old …", so it credits the city like the others. `repeated-category` reads "The city lists {count} records in its category “{category}” from the last three years. What has been done about them?", because "Has the cause been fixed?" assumed one cause that the records do not state; it has one form, as its count is 3 or more. The questions link to their records, which show the city's own severity labels, so `open-serious` names no label; the category stays in quotes as published (this decision 3).
## Verified facts

This spec relies on facts verified elsewhere and verifies nothing new: Next.js 15.5.29 and React 19.3.1 (design-system V1, V2), Tailwind CSS 4 with `@tailwindcss/postcss` in Next.js (design-system V7), the static export, `trailingSlash` and `transpilePackages` (kit-ui K1, K2, K4), the Amplify app addresses and the manual deployment commands (docs/decisions/014), and the New York mappings (`cities/nyc/*.mapping.json`). Facts still to verify are named in the task that needs them: the versions of `postcss`, the React type packages and the zip library (tasks 1.1 and 7.1), the AWS CLI command that reads a job's status (task 7.1), and whether Next.js 15 builds with the workspace's TypeScript 7 (open question 1).

## Open questions

Each has the recommended answer, which this design follows until the lead engineer decides otherwise.

1. **Next.js 15 and TypeScript 7.** The workspace uses TypeScript 7.0.2, whose package has no `main` or `types` entry (design-system V13). `next build` uses the TypeScript package to check its configuration and types. Recommended: task 1.1 runs `next build` first. If Next.js 15.5.29 cannot use TypeScript 7, the app sets Next.js's option for skipping its own type check (name read from the Next.js 15 documentation), and types stay checked by `pnpm typecheck`, which runs the TypeScript 7 compiler on the app. If the build cannot run at all, the task stops and asks.
2. **Chicago.** Decision 013 ships New York City and Chicago in both apps, and `cities/chicago` does not exist yet. Recommended: add Chicago before task 7 with the `add-a-city` skill, as files under `cities/chicago` only, with its log in `docs/deployments/chicago.md`. This spec needs no change for it, and the journeys add a Chicago search once its recordings exist.
3. **The zip library.** Node.js has no zip writer, and the zip must hold `out/`'s contents at its root with forward slashes. Recommended: a small, dependency-free zip library as a root development dependency, chosen in task 7.1 with its version and licence read from the npm registry. The alternative, the system's own archiver, differs between Windows and Linux.

**Decided by the lead engineer on 3 December 2026:** the recommended answer to each question above. Chicago is added by following build-spec section 19 by hand (files under `cities/chicago` only), because spec 7 itself comes after both apps are live (decision 013).
