# Austin

This is the deployment log for Austin, added through spec 7 `add-a-city` (`.kiro/specs/add-a-city/`, tasks 1 to 8) by the `add-a-city` skill. Facts come from live reads on 2026-12-04 (UTC), listed under Evidence, and from the fixture files in `cities/austin/fixtures/`. Each read says whether it went through the socrata MCP server or straight to the portal. Discovery and mapping were done by the `data-detective` agent; the privacy review by the `privacy-reviewer` agent. Both ran as sub-agents of this job.

## Datasets

| Dataset key | Portal and Socrata ID | App | Rows (`count(*)`) | Last updated (`rowsUpdatedAt`, UTC) | Update frequency as published |
|---|---|---|---|---|---|
| code-complaints | `data.austintexas.gov`, `6wtj-zbtb` "Austin Code Complaint Cases" | lease-check | 82,676 | 2026-12-04T08:10:54Z | "Update Frequency": "Daily" |
| food-inspections | `datahub.austintexas.gov`, `ecmv-9xxi` "Food Establishment Inspection Scores" | inspection-finder | 20,075 | 2026-12-01T18:00:57Z (a Tuesday) | "Update Frequency": "Bi-Weekly"; "Time range of data": "Updates every 2 weeks on Tuesday" |

- Both IDs and domains were confirmed with the MCP server's `socrata_get_dataset` (names, field names and types, licence) and straight from the portal (`/api/views/{id}.json`, `/api/views/{id}/columns.json`). Both answer on `/resource/{id}.json` (HTTP 200) without a token or login.
- Row counts: `count(*)` through the MCP server and straight from the portal agree.
- Frequency: the custom field "Publishing Information" in `/api/views/{id}.json`.
- Licences: code-complaints "Public Domain U.S. Government" (`USGOV_WORKS`); food-inspections "Public Domain" (`PUBLIC_DOMAIN`).
- Departments: Austin Development Services (complaints, `department` "Code Enforcement" on every row); Austin Public Health, Environmental Health Services (food).
- Neither dataset has a row identifier in its metadata or any attachment. Metadata is saved in `cities/austin/fixtures/<datasetKey>.meta.json`.
- Unit counts and official building identifiers (build-spec section 22): neither dataset publishes a unit count, so Lease Check omits the comparison statistic for Austin. Complaints publish `parcelid`, used as the place identifier; no other building identifier.
- The datahub portal's home page redirects to a login page; the dataset and its API answer without login. Nothing was signed in.

### Column lists

- `columns.json` gives 41 columns for code-complaints (26 plain columns, `location` and its sub-columns `location_address`, `location_city`, `location_state`, `location_zip`, and 11 `:@computed_region_*` columns) and 13 for food-inspections (12 plain columns, `georeferenct` a point, and 1 computed region column). The fixtures keep all of them, with `fieldName`, `name` and `dataTypeName` only, as the adapter's `listColumns` returns them. The MCP server's list shows the same 26 and 12 plain field names.
- `cachedContents` (each column's top values) was dropped in memory and never written.

## Terms and disclaimer

- Footer of <https://data.austintexas.gov/>: "Terms of Use" links to `/stories/s/ranj-cccq`. Footer of the datahub portal: "Open Data Terms of Use" links to <https://data.austintexas.gov/stories/s/ranj-cccq>. The complaints description links the same page. `city.json` `terms.url` is that page (HTTP 200, no redirect), titled "City of Austin Open Data Terms of Use".
- The page asks applications for attribution ("Please provide attribution to both the City of Austin and the City Department that is the source of the cited data."), not for a disclaimer. Its only section headed "Disclaimer" is "Disclaimer of Endorsement", about links to outside websites. The disclaimer of the data is in its "Data Policy" section. `terms.disclaimer` holds those sentences word for word:
> THE CITY OF AUSTIN MAKES NO REPRESENTATIONS OR WARRANTY AS TO THE COMPLETENESS, ACCURACY, QUALITY, TIMELINESS, CONTENT, OR ANY OTHER ASPECT OF ANY DATA MADE AVAILABLE THROUGH THIS SITE. THE CITY OF AUSTIN EXPRESSLY DISCLAIMS ALL WARRANTIES, WHETHER EXPRESSED OR IMPLIED, INCLUDING ANY IMPLIED WARRANTIES OF MERCHANTABILITY, OR FITNESS FOR A PARTICULAR PURPOSE. It is understood that the information contained in the site is being used at your own risk.
- The page fills its text by script; the text was read from the story's block data in the HTML, twice: by the data-detective (08:51:11Z) and again by this job (09:01:39Z, direct), which found the same sentences.
- "THIS SITE" means the portal. A person should confirm the choice (Open questions).
- The page's "Confidentiality" section asks users not to re-identify data or contact the people in it, which the blocking decisions below follow.
- Attribution: the app names the source of every record through its dataset name and link. Whether the footer must also name each department is an open question.

## Time zone

`America/Chicago`. The portal states no time zone. City of Austin pages state times in Central Time (for example <https://www.austintexas.gov/community-court/news/bridge-housing-bh>, found by web search at about 09:02Z), and the IANA time zone database lists `America/Chicago` as "Central (most areas)" of the US (<https://data.iana.org/time-zones/tzdb/zone1970.tab>, read directly), with no separate zone for Texas.

## Dataset notices

- code-complaints `notice`: the three numbered items of the "Austin Development Services Data Disclaimer" in the description, word for word, with the description's own line breaks. The heading, the dashes and the terms link are left out.
- food-inspections: no notice. The description ("Provides food establishment inspection scores performed within the last 3 years. ...") describes the dataset and carries no caveat. The three-year window matters to diners; see Open questions.

## Mappings

### code-complaints (`kind` `complaint`)

The records are complaint cases, not violations (build-spec section 7.3), so `kind` is `complaint` and the apps call them complaints ("Austin complaint records", "Complaint").

| Model field | Column | Why |
|---|---|---|
| place `parcel` | `parcelid` | The property identifier. 71,772 rows, 27,882 distinct values: 10 digits (69,728 rows) and `R` + 6 digits (2,044 rows, 838 values). None of `0`, `00`, `000`, `0000000000`, `-1`, `N/A`, `NA`, `NONE`, `UNKNOWN`, empty or a space occurs, so there is no `emptyIdValues`. 10,904 rows have no value. |
| `sourceId` | `case_id` ("Case number of the complaint") | 82,676 distinct values for 82,676 rows. |
| `eventDate` | `opened_date` ("Date case was opened") | Every row; 2004-09-09 to 2026-12-03. |
| `closedDate` | `closed_date` ("Date case was closed") | Kept on closed records only. |
| `status` | `status` ("Case status") | See Status. |
| `address` | `{ "join": ["house_number", "street_name"], "separator": " " }` | `address` holds unit markers and is blocked. The two parts hold no unit word. |
| `postcode` | `zip_code` | 72,196 rows. |
| `lat`, `lon` | `latitude`, `longitude` | 72,250 rows, none 0. |
| `category` | `case_type` | "Complaints" on every row; the only type column safe to request. |
| severity | `{ "rule": "none" }` | No severity is published. `priority` is "Response Priority" (values 0 to 5, 9 and 90): urgency, not seriousness, and its numbers are not defined, so it is not a label either. |
| `firstYear` | 2004 | Earliest `opened_date` 2004-09-09. No placeholder date. |
| `freshness` | `daily`, 7 | Decision 003. |
| no `description` | | `description` is blocked (Privacy), so the wording comes from the reviewed glossary entry for "Complaints" (decision 004). |
| no `locality` | | `city` holds the town (AUSTIN 72,754 rows, empty 9,878, small towns). |
| no `recordUrlTemplate` | | `violationcaselink` holds whole URLs to the city's permit system for 20,418 rows, whose folder number is in no column; a whole URL cannot be a placeholder. Records link to <https://data.austintexas.gov/d/6wtj-zbtb>. |

#### Status

| Value | Rows | Rows with `closed_date` | List | Reason |
|---|---|---|---|---|
| Closed | 79,795 | 79,789 | `closed` | The case is closed. |
| Active | 2,754 | 13 | `open` | The case is open. |
| Pending | 127 | 0 | `other` | Not defined by the city (the column description is only "Case status"). All were opened from 2026-10-27. A person may move it to `open`. |

Counts read through the MCP server at about 08:43Z and again at 08:58Z, unchanged.

### food-inspections

| Model field | Column | Why |
|---|---|---|
| place `facility` | `facility_id` ("FOLDERRSN") | Every row; 6,443 distinct values, none 0 or less. Each facility has one address and one name. |
| `sourceId` | `inspectionid` ("Unique identifier for each inspection") | 20,075 distinct values for 20,075 rows. |
| `eventDate` | `inspection_date` | 2023-12-02 to 2026-11-10. |
| `description`, `category` | `process_description` ("PROCESSDESC") | Two values: "Routine Inspection" 19,975, "Follow-Up Inspection" 100. In `privacyReview`. |
| `grade` | `inspectionscorecategory` | The city's score band: "90+ (Green)" 13,274, "70-89 (Yellow)" 6,671, " Under 70 (Red)" 87 (leading space, trimmed), empty 43. |
| `score` | `score` | 20,032 rows, 0 to 100. |
| `address` | `address` | One line with city, state and ZIP. |
| `postcode` | `zip_code` | 20,067 rows. |
| `lat`, `lon` | `lat`, `lng` | 19,494 rows, none 0. |
| `tradeName` | `restaurant_name` | The business name. |
| status, severity | none | All records `other`; no severity is published, and the score band is not a severity. |
| `firstYear` | 2023 | The dataset keeps the last three years. |
| `freshness` | `irregular`, 21 | **Skeleton gap**: `expectedUpdate` has no value for "every two weeks". `weekly` would show "Every week"; `irregular` shows "At no fixed time". `irregular` was chosen because it does not promise fresher data than the city gives. 21 days is the 14-day cycle plus 7. Decision 003 sets no threshold for this frequency, so the maintainer must confirm it. |
| no `recordUrlTemplate` | | `attributionLink` is an `http` search page. Records link to <https://datahub.austintexas.gov/d/ecmv-9xxi>. |

## Privacy review

### Blocked fields

| Dataset | Column | Why |
|---|---|---|
| code-complaints | `inspector` | Column description "Inspector name and phone number". Never selected; only counted. |
| code-complaints | `description` | "Description of the complaint". 9 distinct values, 4 of them on 82,671 rows, 5 on one row each. No honorific, phone, email or person word, but 2 one-row values hold a word that no common value holds, so the scan does not show standard wording only. |
| code-complaints | `last_update` | "Last update made by the inspector describing the result of the inspection". 46 values; 14 of the 16 rare ones hold a word the common ones do not. |
| code-complaints | `address` | Unit markers on 9,920 rows (UNIT 7,582, BLDG 3,333, `#` 127, RM 21, APT 14, LOT 7, SPC 7, STE 6, FL 1). A unit number on a complaint ties it to the household that made it. |
| code-complaints | `location_address` | Added after the privacy review: the address part of `location`, the same kind of value as `address`. Empty on all rows today. |

No value of a blocked column was saved or printed; the scans printed counts and pattern types only. The profile keys were renamed after `pnpm check:privacy` flagged keys named after blocked columns (they held counts only).

### Columns in `privacyReview`

- food-inspections `process_description`: two values, at most 20 characters, no email, phone, honorific or person word. **A person must confirm this entry.**

### Privacy-reviewer findings (2026-12-04, after the fixtures and mappings)

| # | Finding | What was done |
|---|---|---|
| 1 | `location_address` not blocked | Blocked. |
| 2 | Food `address`: 84 rows with an APT marker could be where a person lives | Kept as published (a licensed business's address; suites and units help diners). Read through the MCP server at about 09:04Z: the 84 rows belong to 37 facilities. **A person reviews them** (Open questions). |
| 3 | `restaurant_name`: 20 values with an honorific word and 3 with a person word, not read by a person | **A person reads them** (Open questions), as for Chicago's trade names. |
| 4 | `process_description` in `privacyReview` without a person's confirmation | Kept; **a person confirms it**. |
| 5 | `repeatoffenderrelated` (No 76,075, Yes 6,544) reads as a judgement on an owner | Not mapped. It must never be mapped, shown, counted per place or put in a prompt (rule 5). It stays in the sample only as the portal returns it. |
| note | `servicerequestnumber` (311 request numbers) | Not mapped. Check what the city's 311 lookup shows before it is ever mapped. |

The reviewer found no blocked value, phone number, email or person's name outside trade names in any Austin file, and no glossary text that judges an owner or a business.

## Samples

| Dataset | Places | Rows | Records | Rejects |
|---|---|---|---|---|
| code-complaints | parcels 0213110301 (2700 MANOR RD), 0235150803 (8205 SAM RAYBURN DR), 0239040401 (7685 and 7703 NORTHCROSS DR), R073954 (12506 WISTFUL CV) | 41 | 41 (closed 31, open 4, other 6) | 0 |
| food-inspections | facilities 11705287, 11798933 (Buffet Palace), 12186559 | 27 | 27 (all other) | 0 |

- Read straight from `/resource/{id}.json` at 08:53:01Z with an explicit `$select` naming no blocked column, no `location` and no computed region.
- Every status value and both food categories are in the samples; food has all three score bands and rows with no score.

## What was unusual

- **Closed cases cover only three years.** Every Closed case was opened on or after 2023-12-04, while Active cases go back to 2004. The description does not say so. A building's older closed complaints are not in the dataset.
- **Rows with no place (skeleton gap).** 9,883 complaint rows (12%: 9,783 Closed, 76 Active, 24 Pending) have no `house_number`, no `parcelid` and no coordinates; their only address is the blocked `address`. They are rejected as `no-place` (kept in the rejects list, never shown). Keeping them needs a mapping option that removes unit markers from an address column, which is a change in `skeleton/core`. Not changed.
- **A parcel can hold several addresses.** Parcels by distinct street address: 1: 26,939; 2: 724; 3: 128; 4 or more: 91. The report shows the first address read. On parcel 0239040401 a search for 7685 NORTHCROSS DR opens a report headed "7703 NORTHCROSS DR" (one closed case at 7703). This is the same behaviour as Chicago's licences with two addresses.
- `closed_date` is before `opened_date` on 82 rows; 13 Active rows have a `closed_date`.
- Trade names carry unexplained prefixes before " - " on 948 values (PF, OOB, LW, BC, MN, WL, SV, ABIA, COTA, RW and others), shown as published.

## Glossary

`cities/austin/glossary.json` holds 3 draft entries, all `"reviewed": false` with an empty `reviewedBy`: "Complaints" (code-complaints), "Routine Inspection" and "Follow-Up Inspection" (food-inspections). `sourceText` is the value as published. The plain wording uses only the dataset descriptions (complaint cases; inspections "conducted in accordance with the Texas Food Establishment Rules (TFER) and City of Austin Codes" by Austin Public Health) and build-spec 7.3 ("complaint cases, not violations"). Until a person reviews them, no Austin record shows a glossary text: complaint records show "Complaint" with their dates and status, and food records show the city's own "Routine Inspection" or "Follow-Up Inspection".

## Snapshots

`pnpm test:live` passed just before (09:06:07Z to 09:07:59Z, "Tests 61 passed (61)"). Then, through the Socrata adapter (portal, direct, batch retry policy, no app token):

```
pnpm snapshot:save --city austin --dataset code-complaints --place austin:parcel:0213110301 --place austin:parcel:0235150803 --place austin:parcel:0239040401 --place austin:parcel:R073954
pnpm snapshot:save --city austin --dataset food-inspections --place austin:facility:11705287 --place austin:facility:11798933 --place austin:facility:12186559
```

| File | Scope | Places | Rows | Bytes | `takenAt` | `sourceUpdatedAt` |
|---|---|---|---|---|---|---|
| `cities/austin/snapshots/code-complaints.2026-12-04.json` | places | 4 | 41 | 13,115 | 2026-12-04T09:08:19.714Z | 2026-12-04T08:10:54.000Z |
| `cities/austin/snapshots/food-inspections.2026-12-04.json` | places | 3 | 27 | 11,148 | 2026-12-04T09:08:21.847Z | 2026-12-01T18:00:57.000Z |

Each holds only the mapping's requested columns (11 each). Scope `places` because each app sends its snapshots with every page (add-a-city design.md decision 3). `pnpm check:privacy` passed after.

## Deployment profiles (step 9)

Not done: there is no `deployments/` folder yet. Spec 20 (`deployment-profiles`) creates it; add-a-city task 10.1 then adds Austin.

## Both apps offer Austin

Both apps were built (`pnpm --filter @civic-data-kit/lease-check build`, `pnpm --filter @civic-data-kit/inspection-finder build`, both exit 0) and each `out/` folder was served with `createOutServer` from `skeleton/ui/e2e/serve-out.ts`. A headless Chromium script at 390 by 844 (`%TEMP%\austin-check\check.mts`, not in the repository) read the live portals at 09:12:35Z to 09:12:42Z:

- Lease Check: `/?city=austin` shows Austin in the city picker; the picker lists `austin, chicago, nyc`; the footer shows "The city wrote:" with Austin's disclaimer and the terms link; typing "8205 Sam Rayburn" suggests 8205 SAM RAYBURN DR (`austin:parcel:0235150803`); the report shows "1 open 5 closed 3 other status", "Complaint" records, "Austin complaint records" with a link to <https://data.austintexas.gov/d/6wtj-zbtb>, the notice and the disclaimer.
- Inspection Finder: the same picker and footer checks; typing "Buffet Palace" suggests "Buffet Palace 4608 West Gate Blvd Austin, TX 78745-1411" (`austin:facility:11798933`); the report shows 13 inspection records, latest Nov 3, 2026, "Grade: 70-89 (Yellow)", "The city wrote: Routine Inspection", and a link to <https://datahub.austintexas.gov/d/ecmv-9xxi>.
- Result: "ALL PASS", no page errors or failed requests. Log and screenshots: `%TEMP%\austin-check\log.txt`, `lease-check-1-home.png` to `-4-report.png`, `inspection-finder-1-home.png` to `-4-report.png`.
- The first run used 7685 NORTHCROSS DR and failed on the heading check, because that parcel's report is headed 7703 NORTHCROSS DR (see "What was unusual").

## What failed and how it was resolved

- Two food profiling queries returned HTTP 400 (`query.soql.aggregate-in-ungrouped-context`) at 08:48:32Z and 08:48:42Z, because aliases had column names. Renamed; HTTP 200 at 08:48:52Z.
- `pnpm test:conformance` could not check Austin before `glossary.json` existed: `loadCity` (`skeleton/core/src/cities.ts`) refuses a city without one, so the suite reported only "city austin > loads". The glossary drafts were written before the conformance run (section 19 puts conformance at step 5 and the glossary at step 7). The data-detective first ran checks 1 to 7 in memory with an empty glossary; all passed.
- `pnpm check:privacy` failed twice on profile keys named after blocked columns (`address`, `description`, `last_update`, `inspector`, then `location_address`). The keys were renamed; the values were counts only.
- A PowerShell command of the data-detective, run with a relative path, created `skeleton/ui/04-probe-fi.mjs`, a copy of `.kiro/specs/inspection-finder/tasks.md`. It was deleted at once; Git shows no other change of this job outside the allowed paths.

## Open questions

These need a person or a decision outside `cities/austin/`. Before Austin is deployed to the live apps, items 1 to 4 should be settled.

1. **Complaint wording.** A person reads the 9 values of `description`. If they are standard wording, map it as `description` and `category` with a `privacyReview` entry, so renters see the complaint type instead of "Complaint".
2. **Trade names.** A person reads the 23 `restaurant_name` values the scan flagged (honorific or person word) and decides whether each is a trade name.
3. **APT addresses.** A person checks the 37 facilities whose food `address` has an APT marker (84 rows) for home addresses.
4. **`privacyReview` and disclaimer.** A person confirms the `process_description` entry and the choice of the "Data Policy" sentences as the disclaimer.
5. **Pending.** Keep the 127 Pending cases under `other`, or move them to `open`.
6. **Skeleton gap: fortnightly updates.** `freshness.expectedUpdate` has no "every two weeks" value; food uses `irregular` and 21 days. The fix is a core change through a spec.
7. **Skeleton gap: unit markers.** 9,883 complaint rows (12%) are rejected as `no-place` because the only address that names them is blocked. Keeping them needs a mapping option that removes unit markers from an address column.
8. **Three-year window.** Neither dataset's description has a caveat, but complaints hold Closed cases from 2023-12-04 only and food holds three years. Showing that needs wording the city did not publish, so the maintainer decides.
9. **Attribution.** Whether the app must also name each department in the footer.
10. **Deployment profiles.** Step 9 waits for spec 20.
11. **Skeleton gap: a test lists the cities by hand.** `skeleton/ui/test/e2e/portal.test.ts` line 91 expects the Lease Check portal origins to equal New York's and Chicago's. With Austin it fails, so `pnpm verify` fails. The fix is a Bugfix spec that derives the expected origins from the mappings under `cities/`, or checks only that New York's and Chicago's are included.

## Evidence

Reads through the socrata MCP server. The tool returns no request time, so each group is bracketed by the shell clock.

- About 08:36:38Z (this job): `socrata_get_dataset` for `6wtj-zbtb` (data.austintexas.gov) and `ecmv-9xxi` (datahub.austintexas.gov).
- 08:42:10Z to 08:42:54Z (data-detective): `socrata_get_dataset` for both.
- 08:42:54Z to 08:43:26Z (data-detective): on 6wtj-zbtb, `status` grouped with `count(closed_date)`, `min` and `max(closed_date)`; `count(*)`, `count(distinct case_id)`, `min` and `max(opened_date)`; filled counts of `parcelid`, `address`, `latitude`, `zip_code`, `description`, `last_update`, `inspector` (counts only); `department, case_type` grouped; `priority` grouped.
- 08:49:26Z to 08:49:58Z (data-detective): map centre on both datasets; `count(*)`, `count(distinct inspectionid)`, `count(distinct facility_id)`, `min` and `max(inspection_date)` on ecmv-9xxi.
- About 08:58Z to 09:00Z (this job): `status` grouped on 6wtj-zbtb (Closed 79,795, Active 2,754, Pending 127); parcel 0239040401 by address and status; `upper(restaurant_name) like 'BUFFET PALACE%'` on ecmv-9xxi (facility 11798933, 13 inspections, last 2026-11-03).
- About 09:04Z (this job): `count(*)` and `count(distinct facility_id)` where `upper(address) like '% APT%'` on ecmv-9xxi: 84 and 37.
- About 09:12Z (this job): parcel 0235150803 or 8205 SAM RAYBURN by address and status: Active 1, Closed 5, Pending 3.

Reads straight from the portal by the data-detective: 86 requests, each with UTC start time, HTTP status and label (full URLs in its temporary log `%TEMP%\austin\reads.log`, not kept). Values marked "in memory" were scanned and never printed or saved.

- 08:42:44Z to 08:42:46Z, HTTP 200: `columns.json`, `/api/views/{id}.json` and `/resource/{id}.json?$select=count(*) AS n` for both datasets.
- 08:43:26Z to 08:44:56Z, HTTP 200: complaint profiling and in-memory scans (distinct `description`, `last_update`, `address`, `house_number`, `street_name`; shapes of `case_id`, `parcelid`, `violationcasenumber`, `servicerequestnumber`, `zip_code`, `violationcaselink`; parcel placeholders; values of the flag, `city`, `state`, `department` and `case_type` columns; filled counts; rows without parcel or street parts; dates by status and year; closed before opened; future dates; street parts per parcel; address contexts).
- 08:48:32Z and 08:48:42Z, HTTP 400, food counts (see What failed); 08:48:52Z to 08:48:57Z, HTTP 200: food counts, by year, future dates, zero coordinates, identifier placeholders and duplicates, score bands, `process_description`, `inspectionscorecategory` and `zip_code` values, process by band, in-memory scans of `restaurant_name`, `address` and facility, address and name, map centre.
- 08:49:58Z to 08:50:03Z, HTTP 200: complaint follow-ups (rare-value word checks in memory, parcel shapes and placeholders, top street names, house number shapes, address against parts, status without street parts, parcels with Pending, parcels with Active and Closed).
- 08:51:11Z to 08:51:15Z, HTTP 200: the terms page, both portal home pages, both dataset pages.
- 08:52:33Z to 08:52:36Z, HTTP 200: `location_address` units and the street-name unit token (in memory), Active with closed date by parcel, candidate totals, food facilities with a Red band, a follow-up, no score, many inspections.
- 08:53:01Z, HTTP 200: both samples (selects above).
- 08:53:23Z and 08:53:24Z, HTTP 200: trade-name prefixes (in memory), the street name SPACE shape.

Reads straight from the portal or the web by this job:

- 09:01:39Z, HTTP 200, the terms page <https://data.austintexas.gov/stories/s/ranj-cccq> (the disclaimer, "Data Policy", "Disclaimer of Endorsement" and "Confidentiality" sections).
- About 09:02Z: a web search for City of Austin pages stating Central Time, and <https://data.iana.org/time-zones/tzdb/zone1970.tab>.
- 09:06:07Z to 09:07:59Z: `pnpm test:live`. 09:08:17Z and 09:08:20Z: `pnpm snapshot:save` (commands above). 09:12:35Z to 09:12:42Z: the browser check.

## Checks

- `pnpm test:conformance`: "Tests 67 passed (67)", all eight checks for both Austin datasets.
- `pnpm test:glossary`: "Tests 10 passed (10)".
- `pnpm check:privacy`: "Privacy check passed", before and after the snapshots.
- `pnpm test:live`: "Tests 61 passed (61)".
- `pnpm verify` (09:12:52Z to 09:13:55Z, `%TEMP%\austin-verify.txt`): type-check "Tasks: 5 successful, 5 total"; tests "Test Files 1 failed | 203 passed (204)", "Tests 1 failed | 3150 passed (3151)". The one failure is a **skeleton gap**: `skeleton/ui/test/e2e/portal.test.ts`, "knows the portal origins of the app's mappings", expects the Lease Check portal origins to be exactly New York's and Chicago's, and now also receives `https://data.austintexas.gov`. The test lists the cities by hand, so any new city breaks it. It is skeleton code, so it was not changed (Open question 11). `pnpm verify` stops there, so `pnpm test:e2e` was run on its own (09:15:01Z to 09:21:51Z, `%TEMP%\austin-e2e.txt`): "392 passed (6.4m)".
