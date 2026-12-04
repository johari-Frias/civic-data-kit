---
inclusion: fileMatch
fileMatchPattern: ["cities/**"]
---

# City configuration and mapping files

Source: docs/build-spec.md sections 6, 7 and 8.3. Each city is a folder. Adding a city means adding files under `cities/<city>/` and nothing else.

Never write a dataset ID, column name or value from memory. Read it from the live portal, an MCP tool or the saved fixtures in `cities/<city>/fixtures/`. If you cannot verify it, stop and ask.

## Folder layout

```
cities/<city>/
├─ city.json
├─ <datasetKey>.mapping.json        one per dataset
├─ glossary.json
├─ fixtures/
│  ├─ <datasetKey>.columns.json     saved column list from the portal
│  └─ <datasetKey>.sample.json      saved sample rows, blocked fields removed
└─ snapshots/
   └─ <datasetKey>.<YYYY-MM-DD>.json  saved rows, served when the portal fails (see "Snapshots")
```

## `city.json`

```json
{
  "key": "chicago",
  "name": "Chicago",
  "region": "IL",
  "timezone": "America/Chicago",
  "mapCentre": { "lat": 41.88, "lon": -87.63, "zoom": 11 },
  "apps": ["lease-check", "inspection-finder"],
  "terms": { "url": "<portal terms URL>", "disclaimer": "<text copied from the portal>" }
}
```

Copy the portal's own terms link and disclaimer into `terms`. Never paraphrase them.

## Mapping file (`<datasetKey>.mapping.json`)

Each dataset has one mapping file. This example is the New York restaurant mapping, `cities/nyc/restaurant-inspections.mapping.json`. Its column names were read from the live portal. Read the column names of any other dataset from its own portal.

```json
{
  "schemaVersion": 1,
  "city": "nyc",
  "datasetKey": "restaurant-inspections",
  "kind": "inspection",
  "app": "inspection-finder",
  "placeKind": "business",
  "source": {
    "portal": "socrata",
    "domain": "data.cityofnewyork.us",
    "id": "43nn-pn8j",
    "landingUrl": "https://data.cityofnewyork.us/d/43nn-pn8j"
  },
  "place": {
    "idScheme": "camis",
    "idField": "camis",
    "officialIds": { "bin": "bin", "bbl": "bbl" }
  },
  "fields": {
    "sourceId": { "join": ["camis", "inspection_date", "inspection_type", "violation_code"], "separator": "|" },
    "eventDate": "inspection_date",
    "description": { "first": ["violation_description", "action"] },
    "address": { "join": ["building", "street"], "separator": " " },
    "locality": "boro",
    "postcode": "zipcode",
    "lat": "latitude",
    "lon": "longitude",
    "category": "violation_code",
    "result": "action",
    "grade": "grade",
    "score": "score",
    "tradeName": "dba"
  },
  "status": { "open": [], "closed": [], "default": "other" },
  "severity": {
    "rule": "map",
    "field": "critical_flag",
    "map": { "Critical": "high", "Not Critical": "low", "Not Applicable": "info" }
  },
  "blockedFields": ["phone"],
  "privacyReview": [
    {
      "column": "violation_description",
      "reason": "DOHMH's standard wording for each violation code. On 2026-11-24 the whole dataset had 226 distinct values, with no email address, phone number or honorific."
    },
    {
      "column": "cuisine_description",
      "reason": "A cuisine type. On 2026-11-24 the whole dataset had 91 distinct values, with no email address, phone number or honorific."
    }
  ],
  "recordUrlTemplate": "https://a816-health.nyc.gov/ABCEatsRestaurants/#!/Search/{camis}",
  "firstYear": 2007,
  "notice": "The dataset contains every sustained or not yet adjudicated violation citation from every full or special program inspection conducted up to three years prior to the most recent inspection for restaurants and college cafeterias in an active status on the RECORD DATE (date of the data pull). Because this dataset is compiled from several large administrative data systems, it contains some illogical values that could be a result of data entry or transfer errors. Data may also be missing.",
  "freshness": { "expectedUpdate": "daily", "staleAfterDays": 7 }
}
```

The `source` block above is the Socrata form. The block takes one of three forms, chosen by `portal`:

| Portal | Form |
|---|---|
| Socrata | `{ "portal": "socrata", "domain": "data.cityofnewyork.us", "id": "43nn-pn8j", "landingUrl": "<https URL>" }` |
| CKAN | `{ "portal": "ckan", "baseUrl": "https://data.boston.gov", "resourceId": "<resource UUID>", "landingUrl": "<https URL>" }` |
| ArcGIS | `{ "portal": "arcgis", "serviceUrl": "https://…/FeatureServer", "layerId": 0, "landingUrl": "<https URL>" }` |

- Unknown keys are an error in every form. `landingUrl` is an absolute `https` URL.
- CKAN `baseUrl` is an absolute `https` URL with no user name, password, query or fragment, and it does not end in `/`. `resourceId` is the DataStore resource's ID, a lower-case UUID. Read it from the portal's `package_show`.
- ArcGIS `serviceUrl` is the FeatureServer URL the portal publishes for the dataset, copied as it is. It is an absolute `https` URL with no user name, password, query or fragment, and its path ends in `/FeatureServer`. `layerId` is a whole number of 0 or more. One service can hold several layers and tables. A mapping reads one of them.
- A mapping names only plain columns: letters, digits and underscores, not starting with a digit. So it never names Socrata's `:@computed_region_*` columns.

| Key | Required | Meaning |
|---|---|---|
| `schemaVersion` | Yes | Always `1` |
| `city` | Yes | The city key. It must equal `key` in `city.json`. |
| `datasetKey` | Yes | Lower-case letters and digits joined by single hyphens. It must equal the file name before `.mapping.json`. |
| `kind` | Yes | One of the `RecordKind` values in section 5 |
| `app` | Yes | `lease-check` or `inspection-finder` |
| `placeKind` | Yes | `building` or `business` |
| `source` | Yes | Where the dataset lives, in one of the three forms above |
| `place` | Yes | How rows are joined to places |
| `fields` | Yes | Where each model field comes from |
| `status` | Yes | Status rules |
| `severity` | Yes | The severity rule |
| `blockedFields` | Yes | Columns that are never requested |
| `privacyReview` | No | Columns the privacy check flags that a person checked and found to hold no personal data, each with the reason |
| `recordUrlTemplate` | No | Link pattern for the official page of a record or place |
| `firstYear` | Yes | The first year of real data |
| `notice` | No | The dataset's own caveat, copied word for word. Screens that use the dataset show it. |
| `freshness` | Yes | `expectedUpdate` (`daily`, `weekly`, `monthly`, `quarterly`, `yearly` or `irregular`) and `staleAfterDays`, a whole number of days |

Unknown keys are an error. Every column the mapping names in `fields`, `place`, the severity rule and `recordUrlTemplate` is a requested column. Requested columns are the only columns ever asked of a portal.

### Place

- `place` names the city's own identifier for the place.
- `idScheme` is a short name for the identifier, such as `camis` or `hpd-building`. It uses lower-case letters, digits and single hyphens. `addr` is kept for address-based IDs.
- `idField` is the column that holds the identifier.
- `officialIds` is optional. It maps a name to a column for each other identifier the city publishes. The values are copied into `Place.officialIds`.
- `emptyIdValues` is optional. It lists values of `idField` that mean the row has no identifier, for example `"place": { "idScheme": "license", "idField": "license_", "emptyIdValues": ["0"] }` in Chicago's food inspections. Values are compared trimmed and without regard to case. The list holds at least one value, none empty, and no two the same once compared that way. Only the place uses it: `sourceId`, record links and `officialIds` read the column as published (`docs/decisions/018-empty-identifier-values.md`).
- The place ID is `{city}:{idScheme}:{value}`. When `idField` is empty in a row, or holds one of the `emptyIdValues`, the place ID is `{city}:addr:{normalisedAddress}`. A row with neither is rejected with the reason `no-place`.
- When adding a dataset, count the identifier column's placeholder values, such as `0`, `-1` or `N/A`, on the live portal. List the ones the city uses to mean "no identifier" under `emptyIdValues`, with the counts in `docs/deployments/<city>.md`.

### Field references

Each entry in `fields` takes one of three forms:

| Form | Example | Value |
|---|---|---|
| A column | `"eventDate": "inspection_date"` | The column's text, trimmed |
| A join | `{ "join": ["building", "street"], "separator": " " }` | The non-empty columns, joined with the separator |
| A first-of list | `{ "first": ["violation_description", "action"] }` | The first non-empty column |

- A join or a first-of list names at least two columns.
- In `sourceId`, an empty part of a join is kept as empty text, so each part keeps its position.
- `sourceId` and `eventDate` are required. The optional fields are `description`, `address`, `locality`, `postcode`, `lat`, `lon`, `status`, `closedDate`, `category`, `result`, `grade`, `score`, `tradeName` and `unitCount`.
- A mapping that maps no `description` must map `category`. The schema rejects it otherwise, at the path `fields.description`. Leave out `description` only when the dataset has no description column that is safe to show (see "Blocked fields"). The wording then comes from the reviewed glossary entry for the category: its `sourceText` is the city's standard wording for that type of record. The record links to the official page for the full text.
- A row is rejected with the reason `no-description` when the mapping maps a description and the row has no value for it, or when the mapping maps no description and the row has no category.
- A `building` mapping must not name `tradeName`. A `business` mapping must not name `unitCount`.

### Status rules

For example `{ "open": ["OPEN"], "closed": ["CLOSE"], "default": "other" }` from the New York complaints mapping.

- Values are compared trimmed and without regard to case.
- A value may appear in only one of the lists `open`, `closed` and `other`. The `other` list is optional.
- A value in no list gets `default`. So does every row of a mapping with no status field.
- Conformance check 5 fails on a status value in the sample that is in no list. To classify a value as `other`, list it under `other`.

### Severity rules

- `{ "rule": "none" }` gives `unknown`.
- `{ "rule": "none", "labelField": "<column>" }` also gives `unknown`, and keeps the column's value as the city's own label. New York complaints use this with `type`.
- `{ "rule": "map", "field": "<column>", "map": { "<source value>": "<severity>" }, "default": "<severity>" }` sets severity from the table. Values are compared trimmed and without regard to case. A value not in the table gets `default`, or `unknown` when there is no `default`. The field's value is kept as the city's own label.
- Severity comes only from a mapping rule. Never infer it from description text.
- For New York housing violations the city's classes map as: C to `high`, B to `medium`, A to `low`, I to `info`.

### Record links

- `recordUrlTemplate` is optional.
- Each placeholder `{column}` names a column of the dataset, such as `{camis}`. Placeholder columns are requested columns, so they can never be blocked fields.
- Each value is URL-encoded when the template is filled.
- The template must be an absolute `https` URL once its placeholders are filled.
- When there is no template, or a placeholder's column is empty in a row, the record links to `source.landingUrl`.

### Other keys

- `firstYear` is a whole number, 1800 or later, and not after the current year. A row whose event date falls in an earlier year is rejected with the reason `before-first-year`.
- `privacyReview` holds `{ "column": "<column>", "reason": "<why it holds no personal data>" }` entries. List a column only after a person has checked its values.
- `staleAfterDays` is 7 for datasets the city updates daily (`docs/decisions/003-stale-after-days.md`).

### Blocked fields

List every source column that can contain a person's name or contact details under `blockedFields`: owner, respondent, licensee, operator, inspector, complainant, phone, email. Blocked columns are removed when rows are read. They never reach storage, logs, fixtures, snapshots or prompts. A mapping that names a blocked field anywhere fails the schema. Business trade names are allowed.

Free-text columns can hold anything an inspector typed, including a name or a phone number. Every free-text column must be either blocked or listed in `privacyReview` with the reason it holds no personal data. The privacy check (`pnpm check:privacy`) flags text columns whose names contain description, comment, remark or narrative, or the words note, notes or details. It also flags columns whose names suggest a person, contact details or an apartment.

In New York, `novdescription` in housing violations is blocked, so that mapping maps no description and takes its wording from the glossary. `apartment` is blocked in both housing datasets. See "Verified New York facts" below.

## `glossary.json`

```json
{
  "city": "chicago",
  "entries": [
    {
      "datasetKey": "building-violations",
      "category": "<source code or type>",
      "plain": { "en": "<one or two plain sentences>", "es": "<Spanish>" },
      "sourceText": "<the official wording>",
      "reviewedBy": "<role of the human reviewer>",
      "reviewed": true
    }
  ]
}
```

- Draft an entry for every category found in the data, in English and Spanish, using the official wording as the only source.
- New entries are always `"reviewed": false`. Only a person sets `true`.
- An entry with `"reviewed": false` is never shown to users.

## Conformance suite

Every mapping file must pass all of these (`pnpm test:conformance`):

1. The file matches the mapping schema. Its `city` equals the city key, its `datasetKey` equals the file name, and its `firstYear` is not after the current year in the city timezone. If the schema fails, checks 2 to 8 are reported as not checked.
2. Every column it names exists in the saved column list. So does every column in `blockedFields` and `privacyReview`.
3. No blocked field is requested, and no saved sample row holds a blocked field.
4. The saved sample normalises with rows in equal to records out plus rejects, and gives at least one record.
5. Every status value in the sample is in exactly one of the `open`, `closed` and `other` lists. A mapping with no status field passes.
6. Every record's event date, and closed date when present, names a real calendar day, is not after today in the city timezone, and is not before `firstYear`. This re-checks the records independently of the normaliser.
7. Every record's `sourceUrl` is an absolute `https` URL. When the mapping has a `recordUrlTemplate`, no record falls back to the dataset's landing page.
8. Every category in the sample has a glossary entry (`pnpm test:glossary`). For a dataset with no description, these entries supply the wording.

Each check runs on its own, so one failure does not hide another. A failure names the city, the dataset, the check and each column, value or row position at fault.

## Requirements

- WHEN a mapping file names a column that is absent from the dataset's column list, THE SYSTEM SHALL reject the mapping and name the missing column.
- WHEN a raw row is read, THE SYSTEM SHALL remove every blocked field before any other step.
- WHEN a raw row cannot be normalised, THE SYSTEM SHALL add it to the rejects list with a reason and SHALL NOT drop it.
- WHERE a city publishes no unit counts, THE SYSTEM SHALL omit the comparison statistic.

## Snapshots

A snapshot is a saved copy of a dataset's rows, served by the live driver when the portal fails (build-spec section 6.5).

- Each file is `cities/<city>/snapshots/<datasetKey>.<YYYY-MM-DD>.json`, with the UTC date of `takenAt`, in the format in `.kiro/specs/portal-adapters/design.md`, "Snapshots".
- A snapshot holds only the mapping's requested columns, never a blocked field or an email address.
- Scope `all` holds every row. Scope `places` holds the rows of a listed set of places. A snapshot committed to Git is at most 10 MB (10 000 000 bytes as written), so a dataset whose full snapshot would be larger uses scope `places`. All three New York datasets use scope `places`.
- Save one with `pnpm snapshot:save --city <key> --dataset <datasetKey> --all`, or with `--place <placeId>` repeated. Each place ID must use the mapping's own scheme. The command refuses a file larger than 10 MB and says why. Do not drop places to make a file fit: report the size to the maintainer.
- Running the command again replaces the previous snapshot of the same dataset and scope. Git history keeps the older ones. The newest valid snapshot wins.
- A place outside a snapshot's scope is reported as not covered, never as having no records.
- Run `pnpm test:live` before saving snapshots, run `pnpm check:privacy` after, and record the command, scope, place IDs, row counts and file sizes in `docs/deployments/<city>.md`.

## Portal types

| Portal | Read rows | Search | Read columns | Read the update time |
|---|---|---|---|---|
| Socrata | `https://{domain}/resource/{id}.json` (SODA 2.1) with `$select`, `$where`, `$order`, `$limit`, `$offset` | The same endpoint with `$select`, `$where`, `$group`, `$order`, `$limit` | `https://{domain}/api/views/{id}/columns.json` | `rowsUpdatedAt` from `https://{domain}/api/views/{id}.json` |
| CKAN | `{baseUrl}/api/3/action/datastore_search` with `resource_id`, `fields`, `filters`, `sort`, `limit`, `offset` | `{baseUrl}/api/3/action/datastore_search_sql` | The `fields` list of `datastore_search` with `limit=0` | `last_modified` from `{baseUrl}/api/3/action/resource_show` |
| ArcGIS | `{serviceUrl}/{layerId}/query` with `where`, `outFields`, `orderByFields`, `resultOffset`, `resultRecordCount`, `returnGeometry=false`, `f=json` | The same endpoint with `returnDistinctValues=true` | `{serviceUrl}/{layerId}?f=json` | `editingInfo.lastEditDate` from the same layer document |

- Search never uses a full-text search across all columns: no Socrata `$q`, no CKAN `q` given as text and no CKAN `full_text`. Search matches the mapping's address and trade-name columns only.
- CKAN search needs SQL search enabled on the portal. It is enabled on data.boston.gov.
- An ArcGIS layer must support pagination and state UTC as its date time reference (`dateFieldsTimeReference`, where `null` states UTC). Otherwise the adapter refuses it as `unsupported`.
- The full rules per portal are in `.kiro/steering/portals.md` and build-spec section 7.1.

## Datasets

| City | Portal | Purpose | Dataset | Identifier | State |
|---|---|---|---|---|---|
| New York City | Socrata, data.cityofnewyork.us | Housing violations | Housing Maintenance Code Violations | `wvxf-dwi5` | ID verified |
| New York City | Socrata | Housing complaints | Housing Maintenance Code Complaints and Problems | `ygpa-z7cr` | ID verified |
| New York City | Socrata | Restaurant inspections | DOHMH New York City Restaurant Inspection Results | `43nn-pn8j` | ID verified |
| Chicago | Socrata, data.cityofchicago.org | Building violations | Building Violations | `22u3-xenr` | ID verified |
| Chicago | Socrata | Restaurant inspections | Food Inspections | `4ijn-s7e5` | ID verified |
| Austin | Socrata, data.austintexas.gov | Code complaints | Austin Code Complaint Cases | `6wtj-zbtb` | ID verified |
| Austin | Socrata, datahub.austintexas.gov | Restaurant inspections | Food Establishment Inspection Scores | `ecmv-9xxi` | ID verified |
| Boston | CKAN, data.boston.gov | Building violations | Building and Property Violations | DataStore resource `800a2663-1d6a-46e7-9356-bedb70f5332c` | ID verified |
| Boston | CKAN | Restaurant inspections | Food Establishment Inspections | DataStore resource `4582bec6-2b4f-4f9e-bc55-cbaa73117f4c` | ID verified. Described as legacy, but still updated daily. |
| Detroit | ArcGIS, data.detroitmi.gov | Blight tickets | Blight Tickets | `https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/blight_tickets/FeatureServer`, layer 0 | Service and layer verified |
| Detroit | ArcGIS | Restaurant inspections | Restaurant Inspections | `https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/food_service_establishment_inspections/FeatureServer`: layer 0 "Restaurant Establishments", table 1 "Restaurant Inspections", table 2 "Violations Cited per Restaurant Inspection" | Service and layers verified |
| More cities | Mostly Socrata | Both purposes | **Confirm.** Candidates: Seattle and King County, San Francisco, Los Angeles, Dallas, Kansas City, Cincinnati, Montgomery County MD. | | |

Column names are confirmed only for the three New York datasets, whose column lists are saved in `cities/nyc/fixtures/`. Read the column names of every other dataset from its portal. The column lists of Boston's building violations and Detroit's blight tickets are saved as adapter test fixtures in `skeleton/adapters/test/fixtures/mappings/`; those cities are not added yet. Also confirm, per city, whether it publishes unit counts and official building identifiers, and whether each Socrata dataset still answers on the `/resource/` path.

## Per-city notes

- **New York.** Violations carry classes A, B, C and I. Show the class beside the shared severity. The other checked facts are under "Verified New York facts" below.
- **Chicago.** The dataset carries a notice that the data is historical and should not be relied on by lenders and title companies. Show it.
- **Austin.** These are complaint cases, not violations. Label them as complaints.
- **Boston.** Both datasets are CKAN DataStore resources named by UUID. The portal calls the food inspections dataset "legacy", but it is still updated daily. Dates are text, written as `2026-11-19 14:25:05` (violations) and `2018-03-20 14:54:25+00` (food). The core date reader accepts both forms.
- **Detroit.** Tickets are issued to property owners. Block every name field. Use the current tickets dataset, Blight Tickets, not the deprecated "Blight Violations (Archive)".
  - The blight layer indexes only `OBJECTID`, `Shape`, `ticket_id`, `neighborhood` and `ordinance_law`. A read by `parcel_id` alone, and an address search, run into the server's time limit of about 55 seconds, so the live driver serves the snapshot. Detroit's search and reads come from the warehouse (specs 9 and 11). Record this limit in the `add-a-city` log.
  - The layer compares text without regard to letter case, while snapshot reads compare exactly. Check Detroit's identifier columns for mixed letter case and record the result in `docs/deployments/detroit.md`.
  - The restaurant data is split across the "Restaurant Establishments" layer, which alone holds addresses and coordinates, and the inspections and violations tables, joined by `establishment_id`. A mapping reads one layer or table, so a way to combine them is decided when Detroit is added. Ask before writing these mappings.
- **All cities.** Copy the portal's own disclaimer and terms link into `city.json`.

## Verified New York facts

Checked against the live portal on 2026-11-23. Every column named here appears in `cities/nyc/fixtures/<datasetKey>.columns.json`. Dataset metadata is saved in `cities/nyc/fixtures/<datasetKey>.meta.json` and value counts in `<datasetKey>.profile.json`. The evidence log is `docs/deployments/nyc.md`. The snapshots in `cities/nyc/snapshots/` use scope `places` and cover the places the saved samples build; both housing snapshots cover the buildings of both housing samples.

### Terms (all three datasets)

- NYC.gov terms of use: https://www.nyc.gov/main/terms-of-use
- The datasets carry no license field.

### `housing-violations` (`wvxf-dwi5`)

- About 11.4 million rows.
- Mapping: `cities/nyc/housing-violations.mapping.json`. Record ID from `violationid`, event date from `inspectiondate`, closed date from `currentstatusdate`, category from `ordernumber`. It maps no description.
- Status: read from `violationstatus`. Values are `Open` and `Close` (mixed case). `currentstatus` does not map one-to-one to open or closed. Do not use it for open/closed.
- Result: `currentstatus`, HPD's current status, as published.
- Severity: `class` with values A, B, C, I. Map C to `high`, B to `medium`, A to `low`, I to `info`. Keep the class as `sourceSeverityLabel`.
- Place: the scheme `hpd-building` from `buildingid`. The complaints mapping uses the same scheme from `building_id`, so violations and complaints join to the same place.
- Blocked fields: `apartment` and `novdescription`. `novdescription` often names the apartment, and in a re-fetched sample of 42 rows, 2 rows held a person's first name and part of a phone number. It stays blocked.
- Wording: each record's wording comes from the reviewed glossary entry for its order number. Each entry's `sourceText` is the "Full Description" for that order number in HPD's data dictionary: `HPD_Code_Violations_Data_Dictionary.xlsx`, "Order Number" tab, 417 order numbers. The file is attached to the dataset at https://data.cityofnewyork.us/d/wvxf-dwi5. Each record links to its HPD Online building page for the full text. 23 entries are drafted for the order numbers in the sample, all unreviewed. The decision is `docs/decisions/004-wording-without-a-description-column.md`.
- Notice: copied word for word from the dataset description.
- First year: 1959 (from `novissueddate`).
- `inspectiondate` contains a few invalid years (0217, 0219, 0800). Those rows are rejected as `before-first-year`. Never drop them and never correct them.
- Official record page: `https://hpdonline.nyc.gov/hpdonline/building/{buildingid}/overview`. The page is per building. A template placeholder may name any requested column, so the template uses `{buildingid}`.

### `housing-complaints` (`ygpa-z7cr`)

- One row per problem. The unique id is `problem_id`.
- Status: read from `problem_status`. Values are `OPEN` and `CLOSE`.
- Place: the scheme `hpd-building` from `building_id`, with official IDs `bin` and `bbl`.
- Severity: rule `none`, with `type` as the city's label. Its values are `EMERGENCY`, `NON EMERGENCY`, `IMMEDIATE EMERGENCY`, `HAZARDOUS` and `REFERRAL`. They describe how urgently HPD responds, not how serious the problem is, so the shared severity stays `unknown`.
- Blocked fields: `apartment`. On a complaint it ties the complaint to the household that made it.
- `status_description` is listed in `privacyReview`: it holds HPD's standard status messages.
- First year: 2003.
- No per-record official page has been verified. The mapping has no `recordUrlTemplate`, so each record links to the dataset page, `https://data.cityofnewyork.us/d/ygpa-z7cr`.

### `restaurant-inspections` (`43nn-pn8j`)

- One row per violation per inspection. There is no single unique id column. The record ID is the join of `camis`, `inspection_date`, `inspection_type` and `violation_code`, separated by `|`. Live queries found rows that differ only in `inspection_type`, so the type is part of the ID.
- The dataset holds exact duplicate rows under that ID. The second copy is rejected as `duplicate`.
- Place: the scheme `camis` from `camis`, with official IDs `bin` and `bbl`.
- Blocked fields: `phone`.
- `dba` is the public trade name. It is allowed and maps to `tradeName`.
- `violation_description` and `cuisine_description` are listed in `privacyReview`, with the reasons in the mapping file.
- `1900-01-01` is a placeholder date for establishments not yet inspected (one row per such `camis`). Those rows are rejected as `before-first-year`. The reject detail names the value and the first year. The kit holds no city-specific wording; `docs/deployments/nyc.md` records what the date means. The restaurant's place is still built, so it can be found and is shown as having no records.
- First real year: 2007.
- `critical_flag` values: `Critical`, `Not Critical`, `Not Applicable`. Map them to `high`, `low` and `info`, and keep the flag as `sourceSeverityLabel`.
- The mapping carries the dataset's own caveat as `notice`.
- Official record page: `https://a816-health.nyc.gov/ABCEatsRestaurants/#!/Search/{camis}`. The page is per establishment, so the template uses `{camis}`.
