# 003. Stale-data threshold for datasets updated daily

## Status

Accepted with the `kit-core` spec.

## Context

When a dataset is older than its freshness threshold, every screen that uses it shows a stale-data notice (`docs/build-spec.md` section 2.6). Each mapping states `freshness.staleAfterDays`. The three New York datasets are published as updated daily, according to each dataset's metadata (`docs/deployments/nyc.md`). The earlier illustrative mapping in `docs/build-spec.md` section 6.2 used 14 days.

## Decision

- `staleAfterDays` is 7 for datasets the city updates daily.
- A dataset's age is measured from the source's last update time when it is known, and from the load time otherwise.
- A dataset is stale when its age is greater than `staleAfterDays`. An age of exactly 7 days is not stale.
- A report is stale when any dataset that feeds it is stale.

`datasetAgeDays`, `isStale` and `anyStale` in `skeleton/core/src/freshness.ts` implement this.

## Options considered

- **Measure age from the load time only.** Rejected. A nightly load can succeed while the city has stopped updating the dataset, and the notice would never appear.
- **14 days, as in the earlier example.** Rejected. Renters and diners would see data up to two weeks behind with no notice.
- **1 or 2 days.** Rejected. A short delay in the city's publishing would show the notice on data that is still nearly current.
- **7 days.** Chosen. A few missed daily updates do not trigger the notice, and a source that has stopped is flagged within a week.

## Consequences

- The New York mappings set `"staleAfterDays": 7`.
- Adapters must report the source's last update time (`getDatasetMeta().updatedAt`, section 8.2), so the age is measured from it.
- Datasets with other update frequencies need their own threshold. This record does not set one.
