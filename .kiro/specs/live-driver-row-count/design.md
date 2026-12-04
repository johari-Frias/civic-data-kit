# Design: live-driver-row-count (Bugfix)

## Overview

The live driver reads each dataset's metadata only for its update time, but every adapter's `getDatasetMeta` also makes a full-table count request. The fix lets a caller ask for the metadata without the count, makes the live driver ask that way, and makes a failed count leave the update time in place for the callers that still ask for the count. Requirements: `requirements.md` in this folder. Change C48 to docs/build-spec.md section 8.2.

## Root cause

1. `PortalAdapter.getDatasetMeta(source)` (`skeleton/adapters/src/types.ts`) has no way to leave the count out, so every metadata read pays for it.
2. The live driver (`skeleton/adapters/src/live-driver.ts`, `liveRead`) awaits `metadata.get(…, () => adapter.getDatasetMeta(source))` before it reads rows. A count that takes 37 s to more than 200 s therefore holds the report for both 15 s attempts of `INTERACTIVE_RETRY`.
3. Socrata (`socrata.ts`) and CKAN (`ckan.ts`) read the update-time and count requests with one `Promise.all`. When the count rejects, the whole read rejects and the answered update time is lost. The driver then records the metadata problem and measures `stale` from the load time only, which is never stale.
4. ArcGIS (`arcgis.ts`) reads the layer document first and then the count, so a failed count also rejects the read after the layer document answered.

The driver never reads `rowCount`. No other code in `skeleton/`, `apps/`, `services/` or `scripts/` reads it either: `scripts/save-snapshot.ts` reads only `meta.updatedAt`, and its `rowCount` variable is `rows.length`. Only the adapter tests, `pnpm fixtures:record` and the live smoke test `skeleton/adapters/live/portals.live.ts` look at it.

## The fix

### Interface (`types.ts`)

```ts
export interface DatasetMetaOptions {
  /** Read the exact row count too. Default true. With false, no count request is made and `rowCount` is absent. */
  rowCount?: boolean;
}

export interface PortalAdapter {
  getDatasetMeta(source: Source, options?: DatasetMetaOptions): Promise<DatasetMeta>;
  // the other methods are unchanged
}
```

`DatasetMeta.rowCount` is documented as absent when the portal reports only an estimate, when the count was not asked for, or when the count request failed. The count is asked for unless `options.rowCount === false`, so a call without options behaves as before.

### Adapters

| Adapter | With `rowCount: false` | With the count |
|---|---|---|
| Socrata | Only `GET /api/views/{id}.json`. | The view document and `$select=count(*) AS n` in parallel, each settled independently (`Promise.allSettled`). |
| CKAN | Only `resource_show`. | `resource_show` and `datastore_search` with `limit=0&fields=_id` in parallel, each settled independently. |
| ArcGIS | Only the fresh layer document, with the UTC check. | The fresh layer document, the UTC check, then the count request, as before. |

In every adapter the count comes from its own request: the adapters read no count from the update-time responses (their schemas keep only `rowsUpdatedAt`, `last_modified` and the layer document's fields). So with `rowCount: false` every adapter drops the count by not requesting it, and `rowCount` is always absent. The question of keeping a count that arrives in the same response does not arise.

With the count, the outcome is the same for every adapter:

- The update-time request failed: `getDatasetMeta` rejects with that request's `PortalError`. A metadata read without a known update time must stay a failure, so that the driver records the problem and callers do not mistake it for a portal that publishes no update time.
- The update-time request answered and the count failed with a `PortalError`: `updatedAt` is returned and `rowCount` is left out. The update time is what every caller uses; the count is not used by any production path.
- Anything thrown that is not a `PortalError` is a programmer error and is thrown, as everywhere in the adapters.

Socrata and CKAN wait for both requests to settle before answering. This keeps no request running after `getDatasetMeta` has answered, and costs nothing when both answer. It only adds waiting when the update-time request fails while the count is still running, which affects only the batch tools that ask for the count.

### Live driver (`live-driver.ts`)

`liveRead` calls `adapter.getDatasetMeta(source, { rowCount: false })`. Nothing else in the driver changes: the metadata cache, the problem recorded on a failed read, and `isStale` with `updatedAt`.

A New York report, per housing dataset, before and after the fix:

| Before | After |
|---|---|
| `GET /api/views/{id}/columns.json` | `GET /api/views/{id}/columns.json` |
| `GET /api/views/{id}.json` and `GET /resource/{id}.json?$select=count(*) AS n` in parallel; the count timed out twice (2 × 15 s) and the update time was dropped | `GET /api/views/{id}.json` |
| `GET /resource/{id}.json?$select=…&$where=…&$order=:id&$limit=1000&$offset=0` | the same row request |

### Callers that keep the count

`scripts/save-snapshot.ts`, `skeleton/adapters/scripts/record-fixtures.ts` and `skeleton/adapters/live/portals.live.ts` keep calling `getDatasetMeta(source)`, as the lead asked. With independent settling, a count that fails no longer stops `pnpm snapshot:save`: the snapshot is written with `sourceUpdatedAt` from the update-time request. The recorder records every exchange it sees, the failed count included, as before. The live smoke test still fails when the count does not answer, because it asserts `rowCount`.

### Options considered

1. **An option on `getDatasetMeta` (chosen).** One optional argument, honoured by all three adapters, with the old behaviour as the default. Small, and nothing outside `skeleton/adapters` changes.
2. **A separate `getUpdatedAt(source)` method.** Same effect, but a fifth method on the interface in build-spec 8.2, steering `portals.md` and every adapter, for what is one switch on an existing read.
3. **Drop `rowCount` from `getDatasetMeta` everywhere.** Would remove a part of build-spec 8.2 and portal-adapters requirement 7.4 that the recorder and the live smoke test check, which this bugfix does not need.
4. **Keep the count in the driver but read it in the background.** The driver would still send a full-table scan to the city's portal on every report, for a value it throws away.

## Recordings and the end-to-end journeys

The end-to-end replayer (`skeleton/ui/e2e/portal.ts`, `createReplayer`) answers a request from the recording with the same method, origin, path and parameter multiset, and it does not require every recording to be used. After the fix the browser makes no count request, so the recorded count answers in `skeleton/ui/e2e/recordings/` are simply never served, and replay keeps passing without them.

Recordings should hold what the app asks for, so the journeys whose recordings hold a count request are recorded again, one app project at a time:

```
pnpm exec turbo run build --filter=@civic-data-kit/<app>      (repository root)
$env:CDK_E2E_MODE = "record"; pnpm exec playwright test --config e2e/playwright.config.ts --project <app>-chromium-phone <spec files>      (skeleton/ui)
```

`pnpm test:live` runs first, and `pnpm check:privacy` after. A recording is saved only when its test passes (`fixtures.ts`), so a journey whose `@replay` expectations no longer match the live data keeps its old recordings, and the expectation is updated from the new recording only after reading it.

The workaround `NYC_REPORT_JOURNEY` (`skeleton/ui/e2e/lease-check/data.ts`) exists only because later recordings of New York's report lacked the count, which replay refused. With no count request, New York's report journeys in `report.spec.ts` and `look.spec.ts` open the report by its link and replay their own recordings, like Chicago's, and the workaround and `openNycReportThroughSearch` are removed.

## Correctness properties

| # | Property | Requirements |
|---|---|---|
| RC1 | The live driver never asks for the count and keeps the update time. For any portal type, any table, and any behaviour of the count request (it answers, it fails with HTTP 500, 404 or a body that is not JSON, or it never answers), `readPlace` makes no count request, reads the dataset live, and its state's `sourceUpdatedAt` equals the fake portal's update time, with `stale` computed from it. | 2.2, 2.3, 2.4 |
| RC2 | A failed count never drops the update time. For any portal type, any table and any behaviour of the count request as in RC1: `getDatasetMeta(source)` returns `updatedAt` equal to the fake portal's update time, and returns `rowCount` equal to the table's row count exactly when the count answered; `getDatasetMeta(source, { rowCount: false })` makes no count request and returns only `updatedAt`, equal to the same time. When the update-time request fails instead, both calls reject with its problem. | 2.2, 2.5, 2.6, 2.7, 3.1 |

Both are fast-check properties over the fake portals in `skeleton/adapters/test/fake-portals.ts` (200 runs each), in `skeleton/adapters/test/rc-row-count.property.test.ts`. "Never answers" is a request that ends only when its abort signal fires, with a 25 ms timeout, so a property that waited for it would still end.

## Testing strategy

- **Failing tests first.** In `skeleton/adapters/test/live-driver.test.ts`: a New York read whose fixtures hold no count answer must make no count request and keep `sourceUpdatedAt` from `rowsUpdatedAt`; and a read whose count fails while the view document answers must keep `sourceUpdatedAt`. Both fail before the fix: the first because the driver asks for the count, the second because the update time is dropped.
- **Adapter unit tests** with the recorded fixtures, in `socrata.test.ts`, `ckan.test.ts` and `arcgis.test.ts`: `{ rowCount: false }` makes only the update-time request; a failed count keeps `updatedAt` without `rowCount`; a failed update-time request rejects; the default call still gives both. ArcGIS: the UTC refusal still comes before any count request with `{ rowCount: false }`.
- **PA8** (`pa8-fallback.property.test.ts`): its `meta-fails` outcome failed the count requests of CKAN and ArcGIS, which the driver no longer makes. It now fails the update-time requests of the metadata read instead (the first `maxAttempts` `resource_show` requests for CKAN, the layer documents after the column list's for ArcGIS), so the outcome still tests a failed metadata read on every portal.
- **Existing tests** of the driver drop their unused count fixtures.
- `pnpm verify`, then `pnpm check:privacy`.

## Documents changed

- `docs/build-spec.md` section 8.2 and steering `portals.md`: the `getDatasetMeta` signature (C48).
- `.kiro/specs/portal-adapters/design.md`: the three `getDatasetMeta` rows and live driver step 3 point to this spec.
