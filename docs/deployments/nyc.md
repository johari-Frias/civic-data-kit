# New York City

This is the deployment log for New York City. Facts come from live responses on 2026-11-24 (UTC), listed under Evidence. Where a fact comes from an existing fixture file, the file is named.

## Datasets

| Dataset key | Socrata ID | Rows | Last updated (`rowsUpdatedAt`, UTC) | Update frequency as published |
|---|---|---|---|---|
| housing-violations | wvxf-dwi5 | 11,437,906 | 2026-11-23T16:04:21Z | Daily |
| housing-complaints | ygpa-z7cr | 16,506,545 | 2026-11-23T15:08:51Z | Daily (also "Data Change Frequency: Daily") |
| restaurant-inspections | 43nn-pn8j | 296,232 | 2026-11-23T23:06:06Z | Daily |

Rows are `count(*)` from each dataset's `/resource/{id}.json` endpoint at 2026-11-24T01:54Z. Last updated and update frequency come from `https://data.cityofnewyork.us/api/views/{id}.json`.

### Published metadata fields

These are all the `metadata.custom_fields` entries, as published.

| Dataset key | Section | Field | Value |
|---|---|---|---|
| housing-violations | Update | Automation | Yes |
| housing-violations | Update | Date Made Public | 2/14/2014 |
| housing-violations | Update | Update Frequency | Daily |
| housing-violations | Dataset Information | Agency | Department of Housing Preservation and Development (HPD) |
| housing-complaints | Update | Automation | Yes |
| housing-complaints | Update | Date Made Public | 8/7/2023 |
| housing-complaints | Update | Update Frequency | Daily |
| housing-complaints | Update | Data Change Frequency | Daily |
| housing-complaints | Dataset Information | Agency | Department of Housing Preservation and Development (HPD) |
| restaurant-inspections | Update | Automation | Yes |
| restaurant-inspections | Update | Date Made Public | 7/10/2015 |
| restaurant-inspections | Update | Update Frequency | Daily |
| restaurant-inspections | Dataset Information | Agency | Department of Health and Mental Hygiene (DOHMH) |

None of the three datasets has a "Data Collection" or "Notes" field.

The metadata names a row identifier for the two housing datasets only:

- housing-violations: `metadata.rowIdentifier` is the `violationid` column. `rowLabel` is "Violation".
- housing-complaints: `metadata.rowIdentifier` is the `problem_id` column. `rowLabel` is "problem reported by the complainant".
- restaurant-inspections: there is no `metadata.rowIdentifier`. `rowLabel` is "Restaurant Citations " (with a trailing space).

### Data dictionaries and guides

These are the attachments in each dataset's metadata. The links are as listed on each dataset's about page. HEAD requests returned HTTP 403, but a normal download of the housing-violations data dictionary worked on 2026-11-24. The other files were not downloaded.

| Dataset key | Attachment | URL |
|---|---|---|
| housing-violations | HPD_Code_Violations_Data_Dictionary.xlsx | <https://data.cityofnewyork.us/api/views/wvxf-dwi5/files/de45a113-0a6f-413f-aaaf-d3106793366f?download=true&filename=HPD_Code_Violations_Data_Dictionary.xlsx> |
| housing-complaints | Housing_Maintenance_Code_Complaints_and_Problems_Data_Dictionary.xlsx | <https://data.cityofnewyork.us/api/views/ygpa-z7cr/files/fe5092e0-bf34-403b-90f5-8322d2c7dfcd?download=true&filename=Housing_Maintenance_Code_Complaints_and_Problems_Data_Dictionary.xlsx> |
| restaurant-inspections | RestaurantInspectionDataDictionary_09242018.xlsx | <https://data.cityofnewyork.us/api/views/43nn-pn8j/files/ec33d2c8-81f5-499a-a238-0213a38239cd?download=true&filename=RestaurantInspectionDataDictionary_09242018.xlsx> |
| restaurant-inspections | About_NYC_Restaurant_Inspection_Data_on_NYC_OpenData_050222.docx | <https://data.cityofnewyork.us/api/views/43nn-pn8j/files/0658bb14-1b0a-4fc6-b389-d42ae6e9d3be?download=true&filename=About_NYC_Restaurant_Inspection_Data_on_NYC_OpenData_050222.docx> |

The portal menu on every about page also links "User guides" to <https://www.nyc.gov/opendata/get-started/user-guides>. That page is about the portal in general, not about one dataset.

## Terms and disclaimers

### NYC.gov terms of use

Page: <https://www.nyc.gov/main/terms-of-use>. Section "VI. DISCLAIMERS", anchor `#vi.-disclaimers`: <https://www.nyc.gov/main/terms-of-use#vi.-disclaimers>.

The section is a list of four items, A to D. Item A is the only item that says the material is provided as is and without warranty. It is quoted here word for word:

> NYC.GOV AND ALL MATERIALS CONTAINED ON IT ARE DISTRIBUTED AND TRANSMITTED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EITHER EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO WARRANTIES OF TITLE OR IMPLIED WARRANTIES OF MERCHANTABILITY OR FITNESS FOR A PARTICULAR PURPOSE WITH RESPECT TO THE QUALITY, CONTENT, ACCURACY, COMPLETENESS, CURRENCY, FREEDOM FROM INTERRUPTION, FREEDOM FROM COMPUTER VIRUS, FREEDOM FROM ERRORS OR OMISSIONS, NON-INFRINGEMENT OF CONTENT PLACED ON NYC.GOV (WHETHER BY THE CITY OR A THIRD PARTY) INCLUDING ANY OF THE DESIGN, INFORMATION, TEXT, GRAPHICS, IMAGES, PAGES, INTERFACES, LINKS, SOFTWARE, OR OTHER MATERIALS AND ITEMS CONTAINED IN OR DISPLAYED ON NYC.GOV.

### NYC Open Data

- <https://opendata.cityofnewyork.us/overview/> redirects to <https://www.nyc.gov/opendata/get-started/what-is-open-data->.
- <https://opendata.cityofnewyork.us/> redirects to <https://www.nyc.gov/opendata>.

Both were fetched with a browser User-Agent header. Neither page has a separate NYC Open Data terms of use or disclaimer. The only terms link on both pages is the NYC.gov footer link "Terms of use", which points to <https://www.nyc.gov/main/terms-of-use>.

### Licence

`/api/views/{id}.json` has no `license` or `licenseId` field for any of the three datasets.

## Dataset notices

These are candidate dataset notices. Each is a sentence from the dataset's `description` field in `/api/views/{id}.json` that warns about the data's limits. They are quoted word for word.

### housing-violations (wvxf-dwi5)

> The base data for this file is all violations open as of October 1, 2012.
>
> An open violation is a violation which is still active on the Department records.
>
> The property owner may or may not have corrected the physical condition if the status is open.
>
> The violation status is closed when the violation is observed/verified as corrected by HPD or as certified by the landlord.

### housing-complaints (ygpa-z7cr)

The description is one sentence. It does not warn about the data's limits, so there is no candidate notice.

### restaurant-inspections (43nn-pn8j)

> The dataset contains every sustained or not yet adjudicated violation citation from every full or special program inspection conducted up to three years prior to the most recent inspection for restaurants and college cafeterias in an active status on the RECORD DATE (date of the data pull).
>
> Keep in mind that thousands of restaurants start business and go out of business every year; only restaurants in an active status are included in the dataset.
>
> Establishments with inspection date of 1/1/1900 are new establishments that have not yet received an inspection.
>
> Because this dataset is compiled from several large administrative data systems, it contains some illogical values that could be a result of data entry or transfer errors.
>
> Data may also be missing.

## What was unusual

### Dates

- housing-violations `inspectiondate` has three impossible years: 0217, 0219 and 0800, one row each. The earliest value is `0217-07-05T00:00:00.000`. Another 18 rows are scattered between 1903 and 1939 (1903: 1, 1909: 6, 1919: 5, 1930: 3, 1933: 1, 1939: 2). The earliest `novissueddate` is `1959-04-27T00:00:00.000`. Source: `cities/nyc/fixtures/housing-violations.profile.json`, queried 2026-11-23T20:01:34Z.
- restaurant-inspections uses `1900-01-01T00:00:00.000` as the inspection date for restaurants that have not been inspected yet. There are 4,085 such rows for 4,085 restaurants. All of them have no `action`, no `grade` and `critical_flag` "Not Applicable". The earliest real inspection date is `2007-08-10T09:06:00.000`. Source: `cities/nyc/fixtures/restaurant-inspections.profile.json`, queried 2026-11-23T20:04:41Z. The description says the same thing (see Dataset notices).

### Status

- housing-violations `currentstatus` does not map one to one to open or closed. The same `currentstatus` value appears under both `violationstatus` values. Examples, from `cities/nyc/fixtures/housing-violations.profile.json` (queried 2026-11-23T20:01:34Z):

  | currentstatus | violationstatus Open | violationstatus Close |
  |---|---|---|
  | VIOLATION CLOSED | 15 | 5,110,683 |
  | VIOLATION DISMISSED | 22 | 3,350,529 |
  | NOV SENT OUT | 1,717,543 | 64 |
  | VIOLATION WILL BE REINSPECTED | 25,211 | 57,012 |
  | FIRST NO ACCESS TO RE- INSPECT VIOLATION | 315,259 | 2,684 |
  | VIOLATION OPEN | 6,644 | 13 |

- housing-complaints also has two status columns that disagree. 18,605 rows have `complaint_status` OPEN and `problem_status` CLOSE. 41 rows have `complaint_status` CLOSE and `problem_status` OPEN. Source: `cities/nyc/fixtures/housing-complaints.profile.json`, queried 2026-11-23T20:04:12Z.

### Row shape

- housing-complaints has one row per problem, not one per complaint. It has 16,506,545 rows but 9,009,664 distinct `complaint_id` values (source: `cities/nyc/fixtures/housing-complaints.profile.json`, queried 2026-11-23T20:04:12Z). The live metadata names `problem_id` as the row identifier.
- restaurant-inspections has one row per violation per inspection. The description says: "When an inspection results in more than one violation, values for associated fields are repeated for each additional violation record." The dataset has no single ID column, and its metadata names no row identifier. The kit builds the record ID as `camis|inspection_date|inspection_type|violation_code`.

### Exact duplicate restaurant rows

The duplicate check grouped restaurant rows by `camis`, `inspection_date`, `inspection_type` and `violation_code` and kept groups with more than one row.

- 225 groups share the four-part key. Every group has exactly 2 rows, so there are 225 extra rows (450 rows in all).
- The groups cover 42 restaurants and 46 inspections, with inspection dates from 2019-06-28 to 2026-10-01.
- No group has an empty `violation_code` or `inspection_type`.
- The first 10 groups, in key order, were fetched in full. In all 10, both rows were identical in all 17 compared columns: `camis`, `dba`, `boro`, `building`, `street`, `zipcode`, `cuisine_description`, `inspection_date`, `action`, `violation_code`, `violation_description`, `critical_flag`, `score`, `grade`, `grade_date`, `record_date`, `inspection_type`.
- A second grouping over all 17 columns also found 225 groups and 225 extra rows. So every duplicate under the four-part key is an exact copy in those columns.

### Text that names apartments or people

- `novdescription` often names the apartment, even though the `apartment` column is blocked. In the 42-row sample, 14 descriptions contain "APT" followed by the unit.
- A scan of all 42 sample descriptions looked for honorifics (MR, MRS, MS, DR), the words OWNER, TENANT and AGENT followed by a name, and capitalised name pairs. It found no honorifics and no capitalised name pairs. OWNER appears only in "OWNER FAILED TO FILE" and TENANTS only in "NOTICE TO TENANTS IN A PRIVATE DWELLING".
- A full read of the 42 descriptions found two that contain what looks like a person's first name and part of a phone number, typed after the apartment number. Neither the text nor the rows are identified in this log.
- Resolution: the re-fetched sample was discarded, and the earlier sample without `novdescription` was kept. The local copies of the raw responses were deleted. `novdescription` stays blocked. How violations are worded instead is under "Violation wording".

### HPD building pages

The HPD Online building page (<https://hpdonline.nyc.gov/hpdonline/building/9176/overview>) shows a property owner registration section with contacts listed by role, such as Head Officer, Officer and Managing Agent. These contacts can be named people. The kit links to these pages and never copies anything from them. No names were copied during this check.

### Data changed during the work

The restaurant dataset was reloaded at 2026-11-23T23:06:06Z. Its row count went from 295,671 in `cities/nyc/fixtures/restaurant-inspections.profile.json` (queried 2026-11-23T20:04:41Z) to 296,232 at 2026-11-24T01:54Z. The profile figures predate that load.

### What failed and how it was resolved

- The four attachment URLs returned HTTP 403 to a HEAD request, three times each. Resolved for the housing-violations data dictionary: a normal download with a browser User-Agent worked, and its "Order Number" tab supplies the glossary wording (see "Violation wording"). The downloaded file was deleted after use.
- A plain fetch of the HPD Online building page returned only an app shell (1,247 characters, visible text "HpdOnline"). This was resolved by loading the page in a headless browser and reading only the section and role labels.
- The first re-fetch of the housing-violations sample (2026-11-24T01:41:54Z) was read wrongly by the local script: Windows PowerShell 5 treated the whole JSON array as one row. A row-count guard stopped the write. The fetch was repeated at 2026-11-24T01:42:10Z, and that response was saved after 42 of 42 rows matched.
- `pnpm check:privacy` failed with `ERR_MODULE_NOT_FOUND` because `scripts/check-privacy.ts` does not exist yet. The privacy check on the new sample has not run.

## Violation wording

- On 2026-11-24 the maintainer decided that the `housing-violations` mapping maps no description, because `novdescription` can hold a person's first name and part of a phone number. The decision is `docs/decisions/004-wording-without-a-description-column.md`.
- The mapping's category is `ordernumber`. Each violation's wording is the reviewed glossary entry for its order number. The record links to the HPD Online building page for the full text.
- Each entry's `sourceText` is the "Full Description" for its order number in HPD's data dictionary, `HPD_Code_Violations_Data_Dictionary.xlsx`, "Order Number" tab. The tab lists 417 order numbers. The file is attached to the dataset at <https://data.cityofnewyork.us/d/wvxf-dwi5> (see "Data dictionaries and guides").
- 23 order numbers in the sample have draft entries in `cities/nyc/glossary.json`. All are unreviewed.

## Snapshots

The live driver serves these files when the portal fails (portal-adapters spec, decisions 1 to 3). All three use scope `places` (decision 1). The smallest dataset, restaurant-inspections, has 296,232 rows, and its 35 snapshot rows take 23,284 bytes, so a full snapshot of any of the three would be far larger than the 10 MB limit for snapshots committed to Git. They cover the places that `normaliseBatch` builds from the saved samples in `cities/nyc/fixtures/`, without `addr:` places, because `--place` takes only the mapping's own scheme. Both housing snapshots cover the combined building list of both housing samples, so a sample building's report stays complete when the portal fails. When deployment profiles exist (spec 20), the places in each profile's demo list are added and the snapshots saved again.

`pnpm test:live` passed just before the snapshots were saved (2026-11-26T21:54:17Z to 21:56:02Z). Each command read the dataset's live column list, its metadata (`/api/views/{id}.json` and a `count(*)` request) and then the rows of each place in place ID order, with the batch retry policy, no app token and pages of up to 50,000 rows.

Housing commands, started 2026-11-26T21:58:00Z and 21:58:24Z:

```
pnpm snapshot:save --city nyc --dataset housing-violations --place nyc:hpd-building:116247 --place nyc:hpd-building:31602 --place nyc:hpd-building:376108 --place nyc:hpd-building:9176
pnpm snapshot:save --city nyc --dataset housing-complaints --place nyc:hpd-building:116247 --place nyc:hpd-building:31602 --place nyc:hpd-building:376108 --place nyc:hpd-building:9176
```

Restaurant command, started 2026-11-26T21:58:31Z:

```
pnpm snapshot:save --city nyc --dataset restaurant-inspections --place nyc:camis:41147913 --place nyc:camis:41460077 --place nyc:camis:50004089 --place nyc:camis:50189238
```

| File | Scope | Places | Rows | Bytes | `takenAt` | `sourceUpdatedAt` |
|---|---|---|---|---|---|---|
| `cities/nyc/snapshots/housing-violations.2026-11-26.json` | places | 4 | 42 | 17,809 | 2026-11-26T21:58:23.915Z | 2026-11-26T16:03:30.000Z |
| `cities/nyc/snapshots/housing-complaints.2026-11-26.json` | places | 4 | 95 | 71,606 | 2026-11-26T21:58:30.756Z | 2026-11-26T15:05:31.000Z |
| `cities/nyc/snapshots/restaurant-inspections.2026-11-26.json` | places | 4 | 35 | 23,284 | 2026-11-26T21:58:33.347Z | 2026-11-25T23:07:15.000Z |

Rows per place:

| Place ID | housing-violations | housing-complaints |
|---|---|---|
| `nyc:hpd-building:116247` | 9 | 15 |
| `nyc:hpd-building:31602` | 7 | 12 |
| `nyc:hpd-building:376108` | 16 | 53 |
| `nyc:hpd-building:9176` | 10 | 15 |

| Place ID | restaurant-inspections |
|---|---|
| `nyc:camis:41147913` | 12 |
| `nyc:camis:41460077` | 10 |
| `nyc:camis:50004089` | 12 |
| `nyc:camis:50189238` | 1 |

The violations sample gives all four buildings and the complaints sample three of them. The violations snapshot holds 42 rows, as many as the sample. A count at 2026-11-26T22:17:38Z, `https://data.cityofnewyork.us/resource/wvxf-dwi5.json?$select=count(*) AS n&$where=buildingid in ('116247','31602','376108','9176')`, also gave 42, so the snapshot holds every violation of the four buildings. Each snapshot holds only its mapping's requested columns: 16 for violations, 18 for complaints and 18 for restaurants. No command removed or left in place an older file, because none existed.

Checks: `pnpm check:privacy` passed, and `pnpm test:conformance` passed (29 tests). The `privacy-reviewer` agent read all three files in full and reported no findings. It noted one limit: the complaint columns `minor_category` and `problem_code`, which the description joins, are not in `housing-complaints.profile.json`, so it judged them standard HPD codes from the 95 snapshot rows only.

## Map centre

- Latitude: 40.7293
- Longitude: -73.9395

These are `avg(latitude)` and `avg(longitude)` over restaurant-inspections rows where `latitude > 40 AND longitude < -73`. This excludes zero and bad points. 291,586 of 296,232 rows passed the filter. The unrounded values were 40.7292671369617491 and -73.9394633399748295.

## Evidence

Every URL queried for this log, with the UTC time the request started and the HTTP status. Repeated lines are retries.

- 2026-11-24T01:41:54Z, HTTP 200, task1 sample re-fetch: `https://data.cityofnewyork.us/resource/wvxf-dwi5.json?$select=violationid%2Cbuildingid%2Cregistrationid%2Cboroid%2Cboro%2Chousenumber%2Clowhousenumber%2Chighhousenumber%2Cstreetname%2Cstreetcode%2Czip%2Cstory%2Cblock%2Clot%2Cclass%2Cinspectiondate%2Capproveddate%2Coriginalcertifybydate%2Coriginalcorrectbydate%2Cnewcertifybydate%2Cnewcorrectbydate%2Ccertifieddate%2Cordernumber%2Cnovid%2Cnovdescription%2Cnovissueddate%2Ccurrentstatusid%2Ccurrentstatus%2Ccurrentstatusdate%2Cnovtype%2Cviolationstatus%2Crentimpairing%2Clatitude%2Clongitude%2Ccommunityboard%2Ccouncildistrict%2Ccensustract%2Cbin%2Cbbl%2Cnta&$where=violationid%20in%20(2443381%2C2443382%2C2443383%2C2443384%2C2443393%2C8514879%2C8514895%2C10887571%2C11449611%2C12053392%2C2925498%2C4084720%2C14105150%2C16132983%2C16132984%2C16132985%2C18830144%2C8875094%2C8875095%2C8875097%2C9666900%2C9666902%2C9666908%2C9666909%2C9666910%2C9675740%2C7359481%2C10680318%2C15167954%2C15167955%2C15167956%2C15167957%2C15167958%2C15167959%2C17509179%2C17509180%2C17509181%2C17559510%2C17559511%2C18472995%2C18472996%2C19433571)&$order=violationid&$limit=1000`
- 2026-11-24T01:42:10Z, HTTP 200, task1 sample re-fetch: `https://data.cityofnewyork.us/resource/wvxf-dwi5.json?$select=violationid%2Cbuildingid%2Cregistrationid%2Cboroid%2Cboro%2Chousenumber%2Clowhousenumber%2Chighhousenumber%2Cstreetname%2Cstreetcode%2Czip%2Cstory%2Cblock%2Clot%2Cclass%2Cinspectiondate%2Capproveddate%2Coriginalcertifybydate%2Coriginalcorrectbydate%2Cnewcertifybydate%2Cnewcorrectbydate%2Ccertifieddate%2Cordernumber%2Cnovid%2Cnovdescription%2Cnovissueddate%2Ccurrentstatusid%2Ccurrentstatus%2Ccurrentstatusdate%2Cnovtype%2Cviolationstatus%2Crentimpairing%2Clatitude%2Clongitude%2Ccommunityboard%2Ccouncildistrict%2Ccensustract%2Cbin%2Cbbl%2Cnta&$where=violationid%20in%20(2443381%2C2443382%2C2443383%2C2443384%2C2443393%2C8514879%2C8514895%2C10887571%2C11449611%2C12053392%2C2925498%2C4084720%2C14105150%2C16132983%2C16132984%2C16132985%2C18830144%2C8875094%2C8875095%2C8875097%2C9666900%2C9666902%2C9666908%2C9666909%2C9666910%2C9675740%2C7359481%2C10680318%2C15167954%2C15167955%2C15167956%2C15167957%2C15167958%2C15167959%2C17509179%2C17509180%2C17509181%2C17559510%2C17559511%2C18472995%2C18472996%2C19433571)&$order=violationid&$limit=1000`
- 2026-11-24T01:54:03Z, HTTP 200, views housing-violations: `https://data.cityofnewyork.us/api/views/wvxf-dwi5.json`
- 2026-11-24T01:54:03Z, HTTP 200, row count housing-violations: `https://data.cityofnewyork.us/resource/wvxf-dwi5.json?$select=count(*)%20AS%20n`
- 2026-11-24T01:54:09Z, HTTP 200, views housing-complaints: `https://data.cityofnewyork.us/api/views/ygpa-z7cr.json`
- 2026-11-24T01:54:09Z, HTTP 200, row count housing-complaints: `https://data.cityofnewyork.us/resource/ygpa-z7cr.json?$select=count(*)%20AS%20n`
- 2026-11-24T01:54:13Z, HTTP 200, views restaurant-inspections: `https://data.cityofnewyork.us/api/views/43nn-pn8j.json`
- 2026-11-24T01:54:13Z, HTTP 200, row count restaurant-inspections: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=count(*)%20AS%20n`
- 2026-11-24T01:54:37Z, HTTP 200, about page housing-violations: `https://data.cityofnewyork.us/d/wvxf-dwi5`
- 2026-11-24T01:54:39Z, HTTP 200, about page housing-complaints: `https://data.cityofnewyork.us/d/ygpa-z7cr`
- 2026-11-24T01:54:40Z, HTTP 200, about page restaurant-inspections: `https://data.cityofnewyork.us/d/43nn-pn8j`
- 2026-11-24T01:54:56Z, HTTP 403 (error), attachment HEAD housing-violations: `https://data.cityofnewyork.us/api/views/wvxf-dwi5/files/de45a113-0a6f-413f-aaaf-d3106793366f?download=true&filename=HPD_Code_Violations_Data_Dictionary.xlsx`
- 2026-11-24T01:55:16Z, HTTP 403 (error), attachment HEAD housing-violations: `https://data.cityofnewyork.us/api/views/wvxf-dwi5/files/de45a113-0a6f-413f-aaaf-d3106793366f?download=true&filename=HPD_Code_Violations_Data_Dictionary.xlsx`
- 2026-11-24T01:55:26Z, HTTP 403 (error), attachment HEAD housing-violations: `https://data.cityofnewyork.us/api/views/wvxf-dwi5/files/de45a113-0a6f-413f-aaaf-d3106793366f?download=true&filename=HPD_Code_Violations_Data_Dictionary.xlsx`
- 2026-11-24T01:55:26Z, HTTP 403 (error), attachment HEAD housing-complaints: `https://data.cityofnewyork.us/api/views/ygpa-z7cr/files/fe5092e0-bf34-403b-90f5-8322d2c7dfcd?download=true&filename=Housing_Maintenance_Code_Complaints_and_Problems_Data_Dictionary.xlsx`
- 2026-11-24T01:55:31Z, HTTP 403 (error), attachment HEAD housing-complaints: `https://data.cityofnewyork.us/api/views/ygpa-z7cr/files/fe5092e0-bf34-403b-90f5-8322d2c7dfcd?download=true&filename=Housing_Maintenance_Code_Complaints_and_Problems_Data_Dictionary.xlsx`
- 2026-11-24T01:55:42Z, HTTP 403 (error), attachment HEAD housing-complaints: `https://data.cityofnewyork.us/api/views/ygpa-z7cr/files/fe5092e0-bf34-403b-90f5-8322d2c7dfcd?download=true&filename=Housing_Maintenance_Code_Complaints_and_Problems_Data_Dictionary.xlsx`
- 2026-11-24T01:55:42Z, HTTP 403 (error), attachment HEAD restaurant-inspections: `https://data.cityofnewyork.us/api/views/43nn-pn8j/files/ec33d2c8-81f5-499a-a238-0213a38239cd?download=true&filename=RestaurantInspectionDataDictionary_09242018.xlsx`
- 2026-11-24T01:55:47Z, HTTP 403 (error), attachment HEAD restaurant-inspections: `https://data.cityofnewyork.us/api/views/43nn-pn8j/files/ec33d2c8-81f5-499a-a238-0213a38239cd?download=true&filename=RestaurantInspectionDataDictionary_09242018.xlsx`
- 2026-11-24T01:55:57Z, HTTP 403 (error), attachment HEAD restaurant-inspections: `https://data.cityofnewyork.us/api/views/43nn-pn8j/files/ec33d2c8-81f5-499a-a238-0213a38239cd?download=true&filename=RestaurantInspectionDataDictionary_09242018.xlsx`
- 2026-11-24T01:55:57Z, HTTP 403 (error), attachment HEAD restaurant-inspections: `https://data.cityofnewyork.us/api/views/43nn-pn8j/files/0658bb14-1b0a-4fc6-b389-d42ae6e9d3be?download=true&filename=About_NYC_Restaurant_Inspection_Data_on_NYC_OpenData_050222.docx`
- 2026-11-24T01:56:02Z, HTTP 403 (error), attachment HEAD restaurant-inspections: `https://data.cityofnewyork.us/api/views/43nn-pn8j/files/0658bb14-1b0a-4fc6-b389-d42ae6e9d3be?download=true&filename=About_NYC_Restaurant_Inspection_Data_on_NYC_OpenData_050222.docx`
- 2026-11-24T01:56:13Z, HTTP 403 (error), attachment HEAD restaurant-inspections: `https://data.cityofnewyork.us/api/views/43nn-pn8j/files/0658bb14-1b0a-4fc6-b389-d42ae6e9d3be?download=true&filename=About_NYC_Restaurant_Inspection_Data_on_NYC_OpenData_050222.docx`
- 2026-11-24T01:56:25Z, HTTP 200, nyc.gov terms of use: `https://www.nyc.gov/main/terms-of-use`
- 2026-11-24T01:56:57Z, HTTP 200, opendata site: `https://opendata.cityofnewyork.us/overview/`
- 2026-11-24T01:56:58Z, HTTP 200, opendata site: `https://opendata.cityofnewyork.us/`
- 2026-11-24T01:57:39Z, HTTP 200, map centre: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=avg(latitude)%20AS%20avg_lat%2C%20avg(longitude)%20AS%20avg_lon%2C%20count(*)%20AS%20n&$where=latitude%20%3E%2040%20AND%20longitude%20%3C%20-73`
- 2026-11-24T01:57:40Z, HTTP 200, restaurant total rows (for map centre context): `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=count(*)%20AS%20n`
- 2026-11-24T01:57:40Z, HTTP 200, duplicate groups page offset 0: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cinspection_date%2Cinspection_type%2Cviolation_code%2Ccount(*)%20AS%20n&$group=camis%2Cinspection_date%2Cinspection_type%2Cviolation_code&$having=n%20%3E%201&$order=camis%2Cinspection_date%2Cinspection_type%2Cviolation_code&$limit=50000&$offset=0`
- 2026-11-24T01:57:41Z, HTTP 200, duplicate group 1 rows: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type&$where=camis%20%3D%20%2740390409%27%20AND%20inspection_date%20%3D%20%272026-02-10T00%3A00%3A00.000%27%20AND%20inspection_type%20%3D%20%27Cycle%20Inspection%20%2F%20Initial%20Inspection%27%20AND%20violation_code%20%3D%20%2702G%27&$limit=1000`
- 2026-11-24T01:57:44Z, HTTP 200, duplicate group 2 rows: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type&$where=camis%20%3D%20%2740390409%27%20AND%20inspection_date%20%3D%20%272026-02-10T00%3A00%3A00.000%27%20AND%20inspection_type%20%3D%20%27Cycle%20Inspection%20%2F%20Initial%20Inspection%27%20AND%20violation_code%20%3D%20%2706B%27&$limit=1000`
- 2026-11-24T01:57:50Z, HTTP 200, duplicate group 3 rows: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type&$where=camis%20%3D%20%2740390409%27%20AND%20inspection_date%20%3D%20%272026-02-10T00%3A00%3A00.000%27%20AND%20inspection_type%20%3D%20%27Cycle%20Inspection%20%2F%20Initial%20Inspection%27%20AND%20violation_code%20%3D%20%2709A%27&$limit=1000`
- 2026-11-24T01:57:50Z, HTTP 200, duplicate group 4 rows: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type&$where=camis%20%3D%20%2740390409%27%20AND%20inspection_date%20%3D%20%272026-02-10T00%3A00%3A00.000%27%20AND%20inspection_type%20%3D%20%27Cycle%20Inspection%20%2F%20Initial%20Inspection%27%20AND%20violation_code%20%3D%20%2710F%27&$limit=1000`
- 2026-11-24T01:57:53Z, HTTP 200, duplicate group 5 rows: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type&$where=camis%20%3D%20%2740390409%27%20AND%20inspection_date%20%3D%20%272026-02-10T00%3A00%3A00.000%27%20AND%20inspection_type%20%3D%20%27Cycle%20Inspection%20%2F%20Initial%20Inspection%27%20AND%20violation_code%20%3D%20%2710G%27&$limit=1000`
- 2026-11-24T01:57:53Z, HTTP 200, duplicate group 6 rows: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type&$where=camis%20%3D%20%2740537290%27%20AND%20inspection_date%20%3D%20%272026-03-21T00%3A00%3A00.000%27%20AND%20inspection_type%20%3D%20%27Cycle%20Inspection%20%2F%20Initial%20Inspection%27%20AND%20violation_code%20%3D%20%2704H%27&$limit=1000`
- 2026-11-24T01:57:56Z, HTTP 200, duplicate group 7 rows: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type&$where=camis%20%3D%20%2740537290%27%20AND%20inspection_date%20%3D%20%272026-03-21T00%3A00%3A00.000%27%20AND%20inspection_type%20%3D%20%27Cycle%20Inspection%20%2F%20Initial%20Inspection%27%20AND%20violation_code%20%3D%20%2706A%27&$limit=1000`
- 2026-11-24T01:57:57Z, HTTP 200, duplicate group 8 rows: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type&$where=camis%20%3D%20%2740537290%27%20AND%20inspection_date%20%3D%20%272026-03-21T00%3A00%3A00.000%27%20AND%20inspection_type%20%3D%20%27Cycle%20Inspection%20%2F%20Initial%20Inspection%27%20AND%20violation_code%20%3D%20%2706C%27&$limit=1000`
- 2026-11-24T01:57:57Z, HTTP 200, duplicate group 9 rows: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type&$where=camis%20%3D%20%2740537290%27%20AND%20inspection_date%20%3D%20%272026-03-21T00%3A00%3A00.000%27%20AND%20inspection_type%20%3D%20%27Cycle%20Inspection%20%2F%20Initial%20Inspection%27%20AND%20violation_code%20%3D%20%2706D%27&$limit=1000`
- 2026-11-24T01:57:57Z, HTTP 200, duplicate group 10 rows: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type&$where=camis%20%3D%20%2740691110%27%20AND%20inspection_date%20%3D%20%272026-09-24T00%3A00%3A00.000%27%20AND%20inspection_type%20%3D%20%27Cycle%20Inspection%20%2F%20Re-inspection%27%20AND%20violation_code%20%3D%20%2702G%27&$limit=1000`
- 2026-11-24T01:58:06Z, HTTP 200, exact duplicate groups page offset 0: `https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type%2Ccount(*)%20AS%20n&$group=camis%2Cdba%2Cboro%2Cbuilding%2Cstreet%2Czipcode%2Ccuisine_description%2Cinspection_date%2Caction%2Cviolation_code%2Cviolation_description%2Ccritical_flag%2Cscore%2Cgrade%2Cgrade_date%2Crecord_date%2Cinspection_type&$having=n%20%3E%201&$order=camis%2Cinspection_date%2Cinspection_type%2Cviolation_code&$limit=50000&$offset=0`
- 2026-11-24T01:59:04Z, HTTP 200, HPD Online building page (plain fetch): `https://hpdonline.nyc.gov/hpdonline/building/9176/overview`
- 2026-11-24T01:59:26Z, loaded in a headless browser, HPD Online building page (role labels read, no names copied): `https://hpdonline.nyc.gov/hpdonline/building/9176/overview`
- 2026-11-24T01:59:36Z, same page after opening "Show More ...", property owner registration section labels read: `https://hpdonline.nyc.gov/hpdonline/building/9176/overview`

Facts taken from existing fixture files:

- `cities/nyc/fixtures/housing-violations.profile.json` (`facts.queriedAt` 2026-11-23T20:01:34Z)
- `cities/nyc/fixtures/housing-complaints.profile.json` (`facts.queriedAt` 2026-11-23T20:04:12Z)
- `cities/nyc/fixtures/restaurant-inspections.profile.json` (`facts.queriedAt` 2026-11-23T20:04:41Z)
