# Requirements: portal-adapters

## Introduction

`portal-adapters` reads city open-data portals. It covers docs/build-spec.md sections 7.1 (portal types), 8.2 (adapter interface) and 9.1 (live driver), with correctness properties 5, 7, 9 and 11 from section 16.2. For property 11 it proves the adapter half. `kit-core` proved the normaliser half (P9 and P10 in `.kiro/specs/kit-core/design.md`).

It adds the package `@civic-data-kit/adapters` in `skeleton/adapters`, with one adapter each for Socrata, CKAN and ArcGIS. The adapters run in browsers and in Node.js and use the platform `fetch`. It also adds the live driver, which reads a place's records through an adapter and the `kit-core` normaliser with no back end, and the snapshots that the live driver serves when a portal fails.

The design depends on facts read from official documentation and from the live portals on 2026-11-24. Each is listed with its source and the time it was checked under "Verified facts" in design.md. The reference portals are New York (Socrata), Boston (CKAN) and Detroit (ArcGIS). Boston and Detroit appear here only as recorded test fixtures. Adding them as cities belongs to section 19 and the `add-a-city` spec. `kit-core` reads Boston's date forms since change C27 (decision 20 in design.md). Adding Detroit's restaurants needs a way to combine a layer with tables, decided when Detroit is added (decision 5 in design.md).

This spec does not cover the warehouse, the report API, the user interface or the AI features. It adds no "near me" query: spec 11 (`search-and-geocode`) designs it (decision 11 in design.md).

### Changes to docs/build-spec.md that this spec makes

Approving this spec approves the changes below. They continue the numbering of the `kit-core` changes (C1 to C15). Task 15 writes them into docs/build-spec.md and the steering files, so that the build specification stays the single source of truth.

| # | Change | Why |
|---|---|---|
| C16 | A mapping's `source` block may take the CKAN form `{ "portal": "ckan", "baseUrl": "https://data.boston.gov", "resourceId": "<resource UUID>", "landingUrl": "<https URL>" }`. | Section 6.2 leaves the CKAN form to this spec. Boston's datasets are CKAN DataStore resources named by UUID (verified, V24 and V25 in design.md). |
| C17 | A mapping's `source` block may take the ArcGIS form `{ "portal": "arcgis", "serviceUrl": "https://…/FeatureServer", "layerId": 0, "landingUrl": "<https URL>" }`. The paths in section 7.1 become `{serviceUrl}/{layerId}/query` and `{serviceUrl}/{layerId}?f=json`. | Detroit's portal publishes each dataset as a FeatureServer URL, which can be copied as it is. One service can hold several layers and tables: Detroit's restaurant service holds three (V37). A mapping reads one layer or table (decision 5 in design.md). |
| C18 | Section 8.2: `searchAddresses(source, query)` takes a `SearchQuery` holding the text, the limit, the address and trade-name column references, the columns to return and the blocked fields, instead of `(source, text, limit)`. `Source` is the mapping's `source` block. For business datasets the search also matches the trade name. | An adapter cannot know which columns hold an address unless it is told, and it must never search every column (C19). Inspection Finder searches by business name or address (section 2.5), and the live driver has no other way to search. |
| C19 | Section 7.1: search never uses a full-text search across all columns. There is no Socrata `$q`, no CKAN `q` given as text and no CKAN `full_text`. Search matches mapped columns only, by exact house number and street prefix (design.md, "Search plans"). | Socrata's `$q` index spans every column (V8), and CKAN's text `q` searches all fields (V20), including blocked ones. A match on a person's name in a blocked column would reveal which building it belongs to. Measured on New York violations: a contains search timed out after 120 seconds, while house number plus street prefix took 362 ms (V19). |
| C20 | Section 7.1, CKAN: address search uses `datastore_search_sql`, so the portal must have SQL search enabled. It is enabled on data.boston.gov. Row reads use `datastore_search` with `fields`, `filters`, `sort`, `limit` and `offset`. | Replaces the note "**Confirm** whether SQL search is enabled on the portal" (V28). `datastore_search` cannot match a prefix of one column. |
| C21 | Column lists use one type vocabulary. `dataTypeName` holds Socrata's type names for every portal. CKAN and ArcGIS types are translated by the table in design.md, and unknown types keep the portal's name with a `ckan:` or `arcgis:` prefix. Each portal's own row identifier column is left out of the column list. | Property 9 needs the same column list from every portal for the same data. The privacy check's free-text rule tests for the type `text`, which ArcGIS calls `esriFieldTypeString` (V34, V38). |
| C22 | Snapshots: the `snapshots/` folder in section 6 holds files named `<datasetKey>.<YYYY-MM-DD>.json`, in the format in design.md. A snapshot holds either all rows (scope `all`) or the rows of a listed set of places (scope `places`). A snapshot committed to Git is at most 10 MB: a dataset whose full snapshot would be larger uses scope `places`, and `pnpm snapshot:save` refuses to write a larger file and says why. Running the command again replaces the previous snapshot of the same dataset and scope, and Git history keeps the older ones. The newest snapshot is the valid file with the latest `takenAt`. A place outside a snapshot's scope is reported as not covered, never as having no records. Each app build bundles its snapshots as static files, so the live driver needs no back end. Snapshots in S3 belong to the warehouse specs. Sections 9.1 and 19 step 8 point to this format. | Section 9.1 names snapshots but not their format. New York's violations dataset has about 11.4 million rows, and GitHub warns above 50 MiB and blocks files larger than 100 MiB (V45), so a committed snapshot cannot always hold a whole dataset. The 10 MB limit keeps every committed file far below both (decisions 1 to 3 in design.md). Saying that no records were found for a place the snapshot does not hold would break the empty-state rule in section 2.6. |
| C23 | Section 9.1: the live driver joins a place's datasets only where they share the identifier scheme in the place ID, or, for a place whose ID uses the `addr:` form, where a search hit supplies the matching column values. It does not join datasets through `officialIds`. A dataset it cannot join, or cannot read and has no usable snapshot for, is reported as not covered, and the report is marked incomplete. | Records found through another scheme would carry another place ID (section 5), so they would not count toward this place. An incomplete report must not say that no records were found. The `kit-ui` spec decides how report links carry the column values of an `addr:` place (decision 12 in design.md). |
| C24 | Sections 7.2, 7.3 and 22 record as verified: the two Boston resource IDs, the two Detroit services and their layers, and that Boston's food inspections are still updated daily although the portal calls the dataset "legacy". Detroit's deprecated dataset is "Blight Violations (Archive)". | These were **confirm** items (V24 to V26, V36, V37). |
| C25 | Section 7.1, notes per portal. Socrata pages are ordered by `:id`, hold at most 50,000 rows, and HTTP 202 is retried. CKAN pages are sorted by `_id`, and the page size comes from the response's `limit`. ArcGIS pages are ordered by the layer's `objectIdField`, hold at most `maxRecordCount` rows, and continue while `exceededTransferLimit` is true. ArcGIS reports errors with HTTP 200 and an `error` object, and a layer must support pagination. | These rules make paging return each row exactly once (property 7). Each comes from the official documentation or a live request (V1 to V4, V20, V30, V33, V38 to V40). |
| C26 | Section 7.1, more notes per portal. Socrata rows are read from SODA 2.1 `/resource/{id}.json`, which answers cross-origin requests without a token. Moving to SODA 3 is a later change, made when Socrata retires SODA 2. CKAN's `last_modified` is read as UTC. An ArcGIS layer whose metadata does not state UTC as its date time reference is refused as `unsupported`. Only HTTP 429 and an ArcGIS error object with code 429 count as throttling, and a `Retry-After` header is honoured when present. Mappings name only plain columns (letters, digits and underscores), so never Socrata's `:@computed_region_*` columns. | These record decisions 6, 7, 8, 14 and 15 in design.md. SODA 3 needs a token or a signed-in user for every query (V9), while SODA 2.1 answers without one (V10). CKAN 2.9 fills `metadata_modified` with UTC (V22), so `last_modified` is read the same way; this is inferred, not documented. An ArcGIS layer with an unknown time reference returns dates as stored (V34), so a guess could move a date by a day. Undocumented throttling codes are not relied on. |
| C27 | `kit-core`'s `parseSourceDate` also accepts one space between date and time, and the zone forms `±HHmm` and `±HH`. Changes kit-core requirement 6.1. | Boston writes `2026-11-19 14:25:05` and `2018-03-20 14:54:25+00` (V32). Without this, every Boston row was rejected as `invalid-date`, and property PA3 (requirement 13.1) could not hold for CKAN data. Decision 20 in design.md. |

The maintainer approves this spec as a whole, including the decisions recorded in design.md.

Task 15 also adds three root commands to `.kiro/steering/tech.md`: `pnpm test:live`, `pnpm snapshot:save` and `pnpm fixtures:record`.

## Glossary

- **Portal:** a city's open-data service: Socrata, CKAN or ArcGIS.
- **Source block:** the `source` object of a mapping file, which says where the dataset lives.
- **Row identifier:** the portal's own unique key for a row: Socrata `:id`, CKAN `_id`, or the ArcGIS layer's `objectIdField`. It is used only for ordering and checking pages, and never reaches a record.
- **Page:** the rows returned by one request.
- **Dataset version:** the portal's last-update mark for a dataset: the Socrata `Last-Modified` response header, the CKAN resource's `last_modified`, or the ArcGIS layer's `editingInfo.lastEditDate`.
- **Search text:** what a user typed into a search box.
- **Snapshot:** a saved copy of a dataset's rows, used when its portal fails.
- **Scope:** which rows a snapshot holds: every row of the dataset (`all`), or the rows of a listed set of places (`places`).
- **Covered:** a dataset covers a place when the live driver read that place's rows from it, from the portal or from a snapshot that includes the place.
- **Complete report:** a report in which every dataset of the app covers the place.

## Requirements

### Requirement 1: Adapter package and interface

**User Story:** As a developer, I want one interface for every portal, so that the rest of the kit never needs to know which portal a city uses.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide the package `@civic-data-kit/adapters` in `skeleton/adapters`, with one adapter for each portal type, `socrata`, `ckan` and `arcgis`, each implementing `listColumns`, `getDatasetMeta`, `fetchRows` and `searchAddresses` as defined in the design (C18).
2. THE SYSTEM SHALL choose the adapter from `source.portal`, and no code outside `skeleton/adapters` SHALL branch on the portal type.
3. THE SYSTEM SHALL return rows as `RawRow` objects that `normaliseBatch` from `@civic-data-kit/core` accepts unchanged.
4. THE SYSTEM SHALL make every HTTP request through a `fetch` function, using the platform's `fetch` unless the caller supplies another.
5. THE SYSTEM SHALL export everything except the snapshot file store, the snapshot file writer and the city loader from the main entry point, which SHALL use no Node.js-only API, and SHALL export those three from `@civic-data-kit/adapters/node`.

### Requirement 2: Source blocks for CKAN and ArcGIS

**User Story:** As a developer adding a Boston or Detroit dataset, I want the mapping file to say exactly where the data lives, so that a wrong address is caught before any request.

#### Acceptance Criteria

1. THE SYSTEM SHALL accept a `source` block in the Socrata form defined by `kit-core`, the CKAN form (C16) or the ArcGIS form (C17), chosen by `portal`, and SHALL reject unknown keys.
2. WHEN a CKAN `baseUrl` is not an absolute `https` URL without a query, a fragment or a trailing slash, THE SYSTEM SHALL reject the mapping and name the field.
3. WHEN a CKAN `resourceId` is not a lower-case UUID, THE SYSTEM SHALL reject the mapping and name the field.
4. WHEN an ArcGIS `serviceUrl` is not an absolute `https` URL whose path ends in `/FeatureServer`, without a query or a fragment, THE SYSTEM SHALL reject the mapping and name the field.
5. WHEN an ArcGIS `layerId` is not a whole number of 0 or more, THE SYSTEM SHALL reject the mapping and name the field.
6. THE SYSTEM SHALL keep every existing Socrata mapping valid without change.

### Requirement 3: Requests

**User Story:** As a person named in a blocked column, I want the kit never to ask a portal for that column, so that my name never leaves the portal through the kit.

#### Acceptance Criteria

1. WHEN an adapter reads rows, THE SYSTEM SHALL request exactly the query's columns plus the portal's row identifier, and SHALL never request all columns.
2. THE SYSTEM SHALL never name a blocked field in any request.
3. WHEN a query names a blocked field, or a column that is not a plain identifier (letters, digits and underscores, not starting with a digit), THE SYSTEM SHALL refuse the query before any request and name the column.
4. THE SYSTEM SHALL never use a full-text search that spans all columns: Socrata `$q`, CKAN `q` given as text, or CKAN `full_text` (C19).
5. THE SYSTEM SHALL request ArcGIS results without geometry.
6. WHERE a deployment configures a Socrata app token, THE SYSTEM SHALL send it only in the `X-App-Token` header of requests to Socrata portals, and SHALL never place it in a URL, an error, a fixture or a snapshot.

### Requirement 4: Blocked fields in responses

**User Story:** As a person named in a blocked column, I want any such value that arrives anyway removed at once, so that it never reaches records, rejects, logs, fixtures or snapshots.

#### Acceptance Criteria

1. WHEN a response arrives, THE SYSTEM SHALL keep only the query's columns in each row, removing every blocked field and every other column before any other step.
2. THE SYSTEM SHALL leave out of each row every value that is null, and every value that is not text, a finite number or true or false.
3. THE SYSTEM SHALL keep only `fieldName`, `name` and `dataTypeName` from a column list and only `updatedAt` and `rowCount` from dataset metadata, and SHALL discard the rest of every metadata response.
4. THE SYSTEM SHALL never place a value from a response row, the search text or the app token in an error.
5. THE SYSTEM SHALL write no logs from the adapters or the live driver.

### Requirement 5: Paging

**User Story:** As a renter, I want every record of a building shown exactly once, so that the counts are true.

#### Acceptance Criteria

1. THE SYSTEM SHALL read rows in pages ordered by the portal's row identifier.
2. THE SYSTEM SHALL never ask for more rows per page than the portal's maximum, and SHALL continue until the portal shows that the last page has been reached (C25).
3. WHEN the dataset does not change during a read, THE SYSTEM SHALL return each matching row exactly once.
4. WHEN a row identifier appears twice in one read, or a page that should hold rows holds none, THE SYSTEM SHALL stop the read with the problem `paging-inconsistent`.
5. WHEN the dataset version changes during a read of more than one page, THE SYSTEM SHALL stop the read with the problem `data-changed`.
6. WHEN an ArcGIS layer does not support pagination, THE SYSTEM SHALL refuse to read it with the problem `unsupported`.

### Requirement 6: Search text

**User Story:** As a renter typing an address, I want suggestions that come only from address columns and that nothing I type can turn into a different query.

#### Acceptance Criteria

1. THE SYSTEM SHALL clean search text before use: keep at most the first 100 characters, remove accents, convert letters to capitals, replace every character other than A to Z, 0 to 9, space, apostrophe, hyphen, slash and ampersand with a space, and collapse runs of spaces.
2. WHEN the cleaned text is empty, THE SYSTEM SHALL return no hits and make no request.
3. THE SYSTEM SHALL place search text in a query only inside string literals, with each single quote doubled.
4. THE SYSTEM SHALL match the text only against the dataset's address columns and, for business datasets, its trade-name columns, following the search plan rules in the design.
5. THE SYSTEM SHALL return at most `limit` distinct combinations of the requested place columns, where `limit` is a whole number from 1 to 50.
6. THE SYSTEM SHALL build, for any search text, a query that the portal's query language accepts and whose structure is the search plan (property 5).

### Requirement 7: Column lists and dataset metadata

**User Story:** As a maintainer, I want every portal's column list and last-update time in one form, so that schema checks and freshness work the same way everywhere.

#### Acceptance Criteria

1. THE SYSTEM SHALL return a dataset's columns as `{ fieldName, name, dataTypeName }`, with types translated to the kit's names (C21), and without the portal's row identifier column.
2. THE SYSTEM SHALL return `updatedAt` as an ISO 8601 date-time with an offset, taken from Socrata `rowsUpdatedAt`, from the CKAN resource's `last_modified` read as UTC, or from the ArcGIS layer's `editingInfo.lastEditDate`.
3. WHEN a portal does not publish the time, THE SYSTEM SHALL leave `updatedAt` out, so that freshness is measured from the load time.
4. THE SYSTEM SHALL return `rowCount` as the portal's exact row count, and SHALL leave it out when the portal reports only an estimate.

### Requirement 8: Errors, rate limits and retries

**User Story:** As a renter on a phone, I want a slow or busy portal handled calmly, so that I see the saved snapshot quickly instead of an error.

#### Acceptance Criteria

1. WHEN a request fails with a network error, a timeout, HTTP 202, 429, 500, 502, 503 or 504, or an ArcGIS error object with code 429, 500, 502, 503 or 504, THE SYSTEM SHALL retry it within the limits of its retry policy.
2. WHEN a response carries a `Retry-After` header, THE SYSTEM SHALL wait that long before the next attempt if the wait is within the policy's limit, and SHALL otherwise stop with the problem `throttled`.
3. THE SYSTEM SHALL use the interactive retry policy for the live driver and the batch retry policy for making snapshots and recording fixtures, with the limits stated in the design.
4. WHEN retries are used up, or a request fails in a way that is not retried, THE SYSTEM SHALL stop with one of the problem codes in the design, and the error SHALL name the portal, the endpoint without its query string, and the HTTP status.
5. WHEN a response is not JSON, or does not have the shape the portal documents, THE SYSTEM SHALL stop with the problem `malformed`.
6. WHEN a portal reports that a requested column does not exist, THE SYSTEM SHALL stop with the problem `schema-drift`, naming the column wherever the portal names it.
7. THE SYSTEM SHALL treat as throttling only HTTP 429 and an ArcGIS error object whose code is 429, and SHALL handle every other portal code, including undocumented throttling codes, by the portal's ordinary error rules.

### Requirement 9: Live driver

**User Story:** As someone who forks the kit, I want the apps to read a place's records straight from the city's portal, so that they work with no back end.

#### Acceptance Criteria

1. WHEN a place is requested, THE SYSTEM SHALL read its rows through the adapters from every dataset of the requested app in that city that it can join to the place (C23), and SHALL normalise them with `normaliseBatch`, the city timezone and the current time.
2. THE SYSTEM SHALL return the place, its records, the rejects, the summary, the questions to ask and one state for each dataset of the app, and SHALL return only records of that place.
3. WHEN search text is given, THE SYSTEM SHALL search every dataset of the app in that city and return each place once, built by `normaliseBatch` from the matching rows.
4. THE SYSTEM SHALL mark each dataset it read as stale or not with `isStale`, and SHALL mark the report stale when any dataset it read is stale.
5. WHEN a dataset cannot be joined to the place, THE SYSTEM SHALL make no request to that dataset and SHALL report it as not covered.
6. WHEN any dataset of the app does not cover the place, THE SYSTEM SHALL mark the report incomplete, so that no screen says that no records were found.
7. WHEN a dataset's live column list lacks a column that its mapping requests, THE SYSTEM SHALL not read that dataset's rows, SHALL report `schema-drift` with every missing column, and SHALL use the dataset's snapshot.
8. WHEN a read stops with `data-changed`, THE SYSTEM SHALL repeat it up to two more times before using the snapshot.
9. THE SYSTEM SHALL reuse a dataset's column list and metadata for 15 minutes before reading them again.
10. THE SYSTEM SHALL validate with zod every input that can come from a URL or a user before using it.
11. WHEN `match` values are given with a place ID that does not use the `addr:` form, THE SYSTEM SHALL refuse the input before any request (C23).

### Requirement 10: Snapshot fallback

**User Story:** As a renter, when the city's portal is down, I want to see the last saved data with its date, so that I can still read the record and know how old it is.

#### Acceptance Criteria

1. IF a dataset's portal does not respond, or a read of it stops with any problem, THEN THE SYSTEM SHALL serve the newest snapshot of that dataset and SHALL report the snapshot's `takenAt`, so that screens can show "snapshot from {date}".
2. THE SYSTEM SHALL treat as newest the valid snapshot of that city and dataset with the latest `takenAt`, and SHALL report every snapshot file of the dataset that fails validation.
3. THE SYSTEM SHALL pass snapshot rows through the same column filter and normaliser as live rows, with `takenAt` as the load time.
4. WHEN a snapshot's scope does not include the requested place, THE SYSTEM SHALL report the dataset as not covered, and SHALL NOT report that no records were found.
5. WHEN a snapshot's source differs from the mapping's source, or the snapshot lacks a column that the mapping requests, THE SYSTEM SHALL not use it and SHALL report why.
6. WHEN no usable snapshot exists, THE SYSTEM SHALL report the dataset as not read, with the portal's problem.
7. WHEN search falls back to a snapshot, THE SYSTEM SHALL match the snapshot's rows with the same search plan as the portal query.
8. THE SYSTEM SHALL read snapshots through stores that make no request: a memory store for the snapshot files bundled with an app build, and a file store for Node.js. It SHALL read no snapshot from a back end or from S3.

### Requirement 11: Snapshot files

**User Story:** As a maintainer, I want one command that saves and refreshes a snapshot safely, so that the fallback never holds personal data or a broken file.

#### Acceptance Criteria

1. THE SYSTEM SHALL validate snapshot files against the schema in the design, and SHALL name them `<datasetKey>.<YYYY-MM-DD>.json` in `cities/<city>/snapshots/`, with the UTC date of `takenAt`.
2. THE SYSTEM SHALL provide `pnpm snapshot:save`, which reads a dataset through its adapter with the batch retry policy, for all rows or for listed places, and writes a snapshot.
3. THE SYSTEM SHALL write only the mapping's requested columns, and SHALL never write a snapshot that holds a blocked field or an email address, or whose dataset's live column list lacks a requested column.
4. WHEN a read fails, THE SYSTEM SHALL write nothing and SHALL leave existing snapshots unchanged.
5. WHEN the command writes a snapshot, THE SYSTEM SHALL then remove the previous snapshot of the same dataset and scope, SHALL replace a file of the same name whatever its scope, and SHALL leave every other snapshot file of the dataset in place and list it.
6. THE SYSTEM SHALL write the same bytes for the same snapshot content, as UTF-8 without a byte order mark and with LF line endings.
7. WHEN a snapshot would be larger than 10 MB (10 000 000 bytes as written), THE SYSTEM SHALL write nothing, SHALL leave existing snapshots unchanged, and SHALL say that the snapshot exceeds the 10 MB limit for snapshots committed to Git, with its size.

### Requirement 12: Tests without the network

**User Story:** As a contributor, I want the tests to run anywhere without network access, and still to prove the adapters against real portal responses.

#### Acceptance Criteria

1. THE SYSTEM SHALL run every test in `pnpm verify` without network access, using a fake `fetch` that serves recorded responses and fails the test on any request it has not recorded.
2. THE SYSTEM SHALL keep recorded responses in `skeleton/adapters/test/fixtures/`, with blocked fields removed, metadata reduced to the keys the adapters read, and no app token.
3. THE SYSTEM SHALL extend `pnpm check:privacy` to those fixtures, so that a blocked key, an email address, or a personal-looking column that the fixture's mapping does not block is reported.
4. THE SYSTEM SHALL provide `pnpm test:live`, a separate command that checks the adapters against the live portals, SHALL keep it out of `pnpm verify`, and SHALL give it no skipped tests.
5. THE SYSTEM SHALL test properties 5, 7, 9 and 11 from section 16.2 and the other properties in the design with fast-check, at least 200 runs each.

### Requirement 13: The same shape from every portal

**User Story:** As a developer, I want the same data to give the same records whichever portal a city uses, so that no screen needs portal-specific code.

#### Acceptance Criteria

1. WHEN the same data is read through the Socrata, CKAN and ArcGIS adapters, THE SYSTEM SHALL return rows with the same keys, and normalising them SHALL give deep-equal records and places, and rejects with the same positions and reasons (property 9).
2. WHEN the same columns are listed through the three adapters, THE SYSTEM SHALL return the same column list.
3. THE SYSTEM SHALL pass each value to the normaliser as the portal returned it, apart from the removals in requirement 4.
4. WHEN an ArcGIS layer's metadata does not state UTC as its date time reference, THE SYSTEM SHALL refuse to read rows, search or read dataset metadata from that layer with the problem `unsupported`, and SHALL say why, instead of guessing the time zone.
