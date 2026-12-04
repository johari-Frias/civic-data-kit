# Requirements: live-driver-row-count (Bugfix)

Approved by the lead under the deadline-run standing approval (docs/decisions/013): it fixes lease-check and inspection-finder deadline requirements (report load, stale notice).

## Introduction

Before the live driver reads a dataset's rows, it reads the dataset's metadata with `adapter.getDatasetMeta(source)` (`skeleton/adapters/src/live-driver.ts`, `liveRead`). Every adapter answers that call with the update time and an exact row count. The count costs a separate request that scans the whole table:

| Portal | Update-time request | Count request |
|---|---|---|
| Socrata | `GET https://{domain}/api/views/{id}.json` (`rowsUpdatedAt`) | `GET https://{domain}/resource/{id}.json?$select=count(*) AS n` |
| CKAN | `GET {baseUrl}/api/3/action/resource_show?id={id}` (`last_modified`) | `GET {baseUrl}/api/3/action/datastore_search?resource_id={id}&limit=0&fields=_id` |
| ArcGIS | `GET {serviceUrl}/{layerId}?f=json` (`editingInfo.lastEditDate`) | `GET {serviceUrl}/{layerId}/query?where=1=1&returnCountOnly=true&f=json` |

The live driver never reads `rowCount`. On 4 December 2026 New York's portal took 36.8 s (the lead's timing) and earlier 58 s to more than 200 s to answer the count for `wvxf-dwi5` (also `ygpa-z7cr`), while the view document answers in about 0.1 s. The driver's requests time out after 15 s and are retried once (`INTERACTIVE_RETRY`), so every New York report waits about 30 s. Socrata and CKAN read the two requests with one `Promise.all`, so the failed count also drops the update time, and New York data is never marked stale. Found by lease-check tasks 3.2 and 4.1 (`docs/kiro-log.md`) and listed under "Needs you" in `PLAN.md`.

### Change to docs/build-spec.md that this spec makes

| # | Change | Why |
|---|---|---|
| C48 | Section 8.2: `getDatasetMeta(source, options?)` takes `{ rowCount?: boolean }`, default `true`. With `rowCount: false` the adapter makes no count request and gives no `rowCount`. A count that fails leaves `rowCount` out and keeps `updatedAt`. Section 9.1: the live driver reads metadata with `rowCount: false`. | The live driver needs only the update time, and a full-table count can take minutes on large datasets. |

## Glossary

- **Update-time request**: the request in the table above from which `updatedAt` is read.
- **Count request**: the request in the table above from which `rowCount` is read.
- **Metadata read**: one call of `getDatasetMeta`.

## Requirements

### Requirement 1: Current behaviour (the defect)

**User Story:** As a renter or diner opening a New York report, I see the report only after about 30 seconds, and never a stale-data notice, because the driver waits for a count it does not use.

#### Acceptance Criteria

1. WHEN the live driver reads a dataset live, THE SYSTEM makes the count request before reading rows, although the driver never uses `rowCount`.
2. WHEN the count request does not answer within the driver's timeout and retry, THE SYSTEM waits for both attempts (about 30 s) before reading rows.
3. WHEN the Socrata or CKAN count request fails while the update-time request answers, THE SYSTEM rejects the metadata read, so the dataset state has no `sourceUpdatedAt` and `stale` is measured from the load time only.

### Requirement 2: Expected behaviour

**User Story:** As a renter or diner, I want a report to load as soon as the city's rows arrive and to say when the city's data is out of date, so that I can trust what I read.

#### Acceptance Criteria

1. THE SYSTEM SHALL let a caller of `getDatasetMeta` ask for the metadata without the row count, with the optional second argument `{ rowCount: false }` (C48).
2. WHEN `getDatasetMeta` is called with `{ rowCount: false }`, THE SYSTEM SHALL make only the update-time request, SHALL make no count request, and SHALL return no `rowCount`, for every portal type.
3. WHEN the live driver reads a dataset's metadata, THE SYSTEM SHALL call `getDatasetMeta` with `{ rowCount: false }`, so that a live report waits for no count request.
4. WHEN the live driver reads a dataset live and the update-time request answers, THE SYSTEM SHALL set the dataset state's `sourceUpdatedAt` from it and SHALL compute `stale` from it, so that the stale-data notice shows when the data is older than its threshold.
5. WHEN `getDatasetMeta` is called with the count and the count request fails with a portal problem while the update-time request answers, THE SYSTEM SHALL return `updatedAt` and SHALL leave `rowCount` out, for every portal type.
6. IF the update-time request fails, THEN THE SYSTEM SHALL reject `getDatasetMeta` with the update-time request's problem, whether or not the count request answered.
7. WHEN `getDatasetMeta` reads the update-time and count requests in parallel (Socrata and CKAN), THE SYSTEM SHALL settle each request independently, so that the failure of one never discards the answer of the other.

### Requirement 3: Unchanged behaviour

**User Story:** As a maintainer, I want everything else about metadata, snapshots and recordings to stay as it is, so that the fix changes only what the defect needs.

#### Acceptance Criteria

1. WHEN `getDatasetMeta` is called without options or with `{ rowCount: true }` and both requests answer, THE SYSTEM SHALL make the same requests as before and return the same `updatedAt` and `rowCount`, leaving `rowCount` out when CKAN reports only an estimate (portal-adapters requirement 7.4).
2. THE SYSTEM SHALL keep calling `getDatasetMeta` with the count in `pnpm snapshot:save`, `pnpm fixtures:record` and `pnpm test:live`.
3. WHEN an ArcGIS layer does not state UTC as its date time reference, THE SYSTEM SHALL still refuse `getDatasetMeta` as `unsupported` before any count request, with or without the count (portal-adapters requirement 13.4).
4. THE SYSTEM SHALL keep only `updatedAt` and `rowCount` from dataset metadata (portal-adapters requirement 4.3).
5. THE SYSTEM SHALL keep the live driver's other steps as they are: the column check, the 15-minute metadata cache (portal-adapters requirement 9.9), a failed metadata read recorded as a problem with freshness then measured from the load time, the row read with its `data-changed` repeats, and the snapshot fallback.
6. THE SYSTEM SHALL keep the recorded adapter fixtures in `skeleton/adapters/test/fixtures/` unchanged.
7. WHEN the end-to-end journeys run in replay, THE SYSTEM SHALL pass them with the recordings in `skeleton/ui/e2e/recordings/`.
