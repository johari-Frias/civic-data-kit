# 007. Snapshots

## Status

Accepted with the `portal-adapters` spec (change C22, and decisions 1, 2, 3 and 23). The first New York snapshots were saved on 2026-11-26.

## Context

- Build-spec section 9.1 says the live driver serves the newest snapshot when a portal fails, with a "snapshot from {date}" label. It did not give a format.
- New York's restaurant dataset has 296,232 rows and its violations dataset about 11.4 million (V15, `docs/deployments/nyc.md`). GitHub warns above 50 MiB and blocks files larger than 100 MiB (V45). A committed snapshot cannot always hold a whole dataset.
- Section 2.6 says an empty result states that no records were found. Saying so for a place a snapshot does not hold would be false.
- Section 14.1 has an S3 bucket for snapshots, but the live driver must work with no back end.
- Detroit's blight layer compares text without regard to letter case (V41). Snapshot reads compare exactly, as Socrata does.

## Decision

- **Format.** A snapshot is `cities/<city>/snapshots/<datasetKey>.<YYYY-MM-DD>.json`, with the UTC date of `takenAt`. It holds the city, the dataset key, `takenAt`, the source's last update when the portal publishes one, the source block, the mapping's requested columns with their kit types, the scope and the rows. The schema is in `.kiro/specs/portal-adapters/design.md`, "Snapshots". The same content always gives the same bytes: UTF-8 without a byte order mark, LF line endings, one row per line.
- **Privacy.** A snapshot holds only the requested columns. Rows pass through the adapters' column filter, and `pnpm snapshot:save` refuses a snapshot that holds a blocked field or an email address.
- **Scope (decision 1).** Scope `all` holds every row. Scope `places` holds the rows of a listed set of places. A snapshot committed to Git is at most 10 MB (10 000 000 bytes as written). A dataset whose full snapshot would be larger uses scope `places`, and the command refuses a larger file and says why. All three New York datasets use scope `places`. They cover the places in the saved samples, and later the places in each deployment profile's demo list.
- **Where apps read them (decision 2).** Each app build bundles its snapshots as static files, read through a memory store in the browser or a file store in Node.js. Neither makes a request. Snapshots in S3 belong to the warehouse specs.
- **Older snapshots (decision 3).** Running `pnpm snapshot:save` again replaces the previous snapshot of the same dataset and scope. Git history keeps the old files. A file of the same name, taken the same UTC day, is replaced whatever its scope. Snapshots of the other scope from earlier days, and files that fail validation, are left in place and listed.
- **Reading.** The newest snapshot is the valid, compatible file with the latest `takenAt`. A file that fails the schema, is badly named, or comes from another source than the mapping's is reported and not used. A place outside a snapshot's scope is reported as not covered, never as having no records, and the report is incomplete.
- **Letter case in Detroit (decision 23).** No change now. No ArcGIS city exists yet, and Detroit's reads come from the warehouse. When Detroit is added, its identifier columns are checked for mixed letter case and the result is recorded in `docs/deployments/detroit.md`.

## Options considered

- **Scope `all` for every dataset.** Rejected. A full New York snapshot would be far larger than GitHub's limits.
- **A limit closer to GitHub's warning size.** Rejected. 10 MB keeps every committed file far below both GitHub limits.
- **Read snapshots from the S3 bucket.** Rejected for the live driver. It must work with no back end.
- **Delete every older snapshot of a dataset.** Rejected. A snapshot of the other scope may still be useful, and a file that fails validation should be seen and fixed, not removed silently.
- **Keep every older snapshot.** Rejected. Git history already keeps them.
- **Compare text without case in Detroit snapshots now (decision 23).** Deferred. The fact holds for one layer, not for ArcGIS in general.

## Consequences

- `pnpm snapshot:save` writes and refreshes snapshots. The New York snapshots are in `cities/nyc/snapshots/`: 4 places each, 17,809, 71,606 and 23,284 bytes (`docs/deployments/nyc.md`).
- The `lease-check` and `inspection-finder` specs decide how each app build bundles its snapshots.
- The `deployment-profiles` spec adds each profile's demo places, and the snapshots are saved again.
- Screens show "snapshot from {date}" for a dataset read from a snapshot, and never show the empty state for a dataset that does not cover the place.
