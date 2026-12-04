---
inclusion: fileMatch
fileMatchPattern: ["skeleton/adapters/**", "services/ingest/**"]
---

# Portal adapters

Source: docs/build-spec.md sections 6.5, 7.1, 8.2, 9.1 and 15, and the `portal-adapters` spec in `.kiro/specs/portal-adapters/`. Take every endpoint, parameter and header from this file, the spec's "Verified facts" or the portal's official documentation, never from memory.

## Portal types

| Portal | Read rows | Search | Read columns | Read the update time |
|---|---|---|---|---|
| Socrata | `https://{domain}/resource/{id}.json` (SODA 2.1) with `$select`, `$where`, `$order`, `$limit`, `$offset` | The same endpoint with `$select`, `$where`, `$group`, `$order`, `$limit` | `https://{domain}/api/views/{id}/columns.json` | `rowsUpdatedAt` from `https://{domain}/api/views/{id}.json` |
| CKAN | `{baseUrl}/api/3/action/datastore_search` with `resource_id`, `fields`, `filters`, `sort`, `limit`, `offset` | `{baseUrl}/api/3/action/datastore_search_sql` | The `fields` list of `datastore_search` with `limit=0` | `last_modified` from `{baseUrl}/api/3/action/resource_show` |
| ArcGIS | `{serviceUrl}/{layerId}/query` with `where`, `outFields`, `orderByFields`, `resultOffset`, `resultRecordCount`, `returnGeometry=false`, `f=json` | The same endpoint with `returnDistinctValues=true` | `{serviceUrl}/{layerId}?f=json` | `editingInfo.lastEditDate` from the same layer document |

## Rules for every portal

- Always request explicit fields. Never select all columns.
- Never request blocked fields. Remove any blocked field that arrives anyway, before any other step.
- Always page, ordered by the portal's own row identifier, until the portal shows that the last page has been reached. Never assume one request returns everything.
- Always clean user text, limit its length, and place it only inside quoted literals.
- Search never uses a full-text search across all columns: no Socrata `$q`, no CKAN `q` given as text and no CKAN `full_text`. These search every column, blocked ones included. Search matches the mapping's address columns and, for business datasets, its trade-name columns, by exact house number and street prefix.
- Live search matches raw text, so `W 86 ST` does not find `WEST 86 STREET`. Spec 11 (`search-and-geocode`) matches normalised addresses.
- Only HTTP 429 and an ArcGIS error object with code 429 count as throttling. Honour a `Retry-After` header when present. Handle undocumented throttling codes as ordinary errors.
- Handle rate limits and errors without losing or duplicating rows.
- Column lists use Socrata's type names (`text`, `number`, `calendar_date`, `checkbox`) for every portal. CKAN and ArcGIS types are translated by the table in the spec's design. An unknown type keeps the portal's name with a `ckan:` or `arcgis:` prefix. Each portal's own row identifier column is left out of the column list.
- Mappings name only plain columns: letters, digits and underscores, not starting with a digit. Never Socrata's `:@computed_region_*` columns.
- The Socrata app token is public by nature and is configured per deployment. Never hard-code it.
- The adapters and the live driver write no logs. Errors never hold a row value, the search text, a query string or the app token.

## Notes per portal

- **Socrata.** Rows come from SODA 2.1 `/resource/{id}.json`, which answers cross-origin requests without a token. Move to SODA 3 only when Socrata retires SODA 2. Send the app token only in the `X-App-Token` header. Text comparison is case-sensitive, so use `upper()`. Pages are ordered by `:id` and hold at most 50,000 rows. Retry HTTP 202.
- **CKAN.** Search uses `datastore_search_sql`, so the portal must have SQL search enabled. It is enabled on data.boston.gov. Pages are sorted by `_id`, and the page size is the `limit` in the response. Read `last_modified` as UTC.
- **ArcGIS.** Pages are ordered by the layer's `objectIdField`, hold at most `maxRecordCount` rows, and continue while `exceededTransferLimit` is true. A layer must support pagination. Errors come with HTTP 200 and an `error` object. A layer whose metadata does not state UTC as its date time reference (`dateFieldsTimeReference`, where `null` states UTC) is refused as `unsupported`.

## Adapter interface

```ts
type Source = Mapping["source"];   // the mapping's source block: socrata, ckan or arcgis form

interface SearchQuery {
  text: string;             // what the user typed
  limit: number;            // 1 to 50
  columns: string[];        // the place columns to return
  blockedFields: string[];  // the mapping's blockedFields
  address?: FieldRef;       // fields.address
  tradeName?: FieldRef;     // fields.tradeName, business datasets only
}

interface PortalAdapter {
  listColumns(source: Source): Promise<Column[]>;
  // options default to { rowCount: true }
  getDatasetMeta(source: Source, options?: { rowCount?: boolean }): Promise<{ updatedAt?: string; rowCount?: number }>;
  fetchRows(source: Source, query: RowQuery): AsyncIterable<RawRow[]>;
  searchAddresses(source: Source, query: SearchQuery): Promise<AddressHit[]>;
}
```

- `getDatasetMeta` with `{ rowCount: false }` makes no count request and gives no `rowCount`. The count is a full-table request that New York's portal took 37 s to more than 200 s to answer. A failed count only leaves `rowCount` out; a failed update-time request fails the call (C48).
- One adapter per portal type: socrata, ckan, arcgis.
- Nothing outside `skeleton/adapters` knows which portal a city uses. Only `skeleton/adapters/src/adapters.ts` chooses behaviour by `source.portal`.
- The adapters have no "near me" query. Spec 11 (`search-and-geocode`) designs it.

## Live driver

- Queries the portal directly through the adapter. Works with no back end.
- It is the free path for anyone who forks the kit, and the fallback for deployed apps.
- It joins a place's datasets only where they share the identifier scheme in the place ID, or, for an `addr:` place, where a search hit supplies the matching column values. It never joins through `officialIds`.
- It reads each dataset's metadata with `getDatasetMeta(source, { rowCount: false })`: it needs only the update time.
- Requests time out after 15 seconds and are retried once. `pnpm snapshot:save` and `pnpm fixtures:record` use the batch retry policy.
- If the portal fails, it serves the newest snapshot in `cities/<city>/snapshots/` with a visible "snapshot from {date}" label (build-spec section 6.5).
- A dataset it cannot join, or cannot read and has no usable snapshot for, is not covered, and the report is incomplete. So is a dataset whose snapshot does not hold the place. An incomplete report never says that no records were found.
- A report for an `addr:` place is never complete, because rows that spell the address another way are not read.
- It has no comparison statistic. With the `warehouse` switch off, Lease Check hides the comparison.

## Snapshots

- Files are `cities/<city>/snapshots/<datasetKey>.<YYYY-MM-DD>.json`, with the UTC date of `takenAt`, in the format in the spec's design.
- Scope `all` holds every row, scope `places` the rows of listed places. A snapshot committed to Git is at most 10 MB, so larger datasets use scope `places`.
- `pnpm snapshot:save` writes them and replaces the previous snapshot of the same dataset and scope. The newest valid snapshot wins.
- Apps bundle their snapshots as static files. No store reads snapshots from a back end or from S3.

## Tests

- No test in `pnpm verify` uses the network. Recorded responses are in `skeleton/adapters/test/fixtures/`, recorded with `pnpm fixtures:record`.
- `pnpm test:live` checks the adapters against the live portals. It is not part of `pnpm verify` or CI. Run it before recording fixtures and before saving snapshots.

## Requirements

- WHEN a raw row is read, THE SYSTEM SHALL remove every blocked field before any other step.
- IF the data portal does not respond, THEN THE SYSTEM SHALL show the newest snapshot labelled with its date.
- WHEN the portal's column list differs from the saved fixture, THE SYSTEM SHALL stop loading that dataset, keep the previous data and record a schema change.

## Correctness properties (docs/build-spec.md section 16.2)

Write a fast-check property test for each:

5. The query builder produces a valid, safe query for any user text.
7. Paging through a result returns each record exactly once.
9. For the same data, all three adapters produce records of the same shape.
11. For any raw row, no blocked field survives into records, rejects, logs, fixtures or prompts.

Blocked fields are removed at the adapter and again at the loader. The property test must prove none survive either step.
