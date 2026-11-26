# Design: kit-core

## Overview

`@civic-data-kit/core` lives in `skeleton/core`. It turns a city's raw rows into the shared model using that city's mapping files. It also builds summaries, freshness flags and the questions to ask the landlord, and it runs the conformance suite that every mapping must pass.

Design goals:

- **Pure and predictable.** Every function except the Node-only loader is pure. The current time and the city timezone are passed in, never read from the system. The same input always gives the same output.
- **Browser-safe.** The main entry point uses no Node.js API. The apps use it on the live driver path. The file loader is a separate entry point, `@civic-data-kit/core/cities`.
- **Small and readable.** Each module does one thing. The package has one runtime dependency: zod.
- **The reference for Python.** The `warehouse-ingest` spec ports the normaliser to Python, and property 12 requires both versions to produce identical output. This design is precise enough to be followed in either language.

## Architecture

```mermaid
flowchart LR
  subgraph files["cities/&lt;city&gt;/"]
    C[city.json]
    M[*.mapping.json]
    G[glossary.json]
    F[fixtures/]
  end
  L["cities.ts<br/>(Node-only loader)"] --> files
  L --> V["schemas<br/>model · city · mapping · glossary"]
  R[raw rows] --> N[normalise.ts]
  M --> N
  N --> |records, places, rejects| S[summary.ts]
  N --> Q[questions.ts]
  FR[freshness.ts] --> S
  N --> CF[conformance.ts]
  G --> CF
  F --> CF
  CF --> T["conformance.test.ts<br/>glossary.test.ts"]
  L --> P[scripts/privacy.ts]
```

### Files

```
skeleton/core/
├─ package.json           exports "." → src/index.ts, "./cities" → src/cities.ts
├─ tsconfig.json
├─ vitest.config.ts       project name "core"
├─ src/
│  ├─ index.ts            public, browser-safe exports
│  ├─ result.ts           Problem and Result types
│  ├─ model.ts            domain types and zod schemas
│  ├─ city.ts             city.json schema
│  ├─ mapping.ts          mapping schema, requestedColumns, checkColumns
│  ├─ values.ts           reading field references, numbers and coordinates
│  ├─ dates.ts            date parsing and checks
│  ├─ status.ts           status mapping
│  ├─ severity.ts         severity mapping
│  ├─ address.ts          address normalisation
│  ├─ address-data.ts     USPS suffix and direction tables, ordinal words
│  ├─ normalise.ts        normaliseBatch
│  ├─ summary.ts          summarise
│  ├─ freshness.ts        datasetAgeDays, isStale, anyStale
│  ├─ questions.ts        questionsFor
│  ├─ glossary.ts         glossary schema and lookups
│  ├─ conformance.ts      the eight checks, as a pure function
│  └─ cities.ts           Node-only: reads cities/ from disk
└─ test/
   ├─ arbitraries.ts      shared fast-check generators
   ├─ *.test.ts           unit tests
   ├─ *.property.test.ts  property tests
   ├─ conformance.test.ts runs conformance on every mapping under cities/
   └─ glossary.test.ts    runs check 8 on every mapping under cities/
scripts/                  root package
├─ privacy.ts             the privacy check: checkPrivacy and its rules
├─ check-privacy.ts       the command behind pnpm check:privacy
└─ privacy.test.ts        tests for both, on temporary city folders
cities/nyc/               the reference city
```

## Components and interfaces

### Results and problems (`result.ts`)

```ts
interface Problem { file?: string; path: string; message: string }
type Result<T> = { ok: true; value: T } | { ok: false; problems: Problem[] };
```

Every validator returns a `Result`. `path` uses dot and bracket notation, for example `fields.address.join[1]`. A message names the exact column, value or key, in plain English for developers.

### Domain model (`model.ts`)

The types are those in docs/build-spec.md section 5, plus these optional fields:

```ts
interface Place {
  // ...section 5 fields...
  locality?: string;  // borough or neighbourhood, as published (C8)
  postcode?: string;  // as published (C8)
}

interface CivicRecord {
  // ...section 5 fields...
  grade?: string;     // letter grade or placard, as published (C9)
}
```

Each type has a zod schema (`PlaceSchema`, `CivicRecordSchema`, `SummarySchema`, and `SeveritySchema`, `StatusSchema`, `RecordKindSchema` as enums). Schemas are strict: unknown keys fail. Each TypeScript type is inferred from its schema with `z.infer`, so the two cannot drift apart. Dates are checked as `YYYY-MM-DD` naming a real day, and date-times as ISO 8601 with an offset.

### City configuration (`city.ts`)

`CitySchema` matches docs/build-spec.md section 6.1. Rules:

- `key` matches `^[a-z0-9]+(-[a-z0-9]+)*$`.
- `timezone` is accepted only if `new Intl.DateTimeFormat("en-US", { timeZone })` does not throw.
- `mapCentre.lat` lies in [-90, 90], `lon` in [-180, 180], and `zoom` in [0, 22].
- `apps` is a non-empty set of `lease-check` and `inspection-finder`.
- `terms.url` is an absolute `https` URL. `terms.disclaimer` is non-empty.

### Mapping files (`mapping.ts`)

```ts
type FieldRef =
  | string                                        // one column
  | { join: string[]; separator: string }         // two or more columns
  | { first: string[] };                          // two or more columns, first non-empty wins

interface Mapping {
  schemaVersion: 1;
  city: string;
  datasetKey: string;                             // ^[a-z0-9]+(-[a-z0-9]+)*$
  kind: RecordKind;
  app: "lease-check" | "inspection-finder";
  placeKind: "building" | "business";
  source:                                                                              // portal-adapters C16, C17
    | { portal: "socrata"; domain: string; id: string; landingUrl: string }
    | { portal: "ckan"; baseUrl: string; resourceId: string; landingUrl: string }
    | { portal: "arcgis"; serviceUrl: string; layerId: number; landingUrl: string };
  place: { idScheme: string; idField: string; officialIds?: Record<string, string> };  // C1
  fields: {
    sourceId: FieldRef;
    eventDate: FieldRef;
    description?: FieldRef;
    address?: FieldRef; locality?: FieldRef; postcode?: FieldRef;
    lat?: FieldRef; lon?: FieldRef;
    status?: FieldRef; closedDate?: FieldRef;
    category?: FieldRef; result?: FieldRef; grade?: FieldRef; score?: FieldRef;
    tradeName?: FieldRef; unitCount?: FieldRef;
  };
  status: { open: string[]; closed: string[]; other?: string[]; default: Status };    // C7
  severity:
    | { rule: "none"; labelField?: string }
    | { rule: "map"; field: string; map: Record<string, Severity>; default?: Severity }; // C6
  blockedFields: string[];
  privacyReview?: Array<{ column: string; reason: string }>;                           // C13
  recordUrlTemplate?: string;                                                          // C3
  firstYear: number;                                                                   // C4
  notice?: string;                                                                     // C5
  freshness: {
    expectedUpdate: "daily" | "weekly" | "monthly" | "quarterly" | "yearly" | "irregular";
    staleAfterDays: number;
  };
}
```

Schema rules beyond the types:

- `source.id` matches Socrata's `^[a-z0-9]{4}-[a-z0-9]{4}$`. `source.domain` is a bare host name. `landingUrl` is an absolute `https` URL. The `portal-adapters` spec added the `ckan` and `arcgis` forms (C16, C17); their rules are in "Source blocks" in `.kiro/specs/portal-adapters/design.md`. `SourceSchema` and the three member schemas are exported. The normaliser reads only `source.landingUrl`, which every form has.
- `join` and `first` list at least two columns. `separator` may be empty.
- `firstYear` is an integer of 1800 or later. The schema does not read the clock, so conformance check 1 also requires `firstYear` to be no later than the current year in the city timezone. `staleAfterDays` is a positive integer.
- `placeKind` is `building` → no `tradeName`. `placeKind` is `business` → no `unitCount` (requirement 3.6).
- No `fields.description` → `fields.category` is required. Otherwise the problem is at the path `fields.description` (requirement 3.8, C15).
- A value in more than one of the status lists, compared trimmed and case-insensitively, is an error that names the value (requirement 3.4).
- Keys in a severity `map` that are equal when trimmed and case-folded are an error.
- `recordUrlTemplate` placeholders have the form `{column}`. The template is filled with `x` for every placeholder and must then parse as an absolute `https` URL (requirement 3.5).
- No blocked field may appear anywhere the mapping names a column (requirement 3.3).
- `place.idScheme` matches `^[a-z0-9]+(-[a-z0-9]+)*$`. It must not be `addr`, which is kept for address-based IDs.

Functions:

```ts
parseMapping(json: unknown, file?: string): Result<Mapping>
requestedColumns(m: Mapping): string[]          // sorted, unique
checkColumns(m: Mapping, columns: Column[]): Problem[]   // requirement 3.2
interface Column { fieldName: string; name: string; dataTypeName: string }
```

`requestedColumns` collects every column in `fields`, `place.idField`, `place.officialIds`, the severity `field` or `labelField`, and the `recordUrlTemplate` placeholders. These are the only columns the adapters may request.

### Reading values (`values.ts`)

`RawRow = Record<string, unknown>`.

`cell(row, column)` turns a raw value into text:

- A string → trimmed.
- A finite number or a boolean → `String(value)`.
- Anything else, including `null`, objects and arrays → missing.
- An empty result → missing.

`readField(row, ref, { keepEmptyParts })`:

- **A column name** → `cell`.
- **`first`** → the first non-missing `cell`.
- **`join`** → the `cell` of each column, joined with `separator`.
  - Missing parts are dropped. If every part is missing, the result is missing.
  - With `keepEmptyParts: true`, missing parts are kept as empty strings. The result is missing only if every part is missing. Only `sourceId` reads with `keepEmptyParts`, so that the position of each part stays fixed and two different rows cannot produce the same ID.
- Text is otherwise kept as published, so `description` stays the source text (requirement 1.4).

`parseNumber(text)` accepts `^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$` and a finite result. Anything else is `invalid`.

`parseCoordinates(latText, lonText)` returns both numbers or neither. It returns neither when either is missing or invalid, when `lat` is outside [-90, 90] or `lon` is outside [-180, 180], or when both are 0.

### Dates (`dates.ts`)

`parseSourceDate(text, timezone)` returns `{ ok: true, date: "YYYY-MM-DD" }` or `{ ok: false }`:

| Input | Rule |
|---|---|
| `YYYY-MM-DD` | Used as it is |
| `YYYY-MM-DDTHH:mm[:ss[.fff]]` with no zone, with `T` or one space before the time | The date part is used. Socrata floating timestamps such as `2026-11-22T00:00:00.000`, and Boston's `2026-11-19 14:25:05`, take this path. |
| The same with `Z`, `±HH:mm`, `±HHmm` or `±HH` (Boston writes `+00`; C27) | Converted to the date in `timezone` |
| An integer of 10 to 13 digits, optionally negative | Milliseconds since 1970-01-01 UTC, converted to the date in `timezone` |
| Anything else | Not a date |

The year has exactly four digits. A year such as `0217` is accepted as a date, and the first-year rule then rejects it. Year, month and day must name a real calendar day: `2026-02-30` is rejected. Time parts must be in range. Converting to a timezone uses `Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })`.

`todayIn(timezone, now)` returns today's date in the city timezone in the same way.

The checks run in order, and the first failure gives the reason:

1. The event date is missing or not a date → `invalid-date`.
2. It is later than `todayIn(timezone, now)` → `future-date`.
3. Its year is before `firstYear` → `before-first-year`.
4. If the status is `closed` and a closed date is present, it is checked the same way. Any failure → `invalid-closed-date`.

Dates compare correctly as strings because they are all `YYYY-MM-DD`.

Instants before the year 1000 UTC use their UTC date instead of the city's date. Calendar formatting of such years differs between platforms, and every such date is before any allowed `firstYear`, so the row is rejected either way.

### Status (`status.ts`)

`mapStatus(value, rules)`:

1. Fold the value: trim it and compare it as `toLocaleUpperCase("en-US")`.
2. If it is in `open` → `open`. If it is in `closed` → `closed`. If it is in `other` → `other`.
3. Otherwise, or if the value is missing → `rules.default`.

The schema guarantees that the lists do not overlap, so exactly one result is possible.

### Severity (`severity.ts`)

`mapSeverity(row, rule)` returns `{ severity, sourceSeverityLabel? }`:

- **`none`** → `unknown`. The label is `cell(row, labelField)` when `labelField` is set.
- **`map`** → the label is `cell(row, field)`. The severity is the table value whose folded key equals the folded label. If none matches, or the label is missing, it is `default` when set, and `unknown` otherwise.

Description text is never read.

### Address normalisation (`address.ts`, `address-data.ts`)

`normaliseAddress(text)`:

1. Put a space before each vulgar fraction such as `½`, decompose with Unicode NFKD, remove combining marks, and turn the fraction slash `⁄` into `/`. So `12½` becomes `12 1/2`.
2. Convert to upper case with `toLocaleUpperCase("en-US")`.
3. Replace `&` with ` AND `.
4. Keep `-` or `/` only where a digit stands on both sides, with any spaces around it removed, so `37 - 12` becomes `37-12`. Replace every other character that is not `A–Z`, `0–9` or whitespace with a space.
5. Split on whitespace. Map each token in turn:
   - A digit ordinal (`3RD`, `14TH`, `1ST`, `2ND`) becomes its digits.
   - An ordinal word from `FIRST` to `TWELFTH` becomes its number.
   - A direction (`NORTH`, `SOUTH`, `EAST`, `WEST`, `NORTHEAST`, `NORTHWEST`, `SOUTHEAST`, `SOUTHWEST`) becomes its USPS abbreviation.
   - A street suffix name or variant becomes its USPS standard abbreviation, from USPS Publication 28 Appendix C1. The table is copied from the live publication during implementation, never written from memory.
6. Join with single spaces.

The tables are built so that every output token maps to itself. A test checks this, and it is what makes the function idempotent (property 8). Tokens are mapped wherever they appear, not only at the end of the address. The same rule applies to stored addresses and typed searches, so they still match. For example, `CENTRAL PARK WEST` becomes `CENTRAL PARK W` on both sides.

`placeAddressKey(address, locality?, postcode?)` normalises the parts that are present and joins them with a space. This becomes `Place.normalisedAddress` (requirement 10.4).

### Normaliser (`normalise.ts`)

```ts
interface NormaliseInput {
  mapping: Mapping;
  timezone: string;          // from city.json
  rows: RawRow[];
  loadedAt: string;          // ISO date-time with offset
  now: Date;
}
type RejectReason =
  | "no-place" | "no-source-id" | "invalid-date" | "future-date" | "before-first-year"
  | "invalid-closed-date" | "no-description" | "invalid-number" | "duplicate";
interface Reject { position: number; reason: RejectReason; detail: string; row: RawRow; duplicateOf?: number }
interface NormaliseResult { records: CivicRecord[]; places: Place[]; rejects: Reject[] }

normaliseBatch(input: NormaliseInput): NormaliseResult
```

For each row, at position `i`:

1. **Strip.** Copy only the requested columns of the row. Requested columns never include a blocked field, so every blocked field is removed, and no other column is ever read (requirements 3.7 and 4.1, property P10). Later steps see only this copy.
2. **Place identity.**
   - If `place.idField` has a value, the place ID is `{city}:{idScheme}:{value}`.
   - Otherwise, if an address is present, the place ID is `{city}:addr:{placeAddressKey}`.
   - Otherwise reject with `no-place` and go to the next row.
3. **Merge the place.** The place is built or updated now, before any rejection below (C11):
   - `kind` comes from `placeKind`.
   - `address` is the display text from `fields.address`, falling back to `tradeName` and then to the place ID's value.
   - `normalisedAddress`, `locality`, `postcode` and the coordinates come from the row.
   - `officialIds` maps each name to the cell of its column, always including `{ [idScheme]: value }` when the ID came from `idField`.
   - `tradeName` is set only for businesses and `unitCount` only for buildings.
   - Each field is set by the first row in batch order that has a value for it. Later rows only fill fields that are still missing. An invalid `unitCount` is left out of the place and does not reject the row.
4. **Source ID.** Read `fields.sourceId` with `keepEmptyParts`. If it is missing → `no-source-id`.
5. **Status.** Apply `mapStatus` to `fields.status`.
6. **Dates.** Run the date checks above.
7. **Description.** A record needs wording: its own description, or a category whose glossary entry gives the city's standard wording (C15).
   - If the mapping names `fields.description`, read it. If it is missing → `no-description`.
   - If the mapping names no description, read `fields.category`. If it is missing → `no-description`. The record has no `description`.
8. **Numbers.** If `score` is present and not a number → `invalid-number`.
9. **Build the record.**
   - `id` is `{city}:{datasetKey}:{sourceId}`.
   - Severity comes from `mapSeverity`. `category`, `result` and `grade` are read from their fields, and `score` is the parsed number.
   - `closedDate` is set only when the status is `closed`.
   - `sourceUrl` is `recordUrlTemplate` with each `{column}` replaced by `encodeURIComponent(cell)`. If the template is absent, or any of its cells is missing, `sourceUrl` is `source.landingUrl`.
   - `loadedAt` is `input.loadedAt`.
10. **Duplicates.** If the ID was already produced in this batch → `duplicate`, with the earlier position in `detail`. Otherwise keep the record.

Records and rejects come out in row order. Places come out in order of first appearance. A reject's `row` is the stripped copy. Each `detail` is a short English sentence for maintainers that names the column and value involved, for example `inspectiondate "0217-07-05T00:00:00.000" is before the first year 1959`.

### Summary (`summary.ts`)

`summarise(placeId, records, { dataLoadedAt, stale }): Summary`

- Only records with that `placeId` are counted.
- `total` is the number of those records. `open` and `closed` count by status. Records with status `other` count only toward `total`.
- `bySeverity` has all five severities, each `{ open, closed }`.
- `mostRecent` is the record with the greatest `eventDate`. On a tie, it is the one with the greater `id` in code-unit order. With no records, it is absent.
- `byYear` runs in ascending order from the earliest year to the latest, with a count of 0 for empty years. With no records, it is empty.

### Freshness (`freshness.ts`)

```ts
datasetAgeDays({ sourceUpdatedAt?, loadedAt, now }): number   // (now − reference) / 86 400 000
isStale({ sourceUpdatedAt?, loadedAt, staleAfterDays, now }): boolean   // age > staleAfterDays
anyStale(flags: boolean[]): boolean
```

The reference time is `sourceUpdatedAt` when present, and `loadedAt` otherwise (requirement 12.1). An age of exactly `staleAfterDays` is not stale.

### Questions to ask the landlord (`questions.ts`)

```ts
type QuestionRule = "open-serious" | "open-other" | "open-over-a-year" | "repeated-category" | "recent-complaints";
interface Question { ruleId: QuestionRule; params: Record<string, number | string>; recordIds: string[] }
questionsFor(place: Place, records: CivicRecord[], { timezone, now }): Question[]
```

Only the place's own records are used. A business gets no questions, because this feature belongs to Lease Check. `today` is `todayIn(timezone, now)`. Rules are applied in this order, and a rule that matches no record produces nothing:

| Rule | Matches | Params |
|---|---|---|
| `open-serious` | Open records with severity `high` | `count` |
| `open-other` | Open records with any other severity | `count` |
| `open-over-a-year` | Open records with an event date more than 365 days before `today` | `count`, `oldestYear` |
| `repeated-category` | Each category with 3 or more records whose event date is 0 to 1,095 days before `today`. At most 3 categories, by count descending and then category ascending. | `category`, `count` |
| `recent-complaints` | Records of kind `complaint` whose event date is 0 to 365 days before `today` | `count` |

`recordIds` lists the matching record IDs in ascending order. The English and Spanish wording for each rule belongs to the `i18n` and `lease-check` specs. Text must ask, never judge. For example: "The city lists 3 serious problems that are still open. When will they be fixed?"

### Glossary (`glossary.ts`)

`GlossarySchema` matches docs/build-spec.md section 6.3.

- `reviewedBy` is a string. It must be non-empty when `reviewed` is `true` (requirement 14.2).
- A repeated `(datasetKey, category)` pair is an error (requirement 14.4).

```ts
parseGlossary(json, file?): Result<Glossary>
reviewedEntries(g): GlossaryEntry[]                    // for anything shown to users
findEntry(g, datasetKey, category, { includeUnreviewed }): GlossaryEntry | undefined
```

The default is `includeUnreviewed: false`. Only conformance and the drafting tools pass `true`.

### Conformance (`conformance.ts`)

```ts
interface ConformanceInput {
  city: City; mappingJson: unknown; mappingFile: string; fileDatasetKey: string;
  columns: Column[]; sample: RawRow[]; glossary: Glossary; now: Date;
}
interface CheckResult { check: 1|2|3|4|5|6|7|8; name: string; passed: boolean; problems: Problem[] }
checkMapping(input): CheckResult[]
```

The function is pure. Each check is run independently, so one failure does not hide the others.

| # | Check | Passes when |
|---|---|---|
| 1 | Schema | `parseMapping` succeeds, `mapping.city` equals the city key, `datasetKey` equals the file name, and `firstYear` is not after the current year. If the schema fails, checks 2 to 8 are reported as not checked. |
| 2 | Columns exist | `checkColumns` finds nothing. It also checks the `blockedFields` and `privacyReview` columns, so a mistyped blocked column cannot leave the real one unblocked. Each missing column is named. |
| 3 | No blocked field used | No blocked field is in `requestedColumns`, and no sample row has a blocked key |
| 4 | Rows are conserved | `records + rejects = sample rows`, every position appears exactly once, and there is at least one record. When there is none, the problem lists rejects by reason and shows the first reject. |
| 5 | Statuses are classified | Every distinct folded status value in the sample is in exactly one list. A mapping with no status field passes. |
| 6 | Dates are valid | Every record's `eventDate`, and `closedDate` when present, names a real day, is not after today in the city timezone, and is not before `firstYear`. This re-checks the normaliser independently. |
| 7 | Source links work | Every record's `sourceUrl` is an absolute `https` URL. When a template exists, no record falls back to the landing page. |
| 8 | Glossary covers categories | Every category on a record from the sample has a glossary entry for the dataset, reviewed or not |

### City loader (`cities.ts`, Node only)

```ts
listCityKeys(root: string): string[]
loadCity(root: string, key: string): Result<LoadedCity>
interface LoadedCity {
  city: City; glossary: Glossary;
  root: string; dir: string;
  datasets: Array<{ datasetKey: string; mappingFile: string; mappingJson: unknown; columns: Column[]; sample: RawRow[]; problems: Problem[] }>;
  snapshotFiles: string[];
  columnFiles: Record<string, string>;
}
findRepoRoot(from: string): string   // the nearest folder above that holds pnpm-workspace.yaml
```

The loader reads `city.json`, `glossary.json`, every `*.mapping.json`, and each dataset's `fixtures/<datasetKey>.columns.json` and `fixtures/<datasetKey>.sample.json`. It checks that the folder name equals `city.key` (requirement 2.3) and `glossary.city`, and it lists `snapshots/**/*.json`. Mapping files are kept as raw JSON, so the conformance suite can report schema problems as check 1. A missing or unreadable fixture is a problem on its dataset. A missing or invalid file is a problem that names the path.

### Test entry points

- `test/conformance.test.ts` creates one `describe` block per city and dataset and one `it` per check. A failure message lists the problems, so `pnpm test:conformance` output explains itself.
- `test/glossary.test.ts` runs check 8 alone for `pnpm test:glossary`, and also validates every `glossary.json`.

### Privacy check (`scripts/privacy.ts`)

The logic is `checkPrivacy(root): Finding[]` in `scripts/privacy.ts`, with `Finding = { file, dataset?, message }`. `scripts/check-privacy.ts` is the command behind `pnpm check:privacy`. It finds the repository root with `findRepoRoot`, prints every finding, and sets exit code 1 if there is any. `scripts/privacy.test.ts` tests the rules and `checkPrivacy` on temporary city folders.

`checkPrivacy` walks every folder under `cities/`. It reads files with the loader's `readJson` and `repoPath`, and validates mapping files with `parseMapping`.

1. **Mapping files.**
   - A mapping file that cannot be read, or that fails the schema, is a finding: its blocked fields cannot be trusted.
   - The schema rejects a mapping that names one of its blocked fields, so such a mapping is reported this way, with the path of the reference (requirement 16.4). The script also checks the `columnReferences` of every mapping that passes the schema against its blocked fields. That repeats the schema rule, so it finds nothing new today.
2. **Blocked keys and email addresses in saved data.** This runs on every fixture file except the column list, so on samples, `*.meta.json` and `*.profile.json`, and on every snapshot file.
   - It searches every object in the file for a key that is one of that dataset's blocked fields. Keys are compared without regard to case, so a key `Apartment` matches the blocked field `apartment`.
   - It searches every string value for an email address.
   - A fixture or snapshot file belongs to the dataset whose key starts its name (`<datasetKey>.<anything>.json`). When several keys match, the longest wins.
   - A fixture file that belongs to no mapping file, and a snapshot whose name matches no dataset, are findings.
3. **Columns that look personal or hold free text.** This runs on each column in `<datasetKey>.columns.json` whose `fieldName` is in neither `blockedFields` nor `privacyReview`.
   - A name is split into lower-case tokens at non-letters, at a change from lower to upper case, and where a run of capitals meets a capitalised word. So `ContactEmail` gives `contact`, `email`, and `NOVDescription` gives `nov`, `description`.
   - The column looks personal when a token is one of: owner, respondent, licensee, operator, inspector, complainant, tenant, landlord, agent, officer, applicant, contractor, defendant, plaintiff, person, contact, phone, telephone, fax, email, signature, firstname, lastname, fullname, surname, apartment, apt, suite.
   - It also looks personal when the token `name` sits next to first, last, full, middle, given, family, owner, contact or person, or when the whole name is `name`.
   - The same test runs on the column's display `name`, which catches run-together field names such as `ownerfirstname`.
   - Otherwise, the column is free text when its `dataTypeName` is `text` and its field name or display name contains description, comment, remark or narrative anywhere, or has the token note, notes or details. So `novdescription` and `case_notes` are free text, and `description_id` of type `number` is not.
   - A flagged column is a finding. The message says whether it looks personal or is free text, and asks for it to be added to `blockedFields`, or to `privacyReview` with the reason it holds no personal data.

Each finding prints the file, the dataset and a message that names the column, key or path. Task 13 also widens the `privacy-check` hook to `cities/`, so that saving fixtures runs the check too.

## Data models

### New York reference city

All values come from `cities/nyc/fixtures/` and from live queries made on 2026-11-23.

| | `housing-violations` | `housing-complaints` | `restaurant-inspections` |
|---|---|---|---|
| Source | `wvxf-dwi5` | `ygpa-z7cr` | `43nn-pn8j` |
| `kind` / `app` / `placeKind` | violation / lease-check / building | complaint / lease-check / building | inspection / inspection-finder / business |
| `place` | `hpd-building` from `buildingid`. Official IDs `bin`, `bbl`. | `hpd-building` from `building_id`. Official IDs `bin`, `bbl`. | `camis` from `camis`. Official IDs `bin`, `bbl`. |
| `sourceId` | `violationid` | `problem_id` | join of `camis`, `inspection_date`, `inspection_type`, `violation_code` with a pipe (`\|`) |
| `eventDate` | `inspectiondate` | `received_date` | `inspection_date` |
| `status` | `violationstatus`: open `Open`, closed `Close` | `problem_status`: open `OPEN`, closed `CLOSE` | none, so the default is `other` |
| `closedDate` | `currentstatusdate` | `problem_status_date` | none |
| `description` | none (C15) | join of `major_category`, `minor_category`, `problem_code` with ` / ` | first of `violation_description`, `action` |
| `category` | `ordernumber` | `major_category` | `violation_code` |
| `result` / `grade` / `score` | `result` from `currentstatus` | `result` from `status_description` | `action` / `grade` / `score` |
| Severity | map on `class`: C high, B medium, A low, I info | `none`, with `type` as the city's label (C6) | map on `critical_flag`: Critical high, Not Critical low, Not Applicable info |
| Address | join of `housenumber`, `streetname`; locality `boro`; postcode `zip` | join of `house_number`, `street_name`; locality `borough`; postcode `post_code` | join of `building`, `street`; locality `boro`; postcode `zipcode`; `tradeName` from `dba` |
| `blockedFields` | `apartment`, `novdescription` | `apartment` | `phone` |
| `firstYear` | 1959 | 2003 | 2007 |
| `recordUrlTemplate` | `https://hpdonline.nyc.gov/hpdonline/building/{buildingid}/overview` | none (dataset page) | `https://a816-health.nyc.gov/ABCEatsRestaurants/#!/Search/{camis}` |

Reasons behind the less obvious choices:

- **Restaurant `sourceId`.** Live queries found groups of rows with the same `camis`, `inspection_date` and `violation_code` but a different `inspection_type`. That is why the type is part of the key. They also found groups of fully identical rows, for example `camis` 50178594 on 2026-02-10 with code `10D`, cited twice with identical text. The second copy is rejected as `duplicate` (C10).
- **Restaurant placeholder date.** The 1900-01-01 date is rejected as `before-first-year`. The `detail` text names the value and the first year; the kit holds no city-specific wording. `docs/deployments/nyc.md` records that the city uses 1900-01-01 for establishments not yet inspected. The restaurant's place is still built (C11).
- **Violation dates.** Invalid `inspectiondate` years such as 0217, 0219 and 0800, and the scattered rows before 1959, are rejected as `before-first-year`.
- **Freshness and notices.** `freshness` and `notice` for each dataset are read from `fixtures/<datasetKey>.meta.json` and the dataset's live page during implementation. `staleAfterDays` is 7 for datasets that update daily.
- **Violation wording.** A re-fetch of the sample with `novdescription` found a person's first name and part of a phone number in 2 of 42 rows. The column stays blocked, and the sample stays without it (C14). The `housing-violations` mapping maps no description, and its category is `ordernumber` (C15). Each record's wording comes from the reviewed glossary entry for its order number. The entry's `sourceText` is the "Full Description" for that order number in HPD's data dictionary: `HPD_Code_Violations_Data_Dictionary.xlsx`, "Order Number" tab, 417 order numbers, attached to the dataset at https://data.cityofnewyork.us/d/wvxf-dwi5. Each record links to its HPD Online building page for the full text. `result` is `currentstatus`, HPD's current status as published. Status still comes from `violationstatus`.

## Error handling

- Validators never throw for bad input. They return problems. The loader catches JSON syntax errors and reports them with the file path.
- `normaliseBatch` never throws for bad rows. Every bad row becomes a reject. It throws only for programmer errors: an invalid mapping or an unknown timezone. Callers must validate those first, and the error says so.
- Text that may reach users is not produced here, apart from glossary entries, which are data. Developer-facing messages are English sentences that name the exact item.

## Testing strategy

- **Unit tests** cover every module: hand-picked edge cases plus real rows from the New York fixtures.
- **Property tests** use fast-check with at least 200 runs each. Every property below has its own test, named after it. Generators in `test/arbitraries.ts` produce:
  - valid mappings over a synthetic column set, including every `FieldRef` form, both severity rules and all three `source` forms (added by `portal-adapters`, task 2.3);
  - raw rows with messy values: whitespace, empty strings, `null`, numbers, objects, Unicode, invalid and future dates, the 1900 placeholder, years before `firstYear`, and blocked fields holding generated person-like names;
  - batches that contain repeated rows.
- **Conformance and glossary suites** run on the real `cities/` folder.
- **Privacy check** tests: a temporary city folder with a planted blocked key, an unreviewed personal-looking column, and a mapping that references a blocked field. Each must be reported.
- `pnpm verify` runs type-checking and every test. The `tests-after-each-task` hook runs it after each task.

## Correctness properties

| ID | Property | Build-spec 16.2 | Requirements |
|---|---|---|---|
| P1 | Conservation. For any mapping and batch, every row position appears exactly once among records and rejects. | 1 | 5.3, 5.4 |
| P2 | Idempotence. Normalising the same input twice gives deep-equal results. Normalising `rows ++ rows` gives the same records and places as normalising `rows`, and each row of the second copy is rejected as a duplicate or for the same reason as its first copy. | 2 | 5.6 |
| P3 | Status totality. For any status rules that pass the schema and any value, `mapStatus` returns exactly one of open, closed and other. It agrees with list membership, and gives `default` for values in no list. | 3 | 7.1–7.3 |
| P4 | Date validity. For any batch, every record's `eventDate`, and `closedDate` when present, is a real `YYYY-MM-DD` day, not after `todayIn(timezone, now)`, with a year of at least `firstYear`. | 4 | 6.1–6.7 |
| P5 | Severity mapping. For any rule and row, severity equals the table value for the folded label, or the default, or `unknown`. With rule `none`, it is always `unknown`. Changing a row's description never changes its severity. | agreed (handoff) | 8.1–8.4 |
| P6 | Summary counts. For any records and place, `total` equals the number of that place's records. `open` and `closed` equal the matching counts. The `bySeverity` open and closed sums equal `open` and `closed`. The `byYear` counts sum to `total`. | 6 | 11.1–11.4 |
| P7 | Duplicate removal. For any batch, record IDs in the output are unique. Every `duplicate` reject points at an earlier position whose record has the same ID. | agreed (handoff) | 5.5 |
| P8 | Address idempotence. For any string `s`, normalising `normaliseAddress(s)` returns it unchanged. | 8 | 10.3 |
| P9 | Blocked fields never pass through. For any batch where blocked fields hold generated values, no record, place or reject contains a blocked key or a blocked value that is not also present in a non-blocked column. | part of 11 | 4.1–4.3 |
| P10 | Requested columns are safe. For any valid mapping, `requestedColumns` holds no blocked field, and every column the normaliser reads is in it. | part of 11 | 3.7 |
| P11 | Questions are grounded. For any building and records, every question cites at least one record, and cites only records of that place. No records gives no questions. The same input gives the same list. | — | 13.1–13.4 |

P9 and P10 are the `kit-core` half of build-spec property 11. The `portal-adapters` spec proves the adapter half.

## Decisions

Task 15 writes each of these as a record in `docs/decisions/`:

1. Changes C1 to C14 to the build specification (`docs/decisions/001`).
2. The questions rules and their thresholds (`002`).
3. `staleAfterDays` of 7 for datasets that update daily (`003`).
4. C15: wording from the reviewed glossary when a dataset has no safe description column (`004`).
