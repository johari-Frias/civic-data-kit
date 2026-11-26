# 005. Changes to the build specification for portal-adapters

## Status

Accepted with the `portal-adapters` spec. Change C27 and decisions 16 to 22 were recorded in the spec while its tasks were built.

## Context

`docs/build-spec.md` sections 7.1, 8.2 and 9.1 were written before any portal was read. The New York (Socrata), Boston (CKAN) and Detroit (ArcGIS) portals were read between 2026-11-24 and 2026-11-26. Every fact used here is listed with its source and the time it was checked under "Verified facts" in `.kiro/specs/portal-adapters/design.md` (V1 to V55). The full table of changes is at the top of `.kiro/specs/portal-adapters/requirements.md`.

The build specification left these questions open:

- the `source` block for CKAN and ArcGIS (section 6.2);
- whether SQL search is enabled on Boston's portal (section 7.1);
- the resource IDs, services and layers of Boston and Detroit, and whether Boston's food inspections are still updated (sections 7.2 and 22);
- how an adapter knows which columns to search (section 8.2);
- how the live driver joins datasets and reports a place it cannot fully read (section 9.1).

## Decision

The build specification changes as follows.

| # | Change | Reason |
|---|---|---|
| C16 | A `source` block may take the CKAN form, with `baseUrl` and a lower-case UUID `resourceId`. | Boston's datasets are CKAN DataStore resources named by UUID. |
| C17 | A `source` block may take the ArcGIS form, with `serviceUrl` ending in `/FeatureServer` and `layerId`. A mapping reads one layer or table. | Detroit publishes each dataset as a FeatureServer URL. One service can hold several layers and tables. |
| C18 | `searchAddresses` takes a `SearchQuery` that names the address and trade-name references, the columns to return and the blocked fields. | An adapter cannot know which columns hold an address, and must never search every column. Inspection Finder searches by business name. |
| C19 | Search never uses a full-text search across all columns. | Those searches span blocked columns. Decision record 006. |
| C20 | CKAN search uses `datastore_search_sql`, which is enabled on data.boston.gov. Row reads use `datastore_search`. | `datastore_search` cannot match a prefix of one column. |
| C21 | Column lists use Socrata's type names for every portal, and leave out each portal's row identifier. | The same data must give the same column list from every portal (property 9), and the privacy check tests for the type `text`. |
| C22 | The snapshot format, its scopes and the 10 MB limit for committed snapshots. | Decision record 007. |
| C23 | The live driver joins datasets only by the place ID's scheme, or by a search hit's column values for an `addr:` place, never through `officialIds`. A dataset it cannot join or read is not covered, and the report is incomplete. | Records found through another scheme carry another place ID. An incomplete report must not say that no records were found. |
| C24 | Boston's resource IDs, Detroit's services and layers, and the fact that Boston's food inspections are still updated daily, are recorded as verified. Detroit's deprecated dataset is "Blight Violations (Archive)". | These were **confirm** items. |
| C25 | Paging rules per portal: the order, the page cap and the last-page signal. | Paging must return each row exactly once (property 7). |
| C26 | SODA 2.1 for Socrata rows, CKAN `last_modified` read as UTC, ArcGIS layers refused unless they state UTC, only documented throttling signals, and plain column names only. | Decisions 6, 7, 8, 14 and 15 of the spec. |
| C27 | kit-core's date reader also accepts one space before the time, and the zone forms `±HHmm` and `±HH`. | Boston writes `2026-11-19 14:25:05` and `2018-03-20 14:54:25+00`. Without this every Boston row was rejected as `invalid-date`. |

The live driver lives in `skeleton/adapters`. It is the only user of the adapters, and a separate package would add a package without adding behaviour.

The spec's decisions on its open questions, as they apply here:

- **Boston dates (decisions 4 and 20).** Decision 4 first left Boston's dates out of scope. With the CKAN fake writing Boston's forms (decision 19), every CKAN row was rejected, so property PA3 could not hold. Decision 20 superseded decision 4 and made change C27.
- **Detroit restaurants (decision 5).** The data is split across a layer and two tables joined by `establishment_id`. The adapter reads one layer or table per mapping. How to combine them is decided when Detroit is added.
- **SODA 2 or SODA 3 (decision 7).** Stay on SODA 2.1 `/resource/{id}.json`. It answers cross-origin requests without a token, while SODA 3 needs a token or a signed-in user for every query. Move when Socrata retires SODA 2.
- **CKAN time zone (decision 8).** Read `last_modified` as UTC. CKAN 2.9 fills `metadata_modified` with UTC, and Boston's two times differ by 24 ms. This is inferred, not documented, and a unit test covers it.
- **"Near me" (decision 11).** Spec 11 (`search-and-geocode`) designs it. The adapters have no method for it.
- **Links to places (decision 12).** The `kit-ui` spec decides how report links carry the column values of an `addr:` place. The live driver accepts those values only with an `addr:` place ID.
- **Comparison statistic (decision 13).** It needs `place_stats` from the warehouse, so the live driver does not supply it. With the `warehouse` switch off, Lease Check hides the comparison.
- **ArcGIS time references (decisions 15 and 16).** A layer whose `dateFieldsTimeReference` does not state UTC is refused as `unsupported` for rows, search and metadata. A `null` reference states UTC, as the ArcGIS documentation says. The column list still answers, so a maintainer can inspect the layer.
- **Portals that publish no version (decision 17).** Two absent versions count as equal, and the row-identifier checks still apply. A version present in one read and absent in the other is a change.
- **Column lists before a mapping exists (decision 18).** `plan.json` gains a column-list entry with its own source block and blocked fields, so a column list can be recorded before its test mapping is written.
- **CKAN dates in the fake portal (decision 19).** The fake writes the two forms read live from Boston, not a form no CKAN portal was seen to return.
- **Detroit's slow layer (decision 21).** A read by `parcel_id` alone and an address search run into the layer's time limit of about 55 seconds. The adapters and the live driver stay as designed: such a read falls back to the snapshot with its date. The live smoke test checks Detroit's column list, metadata and a read narrowed by the indexed `neighborhood`, and never searches Detroit. Detroit's reads and search come from the warehouse when it is added.
- **Several spellings of one address (decision 22).** An `addr:` place is read by one search hit's column values, so rows with another spelling are not read. The live driver marks each such dataset with the problem `address-spelling`, and the report is never complete. Spec 11 removes this limit.

## Options considered

- **Keep section 7.1 as written.** Rejected. It lists Socrata `$q` and CKAN `q`, which search blocked columns, and leaves CKAN SQL search unconfirmed.
- **Put the live driver in its own package.** Rejected. It has no other user than the adapters.
- **Move to SODA 3 now.** Rejected. Every query would need a token, and the free path for people who fork the kit must work without one.
- **Guess an ArcGIS layer's time zone from the city.** Rejected. A wrong guess moves a date by a day, so the adapter fails closed instead.
- **Join datasets through `officialIds` in the live driver.** Rejected. Records joined that way would carry another place ID.
- **Keep Boston's dates out of scope (decision 4).** Withdrawn by decision 20. It left the CKAN adapter with no records to show.
- **Lengthen the interactive timeout for Detroit.** Rejected. A user would wait about a minute for each read. The snapshot with its date is the honest answer.
- **Report an `addr:` place as complete.** Rejected. Rows with another spelling are missed, so a complete report could say that no records were found when some exist.
- **Refuse reads from portals that publish no version.** Rejected. The row-identifier checks still catch repeated rows, and refusing would leave such portals unusable.

## Consequences

- `docs/build-spec.md` sections 6, 6.2, 6.5, 7.1, 7.2, 7.3, 8.2, 9.1, 19, 22 and 23, and the steering files `portals.md`, `city-mapping.md` and `tech.md`, describe the new behaviour.
- Mappings may use the CKAN and ArcGIS source forms. Boston and Detroit are added as cities through the `add-a-city` spec.
- The `kit-ui` spec decides the URL scheme for `addr:` places. Spec 11 designs "near me" and matching on normalised addresses. The `lease-check` spec hides the comparison when the `warehouse` switch is off.
- Detroit needs the warehouse for search and reads. When Detroit is added, its identifier columns are checked for mixed letter case (decision record 007).
- Moving to SODA 3 is a later change, made when Socrata retires SODA 2.
- The Python loader in the `warehouse-ingest` spec reads the same source forms and must read the same date forms, because property 12 requires identical output.
