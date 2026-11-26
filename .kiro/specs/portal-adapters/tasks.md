# Implementation Plan: portal-adapters

After every task:

- Run `pnpm verify`. The task is done only when it passes.
- Append an entry to `docs/kiro-log.md` (build-spec section 17.9).

Property-test tasks are required. Every property test runs at least 200 cases. No test in `pnpm verify` uses the network. Take every option of Vitest, fast-check, zod, TypeScript and the platform `fetch` from the installed package's types or its official documentation, and every portal fact from "Verified facts" in design.md.

- [x] 1. Set up the adapters package
  - [x] 1.1 Create `skeleton/adapters` with `package.json`, `tsconfig.json` and `vitest.config.ts`
    - `package.json`: name `@civic-data-kit/adapters`, `"type": "module"`, exports `"."` → `./src/index.ts` and `"./node"` → `./src/node.ts`, dependencies `@civic-data-kit/core` (`workspace:*`) and zod, scripts `typecheck` and `test` as in core.
    - `tsconfig.json` extends `tsconfig.base.json` and adds the `DOM` library, so that `fetch`, `Response` and `AbortController` have the web platform's types. Include `src`, `test`, `live`, `scripts` and both Vitest config files.
    - `vitest.config.ts` defines the project `adapters` with `test/**/*.test.ts`. Confirm that the root `vitest.config.ts` picks it up.
    - Add `@civic-data-kit/adapters` as a `workspace:*` development dependency of the root package, because `scripts/save-snapshot.ts` imports it.
    - _Requirements: 1.1, 1.4, 1.5_
  - [x] 1.2 Create `src/index.ts` and a browser-safety test
    - The test checks that no file in `src` except `node.ts` imports `node:` modules or uses `require(`, `process.`, `Buffer` or `__dirname`, and that `index.ts` exports nothing from `node.ts`.
    - _Requirements: 1.5_

- [x] 2. Source blocks in core (C16, C17)
  - [x] 2.1 Change `skeleton/core/src/mapping.ts`: the `source` union, `SourceSchema` and the three member types, with the rules in design.md
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - [x] 2.2 Unit tests, one per rule, each naming the field
    - Cover a trailing slash, a query, a fragment, `http`, an upper-case UUID, a URL not ending in `/FeatureServer`, a negative or fractional `layerId`, and an unknown key.
    - Confirm that the three New York mappings still pass `pnpm test:conformance`.
    - _Requirements: 2.1–2.6_
  - [x] 2.3 Extend the mapping generator in `skeleton/core/test/arbitraries.ts` to all three source forms, and run the core property tests
    - _Requirements: 2.1_

- [x] 3. Shared building blocks
  - [x] 3.1 Write `src/types.ts` and `src/errors.ts`: the interface, the query schemas, `AdapterContext`, `PortalError` and its problem codes
    - Messages follow the rule in design.md: no response bodies, row values, search text, query strings or tokens.
    - _Requirements: 1.1, 3.3, 4.4, 8.4_
  - [x] 3.2 Write `src/rows.ts`: `toRawRow`, the plain-identifier rule and query validation
    - Unit tests include a column named like Socrata's `:@computed_region_…` columns, refused as `invalid-query` and named (decision 14 in design.md).
    - _Requirements: 3.2, 3.3, 4.1, 4.2_
  - [x] 3.3 Write `src/queries.ts`: `placeColumns`, `rowQueryFor` and `searchQueryFor`
    - _Requirements: 1.3, 6.4_
  - [x] 3.4 Write `src/column-types.ts` with the table in design.md, and unit tests for every row of it
    - _Requirements: 7.1_
  - [x] 3.5 Write `src/http.ts`: `getJson`, `INTERACTIVE_RETRY`, `BATCH_RETRY`, the timeout, `Retry-After` in seconds and as an HTTP date, and the outcome table
    - `sleep`, `random` and `now` come from the context, so tests control time.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_
  - [x] 3.6 Unit tests for `http.ts`
    - Each retried status, Socrata's 202, a network error, a timeout, `Retry-After` within and above the limit and as an HTTP date, a Socrata 429 with and without `Retry-After`, an ArcGIS error object with code 400 and `messageCode` `GWM_0026` handled as an ordinary error with one attempt (decision 6 in design.md), a body that is not JSON, an endpoint without its query string, and a token that never appears in a message.
    - _Requirements: 3.6, 4.4, 8.1–8.5, 8.7_
  - [x] 3.7 Property test PA5: retries stay within their limits
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [x] 3.8 Write `src/search.ts`: `cleanSearchText`, `buildSearchPlan` and `evaluatePlan`
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  - [x] 3.9 Unit tests for `search.ts`
    - A New York join with a house number, a street name alone, a house number alone, a single address column, a `first` list, a business trade name, a `number` first column with and without a whole-number word, accents, apostrophes, a 101-character input, and text that cleans to nothing.
    - _Requirements: 6.1–6.5_
  - [x] 3.10 Write `src/paging.ts`: the paging loop and the version check
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [x] 4. Test infrastructure
  - [x] 4.1 Write `test/dialects.ts`: parsers for Socrata `$where`, CKAN SQL and ArcGIS `where` as the builders emit them, with unit tests
    - The CKAN parser treats a backslash before a quote as an error, as CKAN does (V31).
    - _Requirements: 6.6_
  - [x] 4.2 Write `test/fake-fetch.ts`, with unit tests
    - It matches method, origin, path and the multiset of query parameters, fails the test on any other request, and fails on any token the test did not set.
    - _Requirements: 12.1_
  - [x] 4.3 Write `test/fake-portals.ts`, with unit tests
    - Each fake encodes values as its portal does (V18, V30, V39), applies its page cap and last-page signal, carries a dataset version, and can inject status codes, `Retry-After`, malformed bodies, repeated rows and changes between requests.
    - The ArcGIS fake states UTC as its date time reference in the form read from the live Detroit layer document (V47 in design.md), and can leave it out. Task 8.2 confirms that form against the recorded layer document.
    - _Requirements: 5.2, 12.1, 13.4_
  - [x] 4.4 Write `test/arbitraries.ts`
    - Logical tables, mappings that differ only in `source`, row and search queries, adversarial text, and blocked fields holding generated person-like names, phone numbers and email addresses.
    - _Requirements: 12.5_

- [x] 5. Fixture recorder and privacy check
  - [x] 5.1 Write `skeleton/adapters/scripts/record-fixtures.ts`, the empty `test/fixtures/plan.json`, and the root command `fixtures:record`
    - Follow "Recorded fixtures" in design.md: the reductions, the refusals and the output. It prints no row values.
    - The recorder takes the adapter for each plan entry from `src/adapters.ts`. Create that file here with an empty registry. Tasks 6.1, 7.1 and 8.1 each register their adapter, and task 9.1 finishes it.
    - Unit tests run the recorder against the fake portals and check every reduction and every refusal.
    - _Requirements: 4.3, 12.2_
  - [x] 5.2 Extend `scripts/privacy.ts` to `skeleton/adapters/test/fixtures/`, with tests on temporary folders
    - Plant a fixture with a blocked key, one with an email address, one whose URL names a blocked field, one with a token parameter, one with no mapping, and a column list with an unblocked personal-looking column. Each must be reported.
    - Widen the `privacy-check` hook's matcher in `.kiro/hooks/kit.json` to include `skeleton/adapters`.
    - _Requirements: 12.3_

- [x] 6. Socrata adapter
  - [x] 6.1 Write `src/socrata.ts` as in design.md
    - _Requirements: 1.1, 3.1, 3.2, 3.4, 3.6, 5.1, 5.2, 5.5, 6.3, 6.4, 7.1–7.4, 8.6_
  - [x] 6.2 Add the Socrata entries to `plan.json` and record them with `pnpm fixtures:record`
    - Take the `camis` from `cities/nyc/fixtures/restaurant-inspections.sample.json`, choosing one with at least five rows.
    - Run `pnpm check:privacy`.
    - _Requirements: 12.2_
  - [x] 6.3 Unit tests with the recorded fixtures
    - Paging over three pages, `:id` removed from rows, the quoted literal on `buildingid`, `rowsUpdatedAt` and the count, `cachedContents`, `owner` and `tableAuthor` discarded, HTTP 400 `query.soql.no-such-column` as `schema-drift` naming the column, HTTP 404 as `not-found`, the token sent only as `X-App-Token`, no `$q` in any request, and records that pass `CivicRecordSchema` and `PlaceSchema`.
    - _Requirements: 3.1, 3.4, 3.6, 4.3, 5.1, 7.1–7.3, 8.4, 8.6_

- [x] 7. CKAN adapter
  - [x] 7.1 Write `src/ckan.ts` as in design.md
    - Add the column-list plan entries of decision 18 to the recorder and the privacy check, and write the CKAN fake's dates in Boston's forms (decision 19).
    - _Requirements: 1.1, 3.1, 3.2, 3.4, 5.1, 5.2, 5.5, 6.3, 6.4, 7.1–7.4, 8.6_
  - [x] 7.2 Write `test/fixtures/mappings/boston-building-violations.mapping.json` and record the CKAN entries
    - Record the column list first, with a column-list entry (decision 18), and save it beside the mapping. Take every column name from it.
    - Block the columns listed in V27 and in design.md "Test mappings". Have the `privacy-reviewer` agent check the blocked list against the column list before recording any rows, and apply its findings.
    - Choose a `sam_id` with at least five rows with a query that returns only identifiers and counts.
    - Run `pnpm check:privacy`.
    - _Requirements: 3.2, 12.2_
  - [x] 7.3 Unit tests with the recorded fixtures
    - `_id` left out of the column list and removed from rows, `last_modified` read as UTC from the recorded `resource_show` response (decision 8 in design.md), `total_was_estimated`, a response `limit` lower than asked, the SQL search, HTTP 409 as `schema-drift` naming the field, HTTP 404 as `not-found`, HTTP 403 as `rejected-query`, and no `q` or `full_text` in any request.
    - The Boston rows normalise into records with no `invalid-date` rejects, and every place is built (decision 20 in design.md, which supersedes decision 4).
    - _Requirements: 3.1, 3.4, 4.3, 5.1, 5.2, 7.1–7.4, 8.4, 8.6_

- [x] 8. ArcGIS adapter
  - [x] 8.1 Write `src/arcgis.ts` as in design.md
    - Include the UTC time reference check (decision 15 in design.md). Task 8.2 confirms its exact form against the recorded layer document.
    - _Requirements: 1.1, 3.1, 3.2, 3.5, 5.1, 5.2, 5.5, 5.6, 6.3, 6.4, 7.1–7.4, 8.1, 8.6, 8.7, 13.3, 13.4_
  - [x] 8.2 Write `test/fixtures/mappings/detroit-blight-tickets.mapping.json` and record the ArcGIS entries
    - Record the column list first and save it beside the mapping. Take every column name from it.
    - Block every column listed for blight tickets in V43, and `ordinance_description`. Have the `privacy-reviewer` agent check the blocked list against the column list before recording any rows, and apply its findings. Task 8.4 also blocked `zip_code` (V53), and the column list, rows and search were recorded again.
    - Choose a `parcel_id` with at least five tickets with a query that returns only identifiers and counts.
    - Read from the recorded layer document the exact form in which it states UTC as its date time reference (`dateFieldsTimeReference`, V38), and confirm that `arcgis.ts` accepts exactly that form and refuses every other.
    - Run `pnpm check:privacy`.
    - _Requirements: 3.2, 12.2, 13.4_
  - [x] 8.3 Unit tests with the recorded fixtures
    - `exceededTransferLimit` paging, `resultRecordCount` capped at `maxRecordCount`, the object ID left out of the column list and removed from rows, no geometry, a numeric literal and a value that cannot match a number column, date-only and date values passed through, an error object with HTTP 200 for each mapping in design.md, a layer without pagination as `unsupported`, a layer document changed to leave out or alter its UTC time reference refused as `unsupported` by `fetchRows`, `searchAddresses` and `getDatasetMeta` while `listColumns` answers, and records that pass `CivicRecordSchema` and `PlaceSchema`.
    - _Requirements: 3.1, 3.5, 4.3, 5.1, 5.2, 5.6, 7.1–7.3, 8.1, 8.4, 8.6, 13.3, 13.4_
  - [x] 8.4 Run the `privacy-reviewer` agent on `skeleton/adapters/test/fixtures/` and apply its findings
    - _Requirements: 12.2, 12.3_

- [x] 9. Choosing an adapter
  - [x] 9.1 Finish `src/adapters.ts` (`createAdapters`) and write the test that no other file chooses behaviour by portal type
    - _Requirements: 1.2_

- [x] 10. Properties across adapters
  - [x] 10.1 Property test PA1: query safety
    - _Requirements: 3.2, 3.3, 3.4, 6.1–6.6_
  - [x] 10.2 Property test PA2: paging returns each row once
    - _Requirements: 5.1–5.5_
  - [x] 10.3 Property test PA3: the same shape from every portal
    - _Requirements: 7.1, 13.1, 13.2, 13.3_
  - [x] 10.4 Property test PA4: blocked fields never pass the adapter
    - Covers requests, rows, search hits, metadata, error messages and normalised output. Built snapshots join the property in task 11.1, which writes `buildSnapshot`.
    - _Requirements: 3.1, 3.2, 4.1–4.4, 11.3_

- [x] 11. Snapshots
  - [x] 11.1 Write `src/snapshot.ts`: `SnapshotSchema`, `snapshotFileName`, `SNAPSHOT_MAX_BYTES`, `buildSnapshot`, `serialiseSnapshot`, `memorySnapshotStore`, `newestSnapshot`, `snapshotRows`, `snapshotCovers` and `searchSnapshot`
    - Extend property test PA4 (task 10.4) to the snapshots `buildSnapshot` builds from the rows it reads: no blocked key and no blocked value.
    - _Requirements: 10.2, 10.3, 10.5, 10.7, 10.8, 11.1, 11.3, 11.6, 11.7_
  - [x] 11.2 Write `src/node.ts`: `fileSnapshotStore`, `writeSnapshotFile` (temporary file, then rename) and `loadLiveCity`
    - _Requirements: 1.5, 10.8, 11.1, 11.4_
  - [x] 11.3 Write `scripts/save-snapshot.ts` and the root command `snapshot:save`, following the steps in design.md "Making and refreshing a snapshot"
    - _Requirements: 11.2, 11.3, 11.4, 11.5, 11.7_
  - [x] 11.4 Unit tests
    - Each schema rule, a badly named file, a file that is not JSON, bytes that do not change between runs, no byte order mark and LF endings, and stores that call no `fetch`.
    - The command on a temporary city folder with the fake portals: `--all`, `--place`, a drifted column list, a failed read, a planted email address, and a place ID with the wrong scheme.
    - Replacing (decision 3 in design.md): the previous snapshot of the same scope removed once the new file is written; a same-day file of the other scope replaced; a snapshot of the other scope from an earlier day and a file that fails validation left in place and listed.
    - The size limit (decision 1 in design.md): `--all` on a table whose rows pass 10 000 000 bytes stops during the read, and `--place` whose final text passes the limit stops at the size check. Both write nothing, leave existing snapshots unchanged and state the size and the limit. A snapshot of exactly 10 000 000 bytes is written.
    - _Requirements: 10.2, 10.5, 10.8, 11.1–11.7_
  - [x] 11.5 Property test PA6: a snapshot gives the same report
    - PA6 found that `snapshotRows`, comparing with core's trimming `cell`, returned a row stored as `"P4 "` that the portal does not return for `P4`. `snapshotRows` now compares as a portal does (design.md, "Reading").
    - _Requirements: 10.1, 10.3, 11.1, 11.6_
  - [x] 11.6 Property test PA7: the newest valid snapshot wins
    - _Requirements: 10.2, 10.5_

- [x] 12. Live driver
  - [x] 12.1 Write `src/driver.ts`: `DataDriver`, its input schemas and its result types
    - `match` is accepted only with a place ID in the `addr:` form (decision 12 in design.md).
    - _Requirements: 9.2, 9.10, 9.11_
  - [x] 12.2 Write `src/live-driver.ts`: `parseLiveCity` and `createLiveDriver`, following the `readPlace` and `search` steps in design.md
    - _Requirements: 9.1–9.9, 9.11, 10.1–10.7_
  - [x] 12.3 Unit tests with the New York fixtures through the fake `fetch`
    - Violations and complaints joined on `hpd-building`; a portal that is down, served from a snapshot with its `takenAt`; a drifted column list; a place outside the snapshot's scope, reported as not covered and the report incomplete; no snapshot; a stale dataset; a `data-changed` read repeated and then successful; a dataset with another scheme reported as `not-joined` with no request; an `addr:` place read through `match`; `match` given with a place ID in another form, refused before any request; search that merges both datasets, returns each place once and gives `match` only to `addr:` hits; snapshots read through `memorySnapshotStore` with no request for them; and invalid input refused before any request.
    - _Requirements: 9.1–9.11, 10.1–10.8_
  - [x] 12.4 Property test PA8: fallback is total and honest
    - _Requirements: 9.5–9.8, 10.1, 10.4, 10.6_

- [x] 13. Live smoke test
  - [x] 13.1 Write `vitest.live.config.ts`, `live/portals.live.ts` and the root command `test:live`, as in design.md "Testing strategy"
    - Confirm that `pnpm test --run` lists no file from `live/`, and that the live tests contain no skipped test.
    - Follow decision 21 for Detroit: its column list, metadata and the row read narrowed by the indexed `neighborhood`, and no live search. The details settled here are in design.md "Testing strategy".
    - _Requirements: 12.4_
  - [x] 13.2 Run `pnpm test:live` and record its output in the Kiro log entry
    - A failure caused by a changed portal is a finding: stop and report it with the evidence. Do not change a test to make it pass.
    - _Requirements: 12.4_

- [x] 14. New York snapshots
  - [x] 14.1 Save a snapshot of each New York dataset with `pnpm snapshot:save --place …`, with scope `places` (decision 1 in design.md)
    - Places for `housing-violations` and `housing-complaints`: every `nyc:hpd-building:` place ID that `normaliseBatch` builds from `cities/nyc/fixtures/housing-violations.sample.json` and `cities/nyc/fixtures/housing-complaints.sample.json`, the same list for both datasets, so that a sample building's report stays complete when the portal fails.
    - Places for `restaurant-inspections`: every `nyc:camis:` place ID that `normaliseBatch` builds from `cities/nyc/fixtures/restaurant-inspections.sample.json`.
    - Leave out `addr:` places, because `--place` takes only the mapping's own scheme. When deployment profiles exist (spec 20, `deployment-profiles`), the places in a profile's demo list are added and the snapshots saved again.
    - If the command refuses a file over 10 MB, stop and report it to the maintainer with the size. Do not drop places to make the file fit.
    - Run `pnpm check:privacy` and `pnpm test:conformance`.
    - Record the command, the scope, the place IDs, the row counts and the file sizes in `docs/deployments/nyc.md`.
    - _Requirements: 10.1, 11.1–11.3, 11.7_

- [x] 15. Keep the build specification the single source of truth
  - [x] 15.1 Write changes C16 to C27 into `docs/build-spec.md`, sections 6, 7.1, 7.2, 7.3, 8.2, 9.1, 19, 22 and 23
    - C27 (Boston's date forms) goes into the Boston note in section 7.3, and the term "Snapshot" in section 23 follows C22. The snapshot rules are a new section 6.5.
    - _Requirements: all_
  - [x] 15.2 Update `.kiro/steering/portals.md` and `.kiro/steering/city-mapping.md` to match, and add `pnpm test:live`, `pnpm snapshot:save` and `pnpm fixtures:record` to the commands table in `.kiro/steering/tech.md`
    - _Requirements: all_
  - [x] 15.3 Write decision records `docs/decisions/005` to `008` for the decisions listed in design.md "Decisions", each including the decisions on the open questions that it names
    - C27 and decisions 16 to 22 go into 005, and decision 23 into 007 (design.md "Decisions").
    - _Requirements: all_

- [x] 16. Final check
  - [x] 16.1 Run `pnpm verify`, `pnpm test:conformance`, `pnpm test:glossary`, `pnpm check:privacy` and `pnpm test:live`
    - Confirm that every acceptance criterion in requirements.md is covered by at least one test, and list the mapping in the Kiro log entry.
    - The check found two criteria without a test of their own: 1.4 (the platform's `fetch` as the default) and 12.4 (the command kept out of `pnpm verify`, with no skipped tests). A test in `test/http.test.ts` and `test/live-smoke.test.ts` now cover them.
    - _Requirements: all_
