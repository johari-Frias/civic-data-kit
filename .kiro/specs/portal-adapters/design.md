# Design: portal-adapters

## Overview

`@civic-data-kit/adapters` lives in `skeleton/adapters`. It reads a dataset from its city's portal and returns rows that `@civic-data-kit/core` normalises unchanged. It also holds the live driver, which builds a place's report straight from the portals with no back end, and the snapshots that the live driver serves when a portal fails.

Design goals:

- **One interface, three portals.** Socrata, CKAN and ArcGIS each have one adapter behind the interface in section 8.2. Only `src/adapters.ts` looks at `source.portal`.
- **Private by construction.** Requests name only the mapping's requested columns. Responses are cut down to those columns before anything else happens. Metadata responses are reduced to the few keys the adapters read. Errors carry no row values, and nothing is logged.
- **Each row exactly once.** Pages are ordered by the portal's own row identifier, never exceed the portal's maximum, and are checked against the dataset version.
- **Safe for any text.** Search text is cleaned to a small alphabet and placed only inside quoted literals. Tests parse every built query back and compare it with the plan it came from.
- **Browser-safe.** The main entry point uses only `fetch`, `URL`, `URLSearchParams`, `AbortController` and timers, plus core. Node-only code is in `@civic-data-kit/adapters/node`.
- **Small and readable.** The runtime dependencies are `@civic-data-kit/core` and zod.
- **Tested offline.** `pnpm verify` never touches the network. A separate command, `pnpm test:live`, checks the adapters against the real portals.

## Architecture

```mermaid
flowchart LR
  APP["apps (later specs)"] --> LD["live-driver.ts<br/>createLiveDriver"]
  LD --> AD["adapters.ts<br/>createAdapters"]
  AD --> SO[socrata.ts]
  AD --> CK[ckan.ts]
  AD --> AG[arcgis.ts]
  SO & CK & AG --> PG["paging.ts"]
  SO & CK & AG --> HT["http.ts<br/>fetch, timeouts, retries"]
  SO & CK & AG --> RW["rows.ts<br/>column filter"]
  SO & CK & AG --> SE["search.ts<br/>search plans"]
  HT --> PO[("portals")]
  LD --> CORE["@civic-data-kit/core<br/>normaliseBatch, summarise,<br/>questionsFor, isStale"]
  LD --> SN["snapshot.ts<br/>SnapshotStore"]
  SN --> FS[("cities/&lt;city&gt;/snapshots/")]
  CLI["scripts/save-snapshot.ts"] --> AD
  CLI --> NODE["node.ts<br/>file store and writer"]
  NODE --> FS
```

### Files

```
skeleton/adapters/
├─ package.json             exports "." → src/index.ts, "./node" → src/node.ts
├─ tsconfig.json            lib ES2023 and DOM, so fetch and AbortController have the web platform's types
├─ vitest.config.ts         project "adapters": test/**/*.test.ts
├─ vitest.live.config.ts    project "adapters-live": live/**/*.live.ts, used only by pnpm test:live
├─ src/
│  ├─ index.ts              public, browser-safe exports
│  ├─ types.ts              Source, RowQuery, SearchQuery, AddressHit, DatasetMeta, PortalAdapter, AdapterContext
│  ├─ errors.ts             PortalError and the problem codes
│  ├─ queries.ts            rowQueryFor, searchQueryFor, placeColumns
│  ├─ rows.ts               the column filter and query validation
│  ├─ column-types.ts       the type vocabulary (C21)
│  ├─ http.ts               getJson: timeouts, retry policies, Retry-After
│  ├─ search.ts             cleanSearchText, buildSearchPlan, evaluatePlan
│  ├─ paging.ts             the shared paging loop and version check
│  ├─ socrata.ts            Socrata adapter
│  ├─ ckan.ts               CKAN adapter
│  ├─ arcgis.ts             ArcGIS adapter
│  ├─ adapters.ts           createAdapters: the only place that switches on source.portal
│  ├─ snapshot.ts           snapshot schema, names, size limit, serialising, memory store, newest, rows, search
│  ├─ driver.ts             DataDriver and its input and output types
│  ├─ live-driver.ts        parseLiveCity, createLiveDriver
│  └─ node.ts               Node only: fileSnapshotStore, writeSnapshotFile, loadLiveCity
├─ scripts/
│  └─ record-fixtures.ts    the command behind pnpm fixtures:record
├─ test/
│  ├─ fixtures/             recorded responses, plan.json, test mappings (see "Data models")
│  ├─ fake-fetch.ts         serves recorded responses; fails on anything else
│  ├─ dialects.ts           parsers for the queries the builders emit
│  ├─ fake-portals.ts       in-memory Socrata, CKAN and ArcGIS for property tests
│  ├─ scripted-fetch.ts     answers each call with a scripted outcome, for the HTTP tests and PA5
│  ├─ arbitraries.ts        shared fast-check generators
│  ├─ *.test.ts             unit tests
│  └─ *.property.test.ts    property tests
└─ live/
   └─ portals.live.ts       pnpm test:live only
scripts/                    root package
└─ save-snapshot.ts         the command behind pnpm snapshot:save
skeleton/core/src/mapping.ts  gains the CKAN and ArcGIS source forms (C16, C17)
scripts/privacy.ts          also checks the adapter fixtures
```

The live driver is in `skeleton/adapters` because it is the only user of the adapters, and a separate package would add a package without adding behaviour. The warehouse driver (`warehouse-ingest` and `report-api` specs) implements the same `DataDriver` interface and imports its types from here.

## Components and interfaces

### Source blocks (`skeleton/core/src/mapping.ts`)

The mapping's `source` becomes a union chosen by `portal` (C16, C17):

```ts
type Source =
  | { portal: "socrata"; domain: string; id: string; landingUrl: string }          // unchanged from kit-core
  | { portal: "ckan"; baseUrl: string; resourceId: string; landingUrl: string }
  | { portal: "arcgis"; serviceUrl: string; layerId: number; landingUrl: string };
```

Rules beyond the types:

- Every form is a strict object. `landingUrl` is an absolute `https` URL, as before.
- **CKAN `baseUrl`** is an absolute `https` URL with no user name, password, query or fragment, and it does not end in `/`. Requests go to `{baseUrl}/api/3/action/{action}`. Boston's is `https://data.boston.gov`.
- **CKAN `resourceId`** matches `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`. Both Boston resources have this form (V24, V25). Address search places the ID in SQL as a quoted table name, so a fixed form keeps that safe.
- **ArcGIS `serviceUrl`** is an absolute `https` URL with no user name, password, query or fragment, and its path ends in `/FeatureServer`. It is the URL the portal publishes for the dataset (V36, V37).
- **ArcGIS `layerId`** is a whole number of 0 or more.
- `SourceSchema` and the three member types are exported, so that the snapshot schema can reuse them.

Nothing else in core changes. `normaliseBatch` reads only `source.landingUrl`, which every form has. The core mapping generator in `skeleton/core/test/arbitraries.ts` produces all three forms, so the existing core properties also run on CKAN and ArcGIS mappings.

### The adapter interface (`src/types.ts`)

```ts
import type { Column, FieldRef, Mapping, RawRow } from "@civic-data-kit/core";

/** The mapping's source block (C18). */
export type Source = Mapping["source"];

export interface Equals { column: string; value: string }

export interface RowQuery {
  columns: string[];        // the columns to return: requestedColumns(mapping)
  blockedFields: string[];  // the mapping's blockedFields
  where: Equals[];          // every condition must hold; [] means every row
  pageSize?: number;        // rows per request, 1 to 50 000; default 1 000; capped at the portal's maximum
}

export interface SearchQuery {
  text: string;             // what the user typed
  limit: number;            // 1 to 50
  columns: string[];        // the place columns to return: placeColumns(mapping)
  blockedFields: string[];
  address?: FieldRef;       // fields.address
  tradeName?: FieldRef;     // fields.tradeName, business datasets only
}

/** One distinct combination of the search query's columns that matched. */
export type AddressHit = RawRow;

export interface DatasetMeta { updatedAt?: string; rowCount?: number }

export interface PortalAdapter {
  listColumns(source: Source): Promise<Column[]>;
  getDatasetMeta(source: Source, options?: { rowCount?: boolean }): Promise<DatasetMeta>; // C48, Bugfix spec live-driver-row-count
  fetchRows(source: Source, query: RowQuery): AsyncIterable<RawRow[]>;     // one array per page
  searchAddresses(source: Source, query: SearchQuery): Promise<AddressHit[]>;
}

export interface AdapterContext {
  fetch?: typeof fetch;                    // default: globalThis.fetch
  retry?: RetryPolicy;                     // default: INTERACTIVE_RETRY
  socrataAppToken?: string;                // from the deployment, never from a mapping
  metadataTtlMs?: number;                  // default: 900 000 (15 minutes)
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;                   // in [0, 1), for jitter
}
```

`Column` is core's `{ fieldName, name, dataTypeName }`. `RowQuerySchema`, `SearchQuerySchema` and `EqualsSchema` are zod schemas for the same shapes:

- A column name is a plain identifier: `^[A-Za-z_][A-Za-z0-9_]*$`. There is no quoting rule for other names (decision 14). Every column of the New York, Boston and Detroit datasets checked here is plain, except four columns that Socrata adds to the restaurant dataset (`:@computed_region_…`, checked 2026-11-24T04:10:19Z in `cities/nyc/fixtures/restaurant-inspections.columns.json`). Mappings never use those columns, and a query that names one is refused.
- `columns` is non-empty and has no repeats.
- An `Equals` value has at most 200 characters and no control characters (U+0000 to U+001F and U+007F).

Each adapter validates its query before any request. It also checks the source block with core's schema for its own portal's form (`sourceOfForm` in `src/rows.ts`), so that it builds URLs only from a valid block; a block of another form is `invalid-query`. Every operation reports a failure by rejecting its promise, never by throwing before it returns one. A failure throws `PortalError` with the code `invalid-query` and names the column or field. A column in `columns`, in `where` or in a search reference that is also in `blockedFields` is refused in the same way (requirement 3.3). Blocked fields are compared without regard to case, as the privacy check compares keys, because ArcGIS SQL reads field names without case. A `where` column, and every column of a search reference, must also be one of the query's `columns`, so that no request names a column outside the query (PA1). The validators are `validateRowQuery` and `validateSearchQuery` in `src/rows.ts`. A message never repeats an `Equals` value or the search text.

An adapter instance keeps the metadata documents it has read (the Socrata column list, the CKAN field list, the ArcGIS layer document) for `metadataTtlMs`, keyed by the source block. Failures are not kept.

### Queries from a mapping (`src/queries.ts`)

```ts
placeColumns(m: Mapping): string[]                                   // sorted, unique
rowQueryFor(m: Mapping, where: Equals[], pageSize?: number): RowQuery
searchQueryFor(m: Mapping, text: string, limit: number): SearchQuery
```

- `placeColumns` collects `place.idField`, the columns of `fields.address`, `fields.locality` and `fields.postcode`, the `place.officialIds` columns, and, for business mappings, the columns of `fields.tradeName`. Coordinates are left out, so that one place gives one distinct combination.
- `rowQueryFor` uses `requestedColumns(m)` and `m.blockedFields`.
- `searchQueryFor` sets `tradeName` only when `placeKind` is `business`.

### The column filter (`src/rows.ts`)

```ts
toRawRow(record: Record<string, unknown>, allowed: readonly string[]): RawRow
```

The filter walks the `allowed` list, never the record's own keys, and copies a value only when it is a string, `true` or `false`, or a finite number. `allowed` is the query's `columns` without any blocked field. So:

- every blocked field and every other column is gone (requirement 4.1);
- the portal's row identifier, which the adapter requests for its own checks, is gone too;
- null values are left out, so Socrata, which omits empty values (V18), and CKAN and ArcGIS, which send `null`, give rows with the same keys (requirement 13.1).

`kit-core` reads objects and arrays as missing (`cell` in `values.ts`), so leaving them out changes no record.

### Column types (`src/column-types.ts`)

Column lists use Socrata's type names for every portal (C21). Socrata types pass through unchanged.

| `dataTypeName` | Socrata | CKAN `type` | ArcGIS `type` |
|---|---|---|---|
| `text` | `text` | `text` | `esriFieldTypeString` |
| `number` | `number` | `int`, `int4`, `int8`, `float`, `float8`, `numeric` | `esriFieldTypeInteger`, `esriFieldTypeBigInteger`, `esriFieldTypeDouble`, `esriFieldTypeOID` |
| `calendar_date` | `calendar_date` | `date`, `timestamp` | `esriFieldTypeDate`, `esriFieldTypeDateOnly`, `esriFieldTypeTimestampOffset` |
| `checkbox` | `checkbox` | `bool` | |
| anything else | as published, for example `point` | `ckan:<type>`, for example `ckan:json` | `arcgis:<type>`, for example `arcgis:esriFieldTypeTimeOnly` |

The CKAN names are those in the DataStore documentation (V20) plus PostgreSQL's names, of which `int4` was seen on Boston (V31). The ArcGIS names are those in the query documentation (V34). An unknown type keeps its portal name with a prefix, so it is never mistaken for a known one.

The portal's row identifier is not in the column list, so a mapping that names `_id` or an ArcGIS `objectIdField` fails conformance check 2, and the live driver reports it as `schema-drift`.

### HTTP, retries and problems (`src/http.ts`, `src/errors.ts`)

```ts
interface RetryPolicy { maxAttempts: number; baseDelayMs: number; maxDelayMs: number; maxRetryAfterMs: number; timeoutMs: number }

export const INTERACTIVE_RETRY: RetryPolicy = { maxAttempts: 2, baseDelayMs: 1_000, maxDelayMs: 1_000, maxRetryAfterMs: 5_000, timeoutMs: 15_000 };
export const BATCH_RETRY: RetryPolicy = { maxAttempts: 6, baseDelayMs: 2_000, maxDelayMs: 60_000, maxRetryAfterMs: 120_000, timeoutMs: 120_000 };

type PortalProblem =
  | "unreachable" | "timeout" | "throttled" | "server-error" | "not-found" | "schema-drift"
  | "rejected-query" | "invalid-query" | "malformed" | "paging-inconsistent" | "data-changed" | "unsupported";

class PortalError extends Error {
  readonly code: PortalProblem;
  readonly portal: "socrata" | "ckan" | "arcgis";
  readonly endpoint: string;       // origin and path, never the query string
  readonly status?: number;
  readonly portalCode?: string;    // for example "query.soql.no-such-column" or "Validation Error"
  readonly columns?: string[];     // schema-drift and invalid-query
  readonly attempts: number;
}
```

Why these limits:

- **Interactive** (the live driver). Place reads took 132 to 362 ms, and the slowest useful searches took about 10 seconds (V19, V42). A 15-second timeout covers them. One retry after at most one second, or after a `Retry-After` of at most 5 seconds, means a user waits at most 35 seconds before the snapshot is shown.
- **Batch** (`snapshot:save` and `fixtures:record`). A page deep into Detroit's blight tickets took 55 seconds (V42), so the timeout is 120 seconds. No portal documents how long it may ask a client to wait, and no user is waiting on a batch run, so a `Retry-After` of up to the same 120 seconds is honoured.

Each attempt:

1. Calls `fetch` with `method: "GET"` and an `AbortController` signal that fires after `timeoutMs`. The only request header the kit sets is `X-App-Token`, on Socrata requests when a token is configured. Every request is otherwise a simple cross-origin request, so browsers send no preflight. Socrata answers the preflight for the token header (V16).
2. Classifies the outcome:

| Outcome | Retried | Final problem |
|---|---|---|
| `fetch` rejects | yes | `unreachable` |
| The timeout fires | yes | `timeout` |
| HTTP 429 | yes | `throttled` |
| HTTP 202 (Socrata: "retry your request", V4), 500, 502, 503, 504 | yes | `server-error` |
| An ArcGIS `error` object with code 429 | yes | `throttled` |
| An ArcGIS `error` object with code 500, 502, 503 or 504 | yes | `server-error` |
| Any other HTTP status from 400 up, or another portal error | no | from the portal's rules below; when they give none, `server-error` from 500 up and `rejected-query` otherwise |
| A body that is not JSON, or JSON that fails the portal's response schema | no | `malformed` |

3. Between attempt `n` and attempt `n + 1`:
   - With a `Retry-After` header, given as whole seconds or as an HTTP date in any of the three formats of RFC 9110 (V46): wait exactly that long, or 0 for a date that has passed, if it is at most `maxRetryAfterMs`. Otherwise stop at once with `throttled`. A header in neither form is ignored.
   - Otherwise wait `random() × min(maxDelayMs, baseDelayMs × 2^(n−1))`.
4. After `maxAttempts` attempts, stop with the final problem. Step 3 applies only between attempts, so the last attempt's problem is that of its own outcome.

Only documented signals count as throttling (decision 6, requirement 8.7): HTTP 429 from any portal, and an ArcGIS `error` object whose code is 429. Any other code, including undocumented ones such as ArcGIS's `messageCode` `GWM_0026`, follows the portal's ordinary error rules below. Socrata does not document a `Retry-After` header. The policy honours one when it is present, on any portal, and otherwise waits as step 3 says.

Error messages are English sentences for maintainers, for example `socrata https://data.cityofnewyork.us/resource/43nn-pn8j.json: schema-drift (HTTP 400, query.soql.no-such-column), column "no_such_column"`. A message never holds a response body, a row value, the search text, the query string or the app token. Column names are safe: they are not data.

### Search plans (`src/search.ts`)

```ts
type PlanNode =
  | { op: "eq"; column: string; value: string }
  | { op: "prefix"; column: string; value: string }
  | { op: "and"; nodes: PlanNode[] }
  | { op: "or"; nodes: PlanNode[] };

cleanSearchText(text: string): string
buildSearchPlan(query: SearchQuery, types: Record<string, string>): PlanNode | undefined   // undefined: no request
evaluatePlan(plan: PlanNode, row: RawRow, types: Record<string, string>): boolean
```

`cleanSearchText`:

1. Keep the first 100 code points.
2. Decompose with Unicode NFKD and remove combining marks.
3. Convert with `toLocaleUpperCase("en-US")`.
4. Replace every character other than `A` to `Z`, `0` to `9`, space, `'`, `-`, `/` and `&` with a space.
5. Collapse runs of whitespace and trim.
6. Keep the first 100 characters again and trim, because steps 2 and 3 can lengthen the text: `㎞` becomes `KM` and `ß` becomes `SS`. So the cleaned text never has more than 100 characters (PA1).

The alphabet holds no `%`, `_` or `\`. So a LIKE pattern never holds a wildcard other than the final `%`, and search text never brings a backslash into a query. That matters for CKAN, whose SQL check reads a backslash before a quote as an escape (V31). `Equals` values come from data and may hold a backslash. They go to Socrata and ArcGIS, which read a backslash as an ordinary character (V14, V40), and to CKAN only inside the JSON `filters` parameter, never into SQL.

`buildSearchPlan`, with `T` the cleaned text, `w` its first word and `r` the rest:

| Reference | Plan |
|---|---|
| `address` is a `join` of `c1, c2, …` | If `w` holds a digit and `r` is not empty: `and(eq(c1, w), prefix(c2, r))`. If `w` holds a digit and `r` is empty: `eq(c1, w)`. Otherwise: `prefix(c2, T)`. |
| `address` is one column `c` | `prefix(c, T)` |
| `address` is a `first` list | `or(prefix(c, T))` over its columns |
| `tradeName` (business datasets) | `or(prefix(c, T))` over the reference's columns |

- The plan is `or` of the address branch and the trade-name branch. A missing branch is left out, and an `or` or `and` with one child is replaced by the child.
- `prefix` applies only to columns whose type is `text`.
- `eq` on a `text` column compares the upper-cased column with `w`. On a `number` column it applies only when `w` matches `^\d{1,15}$`, and compares numbers. On any other type it cannot hold.
- A node that cannot hold is removed from an `or` and makes an `and` fail. An empty plan gives no request and no hits.
- Types come from the adapter's column list. A column missing from it is `schema-drift`: the adapter calls `missingSearchColumns(query, types)` first and throws `PortalError` `schema-drift` naming the columns. `buildSearchPlan` itself treats a missing type as a programmer error and throws.

Why: in every join address in the New York mappings the first column holds the house number and the second the street name. On New York violations, an exact house number plus a street prefix took 362 ms, a prefix on both columns took 10.4 seconds, and a prefix on the joined text timed out (V19).

Limitation, accepted for the live driver, which is the free path (decision 9): this search matches raw text, so `W 86 ST` does not find `WEST 86 STREET`. It also assumes that a joined address lists the house number first, which holds for all three New York mappings. Matching with normalised addresses is spec 11 (`search-and-geocode`).

Business-name search uses the same method, `searchAddresses`, through the trade-name branch (C18, decision 10).

Rendering, where `'v'` is the value with every `'` doubled (V7, V35):

| Node | Socrata `$where` | CKAN SQL | ArcGIS `where` |
|---|---|---|---|
| `eq`, text | `upper(c) = 'v'` | `upper("c") = 'v'` | `UPPER(c) = 'v'` |
| `eq`, number | `c = 'v'` | `"c" = v` | `c = v` |
| `prefix` | `starts_with(upper(c), 'v')` | `upper("c") LIKE 'v%'` | `UPPER(c) LIKE 'v%'` |
| `and`, `or` | `(a AND b)`, `(a OR b)` | the same | the same |

Socrata compares text with case (V13), so `upper()` is needed. Detroit's ArcGIS layer compares without case (V41), but ArcGIS documents case-sensitive comparison on most data sources (V35), so `UPPER()` is always used.

`evaluatePlan` applies the same rules in memory: core's `cell`, then `toLocaleUpperCase("en-US")`, then equality or `startsWith`, and core's `parseNumber` for numbers. Snapshot search and the fake portals use it.

### Paging and dataset versions (`src/paging.ts`)

All three adapters use one loop. The adapter supplies how to request a page, how to read the row identifiers, how to tell the last page, and how to read the dataset version.

1. The page size is `min(query.pageSize ?? 1 000, portal maximum)`. The maximum is 50 000 for Socrata (the SODA 2.0 limit, which 2.1 also accepts, V1 and V3), 32 000 for CKAN (the documented default, V20), and the layer's `maxRecordCount` for ArcGIS (1 000 in Detroit, V38).
2. Request the page at `offset`, ordered by the row identifier.
3. Check the page. A row identifier seen earlier in this read, or repeated in the page, stops the read with `paging-inconsistent`. So does a page with no rows that the portal does not mark as the last. In a read checked by version requests (below), a page that fails these checks makes the adapter read the version once more: when it differs from the version read before the pages, the change explains the failure, and the read stops with `data-changed` instead (requirement 5.5, property PA2). A row added among the rows already read shifts the later pages by one row, so the next page repeats a row before the final version check. Added in task 10.2, when PA2 found this case.
4. Advance `offset` by the number of rows received, not by the page size, because a portal may return fewer rows than asked (V30, V39).
5. Last-page tests: Socrata, fewer rows than the page size. CKAN, fewer records than the response's `limit`, which is the limit CKAN applied (V20, V30). ArcGIS, `exceededTransferLimit` is not `true` (V33, V39).

Dataset versions (requirement 5.5):

- If the first page is also the last, the read is one response, so it is one version. No extra request is made.
- Socrata: every page must carry the same `Last-Modified` header as the first page (V4, V10). A later page without the header does not carry the same header, so it stops the read with `data-changed`. If the first page lacks the header, the read uses the steps below with `rowsUpdatedAt` as the version: `rowsUpdatedAt` is read before the first page is read again, and after the last page, and the two must be equal.
- CKAN and ArcGIS: when the first page is not the last, the adapter reads the version (CKAN `resource_show` `last_modified`; ArcGIS the layer document's `editingInfo.lastEditDate`, fetched fresh), reads the first page again and then the rest, and reads the version once more. The two versions must be equal. Re-reading the first page closes the gap between the first request and the first version read.
- When a portal publishes no version, both reads are absent and count as equal. The row-identifier checks still apply, but a change during the read cannot be seen. A version present in one read and absent in the other is a change.
- `readPages` in `src/paging.ts` holds these steps. The adapter supplies `fetchPage(offset, size)`, which returns the rows after the column filter, the row identifier of each row, the portal's last-page signal and any version the response carries, and `readVersion()`.
- A change stops the read with `data-changed`. Pages may already have been yielded. The error tells the caller to discard them. The live driver and the snapshot command collect every page before they use any.

### Socrata adapter (`src/socrata.ts`)

| Operation | Request | Read from the response |
|---|---|---|
| `listColumns` | `GET https://{domain}/api/views/{id}/columns.json` | Each column's `fieldName`, `name` and `dataTypeName`, in the published order, so the list matches the saved fixtures. The row identifier `:id` is not in this list. Everything else is discarded, including `cachedContents`, which holds the most common values of every column, blocked ones too (V12). |
| `getDatasetMeta` | `GET https://{domain}/api/views/{id}.json` and `GET https://{domain}/resource/{id}.json?$select=count(*) AS n`, in parallel, each settled on its own; the count only when `rowCount` is not `false` (C48) | `rowsUpdatedAt`, whole seconds since 1970 (V11), as an ISO date-time in UTC. `n`, a string of digits (V15), as `rowCount`. Everything else is discarded, including `owner` and `tableAuthor` (V12). |
| `fetchRows` | `GET https://{domain}/resource/{id}.json?$select={columns},:id&$where={conditions}&$order=:id&$limit={size}&$offset={offset}` | An array of row objects (V10). `:id` is used for the checks and then removed by the column filter. |
| `searchAddresses` | `GET https://{domain}/resource/{id}.json?$select={columns}&$where={plan}&$group={columns}&$order={columns}&$limit={limit}` | An array of row objects |

- Rows come from SODA 2.1 `/resource/{id}.json` endpoints, which answered with `Access-Control-Allow-Origin: *` and without a token (V10). SODA 3 needs an app token or a signed-in user for every query (V9). Moving to SODA 3 is a later change, made when Socrata retires SODA 2 (decision 7).
- Parameters are encoded with `URLSearchParams`. Socrata accepts the encoded `%24` names (V15). `$where` is left out when there are no conditions.
- Each `Equals` becomes `{column} = '{value}'`, joined with `AND`, for every column type. On the number column `buildingid`, a quoted value was answered in 132 ms and a bare number in 6.4 seconds (V19).
- `$q` is never used (C19). It searches every column (V8).
- Response problems: HTTP 400 with `errorCode` `query.soql.no-such-column` is `schema-drift`, naming `data.column` (V17). Other 400, 401 and 403 are `rejected-query`. HTTP 404 is `not-found`.

### CKAN adapter (`src/ckan.ts`)

| Operation | Request | Read from the response |
|---|---|---|
| `listColumns` | `GET {baseUrl}/api/3/action/datastore_search?resource_id={id}&limit=0` | `result.fields`: `id` as `fieldName`, `info.label` when it is text that is not empty and otherwise `id` as `name` (V50), and the translated `type`. `_id` and `_full_text` are left out. |
| `getDatasetMeta` | `GET {baseUrl}/api/3/action/resource_show?id={id}` and `GET {baseUrl}/api/3/action/datastore_search?resource_id={id}&limit=0&fields=_id`, in parallel, each settled on its own; the count only when `rowCount` is not `false` (C48) | `last_modified`, read as UTC (inferred from the CKAN 2.9 source, V22, decision 8) and written as an ISO date-time with `Z`, when it matches `YYYY-MM-DDTHH:mm:ss` with optional fractions. `total` as `rowCount`, unless `total_was_estimated` is `true`. |
| `fetchRows` | `GET {baseUrl}/api/3/action/datastore_search?resource_id={id}&fields={columns},_id&filters={json}&sort=_id&limit={size}&offset={offset}&include_total=false` | `result.records` and `result.limit` (V30) |
| `searchAddresses` | `GET {baseUrl}/api/3/action/datastore_search_sql?sql=SELECT DISTINCT {"columns"} FROM "{resourceId}" WHERE {plan} ORDER BY {"columns"} LIMIT {limit}` | `result.records` (V28) |

- `filters` is a JSON object from column to value, with every value as a string. Boston accepted a string value for both a text column and the integer `_id` (V30). `filters` is left out when there are no conditions. `Equals` values never go into SQL. An object holds one value per column, so equal conditions on one column are sent once, and conditions on one column with different values cannot all hold: the adapter then yields nothing and makes no request, as the ArcGIS adapter does for a value that cannot match a number column.
- Every response must be `{ "success": true, "result": { … } }`.
- SQL uses only constructs that Boston answered: `SELECT DISTINCT`, double-quoted identifiers, `upper()`, `LIKE`, `=`, numbers, `AND`, `OR`, `ORDER BY` and `LIMIT` (V28, V31).
- `q` given as text and `full_text` are never used (C19). They search every field (V20).
- Response problems: `"__type": "Validation Error"` whose messages read `invalid value "x"` is `schema-drift`, naming `x` (V31) when `x` is a column the request named, so that a message never carries anything else into an error. Another validation error, an `"Authorization Error"` (V50) and HTTP 403 are `rejected-query`. `"__type": "Not Found Error"` is `not-found` (V31, V50).

### ArcGIS adapter (`src/arcgis.ts`)

| Operation | Request | Read from the response |
|---|---|---|
| `listColumns` | `GET {serviceUrl}/{layerId}?f=json` | `fields`: `name` as `fieldName`, `alias` (or `name`) as `name`, and the translated `type`. The layer's `objectIdField` is left out. The adapter also keeps `maxRecordCount`, `objectIdField`, `advancedQueryCapabilities.supportsPagination` and `supportsDistinct`, `editingInfo.lastEditDate` and `dateFieldsTimeReference` (V38). Everything else is discarded. |
| `getDatasetMeta` | The layer document, fetched fresh, and `GET {serviceUrl}/{layerId}/query?where=1=1&returnCountOnly=true&f=json`; the count only when `rowCount` is not `false` (C48) | `editingInfo.lastEditDate`, milliseconds since 1970, as an ISO date-time in UTC. `count` as `rowCount`. |
| `fetchRows` | `GET {serviceUrl}/{layerId}/query?where={conditions}&outFields={columns},{objectIdField}&orderByFields={objectIdField} ASC&resultOffset={offset}&resultRecordCount={size}&returnGeometry=false&f=json` | `features[].attributes` and `exceededTransferLimit` (V39) |
| `searchAddresses` | `GET {serviceUrl}/{layerId}/query?where={plan}&outFields={columns}&returnDistinctValues=true&orderByFields={columns}&resultRecordCount={limit}&returnGeometry=false&f=json` | `features[].attributes` |

- `where` is `1=1` when there are no conditions. An `Equals` on a `text` column becomes `{column} = '{value}'`. On a `number` column it becomes `{column} = {value}` when the value matches `^-?\d+(\.\d+)?$`, and otherwise no row can match, so the adapter yields nothing and makes no request. An `Equals` on any other type is `invalid-query`. The types come from the layer document's `fields`, the object ID field included, so an `Equals` on a column the layer does not list is `schema-drift` naming the column, before any query (added in task 8.1: without a type the condition cannot be written).
- A layer whose `supportsPagination` is not `true` is `unsupported` for `fetchRows`. A layer whose `supportsDistinct` is not `true` is `unsupported` for `searchAddresses`. A search asks for `min(limit, maxRecordCount)` rows, because `resultRecordCount` cannot exceed `maxRecordCount` (V33), and its hits are cut to `limit`.
- A layer document must state UTC as its date time reference in `dateFieldsTimeReference`, as Detroit's layers do (V38). It does when the value is `null`, which the ArcGIS documentation reads as UTC (V48, decision 16), or exactly `{"timeZone":"UTC","timeZoneIANA":"Etc/UTC","respectsDaylightSaving":false}`, the form read from Detroit's live layer document (V47) and confirmed in task 8.2 against every recorded layer document (V53), with no other key. When the key is missing, or states anything else, the adapter fails closed for that dataset instead of guessing (decisions 15 and 16, requirement 13.4): `fetchRows`, `searchAddresses` and `getDatasetMeta` throw `unsupported` with the message `arcgis {serviceUrl}/{layerId}: unsupported, the layer does not state UTC as its date time reference`, before any query. `getDatasetMeta` therefore reads the layer document first and the count only after it. `listColumns` still answers, so a maintainer can inspect the layer. How an unknown reference appears was not verified, so every other form is refused. Refusals that come from the layer document (time reference, pagination, distinct values) name the layer endpoint `{serviceUrl}/{layerId}` and report 0 attempts, because no request failed.
- Values pass through as the portal sends them (requirement 13.3). `esriFieldTypeDateOnly` arrives as `YYYY-MM-DD`, `esriFieldTypeDate` as milliseconds in UTC (V34, V39), because the adapter reads only layers that state UTC. `kit-core` reads both.
- ArcGIS reports errors with HTTP 200 and an `error` object (V40). Code 429 and the 5xx codes are retried (see the HTTP table). Details holding `'outFields' parameter is invalid` are `schema-drift`, without a column name, because ArcGIS gives none. The live driver's column check names the missing columns. Details saying a layer `was not found` are `not-found`. Any other error object is `rejected-query` and is not retried. That includes an error with code 400 and `messageCode` `GWM_0026`, "Too many requests", which community posts report but the documentation does not (decision 6). HTTP 404 is `not-found`, and other HTTP 4xx are `rejected-query`.

### Choosing an adapter (`src/adapters.ts`)

```ts
createAdapters(context?: AdapterContext): { for(source: Source): PortalAdapter }
```

`for` switches on `source.portal`. This is the only place in the kit that chooses behaviour by portal type. The switch names every portal type, so a new source form in core's `SourceSchema` does not type-check until its adapter is added, and `for` has no branch for an unregistered type. Each adapter is made once per `createAdapters` object, so its metadata cache is shared by every source block of its type. A test (`test/adapters.test.ts`) scans the source files under `skeleton`, `apps`, `services`, `infra` and `scripts`, the repository's code folders, for a comparison of `portal` or of a portal type name with a value, for `case "socrata"`, `case "ckan"` or `case "arcgis"`, for a `switch` or Python `match` on `portal`, for a lookup keyed by `portal` and for a membership test of `portal`, and allows them only in this file (requirement 1.2). Test code (`test/`, `live/` and `*.test.*` files) is not scanned: the fake portals and scripted adapters imitate each portal type and are not part of the kit. The schema in `skeleton/core/src/mapping.ts` names the three forms but chooses no behaviour.

### Snapshots (`src/snapshot.ts`, `src/node.ts`, `scripts/save-snapshot.ts`)

#### Format

```json
{
  "snapshotVersion": 1,
  "city": "nyc",
  "datasetKey": "restaurant-inspections",
  "takenAt": "2026-11-24T06:00:00.000Z",
  "sourceUpdatedAt": "2026-11-23T23:06:06.000Z",
  "source": { "portal": "socrata", "domain": "data.cityofnewyork.us", "id": "43nn-pn8j", "landingUrl": "https://data.cityofnewyork.us/d/43nn-pn8j" },
  "columns": ["action", "bbl", "bin", "boro", "building", "camis"],
  "types": { "action": "text", "bbl": "text", "bin": "text", "boro": "text", "building": "text", "camis": "text" },
  "scope": { "kind": "places", "placeIds": ["nyc:camis:40356018"] },
  "rows": [
    {"action":"…","bbl":"…","bin":"…","boro":"…","building":"…","camis":"40356018"}
  ]
}
```

The values above are placeholders that show the shape. The real `columns` list is `requestedColumns(mapping)`.

`SnapshotSchema` (zod, strict):

- `snapshotVersion` is `1`. `city` and `datasetKey` match core's key pattern. `takenAt` and `sourceUpdatedAt` are ISO date-times with an offset. `sourceUpdatedAt` is left out when the portal publishes no update time (requirement 7.3), and freshness is then measured from `takenAt` (settled in task 11.1). `source` is core's `SourceSchema`.
- `columns` is non-empty, sorted, without repeats, and made of plain identifiers. `types` has exactly one entry per column, holding the kit type from the column list.
- `scope` is `{ "kind": "all" }` or `{ "kind": "places", "placeIds": [...] }`, with at least one place ID, sorted, without repeats, and each starting with `{city}:`.
- Every row is an object whose keys are in `columns` and whose values are strings, finite numbers or `true` or `false`.

The file is `cities/<city>/snapshots/<datasetKey>.<YYYY-MM-DD>.json`, where the date is the UTC date of `takenAt`. The privacy check already reads every snapshot and expects names that start with `<datasetKey>.` (kit-core).

`buildSnapshot({ mapping, columns, takenAt, sourceUpdatedAt?, scope, rows }): Result<Snapshot>` builds a snapshot from rows as read: each row passes through the column filter with `requestedColumns(mapping)` and the blocked fields, so no blocked field or other column can reach a snapshot (property PA4), `types` comes from the live column list `columns`, and place IDs are sorted with repeats removed. It fails, naming the column, when the column list lacks a requested column, and when the result fails `SnapshotSchema`.

`serialiseSnapshot` writes the keys in the order above with two-space indentation, except that each row is written on one line, with its keys in `columns` order. The text ends with a newline and is written as UTF-8 without a byte order mark and with LF line endings. The same snapshot always gives the same bytes, which keeps diffs readable.

#### Scope and size

A snapshot committed to Git is at most 10 MB: `SNAPSHOT_MAX_BYTES`, 10 000 000 bytes of the UTF-8 text that `serialiseSnapshot` writes (decision 1). Scope `all` is used only when the file stays at or under the limit. A dataset whose full snapshot would be larger uses scope `places`. `snapshot:save` enforces the limit (requirement 11.7). All three New York datasets use scope `places` (task 14.1).

#### Reading

```ts
interface SnapshotFile { name: string; json: unknown }
interface SnapshotStore { list(city: string, datasetKey: string): Promise<SnapshotFile[]> }

memorySnapshotStore(files: Array<SnapshotFile & { city: string }>): SnapshotStore   // browser-safe
fileSnapshotStore(root: string): SnapshotStore                                     // node entry
newestSnapshot(store: SnapshotStore, city: City, mapping: Mapping): Promise<{ snapshot?: Snapshot; name?: string; problems: DriverProblem[] }>
snapshotRows(snapshot: Snapshot, mapping: Mapping, where: Equals[]): RawRow[]
snapshotCovers(snapshot: Snapshot, placeId: string): boolean
searchSnapshot(snapshot: Snapshot, query: SearchQuery): AddressHit[]
classifySnapshotFile(file: SnapshotFile, city: City, mapping: Mapping): SnapshotCheck          // usable, invalid or incompatible; newestSnapshot and snapshot:save share it
```

- `fileSnapshotStore` lists `cities/<city>/snapshots/` files whose name starts with `<datasetKey>.` and ends in `.json`. A file that is not valid JSON is listed with `json: undefined`.
- `newestSnapshot` validates each file with `classifySnapshotFile`. A file is `snapshot-invalid` when it fails the schema, when its name does not match `<datasetKey>.<date of takenAt>.json`, or when its `city` or `datasetKey` differs. It is `snapshot-incompatible` when its `source` differs from the mapping's or its `columns` lack a requested column. Of the rest, the one with the latest `takenAt` wins, compared as instants, and on a tie the greater file name, and then the file the store lists first. Every rejected file is reported, by its name and never with a row value. The result also gives the winning file's name, which the `not-in-snapshot` problem names.
- `snapshotRows` keeps the rows where every `Equals` holds as a portal compares it in a row read (`conditionHolds`): on a column whose snapshot type is `number`, as numbers, and only when the value is a number literal; on any other column, the row's text exactly as stored. It then passes them through the column filter with the mapping's current requested columns and blocked fields. Changed in task 11.5: the design compared with core's `cell`, which trims, and property PA6 found a row whose identifier is stored as `"P4 "`. The portal does not return it for `place_id = 'P4'`, but the trimmed comparison did, so the snapshot gave a record the live read did not.
- `snapshotCovers` is `true` for scope `all`, and for scope `places` when the place ID is listed.
- `searchSnapshot` refuses a query as the adapters do (`validateSearchQuery`), builds the search plan with the snapshot's `types`, keeps the matching rows, reduces them to distinct combinations of the query's columns, and returns the first `limit` in column order: by each column in turn, a missing value first, then numbers, then text by code unit.

Deployed apps read snapshots bundled with each app build as static files, so the live driver works with no back end (decision 2, requirement 10.8). In the browser, the app passes the bundled JSON to `memorySnapshotStore`. In Node.js, `fileSnapshotStore` reads the bundled `cities/<city>/snapshots/` folder. Neither store makes a request. How each app's build bundles the files belongs to the `lease-check` and `inspection-finder` specs. No store in this package reads from S3. Snapshots in S3, such as the snapshot bucket in build-spec section 14.1, belong to the warehouse specs.

#### Making and refreshing a snapshot

```
pnpm snapshot:save --city <key> --dataset <datasetKey> --all
pnpm snapshot:save --city <key> --dataset <datasetKey> --place <placeId> [--place <placeId> ...]
```

`scripts/save-snapshot.ts`:

1. Parses the arguments with zod: exactly one of `--all` or at least one `--place`. The root package lists zod as a development dependency for this.
2. Loads the city with `loadLiveCity` and finds the mapping. Each `--place` must be `{city}:{idScheme}:{value}` with this mapping's `idScheme`.
3. Creates adapters with `BATCH_RETRY` and, when the environment variable `SOCRATA_APP_TOKEN` is set, that token. The token is never printed.
4. Reads the live column list. If a requested column is missing, it stops and names the columns (requirement 11.3).
5. Reads `getDatasetMeta` for `sourceUpdatedAt`, and takes `takenAt` from the clock.
6. Reads the rows with `fetchRows` and a page size of 50 000: once with no conditions for `--all`, or once per place with `idField` equal to the place's value, in place ID order. While reading, it adds up the size of each row as `serialiseSnapshot` writes it (`serialisedRowBytes`: the row's line with its indentation, comma and line feed, a sum never larger than the file), and stops with the size problem of step 9 as soon as the rows alone pass `SNAPSHOT_MAX_BYTES`, so an `--all` read of a large dataset ends early. A `data-changed` read is repeated up to two more times. Any other failure stops the command.
7. Builds the snapshot, with `types` from the column list, and validates it.
8. Searches the snapshot for blocked keys and email addresses with `findKeys` and `findEmails` from `scripts/privacy.ts`. Any finding stops the command, and the message gives the path, never the value. Task 11.4 made `findEmails` linear in the length of a value (`holdsEmail`, with the same matches as `EMAIL_RE`): the regular expression backtracked, and a 10 MB snapshot of 10 000-character values took 39 seconds to check.
9. Serialises the snapshot and measures the text in UTF-8 bytes. Above `SNAPSHOT_MAX_BYTES` it stops and writes nothing. The message says that the snapshot exceeds the 10 MB limit for snapshots committed to Git and gives its size, or the size reached when the read stopped. For `--all` it adds that a larger dataset needs scope `places`, given with `--place` (requirement 11.7, decision 1).
10. Writes the text to `<name>.tmp` in the snapshots folder and renames it to `<name>` (`writeSnapshotFile(root, snapshot)` in the Node entry, which also refuses a snapshot that fails the schema or passes the size limit). A file of the same name, taken the same UTC day, is replaced whatever its scope, because the name holds no scope.
11. Removes the previous snapshot of the same dataset and scope: every other file of the dataset that `newestSnapshot` would not report as `snapshot-invalid` and whose scope kind is the same (requirement 11.5, decision 3). Git history keeps the old files.
12. Prints the path, the number of rows, the size, the files it removed, and the dataset's other snapshot files, which it leaves in place: snapshots of the other scope and files that fail validation.

The command prints no row values and exits with code 1 on any problem. Nothing is written before step 10, so a failure before then leaves existing snapshots unchanged. If step 11 fails, the new file and the older files are all present, and reading still picks the valid snapshot with the latest `takenAt`. To refresh a snapshot, run the command again.

### Live driver (`src/driver.ts`, `src/live-driver.ts`)

```ts
interface DataDriver {
  search(input: SearchInput): Promise<Result<SearchResult>>;
  readPlace(input: ReadPlaceInput): Promise<Result<PlaceReport>>;
}

interface SearchInput { city: string; app: App; text: string; limit: number }
interface ReadPlaceInput { city: string; app: App; placeId: string; match?: Record<string, Equals[]> }   // match: addr: places only

interface PlaceHit { place: Place; match?: Record<string, Equals[]> }    // addr: places only: datasetKey → conditions for its rows
interface SearchResult { hits: PlaceHit[]; datasets: DatasetState[] }

interface PlaceReport {
  place?: Place;
  records: CivicRecord[];
  rejects: Array<Reject & { datasetKey: string }>;
  summary?: Summary;            // absent when no dataset covers the place
  questions: Question[];
  datasets: DatasetState[];     // one per dataset of the app, in datasetKey order
  stale: boolean;
  complete: boolean;            // every dataset covers the place
}

interface DatasetState {
  datasetKey: string;
  read: "live" | "snapshot" | "none";
  covered: boolean;
  loadedAt?: string;
  sourceUpdatedAt?: string;
  stale: boolean;
  snapshotTakenAt?: string;     // set when read is "snapshot": screens show "snapshot from {date}"
  problems: DriverProblem[];
}

type DriverProblemCode =
  | PortalProblem | "not-joined" | "not-in-snapshot" | "no-snapshot" | "snapshot-invalid" | "snapshot-incompatible";
interface DriverProblem { code: DriverProblemCode; message: string; columns?: string[] }

interface LiveCity { city: City; mappings: Mapping[] }
parseLiveCity(cityJson: unknown, mappingJsons: unknown[]): Result<LiveCity>
createLiveDriver(options: {
  cities: LiveCity[];
  snapshots: SnapshotStore;
  adapters?: AdapterContext;    // retry defaults to INTERACTIVE_RETRY
  metadataTtlMs?: number;       // default 900 000
  now?: () => Date;
}): DataDriver
```

`Result`, `City`, `App`, `Place`, `CivicRecord`, `Reject`, `Summary` and `Question` come from core. `SearchInputSchema` and `ReadPlaceInputSchema` validate the inputs (requirement 9.10): `text` of at most 1 000 characters, `limit` from 1 to 50, `placeId` of 1 to 300 characters starting with `{city}:`, in the form `{city}:{scheme}:{value}` with a key as the scheme and a value without control characters that, for a scheme other than `addr`, can be an `Equals` value (at most 200 characters), and `match` only with a place ID in the `addr:` form, with 1 to 10 conditions per dataset. An entry needs at least one condition, because an empty list would read every row of the dataset (settled in task 12.1). The driver then checks, before any request, that each `match` dataset is one of the app's datasets in the city and each column is among that dataset's requested columns, which a static schema cannot know. Invalid input, an unknown city, a city whose `apps` does not list the app, a malformed place ID, or `match` given with a place ID in another form (requirement 9.11) gives a failed `Result` with problems, and no request.

A report link must give `readPlace` the same input: the place ID and, for an `addr:` place, the `match` values of the search hit. Spec 4 (`kit-ui`) decides the URL scheme that carries them (decision 12). A link to an `addr:` place without them reads no dataset, and its report is incomplete.

The live report has no comparison statistic. That statistic needs `place_stats` from the warehouse (build-spec 9.6), so Lease Check hides the comparison when the `warehouse` switch is off, consistent with build-spec sections 14.3 and 9.6 (decision 13). The `lease-check` spec carries this out.

`parseLiveCity` validates the files with `parseCity` and `parseMapping`, and requires each mapping's `city` to equal the city key and each `datasetKey` to appear once. `loadLiveCity(root, key)` in the Node entry reads them with core's `loadCity`. Apps that run in the browser import the JSON files at build time and call `parseLiveCity`.

#### `readPlace`

The place ID is `{city}:{scheme}:{value}`. The datasets are the mappings whose `app` is the requested app, in `datasetKey` order. Datasets are read in parallel.

1. **Join.** If `scheme` is the dataset's `place.idScheme`, the conditions are `idField = value`. Otherwise, if `scheme` is `addr` and `match` has an entry for the dataset, those are the conditions. Otherwise the dataset is `not-joined`: `read: "none"`, `covered: false`, and no request (C23). Datasets are never joined through `officialIds`.
2. **Columns.** `listColumns`, kept by the adapter for 15 minutes. If a requested column is missing, the problem is `schema-drift` with every missing column, and the dataset goes to step 6.
3. **Metadata.** `getDatasetMeta(source, { rowCount: false })`, kept by the driver for 15 minutes per dataset. The driver never uses the row count, so it makes no count request (C48, Bugfix spec `live-driver-row-count`). A failure here is recorded as a problem, and freshness is then measured from the load time. The problem stays on the dataset's state, also when the dataset goes on to step 6.
4. **Rows.** Collect every page of `fetchRows(source, rowQueryFor(mapping, conditions))`. A `data-changed` read is repeated up to two more times; a repeat that succeeds leaves no problem. Any other `PortalError`, or a third `data-changed`, sends the dataset to step 6.
5. **Normalise.** `normaliseBatch` with the city timezone, `loadedAt` set to the time the read started, and the current time. Keep the records whose `placeId` is the requested one, and the rejects of the rows read. The state is `read: "live"`, `covered: true`, and `stale` is `isStale` with `updatedAt`, `loadedAt` and the mapping's `staleAfterDays`.
6. **Snapshot.** `newestSnapshot`. With none usable: `read: "none"`, `covered: false`, and the problems are the portal's problem, `no-snapshot` and any rejected files. With one whose scope does not cover the place: `read: "snapshot"`, `covered: false`, `snapshotTakenAt`, `not-in-snapshot` naming the file, and no records or rejects. In each case the problems also hold every rejected snapshot file. Otherwise normalise `snapshotRows` with `takenAt` as `loadedAt`, keep the place's records, and set `read: "snapshot"`, `covered: true`, `snapshotTakenAt`, and `stale` from the snapshot's `sourceUpdatedAt` and `takenAt`.

Then:

- `place` merges the places with the requested ID from every covered dataset in `datasetKey` order. Each field comes from the first dataset that has it, and `officialIds` are merged by name in the same way.
- `records` and `rejects` are concatenated in `datasetKey` order.
- `summary` is `summarise(placeId, records, { dataLoadedAt, stale })`, where `dataLoadedAt` is the earliest `loadedAt` of the covered datasets. It is absent when no dataset covers the place.
- `questions` is `questionsFor(place, records, { timezone, now })` when there is a place, and empty otherwise.
- `complete` is `true` only when every dataset covers the place (requirement 9.6), and `false` when the app has no dataset in the city, so that an empty report never says that no records were found. `stale` is `anyStale` over the covered datasets.

#### `search`

1. If the cleaned text is empty, return no hits and no dataset states.
2. For each dataset of the app, in parallel: check the columns as in `readPlace`, then `searchAddresses(source, searchQueryFor(mapping, text, limit))`. Search reads no dataset metadata, so a live state has no `sourceUpdatedAt` and its `stale` is measured from the load time. On any problem, use `searchSnapshot` on the newest snapshot. A dataset read from a snapshot with scope `places` has `covered: false`, because only part of it was searched.
3. Normalise each hit row on its own with `normaliseBatch`, and take its place. Core builds places from rows that it rejects (C11), so a place comes out although a hit row has no record fields. The rejects of hit rows are discarded, because hit rows are lists of place columns, not records.
4. A hit whose place ID uses the `addr:` form gets a `match` entry for its dataset: an `Equals` for each present column of the address reference, `locality` and `postcode`, taken from the hit row as the portal sent it (text unchanged, numbers written out), so that a portal selects the same rows. A hit whose values cannot be `Equals` values, or that would need more than 10, gives no conditions. When several hits of one dataset give the same place, the conditions of the first hit that gives any are kept. Other hits have no `match`, because their place ID alone reads every dataset with the same scheme (C23).
5. Places are merged by place ID in `datasetKey` order, joining their `match` entries, and the first `limit` are returned.

The driver writes no logs. Every `DriverProblem` message comes from a `PortalError` message or names a file, so it holds no row values.

## Data models

### Recorded fixtures

Each recorded response is one file:

```json
{
  "recordedAt": "2026-11-24T06:00:00.000Z",
  "mapping": "cities/nyc/restaurant-inspections.mapping.json",
  "request": { "method": "GET", "url": "https://data.cityofnewyork.us/resource/43nn-pn8j.json?%24select=…" },
  "response": { "status": 200, "headers": { "content-type": "application/json;charset=utf-8", "last-modified": "Mon, 23 Nov 2026 23:09:46 GMT" }, "body": [] }
}
```

- `mapping` is the path, from the repository root, of the mapping whose blocked fields apply. A recording made by a column-list entry (decision 18) carries that entry's `blockedFields` in place of `mapping`, in the same position. A recording has exactly one of the two.
- Only the `content-type`, `last-modified` and `retry-after` headers are kept.
- Metadata bodies keep only the keys the adapters read: Socrata columns `fieldName`, `name`, `dataTypeName`; Socrata view `rowsUpdatedAt`; CKAN `result.fields` (`id`, `type`, `info.label`), `total`, `limit` and `total_was_estimated`; CKAN `resource_show` `result.last_modified`; ArcGIS layer `name`, `type`, `maxRecordCount`, `objectIdField`, `advancedQueryCapabilities.supportsPagination` and `supportsDistinct`, `editingInfo.lastEditDate`, `dateFieldsTimeReference` and `fields` (`name`, `type`, `alias`).
- Row bodies are kept as received. The recorder refuses a row key outside the requested columns and the row identifier.

`skeleton/adapters/test/fixtures/plan.json` lists what to record: a name, the mapping, the operation and its arguments. `pnpm fixtures:record` runs each entry through `createAdapters` with `BATCH_RETRY` and a recording `fetch`, reduces the bodies, and writes `test/fixtures/<portal>/<name>.<n>.json`, where `n` counts the requests of one entry. It writes nothing for an entry whose bodies hold a blocked key (compared without case), an email address, or an app token in the URL. It prints only file names, statuses and row counts.

Details of the recorder, settled in task 5.1:

- `plan.json` is `{ "entries": [...] }`. Each entry has `name` (lower-case letters and digits joined by single hyphens, unique), `mapping`, `operation` (`listColumns`, `getDatasetMeta`, `fetchRows` or `searchAddresses`) and, when a read must go to a dataset or layer that does not exist, `source`, a source block that replaces the mapping's. `fetchRows` takes `where`, `pageSize` and `columns`, a list that replaces the mapping's requested columns for a read that names a column the dataset lacks. `searchAddresses` takes `text` and `limit`. The queries are built with `rowQueryFor` and `searchQueryFor`.
- A column-list entry (decision 18) is `{ "name", "operation": "listColumns", "source", "blockedFields" }` and names no mapping. `source` must pass core's `SourceSchema`. `blockedFields` holds the columns that the recorder treats as blocked for the entry, compared without case as for a mapping, and its row keys may only be the row identifiers. An entry that has both `mapping` and `blockedFields`, or `blockedFields` with another operation, is refused by the plan schema. After the test mapping is written from the recorded column names, the entry stays in `plan.json` so that the column list can be recorded again, and a unit test checks that its `blockedFields` equal the mapping's.
- `pnpm fixtures:record --entry <name>`, repeated, records only the named entries, so that tasks 7.2 and 8.2 can record a column list before any rows. Recording an entry first removes that entry's earlier files, so the files on disk are exactly the requests just made. The recorder sends no app token.
- What the reductions read is chosen by the URL path, never by `source.portal`: `/api/views/{id}/columns.json`, `/api/views/{id}.json`, `/resource/{id}.json` (a count when `$select` is `count(*) AS n`), `/api/3/action/resource_show`, `/api/3/action/datastore_search` and `datastore_search_sql`, `/FeatureServer/{n}` and `/FeatureServer/{n}/query`. A CKAN DataStore response keeps `success` and, of `result`, the reduced `fields`, `records` as received, `total`, `limit` and `total_was_estimated`. An error body (HTTP 400 and up, or a top-level `error` object) is kept as received, because the adapters read it.
- It also writes nothing for an entry when: the mapping cannot be read or fails the schema; a request got no response; a body is not JSON or does not have the shape its reduction expects; a request goes to an endpoint it cannot reduce; the operation throws something other than `PortalError`; or the operation made no request. A `PortalError` after requests that all got responses is a recorded outcome, such as the HTTP 404 read, and is printed by its code and status.
- A row key is allowed when it is one of the query's columns, `:id`, `_id`, or the `objectIdField` of a layer document recorded in the same entry.
- A URL carries a token when a query parameter's name contains `token`, without regard to case.
- `FixtureSchema` is exported from `scripts/record-fixtures.ts`, and `test/fake-fetch.ts` uses it. The blocked-key and email checks are `findKeys` and `findEmails` from `scripts/privacy.ts`, as for `snapshot:save`.
- Until tasks 6.1, 7.1 and 8.1 registered their adapters, `createAdapters().for(source)` threw `unsupported` for a portal type with no adapter, so the recorder refused such an entry with "made no request". Task 9.1 removed that branch: every portal type now has its adapter. The recorder's unit tests run it against the fake portals through small scripted adapters defined in the test, and one test runs it through `createAdapters` for all three types.

The privacy check (`checkAdapterFixtures` in `scripts/privacy.ts`, task 5.2) reads `skeleton/adapters/test/fixtures/` in three parts: the test mappings in `mappings/`, each of which must pass the schema, with each `<name>.columns.json` checked against `<name>.mapping.json` beside it; `plan.json`, whose entries must name a mapping that passes the schema, must not name its blocked fields and must hold no email address; and every other file, a recording, which must name a mapping that passes the schema, hold no blocked key and no email address, and have a URL that neither names a blocked field nor carries a token parameter. For a column-list entry and its recordings (decision 18), the entry's own `blockedFields` take the place of the mapping's in every one of these checks. The check reports an entry or recording that names both a mapping and `blockedFields`, one whose `blockedFields` is not a list of column names, and an entry with `blockedFields` that is not a `listColumns` entry with a valid source block.

The fixture set:

| Folder | Dataset and mapping | Entries |
|---|---|---|
| `socrata/` | New York `43nn-pn8j`, `cities/nyc/restaurant-inspections.mapping.json` | `listColumns`; `getDatasetMeta`; `fetchRows` for one `camis` from the saved sample with at least five rows, page size 2; `searchAddresses` for a house number and street and for a trade-name prefix; a read naming the column `no_such_column` (HTTP 400); a read of the dataset `zzzz-zzzz` (HTTP 404) |
| `socrata/` | New York `wvxf-dwi5`, `cities/nyc/housing-violations.mapping.json` | `fetchRows` for `buildingid` 376108, a number column; `searchAddresses` for `413 CENTRAL PARK` |
| `ckan/` | Boston `800a2663-1d6a-46e7-9356-bedb70f5332c`, `test/fixtures/mappings/boston-building-violations.mapping.json` | `listColumns`, recorded first with a column-list entry (decision 18); `getDatasetMeta`; `fetchRows` for one `sam_id` with at least five rows, page size 2; `searchAddresses` for a house number and street; a read naming `no_such_field` (HTTP 409); a read of an unknown resource (HTTP 404) |
| `arcgis/` | Detroit Blight Tickets layer 0, `test/fixtures/mappings/detroit-blight-tickets.mapping.json` | `listColumns`, recorded first with a column-list entry (decision 18); `getDatasetMeta`; `fetchRows` for one `parcel_id` with at least five tickets, page size 2, with a second condition on the parcel's `neighborhood`; `searchAddresses` for an address prefix; a read naming `no_such_field` (HTTP 200 with an error); layer 9 (HTTP 200 with an error). Recorded in task 8.2 (V53): `parcel_id` has no index on the layer, and a read by `parcel_id` alone scanned the layer for 39 to 55 seconds or ended at the layer's time limit, so the row read adds the indexed `neighborhood`. The address search could not be recorded with hits: on four attempts it ended at the time limit with an error object, which is what its recording holds. Hits are tested with the fake ArcGIS portal. |

Throttling and server errors cannot be recorded responsibly. Tests build them from the documented shapes (V4, V17, V31, V40) and say so in the test name.

### Test mappings

`test/fixtures/mappings/` holds two mappings that exist only for adapter tests. They are not cities: adding Boston and Detroit belongs to `add-a-city`. `kit-core` reads Boston's date forms since C27 (decision 20). Adding Detroit's restaurants needs a way to combine the establishments layer with the inspections and violations tables, decided when Detroit is added (decision 5).

- `boston-building-violations.mapping.json`: city `boston`, the CKAN source for resource `800a2663-…`, and columns from the recorded column list, which is saved beside it as `boston-building-violations.columns.json`. It blocks `contact_addr1`, `contact_addr2`, `contact_city`, `contact_state` and `contact_zip`, which hold a contact's address, and the free-text `description` (V27). The choices written in task 7.2 (V51, V52): dataset key `building-violations`; landing page `https://data.boston.gov/dataset/building-and-property-violations1`; place scheme `sam` from `sam_id`; record ID the join of `case_no` and `code` with `|` (the dataset holds 19 rows that repeat a pair, which the normaliser rejects as `duplicate`); event date `status_dttm`; address the join of `violation_stno`, `violation_street` and `violation_suffix`, with `violation_city`, `violation_zip`, `latitude` and `longitude`; status from `status`, `Open` open and `Closed` closed; category `code`, because the mapping maps no description; severity rule `none`, because the dataset publishes no severity; first year 2009; daily updates with `staleAfterDays` 7. It has no `recordUrlTemplate`, because no per-record page was verified.
- `detroit-blight-tickets.mapping.json`: city `detroit`, the ArcGIS source for the Blight Tickets layer 0, with its column list saved beside it as `detroit-blight-tickets.columns.json`. It blocks `inspector_name` and every `property_owner_` column (V43; the recorded list has exactly the ten V43 names). Tickets are issued to property owners (section 7.3). It also blocks `ordinance_description`, a free-text column the tests do not need, and `zip_code`, which the layer describes as the zip code where the ticket was mailed, so it may hold an owner's mailing address (V53, found by the `privacy-reviewer` agent in task 8.4). The choices written in task 8.2 (V53): dataset key `blight-tickets`; landing page `https://data.detroitmi.gov/datasets/9ce72b42872844bdbe272c607224e3b3` (V44); place scheme `parcel` from `parcel_id`; record ID `ticket_id`, unique on the layer; event date `ticket_issued_date` (`esriFieldTypeDateOnly`); address `address`, the address where the violation occurred, with `neighborhood`, `latitude` and `longitude`, and no postcode; category `ordinance_law`, because the mapping maps no description; no status field, because no column states whether a ticket is open or closed, so every record is `other`; severity rule `none`; first year 2005; daily updates with `staleAfterDays` 7. It has no `recordUrlTemplate`, because no per-record page was verified. It maps no `esriFieldTypeDate` column, so tests show milliseconds passing through with the fake ArcGIS portal.

Each mapping's other choices (place identifier, dates, status and severity rules) are written in task 7.2 and 8.2 from the recorded column lists, never from memory.

## Error handling

- Adapters throw `PortalError` and nothing else. Invalid queries are refused before any request (`invalid-query`).
- The live driver never throws for portal problems. Each becomes a `DriverProblem` on its dataset, and the dataset falls back to its snapshot. Invalid input gives a failed `Result`. Programmer errors, such as an invalid mapping passed directly to the driver, throw, as in `kit-core`.
- `snapshot:save` and `fixtures:record` print problems and exit with code 1. They write nothing for a failed dataset or entry.
- Nothing in this package writes logs. Errors and problems never hold row values, search text, query strings or the app token (requirement 4.4).

## Testing strategy

- **No network in `pnpm verify`.** `test/fake-fetch.ts` loads recorded fixtures and answers a request only when its method, origin, path and query parameters (as a multiset) match a recording. Any other request fails the test and names the request's endpoint. A recording that carries an app token, and a request that carries one when the test set none, fail the test.
- **Dialect parsers.** `test/dialects.ts` parses exactly the grammar the builders emit: Socrata `$where`, CKAN SQL (with CKAN's rule that a backslash before a quote is an error, V31) and ArcGIS `where`. It returns a `PlanNode` tree or an error.
- **Fake portals.** `test/fake-portals.ts` serves a generated table as each real portal would, from the verified facts: Socrata sends every value as text and leaves out empty values (V18); CKAN sends typed JSON with `null`, and dates in the two forms read live from Boston (V32, decision 19), `2026-11-19 14:25:05` and `2018-03-20 14:54:25+00`, which the recorded Boston rows also show (V52); ArcGIS sends strings, numbers, `YYYY-MM-DD` for date-only fields and milliseconds for dates (V39). Each fake parses requests with the dialect parsers, evaluates conditions with `evaluatePlan`, orders by its row identifier, applies its page cap, reports its last page in its own way, carries a dataset version, and can inject status codes, `Retry-After` headers, malformed bodies, repeated rows and changes between requests. The ArcGIS fake states UTC as its date time reference in the form read from Detroit's live layer document (V47), and can leave it out or state another. Where no verified fact fixes a detail of a fake (for example the wording of an error message, the time zone of a CKAN date without a zone, or the CKAN fake typing its date columns `timestamp` although Boston publishes its dates in `text` columns), the code marks it "fake:", and no test treats it as a fact about a portal. `kit-core` reads both forms back to the same local date (C27, decision 20), so rows from the CKAN fake normalise like rows from the other fakes.
- **Generators** (`test/arbitraries.ts`): logical tables with text, number, date and empty values; mappings over them that differ only in `source`; row queries and search queries; adversarial text (quotes, backslashes, `%`, `_`, `;`, `--`, `/*`, parentheses, `OR 1=1`, `&`, `#`, `=`, newlines, emoji, combining marks, and strings of up to 1 000 characters); and blocked fields holding generated person-like names, phone numbers and email addresses.
- **Unit tests** for each adapter use the recorded fixtures. They cover every operation, paging over three pages, the metadata reductions, every error mapping and the token header. Records normalised from the Socrata and ArcGIS fixtures pass `CivicRecordSchema` and `PlaceSchema`. Records normalised from the Boston fixtures pass `CivicRecordSchema` and `PlaceSchema` too, with no `invalid-date` rejects (decision 20). The CKAN test also reads `last_modified` as UTC from the recorded `resource_show` response (decision 8). The ArcGIS tests refuse a layer whose recorded document is changed to drop or alter its UTC time reference, and say so in the test name (decision 15).
- **Live driver tests** use the New York fixtures, so the two Lease Check datasets join on `hpd-building`. They cover a portal that is down, a drifted column list, a place outside the snapshot's scope, no snapshot, a stale dataset, a `data-changed` read, an `addr:` place read through `match`, and `match` given with a place ID in another form, refused before any request.
- **Privacy check.** `scripts/privacy.ts` also walks `skeleton/adapters/test/fixtures/`. Every fixture must name a mapping that passes the schema, or carry the `blockedFields` of its column-list entry (decision 18). Its body must hold no blocked key and no email address, its URL must not name a blocked field or carry a token parameter, and each saved column list is checked with the existing personal-looking and free-text rules against its mapping's `blockedFields` and `privacyReview`. The `privacy-check` hook's matcher gains `skeleton/adapters`.
- **Live smoke test.** `pnpm test:live` runs `vitest --run --config skeleton/adapters/vitest.live.config.ts`. The root `vitest.config.ts` lists only `skeleton/*/vitest.config.ts`, so `pnpm verify` never picks it up. For the three New York datasets, both Boston resources and the Detroit layers, it checks that `listColumns` answers and holds every requested column of the matching mapping, that `getDatasetMeta` gives `updatedAt` and `rowCount` (so each Detroit layer still states UTC as its date time reference), that a two-page read returns distinct row identifiers and only requested keys, that `searchAddresses` answers without error for `O'HARA`, for `100% \ _ ' OR 1=1 --` and for a 300-character string, and that each recorded fixture's live response still passes the adapter's response schema. It has no skipped tests: if a portal is down, the command fails, and that is what it is for. It is not part of CI, because a portal outage would block unrelated pull requests. Run it before recording fixtures and before saving snapshots. Settled in task 13:
  - Requests go out one at a time, with `BATCH_RETRY`, because the test checks the portals' answers, not the live driver's waiting time. `vitest.live.config.ts` sets its own root, runs files one at a time, refuses `.only` and allows each test 15 minutes, more than six batch attempts of 120 seconds and the waits between them.
  - The two-page read asks for pages of 2 rows and stops after the second page. A `data-changed` read is made again up to two more times, as in the live driver. The adapter removes the row identifiers, so the test reads them from the responses, taking the last response for each offset, because CKAN and ArcGIS reads request the first page twice.
  - The reads use the matching mapping's requested columns. Boston's food inspections and Detroit's restaurant layer and tables have no mapping yet, so their reads ask for verified columns that hold no personal data: `result` and `resultdttm` for Boston, `establishment_id` for Detroit (V32, V37, V55). Their person columns (V27, V43) are passed as blocked fields.
  - Only datasets whose mapping has an address or trade-name reference are searched: the three New York datasets and Boston's building violations. Detroit is never searched live, and its row read is narrowed by the indexed `neighborhood` (decision 21).
  - "Each recorded fixture's live response still passes the adapter's response schema" is checked per plan entry: each entry of `plan.json` except `detroit-blight-search` (decision 21) runs once through the fake `fetch` with its recordings and once live, and both must end the same way, without error or with the same problem code. A response that failed a schema would end as `malformed`.
  - `test/live-smoke.test.ts`, part of `pnpm verify` and offline, checks that `pnpm test:live` has its own command, that no project of the default test run includes `live/`, and that the live file has no skipped test and its configuration refuses `.only` (requirement 12.4). Added in task 16.
- **Property tests** use fast-check with at least 200 runs each, one test file per property, named after it.

## Correctness properties

| ID | Property | Build-spec 16.2 | Requirements |
|---|---|---|---|
| PA1 | Query safety. For any search text and search query shape, and any `Equals` values: the cleaned text uses only the allowed alphabet and has at most 100 characters; each portal's request has exactly the expected parameter names; its `$where`, SQL or `where` parses with the dialect parser back to the plan or conditions it was built from; every literal decodes to the intended value; LIKE patterns hold no `%` except the last character, no `_` and no backslash; no column outside the query and no blocked field is named; and text that cleans to nothing makes no request. | 5 | 3.2, 3.3, 3.4, 6.1–6.6 |
| PA2 | Paging returns each row once. For any table, page size, portal cap and filter, served by each fake portal, collecting `fetchRows` gives every matching row exactly once in row-identifier order. With changes injected between requests, the read either fails with `data-changed` or returns every matching row of one dataset version exactly once; it never completes with a missing or repeated row. With a repeated identifier injected, it fails with `paging-inconsistent`. | 7 | 5.1–5.5 |
| PA3 | The same shape from every portal. For any table and mapping, the three fake portals give rows with the same keys; `normaliseBatch` gives deep-equal records and places, and rejects with the same positions and reasons; and `listColumns` gives the same columns. | 9 | 13.1–13.3, 7.1 |
| PA4 | Blocked fields never pass the adapter. For any table whose blocked and unrequested columns hold generated person-like values, no request names a blocked field, and no row, search hit, error message or built snapshot holds a blocked key, or a blocked value that is not also in a requested column. | 11 (adapter half) | 3.1, 3.2, 4.1–4.4, 11.3 |
| PA5 | Retries stay within their limits. For any policy and any sequence of outcomes, attempts never exceed `maxAttempts`; each wait is a `Retry-After` within `maxRetryAfterMs` or at most `min(maxDelayMs, baseDelayMs × 2^(n−1))`; a `Retry-After` above the limit stops at once with `throttled`; outcomes that are not retried make one attempt; and the final problem matches the last outcome. | — | 8.1–8.4 |
| PA6 | A snapshot gives the same report. For any table and place, the rows a live read returned, saved with `buildSnapshot` and `serialiseSnapshot` and read back through the live driver with the portal down, give the same records and place as the live read, when `takenAt` equals the live load time. Serialising twice gives the same bytes. | 11 (snapshots) | 10.1, 10.3, 11.1, 11.6 |
| PA7 | The newest valid snapshot wins. For any set of snapshot files, some invalid, some incompatible and some badly named, `newestSnapshot` returns the valid, compatible snapshot with the latest `takenAt`, breaking ties by file name, and reports every other file it rejected. | — | 10.2, 10.5 |
| PA8 | Fallback is total and honest. For any combination of dataset outcomes (success, each portal problem, drift, repeated `data-changed`) and snapshot states (none, invalid, incompatible, scope `all`, scope `places` with or without the place), each dataset ends with exactly one `read` value; `covered` is true exactly when the dataset was read live or from a snapshot that covers the place; `complete` is true exactly when every dataset is covered; no record comes from a dataset that is not covered; and `snapshotTakenAt` is set exactly when `read` is `snapshot`. | — | 9.5–9.8, 10.1, 10.4, 10.6 |

PA4, together with `kit-core`'s P9 and P10, proves build-spec property 11 for the adapter and normaliser steps. The privacy check proves it for saved fixtures and snapshots. PA4's snapshot part needs `buildSnapshot`, so task 10.4 covers requests, rows, search hits, metadata, error messages and normalised output, and task 11.1 adds built snapshots to the same property.

## Decisions

Task 15 writes each of these as a record in `docs/decisions/`:

1. Changes C16 to C27 to the build specification and kit-core, the live driver living in `skeleton/adapters`, and decisions 4, 5, 7, 8, 11, 12, 13 and 15 to 22 below (`docs/decisions/005`).
2. Search on mapped columns only: exact house number plus street prefix, no full-text search, and CKAN search through SQL, with decisions 9, 10 and 14 below (`006`).
3. The snapshot format, its two scopes, the rule that a place outside a snapshot is "not covered", never "no records", and decisions 1, 2, 3 and 23 below (`007`).
4. The interactive and batch retry policies and their limits, with decision 6 below (`008`).

C27 and decisions 16 to 23 came after this list was first written. Task 15 placed them in records 005 and 007 as shown.

## Verified facts

Every API parameter, limit, identifier and behaviour this design depends on, with where it was read and when. Every time is on 2026-11-24 (UTC). Documentation pages were re-read at the times shown. Live requests to New York and Detroit printed no row values except identifiers and dates. Requests to Detroit never named an owner or inspector column.

| # | Fact | Source | Checked (UTC) |
|---|---|---|---|
| V1 | SODA 2 query parameters `$select`, `$where`, `$order`, `$group`, `$having`, `$limit`, `$offset`, `$q`, `$query`. `$limit` defaults to 1 000, with a maximum of 50 000 on 2.0 endpoints and no maximum on 2.1. `$offset` defaults to 0. Order is unspecified without `$order`. The current site documents SODA 3, so this is the archived SODA 2 page. | https://web.archive.org/web/20240614220616/https://dev.socrata.com/docs/queries/ | 2026-11-24T03:51:55Z |
| V2 | Results are not implicitly ordered. When paging, provide `$order`, at a minimum `$order=:id`, for a stable order. | https://web.archive.org/web/20240601182625/https://dev.socrata.com/docs/paging.html and https://dev.socrata.com/docs/queries/order.html | 03:51:56Z, 03:51:57Z |
| V3 | Version 2.0 endpoints have a maximum `$limit` of 50 000; 2.1 and 3.0 have none. `OFFSET` is indexed from 0. | https://dev.socrata.com/docs/queries/limit.html, https://dev.socrata.com/docs/queries/offset.html | 03:51:56Z, 03:51:57Z |
| V4 | Response codes: 202 means retry and expect 200 later; 400 malformed request; 404 not found; 429 rate limited; 500 server error. Headers include `Last-Modified` (when the dataset behind the request was updated), `Access-Control-Allow-Origin: *` and `X-SODA2-Fields`. | https://dev.socrata.com/docs/response-codes | 03:51:57Z |
| V5 | The app token goes in the `X-App-Token` header for SODA 2.x and 3.0, which is preferred. Without a token, requests are throttled by IP address. A throttled request receives status 429. | https://dev.socrata.com/docs/app-tokens.html | 03:51:57Z |
| V6 | Socrata supports CORS. Authentication is dropped on CORS requests, so they read public datasets only. | https://dev.socrata.com/docs/cors-and-jsonp | 03:51:57Z |
| V7 | String literals use single quotes; a single quote inside is doubled. On 2.1 and 3.0 text comparison is case-sensitive; use `upper()`. `upper()` and `starts_with()` work on 2.1 and 3.0. | https://dev.socrata.com/docs/datatypes/text, https://dev.socrata.com/docs/functions/upper, https://dev.socrata.com/docs/functions/starts_with | 03:51:57Z |
| V8 | `$q` uses a full-text index that spans all of the fields of the dataset. | https://web.archive.org/web/20240420233528/https://dev.socrata.com/docs/queries/q.html, https://dev.socrata.com/docs/queries/search.html | 03:51:56Z, 03:51:57Z |
| V9 | SODA 3 uses `/api/v3/views/{id}/query.json` and requires a signed-in user or an app token for every query. A 2.0 endpoint sends `X-SODA2-Legacy-Types: true`. | https://dev.socrata.com/docs/endpoints.html, https://dev.socrata.com/docs/queries/ | 03:51:57Z |
| V10 | `/resource/{id}.json` answered HTTP 200 for `wvxf-dwi5`, `ygpa-z7cr` and `43nn-pn8j` with `$select`, `$order`, `$limit` and `$offset`, with `Access-Control-Allow-Origin: *`, a `Last-Modified` header, and no `X-SODA2-Legacy-Types` header (so 2.1). | https://data.cityofnewyork.us/resource/{id}.json | 2026-11-24T03:27:06Z to 03:27:07Z |
| V11 | `/api/views/{id}.json` gives `rowsUpdatedAt` in whole seconds: 1795449861 (2026-11-23T16:04:21Z) for `wvxf-dwi5`, 1795446531 (2026-11-23T15:08:51Z) for `ygpa-z7cr`, 1795475166 (2026-11-23T23:06:06Z) for `43nn-pn8j`. dev.socrata.com does not describe this endpoint. | https://data.cityofnewyork.us/api/views/{id}.json | 03:27:06Z to 03:27:07Z |
| V12 | `/api/views/{id}/columns.json` answered for all three datasets (41, 33 and 31 columns). Each column carries `cachedContents` with `top`, `largest` and `smallest`: 20 `top` entries for the blocked `phone` column. The view document carries `owner`, `tableAuthor` and `columns`. | https://data.cityofnewyork.us/api/views/43nn-pn8j/columns.json, …/43nn-pn8j.json | 03:27:06Z, 03:46:05Z |
| V13 | Text comparison is case-sensitive: `boro = 'manhattan'` counts 0, `boro = 'Manhattan'` 109 578, `upper(boro) = 'MANHATTAN'` 109 578. | https://data.cityofnewyork.us/resource/43nn-pn8j.json | 03:27:34Z to 03:27:39Z |
| V14 | A doubled quote (`'%JOE''S%'`) is accepted (200), an undoubled one is refused (400). A literal ending in a backslash closes normally, so the backslash is not an escape. | https://data.cityofnewyork.us/resource/43nn-pn8j.json | 03:27:12Z, 03:57:19Z to 03:57:20Z |
| V15 | `$order=:id` works, and `:id` appears in the response only when selected. Percent-encoded names such as `%24select` are accepted. `$select=count(*) AS n` returns `[{"n":"296232"}]` for `43nn-pn8j`. | https://data.cityofnewyork.us/resource/43nn-pn8j.json | 03:27:20Z, 03:39:38Z, 03:54:45Z |
| V16 | A preflight `OPTIONS` request asking for the header `x-app-token` is answered 200 with `Access-Control-Allow-Origin: *` and `Access-Control-Allow-Headers: x-app-token`. | https://data.cityofnewyork.us/resource/43nn-pn8j.json | 03:27:20Z |
| V17 | Error bodies: HTTP 400 `{"errorCode":"query.soql.no-such-column","data":{"column":"no_such_column",…}}`; HTTP 404 `{"code":"dataset.missing","error":true,…}`. | https://data.cityofnewyork.us/resource/… | 03:45:05Z to 03:45:08Z |
| V18 | Socrata rows hold every value as a JSON string and leave empty values out. The saved samples hold only strings and no `null`: `housing-violations` 42 rows with 30 to 37 of 41 columns, `housing-complaints` 42 rows with 27 to 32 of 33, `restaurant-inspections` 35 rows with 17 to 25 of 31. Blocked columns were never requested. | `cities/nyc/fixtures/*.sample.json`, saved from the live portal on 2026-11-23 | 04:07:50Z on 2026-11-24 (files read) |
| V19 | Speed on `wvxf-dwi5`: a contains search on two columns timed out after 120 s; `upper(housenumber) = '413' AND starts_with(upper(streetname), 'CENTRAL PARK')` with `$group` took 362 ms; `starts_with` on both columns took 10.4 s; `starts_with` on the joined text timed out after 60 s; `buildingid = '376108'` took 132 ms and `buildingid = 376108` took 6.4 s. On `43nn-pn8j`, a trade-name or address `starts_with` took 248 ms. | https://data.cityofnewyork.us/resource/… | 03:39:31Z to 03:41:30Z |
| V20 | CKAN 2.9 `datastore_search` parameters: `resource_id`, `filters`, `q` (text searches all fields on each row; an object searches the named fields), `distinct`, `plain`, `language`, `limit` (default 100, upper limit 32 000 unless `ckan.datastore.search.rows_max` says otherwise), `offset`, `fields`, `sort`, `include_total`, `total_estimation_threshold`, `records_format`. Results: `fields`, `offset`, `limit` (set to `rows_max` when the request was above it), `filters`, `total`, `total_was_estimated`, `records`. | https://docs.ckan.org/en/2.9/maintaining/datastore.html | 03:51:58Z |
| V21 | `datastore_search_sql` takes one SQL `SELECT`, returns at most 32 000 rows unless `rows_max` says otherwise, sets `records_truncated` when cut, and is unavailable when `ckan.datastore.sqlsearch.enabled` is false. The latest documentation says it is not available by default. | https://docs.ckan.org/en/2.9/maintaining/datastore.html, https://docs.ckan.org/en/latest/maintaining/datastore.html | 03:51:58Z |
| V22 | In CKAN 2.9 a resource's `metadata_modified` defaults to `datetime.datetime.utcnow`; `last_modified` has no default. | https://raw.githubusercontent.com/ckan/ckan/2.9/ckan/model/resource.py | 03:51:58Z |
| V23 | data.boston.gov runs CKAN 2.9.11 (`status_show`). | https://data.boston.gov/api/3/action/status_show | 03:31:54Z |
| V24 | "Building and Property Violations" is package `building-and-property-violations1`. Its DataStore resource is `800a2663-1d6a-46e7-9356-bedb70f5332c` (CSV, `datastore_active` true), `last_modified` 2026-11-22T18:27:09.369247 and `metadata_modified` 2026-11-22T18:27:09.393462. Update frequency `R/P1D`, licence PDDL, 17 524 rows. A second resource, `93042b58-2de4-4ba0-804c-1df7efe5a7ad`, is the data dictionary (XLSX). | https://data.boston.gov/api/3/action/package_show?id=building-and-property-violations1 | 03:32:15Z, 03:32:39Z |
| V25 | "Food Establishment Inspections" is package `food-establishment-inspections`. Its DataStore resource is `4582bec6-2b4f-4f9e-bc55-cbaa73117f4c`, `last_modified` 2026-11-22T18:27:09.311488, update frequency `R/P1D`, 909 750 rows. Its description ends "This is a legacy dataset containing records of individual inspections and results." A second resource, `a1d30fd7-6b66-485a-8c05-00318634c012`, is the data dictionary (XLSX). | https://data.boston.gov/api/3/action/package_show?id=food-establishment-inspections | 03:32:15Z, 03:32:38Z, 03:32:39Z |
| V26 | The food dataset is still updated: its latest `resultdttm` is `2026-11-19 17:52:12+00`. The latest violation `status_dttm` is `2026-11-19 14:25:05`. | https://data.boston.gov/api/3/action/datastore_search_sql?sql=SELECT%20max(status_dttm)%20AS%20latest%2C%20min(status_dttm)%20AS%20earliest%20FROM%20%22800a2663-1d6a-46e7-9356-bedb70f5332c%22 and the same for `resultdttm` on `4582bec6-2b4f-4f9e-bc55-cbaa73117f4c` | 03:33:01Z |
| V27 | Column names (no values read). Building violations: `contact_addr1`, `contact_addr2`, `contact_city`, `contact_state`, `contact_zip` hold a contact's address; `description` is free text; `sam_id` is the property identifier. Food inspections: `legalowner`, `namelast` and `namefirst` can hold a person's name; `comments` is free text. Every column of both is `text` except `_id` (`int`). | https://data.boston.gov/api/3/action/datastore_search?resource_id=800a2663-1d6a-46e7-9356-bedb70f5332c&limit=0 and https://data.boston.gov/api/3/action/datastore_search?resource_id=4582bec6-2b4f-4f9e-bc55-cbaa73117f4c&limit=0 | 03:32:39Z |
| V28 | `datastore_search_sql` is enabled on data.boston.gov: `SELECT "_id" FROM "800a2663-…" LIMIT 1` returned `success: true` with `Access-Control-Allow-Origin: *`. | https://data.boston.gov/api/3/action/datastore_search_sql | 03:32:39Z |
| V29 | `datastore_search` answers with `Access-Control-Allow-Origin: *`. A preflight for `POST` with `Content-Type` is allowed. | https://data.boston.gov/api/3/action/datastore_search | 03:32:39Z |
| V30 | `datastore_search` results include `_links` (`start`, `next`), `total` and `total_was_estimated`. Asking for `limit=40000` returned `limit: 32000`. `include_total=false` leaves `total` out. `filters` accepts `"5"` and `5` for the integer `_id`; exact filters on a text column, `distinct`, and `q` as an object with `plain=false` all answered. | https://data.boston.gov/api/3/action/datastore_search | 03:32:39Z to 03:33:01Z, 03:50:01Z |
| V31 | Errors: an unknown field gives HTTP 409 `{"error":{"fields":["invalid value \"no_such_field\""],"__type":"Validation Error"},"success":false}`; an unknown resource gives HTTP 404 `"__type": "Not Found Error"`. SQL with a literal ending in a backslash gives HTTP 409 "Query is not a single statement.", so the backslash escapes the quote. One SQL request using `nullif()` was refused with HTTP 403. `concat_ws()`, `upper()`, `LIKE`, `SELECT DISTINCT`, double-quoted identifiers, `ORDER BY`, `LIMIT` and a numeric literal all answered; SQL results report `int4` for `_id`. | https://data.boston.gov/api/3/action/… | 03:41:41Z, 03:45:04Z to 03:45:05Z, 03:57:30Z |
| V32 | Boston's dates are text: `2026-11-19 14:25:05` (violations) and `2018-03-20 14:54:25+00` (food). | https://data.boston.gov/api/3/action/datastore_search?resource_id=800a2663-1d6a-46e7-9356-bedb70f5332c&fields=_id,status_dttm,status&sort=_id&limit=3 and https://data.boston.gov/api/3/action/datastore_search?resource_id=4582bec6-2b4f-4f9e-bc55-cbaa73117f4c&fields=_id,resultdttm,violdttm,result&sort=_id&limit=3 | 03:33:00Z to 03:33:01Z |
| V33 | ArcGIS query: `where` takes SQL-92; `outFields` a comma list or `*`; `returnGeometry` defaults to true; `orderByFields` syntax `field ASC`; `resultOffset` and `resultRecordCount` apply only when `supportsPagination` is true; `resultRecordCount` cannot exceed the layer's `maxRecordCount`; with a constant `where`, the order is consistent across pages; `returnDistinctValues`; pagination on aggregated queries needs `supportsPaginationOnAggregatedQueries`; `exceededTransferLimit: false` signals no more results; `f` sets the response format, `f=json` for JSON, and the default is HTML. | https://developers.arcgis.com/rest/services-reference/enterprise/query-feature-service-layer/ | 03:51:58Z |
| V34 | ArcGIS field types: `esriFieldTypeDate` values are Unix milliseconds, returned as UTC unless the time reference is unknown, when they are returned as stored; `esriFieldTypeDateOnly` values are ISO 8601 strings, unaffected by `dateFieldsTimeReference`; `esriFieldTypeTimestampOffset` values are ISO strings with an offset. Documented types include `esriFieldTypeString`, `Integer`, `BigInteger`, `Double`, `OID`, `Date`, `DateOnly`, `TimeOnly` and `TimestampOffset`. | same page as V33 | 03:51:58Z |
| V35 | ArcGIS SQL strings use single quotes; a single quote inside is escaped with another single quote. Strings are case-sensitive except on SQL Server; use `UPPER()` for case-insensitive search. ArcGIS Online requires standardized SQL and lists `UPPER`, `CONCAT` and the other functions it supports. The layer resource lists `maxRecordCount`, `objectIdField`, `fields` and `editingInfo.lastEditDate`. | https://pro.arcgis.com/en/pro-app/latest/help/mapping/navigation/sql-reference-for-elements-used-in-query-expressions.htm, https://doc.arcgis.com/en/arcgis-online/reference/sql-agol.htm, https://developers.arcgis.com/rest/services-reference/enterprise/feature-layer/ | 03:51:58Z to 03:51:59Z |
| V36 | Detroit Blight Tickets: item `9ce72b42872844bdbe272c607224e3b3`, status `public_authoritative`, service `https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/blight_tickets/FeatureServer`, layer 0 "Blight Tickets", 915 359 rows. The deprecated dataset is "Blight Violations (Archive)", item `1dde4f9afef24540b08d931768141cf3` at `https://opengis.detroitmi.gov/opengis/rest/services/DAH/blight_violation_citations/FeatureServer/0`, last modified 2023-03-06. | https://data.detroitmi.gov/api/search/v1/collections/dataset/items?q=blight%20tickets, https://www.arcgis.com/sharing/rest/content/items/9ce72b42872844bdbe272c607224e3b3?f=json, https://www.arcgis.com/sharing/rest/search | 03:34:02Z, 03:34:18Z, 03:44:45Z |
| V37 | Detroit Restaurant Inspections: item `ffd4ed9aa12a4df5ad13d81175da4e49`, status `public_authoritative`, service `https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/food_service_establishment_inspections/FeatureServer` with layer 0 "Restaurant Establishments" (8 021 rows), table 1 "Restaurant Inspections" (16 533) and table 2 "Violations Cited per Restaurant Inspection" (30 812), joined by `establishment_id`. Only layer 0 holds addresses and coordinates. | https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/food_service_establishment_inspections/FeatureServer?f=json, …/FeatureServer/0?f=json, …/FeatureServer/1?f=json, …/FeatureServer/2?f=json, and …/FeatureServer/{0,1,2}/query?where=1%3D1&returnCountOnly=true&f=json | 03:34:18Z, 03:35:59Z |
| V38 | All four Detroit layers: `maxRecordCount` 1 000, `supportsPagination`, `supportsOrderBy`, `supportsDistinct` and `supportsPaginationOnAggregatedQueries` true, `useStandardizedQueries` true, `dateFieldsTimeReference` UTC. `objectIdField` is `OBJECTID` for blight tickets and `ObjectId` for the restaurant layers. Field types seen: `esriFieldTypeString`, `Double`, `OID`, `Date`, `DateOnly`, `TimeOnly`. Blight `editingInfo.lastEditDate` 1795478769772 (2026-11-24T00:06:09Z). | https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/blight_tickets/FeatureServer/0?f=json and https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/food_service_establishment_inspections/FeatureServer/{0,1,2}?f=json | 03:34:18Z |
| V39 | Queries answer with `Access-Control-Allow-Origin: *`. `exceededTransferLimit` is true while more rows exist (also with `resultRecordCount=3`) and absent on the last page. `resultRecordCount=2500` returned 1 000 rows. With `returnGeometry=false` no geometry is returned. Values: date-only `2005-02-01`, time-only `10:30:00`, date `1111498938000`. | `…/blight_tickets/FeatureServer/0/query`, `…/food_service_establishment_inspections/FeatureServer/1/query` | 03:34:55Z to 03:35:59Z |
| V40 | Errors come with HTTP 200: `{"error":{"code":400,"message":"Cannot perform query. Invalid query parameters.","details":["'outFields' parameter is invalid"]}}`; an undoubled quote gives `"'where' parameter is invalid"`; an unknown layer gives code 400 with `"The requested layer (layerId: 9) was not found."`. A doubled quote, and a literal ending in a backslash, are accepted. | `…/blight_tickets/FeatureServer/0/query`, `…/FeatureServer/9?f=json` | 03:35:51Z to 03:35:57Z, 03:45:08Z, 03:57:22Z |
| V41 | On the blight layer, `street_name = 'grand river'` and `street_name = 'GRAND RIVER'` both count 12 326, so this layer compares without case. `UPPER(street_name) LIKE '%GRAND%'` answers. | `…/blight_tickets/FeatureServer/0/query` | 03:35:58Z to 03:35:59Z |
| V42 | Speed on the blight layer: `UPPER(address) LIKE '100 GRAND%'` with distinct values took 9.5 s; a page at `resultOffset` 915 357 took 55 s. | `…/blight_tickets/FeatureServer/0/query` | 03:35:51Z, 03:41:39Z |
| V43 | Columns that can hold a person's name or contact details (names only; never requested). Blight tickets: `inspector_name`, `property_owner_id`, `property_owner_name`, `property_owner_address`, `property_owner_street_number`, `property_owner_street_name`, `property_owner_city`, `property_owner_state`, `property_owner_zip_code`, `property_owner_non_us_address`, `property_owner_country`. Restaurants: `establishment_owner` (layer 0) and `inspector_id` (tables 1 and 2). Free text to review: `ordinance_description` (blight); `violation_description`, `problem_description`, `item_description`, `correction_description`, `area_description` (table 2). | the `fields` lists of https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/blight_tickets/FeatureServer/0?f=json and https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/food_service_establishment_inspections/FeatureServer/{0,1,2}?f=json | 03:34:18Z |
| V44 | `https://data.detroitmi.gov/datasets/9ce72b42872844bdbe272c607224e3b3` and `…/ffd4ed9aa12a4df5ad13d81175da4e49` answer 200. Boston's dataset pages answer 403 to scripted requests. | those URLs | 03:45:09Z |
| V45 | GitHub warns above 50 MiB and blocks files larger than 100 MiB. | https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github | 03:51:59Z |
| V46 | `Retry-After = HTTP-date / delay-seconds`, where `delay-seconds = 1*DIGIT` is a non-negative whole number of seconds. `HTTP-date` is the IMF-fixdate (`Sun, 06 Nov 1994 08:49:37 GMT`) or one of two obsolete formats, RFC 850 (`Sunday, 06-Nov-94 08:49:37 GMT`) and asctime (`Sun Nov  6 08:49:37 1994`). A recipient must accept all three. A two-digit RFC 850 year that appears to be more than 50 years in the future is the most recent past year with the same last two digits. HTTP-date is case-sensitive and in UTC. Added during task 3.5. | https://www.rfc-editor.org/rfc/rfc9110.html sections 5.6.7 and 10.2.3 | 14:00:16Z |
| V47 | The Blight Tickets layer document has the key `dateFieldsTimeReference` with the value `{"timeZone":"UTC","timeZoneIANA":"Etc/UTC","respectsDaylightSaving":false}`. Only that key was printed. Added during task 4.3. | https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/blight_tickets/FeatureServer/0?f=json | 13:44:34Z |
| V48 | "the `dateFieldsTimeReference` property of the feature service layer identifies the time zone that all dates are stored in"; "If the dateFieldsTimeReference is null the data is assumed to be in UTC, and if it is Unknown the time zone is assumed to be undefined"; for `esriFieldTypeDateOnly`, "dateFieldsTimeReference property has no affects on this field type". Added during task 4.3. | https://developers.arcgis.com/rest/services-reference/enterprise/query-feature-service-layer/ ("Date-time queries") | 14:06:50Z |
| V49 | DataStore field types: `date` is "Date without time, e.g `2012-5-25`"; `timestamp` is "Date and time, e.g `2012-10-01T02:43Z`". These are examples, not the form `datastore_search` returns; no live CKAN `timestamp` column was read (Boston's dates are text, V27, V32). The CKAN fake's `timestamp` form is therefore marked as its own choice. Added during task 4.3. | https://docs.ckan.org/en/2.9/maintaining/datastore.html ("Field types") | 14:06:42Z |
| V50 | CKAN 2.9: `resource_show` takes `id`, "the id of the resource". `datastore_search_sql` takes `sql`, "a single SQL select statement", and returns `fields`, `records` and, only when the rows were cut at `rows_max`, `records_truncated`. A DataStore field is `{ "id", "type", "info": { "label", "notes", "type_override", … } }`, where `label` is a "human-readable label for column". A failed action returns `"success": false` and an `error` object with `__type`, for example `"Authorization Error"` (`"message": "Access denied"`) and `"Not Found Error"`; the API "may still return" HTTP 409, 400 or 500 for badly formed requests. Added during task 7. | https://docs.ckan.org/en/2.9/api/index.html ("Making an API request", `resource_show`), https://docs.ckan.org/en/2.9/maintaining/datastore.html (`datastore_search_sql`, "Fields") | 2026-11-26, before 19:11:49Z |
| V51 | CKAN 2.9 serves a dataset's page at `/dataset/<id>` (the `dataset` blueprint has `url_prefix=u'/dataset'` and the rule `/<id>` for `read`). With the package name `building-and-property-violations1`, which `package_show` still gives, Boston's landing page is `https://data.boston.gov/dataset/building-and-property-violations1`. The page itself answers 403 to scripted requests (V44), so only its route was verified. `package_show` also gave `accrual_periodicity` `R/P1D`, `license_id` `odc-pddl`, and for resource `800a2663-…` `datastore_active` true and `last_modified` 2026-11-26T16:38:41.541557. Its `ckan_url` is the site root, not a dataset page. Only these keys were printed; the package's author, maintainer and contact keys were not. Added during task 7. | https://raw.githubusercontent.com/ckan/ckan/2.9/ckan/views/dataset.py, https://data.boston.gov/api/3/action/package_show?id=building-and-property-violations1 | 2026-11-26, 19:11:49Z to 19:18:20Z |
| V52 | Boston building violations, read through the recorder and with aggregate SQL. Only column names, types, counts, the form of `status_dttm` and the address of the sample property were printed. The column list holds `_id` (`int`) and 24 `text` columns with no `info.label`; `datastore_search` with `limit=0` lists no `_full_text`. 17 528 rows, `total_was_estimated` false. `status` is `Closed` (16 902 rows) or `Open` (626). `status_dttm` runs from 2009-12-01 to 2026-11-25 in the form `YYYY-MM-DD HH:mm:ss`, as V32 says. `case_no` has 17 266 distinct values and `case_no` with `code` 17 509, so neither identifies a row. `code` has 529 values; `ap_case_defn_key` and `value` hold one value each; 17 432 rows have a `sam_id`. The `sam_id` for the row fixtures was chosen from a list of `sam_id` values with their row counts. The HTTP 409 and 404 bodies have the shapes in V31. Added during task 7. | https://data.boston.gov/api/3/action/datastore_search?resource_id=800a2663-1d6a-46e7-9356-bedb70f5332c&limit=0 and `datastore_search_sql` with `count`, `min`, `max` and `GROUP BY` on the same resource | 2026-11-26, 19:18:20Z to 19:22:23Z |
| V53 | Detroit Blight Tickets layer 0, read through the recorder and with count and statistics queries in task 8. Only column names, types, field descriptions, counts, dates, object IDs, `parcel_id` values with their counts, `ordinance_law` codes and the sample parcel's address were printed; no blocked column was named in any request. Every recorded layer document states `dateFieldsTimeReference` as `{"timeZone":"UTC","timeZoneIANA":"Etc/UTC","respectsDaylightSaving":false}`, confirming V47; `objectIdField` `OBJECTID`, `maxRecordCount` 1 000, `supportsPagination` and `supportsDistinct` true; 48 fields, the ten `property_owner_` names of V43 among them. 915 744 rows. The layer's `indexes` cover only `OBJECTID`, `Shape`, `ticket_id` (unique), `neighborhood` and `ordinance_law`. `ticket_id` has as many distinct values as there are rows and no nulls. `ticket_issued_date` has no nulls and runs from 1824-04-01 to 8535-09-25: 8 rows before 2000, 18, 9 and 29 in 2002 to 2004, then 39 059 in 2005 and 34 601 to 46 600 a year to 2009; 72 rows lie after 2026-11-26. Queries that must scan the layer on a column without an index (`parcel_id = …`, `ticket_number IS NULL`, `address IS NULL`, `UPPER(address) LIKE '260 SCHWEITZER%'` alone or with distinct values) took 39 seconds once, for a `parcel_id` count, and otherwise ended after about 55 seconds with HTTP 200 and an error object with code 400 and the details `Unable to perform query. Please check your parameters.`; the address search failed so at 20:05, 20:09, 20:14 and 20:20. The sample parcel narrowed by its `neighborhood` answered its count in 0.2 s and its pages in 1 to 15 s. Query responses describe the fields: `address` "Address where the violation occurred.", `parcel_id` "Unique parcel identifier used to track the parcel of land where the violation occurred.", `zip_code` "Zip code where the ticket was mailed.", `ordinance_law` "Name of the ordinance or law violated." In the first 20 000 object IDs, 19 592 rows hold their `street_name` inside `address`, and `ordinance_law` has 88 distinct ordinance citations. The unknown layer 9 gives `"message": ""` and the text `The requested layer (layerId: 9) was not found.` in `details`. The item's description says "Blight Violations data is updated once daily." Added during task 8. | https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/blight_tickets/FeatureServer/0?f=json, …/FeatureServer/0/query, …/FeatureServer/9?f=json, https://www.arcgis.com/sharing/rest/content/items/9ce72b42872844bdbe272c607224e3b3?f=json | 2026-11-26, 19:38:58Z to 20:21:29Z |
| V54 | ArcGIS query: `outStatistics` takes a JSON list of `{ "statisticType": "count" \| "sum" \| "min" \| "max" \| "avg" \| "stddev" \| "var", "onStatisticField", "outStatisticFieldName" }`; `groupByFieldsForStatistics` is valid only with `outStatistics`; with `outStatistics` the only other parameters are `groupByFieldsForStatistics`, `orderByFields`, `time`, `returnDistinctValues` and `where`; `orderByFields` defaults to `ASC`; pagination on aggregated queries needs `supportsPaginationOnAggregatedQueries`. "If the dateFieldsTimeReference property is not set, it will show up as null and the data will be assumed to be in UTC." `esriFieldTypeDate` values are wall-clock times in the `dateFieldsTimeReference` zone; `esriFieldTypeDateOnly` and `esriFieldTypeTimeOnly` are not affected by it. Used to choose the sample parcel from identifiers and counts. Added during task 8. | https://developers.arcgis.com/rest/services-reference/enterprise/query-feature-service-layer/ | 2026-11-26, 19:39:00Z to 19:40:48Z and 19:44:57Z to 19:46:25Z |
| V55 | Column lists and metadata read through the adapters with `BATCH_RETRY`; only column names, kit types, `updatedAt` and `rowCount` were printed. Boston food inspections (`4582bec6-…`): 26 columns, all `text`, among them `result` and `resultdttm`, and V27's `legalowner`, `namelast`, `namefirst` and `comments`; `updatedAt` 2026-11-26T16:39:39.812Z, `rowCount` 909 904. Detroit restaurant service: layer 0 has 23 fields, table 1 has 11 and table 2 has 19, and each lists `establishment_id` with the kit type `number`; `establishment_owner` is in layer 0 and `inspector_id` in table 1. `getDatasetMeta` answered for all three, so each still states UTC as its date time reference: `updatedAt` 2026-11-26T01:12:46.651Z, 01:12:40.524Z and 01:12:50.062Z, `rowCount` 8 025, 16 536 and 30 831. Added during task 13. | https://data.boston.gov/api/3/action/datastore_search?resource_id=4582bec6-2b4f-4f9e-bc55-cbaa73117f4c&limit=0, …/resource_show?id=4582bec6-2b4f-4f9e-bc55-cbaa73117f4c, https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/food_service_establishment_inspections/FeatureServer/{0,1,2}?f=json and …/{0,1,2}/query?where=1%3D1&returnCountOnly=true&f=json | 2026-11-26T21:51:19Z to 21:51:22Z |

## Decisions on the open questions

The draft of this design left the questions below open. The lead engineer decided each one, and the maintainer approves the spec as a whole, including these decisions. Each entry gives the question, the decision and the parts of the spec that apply it.

1. **Snapshot scope for New York.** Question: `restaurant-inspections` has 296 232 rows (V15) and `housing-violations` about 11.4 million, and GitHub warns above 50 MiB and blocks files larger than 100 MiB (V45). The question was which scope each committed snapshot should use. Decision: a snapshot committed to Git uses scope `places` for any dataset whose full snapshot would be larger than 10 MB, and scope `all` only when the file stays at or under 10 MB. The limit is 10 000 000 bytes of serialised UTF-8 text (`SNAPSHOT_MAX_BYTES`). `snapshot:save` refuses to write a larger file and says why. All three New York datasets use scope `places`. They cover the places in the saved samples plus any place listed in a deployment profile's demo list. Deployment profiles come later (spec 20, `deployment-profiles`), so until then the snapshots cover the sample places. Applied in: C22, requirement 11.7, "Scope and size", "Making and refreshing a snapshot" steps 6 and 9, and tasks 11.4 and 14.1.
2. **Where deployed apps read snapshots.** Question: whether deployed apps read snapshots from files bundled with the app or from the S3 bucket in build-spec section 14.1. Decision: snapshots are bundled with each app build as static files, so the live driver works with no back end. Anything in S3 belongs to the warehouse specs. This spec supplies the memory store for browsers and the file store for Node.js, and no S3 store. Applied in: C22, requirement 10.8, "Reading" and tasks 11.1, 11.2 and 11.4.
3. **Older snapshots.** Question: whether `snapshot:save` should delete a dataset's older snapshot files. Decision: `snapshot:save` replaces the previous snapshot of the same dataset and scope, and Git history keeps the old ones. Reading keeps the rule that the valid snapshot with the latest `takenAt` wins. A file name holds no scope, so a file of the same name, taken the same UTC day, is replaced whatever its scope. Snapshots of the other scope from earlier days, and files that fail validation, are left in place and listed. Applied in: C22, requirement 11.5, "Making and refreshing a snapshot" steps 10 to 12, and task 11.4.
4. **Boston dates.** Question: Boston writes dates as `2026-11-19 14:25:05` and `2018-03-20 14:54:25+00` (V32). `kit-core`'s `parseSourceDate` accepts neither the space nor the `+00` offset, so every Boston row is rejected as `invalid-date`. Decision: out of scope here, at first. **Superseded by decision 20.** The adapters return values as the portal sends them (requirement 13.3). Applied in: the introduction of requirements.md, "Test mappings", "Testing strategy" and task 7.3.
5. **Detroit restaurants.** Question: the data is split over the "Restaurant Establishments" layer, which alone holds addresses and coordinates, and the "Restaurant Inspections" and "Violations Cited per Restaurant Inspection" tables, joined by `establishment_id` (V37). The question was how a mapping should read them. Decision: out of scope here. The Detroit restaurant data needs a way to combine the establishments layer with the inspections and violations tables, decided when Detroit is added. The adapter reads one layer or table per mapping. Applied in: the introduction of requirements.md, C17 and "Test mappings".
6. **ArcGIS Online throttling.** Question: the official documentation does not describe it. Community posts report a 429 with the text "Retry after 60 sec" (https://community.esri.com/t5/arcgis-online-questions/query-error-429-when-accessing-agol-feature/td-p/572571), and an error with code 400 and `messageCode` `GWM_0026`, "Too many requests" (https://community.esri.com/t5/arcgis-rest-apis-and-services-ideas/document-api-call-throttling-limits/idi-p/1229308). The question was whether `GWM_0026` should count as throttling. Decision: only documented signals count as throttling: HTTP 429, and an ArcGIS error object whose code is 429. Undocumented codes, `GWM_0026` among them, are treated as ordinary errors. Socrata does not document `Retry-After`. The adapters honour it when present, and otherwise use the backoff in "HTTP, retries and problems". The batch policy's 120-second limit for `Retry-After` does not rest on the community reports. Applied in: C26, requirement 8.7, "HTTP, retries and problems", "ArcGIS adapter" and task 3.6.
7. **SODA 2 or SODA 3.** Question: SODA 3 needs an app token or a signed-in user for every query (V9), while SODA 2 `/resource/` answers without one (V10). The question was whether to move to SODA 3 now or when SODA 2 is retired. Decision: stay on SODA 2.1 `/resource/{id}.json`, verified to work, to answer cross-origin requests and to need no token (V10). Moving to SODA 3 is a later change, made when Socrata retires SODA 2. Applied in: C26 and "Socrata adapter".
8. **CKAN time zone.** Question: `last_modified` carries no zone, and the question was whether reading it as UTC is acceptable. Decision: yes. It is inferred from the CKAN 2.9 source, which fills `metadata_modified` with UTC (V22), and Boston's two times differ by 24 ms (V24). It is not documented. A unit test with the recorded `resource_show` response covers it. Applied in: C26, requirement 7.2, "CKAN adapter", "Testing strategy" and task 7.3.
9. **Live search quality.** Question: the live search matches raw text, an exact house number plus a street prefix, so `W 86 ST` does not find `WEST 86 STREET`. It also assumes that a joined address lists the house number first. The question was whether that is acceptable for the live path, or whether the mapping should name its house-number and street columns. Decision: accepted for the live driver, which is the free path, and mappings gain no separate house-number and street references. Proper matching with normalised addresses is spec 11 (`search-and-geocode`). Applied in: "Search plans", which states the limitation.
10. **Trade names in `searchAddresses`.** Question: whether business-name search goes through the same method (C18). Decision: yes. Business-name search goes through `searchAddresses`, with the trade-name column. Applied in: C18, "The adapter interface" and "Search plans".
11. **"Near me".** Question: build-spec section 2.5 asks for it, and section 8.2 has no adapter method for it. The question was which spec designs it. Decision: spec 11 (`search-and-geocode`). This spec adds no method for it. Applied in: the introduction of requirements.md.
12. **Links to places.** Question: a place whose ID uses the `addr:` form can be read live only with the column values of a search hit (C23), so a link holding only the place ID cannot be read live. The question was how report links should be encoded, and whether the live driver should join schemes through `officialIds`. Decision: spec 4 (`kit-ui`) decides the URL scheme for `addr:` places. The live driver accepts a place ID plus, for `addr:` places, the search hit's `match` values. So it accepts `match` only with an `addr:` place ID, and it does not join datasets through `officialIds`. Applied in: C23, requirement 9.11, "Live driver" (input validation, `readPlace` step 1 and `search` step 4) and tasks 12.1 and 12.3.
13. **Comparison statistic.** Question: it needs `place_stats` from the warehouse (build-spec 9.6), so the live driver cannot supply it. The question was whether Lease Check hides it when the `warehouse` switch is off. Decision: the live driver does not supply it, and Lease Check hides the comparison when the `warehouse` switch is off, consistent with build-spec sections 14.3 and 9.6. The `lease-check` spec carries this out. Applied in: "Live driver".
14. **Column names.** Question: adapters request only plain column names: letters, digits and underscores. Every column checked here is plain, except four that Socrata adds to the restaurant dataset (`:@computed_region_…`, checked 2026-11-24T04:10:19Z in `cities/nyc/fixtures/restaurant-inspections.columns.json`). The question was whether other names need a quoting rule. Decision: no. Adapters accept plain identifiers only, and mappings never use `:@computed_region_*` columns. Applied in: C26, requirement 3.3, "The adapter interface" and task 3.2.
15. **ArcGIS time references.** Question: a layer whose date time reference is unknown returns dates as stored (V34), so some dates could be a day off. Detroit's layers use UTC (V38). How an unknown reference appears in layer metadata was not verified. Decision: when a layer's metadata does not state UTC as its date time reference, the adapter fails closed with a clear error for that dataset instead of guessing. Applied in: C26, requirement 13.4, "ArcGIS adapter", "Recorded fixtures", "Testing strategy" and tasks 4.3, 8.1, 8.2 and 8.3.

Decisions 16 to 19 answer points raised while tasks 1 to 5 were built. The lead engineer decided them before tasks 6 to 8.

16. **A `null` ArcGIS time reference.** Question: the ArcGIS documentation says that a `null` `dateFieldsTimeReference` means the data is in UTC (V48), while decision 15 refused every layer that does not state UTC in the form read from Detroit (V47). The question was whether a `null` value states UTC. Decision: yes. A layer whose `dateFieldsTimeReference` is `null` is read as stating UTC, per that documentation. The form read from Detroit's layer is accepted too. A missing key, and any other value, including one that is not UTC, still fail closed as decision 15 says. Unit tests cover `null`, the UTC form, a missing key and a value that is not UTC. Applied in: "ArcGIS adapter" and tasks 8.1 to 8.3.
17. **Portals that publish no version.** Question: when a portal publishes no dataset version, both version reads of a paged read are absent, so a change during the read cannot be seen. The question was whether such a read should be refused. Decision: no. Two absent versions count as equal, as `readPages` already does, and the row-identifier checks stay. A version present in one read and absent in the other is still a change. Applied in: "Paging and dataset versions" and `src/paging.ts`.
18. **Recording a column list before a mapping exists.** Question: tasks 7.2 and 8.2 record a dataset's column list before its test mapping is written, but every plan entry and every recording had to name a mapping. Decision: `plan.json` gains an entry kind for column lists only, `{ "name", "operation": "listColumns", "source", "blockedFields" }`, which names no mapping. `source` is checked with core's `SourceSchema`, and `blockedFields` holds the columns that the recorder and the privacy check treat as blocked for that entry. Its recordings carry `blockedFields` in place of `mapping`. The column list is recorded with such an entry, the test mapping is written from the recorded column names, and rows are then recorded with entries that name the full mapping. Applied in: "Recorded fixtures", `scripts/privacy.ts`, and tasks 7.2 and 8.2.
19. **CKAN date-time forms in the fake portal.** Question: the CKAN fake wrote dates as `YYYY-MM-DDTHH:mm:ss`, a form that no CKAN portal was seen to return (V49). Decision: the fake uses the forms read live from Boston (V32), `2026-11-19 14:25:05` and `2018-03-20 14:54:25+00`, and stays consistent with what the recorded Boston fixtures show. Applied in: `test/fake-portals.ts`, "Testing strategy" and task 7.
20. **Boston dates, reconsidered.** Question: with decision 19, every CKAN row with an event date was rejected as `invalid-date`, while the Socrata and ArcGIS fakes gave records, so property PA3 (requirement 13.1, task 10.3) could not hold. Decision: change `kit-core` now (C27). `parseSourceDate` also accepts one space between date and time, and the zone forms `±HHmm` and `±HH`. A date-time without a zone keeps its own date, and one with a zone is converted to the city's date, as before. These are the forms read live from Boston (V32); no other form is added. This supersedes decision 4. Applied in: `skeleton/core/src/dates.ts` and its tests, kit-core requirement 6.1 and design, "Test mappings", "Testing strategy" and task 7.3.
21. **Detroit's slow layer.** Question: on the live blight-ticket layer, a read by `parcel_id` alone and an address search both ran into the server's time limit of about 55 seconds (V53), because only `OBJECTID`, `Shape`, `ticket_id`, `neighborhood` and `ordinance_law` are indexed. The interactive policy waits 15 seconds, so the live driver cannot read Detroit within it. Decision: the adapters and the live driver stay as designed. A Detroit read that times out falls back to the snapshot with its date label, which is the honest behaviour requirement 10 asks for. The live smoke test (task 13) checks Detroit's column list, metadata and the row read narrowed by the indexed `neighborhood`, which the layer answers; Detroit search is covered by the recorded time-limit error and by the fake ArcGIS portal. When Detroit is added as a city, its search and reads come from the warehouse (specs 9 and 11), and the `add-a-city` log records this limit. Applied in: task 13 and PLAN.md.
22. **Several spellings of one address.** Question: an `addr:` place is read live by the column values of one search hit, but the condition language has no "or", so rows that spell the same address differently are not read, while the dataset was still reported as covered. Decision: the live driver adds the problem `address-spelling` to every dataset it reads for an `addr:` place, and the report is never `complete` when one is present. So no screen says that no records were found for such a place. Matching on normalised addresses removes this limit in spec 11 (`search-and-geocode`). Applied in: `src/driver.ts` (`DRIVER_PROBLEM_CODES`, `PlaceReport.complete`), `src/live-driver.ts` (`readPlace`), the live-driver tests and PA8.
23. **Letter case in Detroit snapshots.** Question: Detroit's layer compares text without regard to case (V41), but snapshot reads compare exactly, as Socrata does, so a Detroit snapshot could return fewer rows than the live read when an identifier is published in different cases. Decision: no change now. No ArcGIS city exists yet, V41 is a fact about one layer and not about ArcGIS in general, and Detroit's reads come from the warehouse (decision 21). When Detroit is added, the `add-a-city` work checks its identifier columns for mixed case and records the result in `docs/deployments/detroit.md`. Applied in: PLAN.md.
