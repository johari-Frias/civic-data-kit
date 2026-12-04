# Chicago

This is the deployment log for Chicago. Facts come from live reads on 2026-12-04 (UTC), listed under Evidence, and from the fixture files in `cities/chicago/fixtures/`. Each read says whether it went through the socrata MCP server or straight to the portal.

## Datasets

| Dataset key | Socrata ID | Rows (`count(*)`) | Last updated (`rowsUpdatedAt`, UTC) | Update frequency as published |
|---|---|---|---|---|
| building-violations | 22u3-xenr | 2,039,077 | 2026-12-03T07:54:31Z | "Data is updated daily" |
| food-inspections | 4ijn-s7e5 | 319,170 | 2026-12-03T10:12:59Z | "Updated daily" |

- Row counts come from the socrata MCP server (`socrata_query_dataset`, `count(*)`). The MCP server's `socrata_get_dataset` reported 1,961,137 and 318,177 rows, which it takes from the column cache, so they are older.
- Last updated and frequency come from `https://data.cityofchicago.org/api/views/{id}.json` (portal, direct). The frequency is `metadata.custom_fields.Metadata.Frequency`.
- The food inspections data description (a PDF linked from the dataset description, see "Food inspections results") says instead: "This database will be updated with information from new inspections each Friday." The metadata and `rowsUpdatedAt` (Thursday 3 December) show daily loads, so the mapping uses `daily` and `staleAfterDays` 7 (decision 003).

### Published metadata

| Dataset key | Field | Value |
|---|---|---|
| building-violations | Time Period | January 1, 2006 to present |
| building-violations | Data Owner | Buildings |
| building-violations | `metadata.rowIdentifier` | `id` |
| building-violations | `rowLabel` | Violation |
| building-violations | `license` | none |
| food-inspections | Time Period | January 2010 to present |
| food-inspections | Data Owner | Public Health |
| food-inspections | `metadata.rowIdentifier` | `inspection_id` |
| food-inspections | `rowLabel` | Food Inspection |
| food-inspections | `license` | "See Terms of Use" (`licenseId` `SEE_TERMS_OF_USE`) |

Neither dataset has attachments. Both are saved in `cities/chicago/fixtures/<datasetKey>.meta.json`, with the full description.

### Column lists

- The column lists were read from `https://data.cityofchicago.org/api/views/{id}/columns.json` (portal, direct), because the MCP server's `socrata_get_dataset` gives field names and types but not the display names the fixture format needs. The MCP server's list was used to cross-check: it shows the same 26 and 17 plain columns.
- `columns.json` also returns the `location` sub-columns (`location_address`, `location_city`, `location_state`, `location_zip`) and Socrata's `:@computed_region_*` columns, so the fixtures hold 36 and 26 columns. They are kept because the adapter's `listColumns` returns the same list. No mapping names them.
- `columns.json` carries each column's top values (`cachedContents`), including those of blocked columns. Only `fieldName`, `name` and `dataTypeName` were kept, in memory, and nothing else was written.

## Terms and disclaimer

- The portal footer link "Terms of Use" on <https://data.cityofchicago.org/> points to <http://www.cityofchicago.org/city/en/narr/foia/data_disclaimer.html>, which redirects to <https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html> (HTTP 200), titled "Data Terms of Use". `city.json` uses the final URL.
- The page's "USE OF DATA" section says that anyone providing an application using the data "shall ... Include the following disclaimer at the site where the software application, or other secondary or derivative application can be accessed or downloaded". `city.json` holds that disclaimer, word for word:

> This site provides applications using data that has been modified for use from its original source, www.cityofchicago.org, the official website of the City of Chicago. The City of Chicago makes no claims as to the content, accuracy, timeliness, or completeness of any of the data provided at this site. The data provided at this site is subject to change at any time. It is understood that the data provided at this site is being used at one’s own risk.

- On the page the sentences are separated by a no-break space and a space; `city.json` uses one space. The apostrophe in "one’s" is the page's `&rsquo;`. The page's surrounding quotation marks are not part of the text.
- The same section also requires users to "Comply with any additional Terms of Use set forth by the City agency or department providing data". Neither dataset publishes its own terms; food-inspections' licence field says "See Terms of Use".
- The page's "DISCLAIMER OF LIABILITY" section is the City's own disclaimer to users of the portal. The kit shows the disclaimer the page requires applications to show.

## Dataset notices

Each `notice` is a set of sentences from the dataset's `description` in `/api/views/{id}.json`, copied word for word.

### building-violations (22u3-xenr)

> Lenders and title companies, please note: These data are historical in nature and should not be relied upon for real estate transactions. For transactional purposes such as closings, please consult the title commitment for outstanding enforcement actions in the Circuit Court of Cook County or the Chicago Department of Administrative Hearings. The information presented on this website is informational only and does not necessarily reflect the current condition of the building or property. The dataset contains cases where a respondent has been found to be liable as well as cases where the respondent has been found to be not liable.

This is the notice build-spec section 7.3 asks to show. The sentences left out describe the dataset ("Violations issued by the Department of Buildings from 2006 to the present.", "Violations are always associated to an inspection and there can be multiple violation records to one inspection record.") or link to the city's Building Data Warehouse over `http`.

### food-inspections (4ijn-s7e5)

> Attempts have been made to minimize any and all duplicate inspection reports. However, the dataset may still contain such duplicates and the appropriate precautions should be exercised when viewing or analyzing these data. The result of the inspections (pass, pass with conditions or fail) as well as the violations noted are based on the findings identified and reported by the inspector at the time of the inspection, and may not reflect the findings noted at other times.

These are the sentences after "Disclaimer:" in the description. The description also says "Note about 7/1/2018 change to food inspection procedures that affects the data in this dataset: http://bit.ly/2yWd2JB". That link was not followed, and the sentence is not in the notice.

## Mappings

### building-violations

| Model field | Column | Why |
|---|---|---|
| place `property-group` | `property_group` | "All point and range addresses for a property are assigned the same Property Group key" (column description). Filled on all 2,039,077 rows; none is 0 or less. |
| `sourceId` | `id` | The metadata row identifier; 2,039,077 distinct values for 2,039,077 rows. |
| `eventDate` | `violation_date` | "The date the violation was cited." 2006-01-01 to 2026-12-02. |
| `description` | `violation_description` | The code's standard wording (see "Privacy review"). |
| `address` | `address` | Filled on every row, with the street direction, for example `4335 W MAYPOLE AVE`. |
| `lat`, `lon` | `latitude`, `longitude` | Filled on 2,037,048 rows. |
| `status` | `violation_status` | See "Status". |
| `closedDate` | `violation_status_date` | See "Status". |
| `category` | `violation_code` | 1,574 codes, each with one description. |

- Severity: rule `none`. The dataset publishes no severity. `inspection_status` (FAILED, PASSED, CLOSED, HOLD) belongs to the inspection, not to the violation, so it is not used.
- No `postcode`: the dataset's only ZIP is the `location_zip` sub-column of the `location` point, and the mapping names only plain columns.
- No `unitCount`: the dataset publishes no unit count, so Lease Check omits the comparison statistic for Chicago.
- No `officialIds`: the dataset publishes no other building or parcel identifier.
- No `recordUrlTemplate`: no per-record or per-building official page was verified. Records link to <https://data.cityofchicago.org/d/22u3-xenr>.

### food-inspections

| Model field | Column | Why |
|---|---|---|
| place `license` | `license_`, with `"emptyIdValues": ["0"]` | "License number: This is a unique number assigned to the establishment for the purposes of licensing by the Department of Business Affairs and Consumer Protection." (data description PDF). Licence `0` counts as no licence, so those rows take the address fallback (decision 018). See "What was unusual". |
| `sourceId` | `inspection_id` | The metadata row identifier; 319,170 distinct values for 319,170 rows. One row per inspection. |
| `eventDate` | `inspection_date` | 2010-01-04 to 2026-12-02. |
| `address` | `address` | Filled on every row. |
| `postcode` | `zip` | Filled on 319,128 rows. |
| `lat`, `lon` | `latitude`, `longitude` | Filled on 318,105 rows. |
| `category`, `result` | `results` | The result as published. `category` gives the wording from the glossary (decision 004); `result` shows the value as published. |
| `tradeName` | `{ "first": ["aka_name", "dba_name"] }` | The public name, and the legal name only when it is empty. See "Trade names". |

- No `description`: `violations`, the only text about the inspection, holds inspector comments and is blocked. This follows decision 004: the record's wording comes from the reviewed glossary entry for its result.
- Severity: rule `none`. `risk` ("Risk 1 (High)", "Risk 2 (Medium)", "Risk 3 (Low)", "All") is the establishment's risk category, which sets how often it is inspected. `inspection_type` is the reason for the inspection. Neither is the severity of a record, so neither is used as a label.
- Status: none. Every record is `other`, as for New York restaurants.
- No `locality`: `city` holds the town as typed (CHICAGO 317,847 rows, Chicago 544, chicago 175, CCHICAGO 62, and suburbs), not a neighbourhood.
- No `recordUrlTemplate`: no per-establishment official page was verified. Records link to <https://data.cityofchicago.org/d/4ijn-s7e5>.

## Status

`violation_status`, read through the MCP server:

| Value | Rows | Rows with `violation_status_date` | List | Reason |
|---|---|---|---|---|
| OPEN | 1,163,979 | 27 (2006 to 2008) | `open` | The column description: "Open = Violations are open". |
| COMPLIED | 867,729 | 867,720 | `closed` | "Complied = Violations have been addressed". |
| NO ENTRY | 7,369 | 593 | `other` | "No Entry = Inspector could not gain access to the premise to conduct an inspection." The city does not say whether the violation is open or addressed. |

The values are upper case, not "Open", "Complied" and "No Entry" as the lead expected. The comparison ignores case either way. `violation_status_date` is used as `closedDate`; the normaliser keeps it only on closed records.

## Privacy review

### Blocked fields

| Dataset | Column | Why |
|---|---|---|
| building-violations | `violation_inspector_comments` | Free text typed by the inspector. |
| building-violations | `violation_location` | Free text on where in the building the violation is, which can name a unit. |
| building-violations | `inspector_id` | Identifies an inspector. |
| food-inspections | `violations` | Free text: each violation's requirement "followed by a specific description of the findings" (data description PDF), typed by the inspector. |

No value of a blocked column was printed, saved or requested as a value. One profiling query, "fi results x violations filled", asked the portal for `count(violations)` per result: a count of filled rows, which returned numbers only. It is listed under Evidence. No other query named a blocked column.

### Columns in `privacyReview`

Both are in `building-violations.mapping.json`. The values were scanned in memory over the whole dataset on 2026-12-04, with only counts and 30 characters around each pattern hit printed. **A person must confirm these entries**: the rule is that a column is listed only after a person has checked its values.

- `violation_description` (flagged by `pnpm check:privacy` because its name holds "description"): 1,403 distinct values; each of the 1,574 codes has exactly one value, so it is a code table, not typed text. No email address. 26 honorific hits, all "DR" as an abbreviation of door (codes EV0076 to EV2108) or "H/W DR". "OWNER", "TENANT", "OCCUPANT" and "INSPECTOR" appear only in standard wording such as "POST OWNER NAME OF VACNT BLDG", "TENANT ACCESS TO SERVICE" and "SEE INSPECTOR COMMENTS". Three values hold an office phone number for rehabilitation assistance, written as "NHS @" an address (codes CN195309, CN195409, CN195509). Four "@" signs mean "at".
- `violation_ordinance` (not flagged by the check; listed because it is free text by nature): 1,399 distinct values, one per code. No email address, no honorific. Phone numbers are a number to call to arrange entry for a boiler inspection (BR2010) and the same three rehabilitation-assistance offices. The kit does not request this column; it is in the sample only.

### Trade names

- The data description PDF says: "DBA: ‘Doing business as.’ This is legal name of the establishment." and "AKA: ‘Also known as.’ This is the name the public would know the establishment as." A legal name can be a person's name for a sole proprietor.
- `dba_name` has 35,345 distinct values and differs from `aka_name` on 84,735 rows. A rough in-memory scan found 190 `dba_name` values with an honorific word (for example a trade name starting "MR") and 4,679 values of two or three words with no business word; that scan also matches many real trade names, so it only bounds the question.
- **Decided on 2026-12-04 (privacy-reviewer recommendation, spec `mapping-empty-ids`):** `tradeName` is `{ "first": ["aka_name", "dba_name"] }`, the mapping format's first-of form (`FieldRefSchema` in `skeleton/core/src/mapping.ts`). `aka_name` is the name the public knows; `dba_name` is used only on the 2,425 rows where `aka_name` is empty (profile `filled`: `aka_name` 316,745 of 319,170).
- Search follows the mapping: the adapters build the trade-name search from `fields.tradeName`, and a first-of list is searched on each of its columns (`skeleton/adapters/src/search.ts`). So a name search matches `aka_name` or `dba_name`, and both stay requested columns. The mapping has no separate search key.
- In the sample, three of the four licences have the same `aka_name` and `dba_name` on every row. On licence 2621936 the `aka_name` is the `dba_name` without its company suffix.
- **Still open (needs a person):** a full-dataset scan of both `aka_name` and `dba_name` by a person, for person names. Until then a sole proprietor's own name can still be shown where the city put it in `aka_name`, or in `dba_name` when `aka_name` is empty.

## Samples

Both samples were read straight from the portal with an explicit `$select` that names no blocked column. Neither held a blocked key or an email address.

| Dataset | Places | Rows | Records | Rejects |
|---|---|---|---|---|
| building-violations | property groups 1504, 5931, 7337, 8244 | 37 (all rows of the four groups) | 35 (open 20, closed 13, other 2) | 2 `no-description` |
| food-inspections | licences 3643, 2621936, 2939260, 3069205 | 43 (all rows of the four licences) | 43 (all `other`) | 0 |

- Property groups 5931 and 8244 hold all three status values. Groups 1504 and 7337 each hold one row with no `violation_description`, so the sample shows the `no-description` reject.
- The food sample holds six of the seven results: Pass, Fail, Pass w/ Conditions, No Entry, Not Ready and Out of Business. "Business Not Located" (96 rows in the dataset) is not in it.
- The sample keeps every non-blocked plain column, as the New York samples do, except `location` (a point object) and its sub-columns and the computed region columns.

## What was unusual

- **Rows with no description.** 14,835 building violation rows (0.73%) have no `violation_description`. They fall under 15 codes; EL0085 (5,264 rows), CN199029 (3,428), EL1886 (2,394), EL1885 (2,010) and EL0086 (1,544) hold almost all of them. These codes also have no `violation_ordinance`. With `description` mapped, the normaliser rejects these rows as `no-description`, so they are not shown in a report. See "Open questions".
- **Licence 0 (fixed, spec `mapping-empty-ids`, decision 018).** 843 food inspection rows have `license_` 0, across 368 addresses and 326 `dba_name` values. Before the fix the normaliser treated 0 as a real value, so all of them shared the place `chicago:license:0`. The mapping now lists `"emptyIdValues": ["0"]`, so they take the address fallback. Live read on 2026-12-04 at 07:18Z (see Evidence): the portal returns the value as the text `"0"`; the rows form 369 `address` and `zip` pairs, which the core address normaliser keys as 316 addresses. One of them is empty: a single row whose `address` is a space and whose `zip` is empty. Before: 843 rows in 1 place. After: 842 rows in 315 `addr:` places, and 1 row rejected as `no-place` (kept in the rejects list). No sample or snapshot place uses licence 0. 19 rows have no `license_`; they get `addr:` places as before.
- **Licences with more than one address (left as they are).** 16,989 licences have two distinct `address` values, 157 three, 33 four, one five and one nine (profile). Live read on 2026-12-04 at 07:18Z: under the core address normaliser, of the 49,440 licences other than 0, 49,096 have one address, 339 two and 5 three; most raw pairs differ only by a trailing space (for example `333 W 35TH ST ` and `333 W 35TH ST`). Some licences cover two real locations at the same time: licence 25152 has `4831 S Hermitage` (21 inspections, 2010-06-14 to 2026-05-29) and `436 - 440 E 79TH ST` (42 inspections, 2010-10-07 to 2026-05-14). The place takes the first address it reads, and lists every inspection under the licence. This is left as it is: the licence is the city's identifier for the establishment, splitting places by address would change every food place ID and split spelling variants, and showing several addresses needs a change to `Place` (see "Open questions").
- **Inspection type values.** 110 distinct `inspection_type` values and 528 `facility_type` values, typed in mixed forms. Neither is mapped.
- **Map centre.** Both datasets have rows with no coordinates (2,029 building violations, 1,065 food inspections) and none at 0.

## Map centre

- Latitude 41.8483, longitude -87.6717, zoom 11.
- This is the row-weighted average of both datasets' `avg(latitude)` and `avg(longitude)`, read through the MCP server with `latitude IS NOT NULL AND longitude IS NOT NULL AND latitude != 0 AND longitude != 0`:
  - building-violations: 2,037,048 rows, 41.8432652670248456, -87.6709875627271672 (bounds 41.6447 to 42.0227, -87.9402 to -87.5247).
  - food-inspections: 318,105 rows, 41.8805394957298651, -87.6763545742748049 (bounds 41.6447 to 42.0211, -87.9069 to -87.5251).
- Combined: 2,355,153 rows, 41.848300, -87.671712. Both apps share one `city.json`, so the centre covers both.

## Glossary

`cities/chicago/glossary.json` holds 29 draft entries, all `"reviewed": false` with an empty `reviewedBy`.

- building-violations: 22 entries, one for each code in the sample that has official wording. `sourceText` is the code's `violation_ordinance` text as published, the fuller of the city's two wordings; EL0084 has none, so its `sourceText` is its `violation_description`, "SEE INSPECTOR COMMENTS". The kit blocks the inspector's comments, so its plain wording says only that the city's wording gives no details and that the details are on the city's record page (changed on 2026-12-04 after the privacy review; still a draft). The two codes of the rejected rows, CN199029 and EL1885, have neither and get no entry.
- food-inspections: 7 entries, one for each published result, including "Business Not Located", which is not in the sample. `sourceText` is the result as published. The plain wording for Pass, Pass w/ Conditions and Fail comes from the data description PDF:

> Results: An inspection can pass, pass with conditions or fail. Establishments receiving a ‘pass’ were found to have no critical or serious violations (violation number 1-14 and 15-29, respectively). Establishments receiving a ‘pass with conditions’ were found to have critical or serious violations, but these were corrected during the inspection. Establishments receiving a ‘fail’ were found to have critical or serious violations that were not correctable during the inspection. An establishment receiving a ‘fail’ does not necessarily mean the establishment’s licensed is suspended. Establishments found to be out of business or not located are indicated as such.

  The PDF says nothing about "No Entry" or "Not Ready", so those entries say only that the city recorded the result. The Spanish text needs review like the English.

The PDF was read with a rough text extraction; the passage above was rebuilt from its text runs and should be checked against the PDF itself: <https://data.cityofchicago.org/api/assets/BAD5301B-681A-4202-9D25-51B2CAE672FF>.

## Snapshots

`pnpm test:live` passed just before (2026-12-04T03:20:19Z to 03:22:25Z, 61 tests). Each command read the live column list, the metadata and the rows of each place through the Socrata adapter (portal, direct), with the batch retry policy and no app token.

```
pnpm snapshot:save --city chicago --dataset building-violations --place chicago:property-group:1504 --place chicago:property-group:5931 --place chicago:property-group:7337 --place chicago:property-group:8244
pnpm snapshot:save --city chicago --dataset food-inspections --place chicago:license:2621936 --place chicago:license:2939260 --place chicago:license:3069205 --place chicago:license:3643
```

| File | Scope | Places | Rows | Bytes | `takenAt` | `sourceUpdatedAt` |
|---|---|---|---|---|---|---|
| `cities/chicago/snapshots/building-violations.2026-12-04.json` | places | 4 | 37 | 12,159 | 2026-12-04T03:22:43.989Z | 2026-12-03T07:54:31.000Z |
| `cities/chicago/snapshots/food-inspections.2026-12-04.json` | places | 4 | 43 | 12,302 | 2026-12-04T03:22:46.681Z | 2026-12-03T10:12:59.000Z |

Rows per place: property groups 1504: 11, 5931: 6, 7337: 11, 8244: 9; licences 3643: 16, 2621936: 10, 2939260: 10, 3069205: 7. Each snapshot holds the same rows as its sample, limited to the mapping's requested columns (10 for building violations, 9 for food inspections). Both datasets are far above 10 MB in full, so both use scope `places`. No older snapshot existed.

### Food snapshot saved again (spec `mapping-empty-ids`)

The trade name now reads `aka_name` first, so `aka_name` is a requested column, and a snapshot without it is refused as `snapshot-incompatible`. `pnpm test:live` passed just before (2026-12-04T07:27:39Z to 07:29:21Z, "Tests 61 passed (61)"). The same command as above, started at 07:29:25Z, wrote:

| File | Scope | Places | Rows | Bytes | `takenAt` | `sourceUpdatedAt` |
|---|---|---|---|---|---|---|
| `cities/chicago/snapshots/food-inspections.2026-12-04.json` | places | 4 | 43 | 13,927 | 2026-12-04T07:29:30.275Z | 2026-12-03T10:12:59.000Z |

Rows per licence are unchanged (3643: 16, 2621936: 10, 2939260: 10, 3069205: 7), now with 10 requested columns. The file replaces the one of 03:22:46Z, which Git keeps. None of the four licences is 0, so the place IDs are unchanged.

The four Chicago Inspection Finder journeys were recorded again from the live portal between 07:33:54Z and 07:34:30Z ("4 passed"), because their row and search requests now name `aka_name`: `report-chicago-the-recorded-report-has-10-records-replay`, `report-chicago-the-report-and-its-counts-match-the-records-listed`, `search-chicago-a-trade-name-is-suggested-and-choosing-it-opens-the-report` and `search-chicago-an-address-suggests-the-businesses-at-it`, under `skeleton/ui/e2e/recordings/inspection-finder/`. They hold no count request, because the live driver no longer makes one (spec `live-driver-row-count`). Every trade name in them is a restaurant's: AMERICANO 1816, PERENNIAL (public name "PERENNIAL  VIBRANT", as published) and THE KENNISON. Replay of the Chicago Inspection Finder journeys in all six projects: "24 passed". `pnpm check:privacy` passed after.

## Checks

- `pnpm test:conformance`: passed, 48 tests, including all eight checks for both Chicago datasets.
- `pnpm test:glossary`: passed, 7 tests, including both Chicago samples.
- `pnpm check:privacy`: passed before and after the snapshots.
- `pnpm test --run`: 180 files, 2,653 tests passed.
- `pnpm verify` failed at the type-check of `@civic-data-kit/ui` (`test/ds13-empty-state.property.test.tsx(76,18): error TS2339`), a file another job is changing. Nothing under `cities/` is type-checked.
- The `privacy-reviewer` agent could not be started from this job, so it has not reviewed `cities/chicago/`. See "Open questions".

## What failed and how it was resolved

- An MCP query that combined `count(distinct ...)` for several columns with `min` and `max` on building violations timed out after 50 seconds. It was split into smaller queries, which answered.
- The first food sample request (03:14:17Z) still held the licence list from before the choice was narrowed, including licence 2220531. Its result was discarded and the request repeated at 03:14:38Z with the four chosen licences.
- The MCP server does not return display names, so the column lists were read from the portal directly.

## Open questions

These need a decision outside `cities/chicago/`.

1. **Licence 0.** Fixed by the Bugfix spec `mapping-empty-ids` with `place.emptyIdValues` (decision 018). The Python normaliser of spec 9 must honour the key. A report address naming `chicago:license:0`, shared before the fix, now shows the no-records state; showing "link not found" would need a change to the screens.
2. **Building violations with no description.** 14,835 rows are rejected as `no-description`. The options are to keep this; to map no description and take the wording from the glossary for every code (decision 004), which shows no wording until each of 1,574 codes is reviewed; or a skeleton change that falls back to the glossary entry when the description column is empty.
3. **Trade name column.** Decided: `aka_name`, then `dba_name`. Still open: a person scans both columns over the whole dataset for person names. See "Trade names".
4. **Privacy review.** The `privacy-reviewer` agent has reviewed `cities/chicago/`; its findings on licence 0, the trade-name column, glossary entry EL0084 and the sample's `aka_name` column are handled by the spec `mapping-empty-ids`. A person must still confirm the two `privacyReview` entries and do the trade-name scan in question 3.
5. **Deployment profiles.** Build-spec section 19 step 9 adds the city to deployment profiles. There is no `deployments/` folder yet, so this was not done.
6. **Licences with two locations.** 344 of 49,440 licences have more than one normalised address; the report shows the first one read. Showing every address needs a change to `Place`, which needs the maintainer's approval. See "What was unusual".

## Evidence

Reads through the socrata MCP server. The tool returns no request time, so each group is bracketed by the shell clock.

- Between 2026-12-04T03:04:06Z and 03:07:27Z: `socrata_get_dataset` for 22u3-xenr and 4ijn-s7e5; `socrata_query_dataset`: `violation_status` with `count(*)` grouped; `results` grouped; a combined count query on 22u3-xenr (timed out); `count(*)`, `count(property_group)`, `min` and `max(violation_date)`; `count(*)`, `count(license_)`, `min` and `max(inspection_date)`; `count(distinct inspection_id)` and `count(distinct license_)`; `license_` grouped where `license_ <= 0 OR license_ IS NULL`; `risk` grouped; `count(*)` where `property_group <= 0`; `count(distinct id)`; `inspection_status` grouped; `count(distinct violation_code)`, `violation_description` and `violation_ordinance`; `department_bureau` and `inspection_category` grouped.
- Between 03:07:28Z and 03:09:18Z: map centre on both datasets (`avg`, `min`, `max` of latitude and longitude, `count(*)`, with the filter above).
- Between 03:12:03Z and 03:13:33Z: `license_`, `address`, `count(*)`, first and last `inspection_date` for licences 1354323, 25152 and 14616.
- Between 03:13:33Z and 03:14:16Z: property groups with NO ENTRY rows since 2022; status counts for 40 of those groups; property groups with rows without a description since 2018; totals for 25 of those groups; food licences with 7 to 12 inspections and at least four results (two queries); results per licence for eight and then four candidate licences.
- Between 03:15:56Z and 03:17:13Z: `count(*)` where `upper(dba_name) != upper(aka_name)`; `count(distinct dba_name)` and `count(distinct aka_name)`.

Reads straight from the portal, with the UTC time each request started and its HTTP status. Values marked "scanned in memory" were never printed or saved.

- 2026-12-04T03:07:27Z, HTTP 200, columns building-violations: `https://data.cityofchicago.org/api/views/22u3-xenr/columns.json`
- 2026-12-04T03:07:28Z, HTTP 200, views building-violations: `https://data.cityofchicago.org/api/views/22u3-xenr.json`
- 2026-12-04T03:07:28Z, HTTP 200, columns food-inspections: `https://data.cityofchicago.org/api/views/4ijn-s7e5/columns.json`
- 2026-12-04T03:07:28Z, HTTP 200, views food-inspections: `https://data.cityofchicago.org/api/views/4ijn-s7e5.json`
- 2026-12-04T03:09:18Z, HTTP 200, distinct `violation_description` (scanned in memory): `https://data.cityofchicago.org/resource/22u3-xenr.json?$select=violation_description, count(*) AS n&$group=violation_description&$order=violation_description&$limit=50000&$offset=0`
- 2026-12-04T03:09:24Z, HTTP 200, code by description (scanned in memory): `https://data.cityofchicago.org/resource/22u3-xenr.json?$select=violation_code, violation_description, count(*) AS n&$group=violation_code, violation_description&$order=violation_code, violation_description&$limit=50000&$offset=0`
- 2026-12-04T03:10:28Z, HTTP 200, distinct `violation_ordinance` (scanned in memory): `https://data.cityofchicago.org/resource/22u3-xenr.json?$select=violation_ordinance, count(*) AS n&$group=violation_ordinance&$order=violation_ordinance&$limit=50000&$offset=0`
- 2026-12-04T03:10:29Z, HTTP 200, status by status date: `https://data.cityofchicago.org/resource/22u3-xenr.json?$select=violation_status, count(*) AS n, count(violation_status_date) AS with_date, min(violation_status_date) AS min_date, max(violation_status_date) AS max_date&$group=violation_status`
- 2026-12-04T03:10:33Z, HTTP 200, filled counts: `https://data.cityofchicago.org/resource/22u3-xenr.json?$select=count(*) AS n, count(address) AS address, count(location_zip) AS location_zip, count(location_city) AS location_city, count(street_number) AS street_number, count(latitude) AS latitude, count(violation_description) AS violation_description`
- 2026-12-04T03:11:04Z, HTTP 200, `inspection_waived` grouped: `https://data.cityofchicago.org/resource/22u3-xenr.json?$select=inspection_waived, count(*) AS n&$group=inspection_waived`
- 2026-12-04T03:11:05Z, HTTP 200, distinct `inspection_type` (scanned in memory): `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=inspection_type, count(*) AS n&$group=inspection_type&$order=inspection_type&$limit=50000&$offset=0`
- 2026-12-04T03:11:06Z, HTTP 200, distinct `facility_type` (scanned in memory): `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=facility_type, count(*) AS n&$group=facility_type&$order=facility_type&$limit=50000&$offset=0`
- 2026-12-04T03:11:09Z, HTTP 200, results by count of filled `violations` (counts only): `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=results, count(*) AS n, count(violations) AS with_violations_text&$group=results`
- 2026-12-04T03:11:09Z, HTTP 200, filled counts: `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=count(*) AS n, count(dba_name) AS dba_name, count(aka_name) AS aka_name, count(license_) AS license_, count(address) AS address, count(zip) AS zip, count(city) AS city, count(latitude) AS latitude, count(location_zip) AS location_zip`
- 2026-12-04T03:11:09Z, HTTP 200, `city` values: `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=city, count(*) AS n&$group=city&$order=n DESC&$limit=20`
- 2026-12-04T03:11:10Z, HTTP 200, licences with several addresses: `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=license_, count(distinct address) AS addresses&$group=license_&$having=addresses > 1&$limit=50000`
- 2026-12-04T03:11:44Z, HTTP 200, code and description for pattern context: `https://data.cityofchicago.org/resource/22u3-xenr.json?$select=violation_code, violation_description&$group=violation_code, violation_description&$order=violation_code&$limit=50000`
- 2026-12-04T03:12:01Z, HTTP 200, licences with the most addresses: `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=license_, count(distinct address) AS addresses, count(distinct dba_name) AS names, count(*) AS n&$group=license_&$having=count(distinct address) > 1&$order=addresses DESC&$limit=10`
- 2026-12-04T03:12:03Z, HTTP 200, addresses per licence: `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=license_, count(distinct address) AS addresses&$group=license_&$limit=50000`
- 2026-12-04T03:13:33Z, HTTP 200, code and ordinance for pattern context: `https://data.cityofchicago.org/resource/22u3-xenr.json?$select=violation_code, violation_ordinance, count(*) AS n&$group=violation_code, violation_ordinance&$order=violation_code&$limit=50000`
- 2026-12-04T03:14:16Z, HTTP 200, sample building-violations (repeated at 03:14:33Z with the same URL; the second response was saved): `https://data.cityofchicago.org/resource/22u3-xenr.json?$select=id,violation_last_modified_date,violation_date,violation_code,violation_status,violation_status_date,violation_description,violation_ordinance,inspection_number,inspection_status,inspection_waived,inspection_category,department_bureau,address,street_number,street_direction,street_name,street_type,property_group,ssa,latitude,longitude&$where=property_group in (1504, 5931, 7337, 8244)&$order=property_group, id&$limit=1000`
- 2026-12-04T03:14:17Z, HTTP 200, sample food-inspections, discarded: `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=inspection_id,dba_name,aka_name,license_,facility_type,risk,address,city,state,zip,inspection_date,inspection_type,results,latitude,longitude&$where=license_ in (3643, 2220531, 2621936, 2939260, 3069205)&$order=license_, inspection_id&$limit=1000`
- 2026-12-04T03:14:38Z, HTTP 200, sample food-inspections, saved: `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=inspection_id,dba_name,aka_name,license_,facility_type,risk,address,city,state,zip,inspection_date,inspection_type,results,latitude,longitude&$where=license_ in (3643, 2621936, 2939260, 3069205)&$order=license_, inspection_id&$limit=1000`
- 2026-12-04T03:14:48Z, HTTP 200, portal home: `https://data.cityofchicago.org/`
- 2026-12-04T03:14:49Z, HTTP 200, about page building-violations: `https://data.cityofchicago.org/d/22u3-xenr`
- 2026-12-04T03:14:50Z, HTTP 200, about page food-inspections: `https://data.cityofchicago.org/d/4ijn-s7e5`
- 2026-12-04T03:15:01Z, HTTP 200 after redirect, portal "Terms of Use" link: `http://www.cityofchicago.org/city/en/narr/foia/data_disclaimer.html`
- 2026-12-04T03:15:02Z, HTTP 200, Data Terms of Use: `https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html`
- 2026-12-04T03:15:56Z, HTTP 200, food inspections data description (PDF, deleted after reading): `https://data.cityofchicago.org/api/assets/BAD5301B-681A-4202-9D25-51B2CAE672FF`
- 2026-12-04T03:17:13Z, HTTP 200, distinct `dba_name` (scanned in memory): `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=dba_name&$group=dba_name&$order=dba_name&$limit=50000&$offset=0`
- 2026-12-04T03:17:15Z, HTTP 200, distinct `aka_name` (scanned in memory): `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=aka_name&$group=aka_name&$order=aka_name&$limit=50000&$offset=0`
- 2026-12-04T03:20:19Z to 03:22:25Z, `pnpm test:live` (the kit's own live checks).
- 2026-12-04T07:18:28Z, HTTP 200, licence 0 and empty licences: `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=license_, count(*) AS n&$where=license_ = 0 OR license_ IS NULL&$group=license_` gave `[{"n":"19"},{"license_":"0","n":"843"}]`.
- 2026-12-04T07:18:35Z, HTTP 200, addresses of licence 0 (keyed in memory with the core address normaliser; repeated once a few minutes later, time not logged, to print the one group with an empty key): `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=address, zip, count(*) AS n&$where=license_ = 0&$group=address, zip&$limit=5000`
- 2026-12-04T07:18:37Z, HTTP 200, addresses per licence (keyed in memory): `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=license_, address&$where=license_ != 0&$group=license_, address&$limit=200000` gave 66,846 groups for 49,440 licences.
- 2026-12-04T07:18:43Z, HTTP 200, licence 25152: `https://data.cityofchicago.org/resource/4ijn-s7e5.json?$select=address, count(*) AS n, min(inspection_date) AS first, max(inspection_date) AS last&$where=license_ = 25152&$group=address`
- 2026-12-04T03:22:31Z and 03:22:44Z, `pnpm snapshot:save`, commands above (portal, direct, through the Socrata adapter).
