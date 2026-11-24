---
inclusion: fileMatch
fileMatchPattern: ["skeleton/adapters/**", "services/ingest/**"]
---

# Portal adapters

Source: docs/build-spec.md sections 7.1, 8.2, 9.1 and 15. Take every endpoint, parameter and header from this file or the portal's official documentation, never from memory.

## Portal types

| Portal | Read rows | Read columns | Notes |
|---|---|---|---|
| Socrata | `https://{domain}/resource/{id}.json` with `$select`, `$where`, `$order`, `$limit`, `$offset`, `$q` | `https://{domain}/api/views/{id}/columns.json` | Send the app token in the `X-App-Token` header. Text comparison is case-sensitive, so use `upper()`. Handle HTTP 429. |
| CKAN | `{portal}/api/3/action/datastore_search` with `resource_id`, `filters`, `q`, `limit`, `offset` | The `fields` list in the same response | **Confirm** whether SQL search is enabled on the portal |
| ArcGIS | `{service}/FeatureServer/{layer}/query` with `where`, `outFields`, `orderByFields`, `resultOffset`, `resultRecordCount`, `f=json` | `{service}/FeatureServer/{layer}?f=json` | Respect the service's maximum record count |

## Rules for every portal

- Always request explicit fields. Never select all columns.
- Never request blocked fields. Remove any blocked field that arrives anyway, before any other step.
- Always page. Never assume one request returns everything.
- Always escape user text and limit its length before it goes into a query.
- Handle rate limits and errors without losing or duplicating rows.
- The Socrata app token is public by nature and is configured per deployment. Never hard-code it.

## Adapter interface

```ts
interface PortalAdapter {
  listColumns(source: Source): Promise<Column[]>;
  getDatasetMeta(source: Source): Promise<{ updatedAt?: string; rowCount?: number }>;
  fetchRows(source: Source, query: RowQuery): AsyncIterable<RawRow[]>;
  searchAddresses(source: Source, text: string, limit: number): Promise<AddressHit[]>;
}
```

- One adapter per portal type: socrata, ckan, arcgis.
- Nothing outside `skeleton/adapters` knows which portal a city uses.

## Live driver

- Queries the portal directly through the adapter. Works with no back end.
- It is the free path for anyone who forks the kit, and the fallback for deployed apps.
- If the portal fails, it serves the newest file in `cities/<city>/snapshots/` with a visible "snapshot from {date}" label.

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
