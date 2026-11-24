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
└─ snapshots/                       saved responses used when sources are down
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

The column names below are illustrative. Read the real ones from the portal.

```json
{
  "schemaVersion": 1,
  "city": "chicago",
  "datasetKey": "building-violations",
  "kind": "violation",
  "app": "lease-check",
  "placeKind": "building",
  "source": {
    "portal": "socrata",
    "domain": "data.cityofchicago.org",
    "id": "22u3-xenr",
    "landingUrl": "https://data.cityofchicago.org/d/22u3-xenr"
  },
  "fields": {
    "sourceId": "id",
    "address": "address",
    "eventDate": "violation_date",
    "status": "violation_status",
    "description": "violation_description",
    "category": "violation_code",
    "lat": "latitude",
    "lon": "longitude"
  },
  "status": { "open": ["OPEN"], "closed": ["COMPLIED"], "default": "other" },
  "severity": { "rule": "none" },
  "blockedFields": ["<every column that can hold a person's name>"],
  "recordUrlTemplate": "<URL pattern for one record, using {sourceId}>",
  "freshness": { "expectedUpdate": "daily", "staleAfterDays": 14 }
}
```

The `source` block above is the Socrata form. The spec does not yet define the `source` block for CKAN or ArcGIS. Ask before writing one.

### Severity rules

- `{ "rule": "none" }` gives `unknown`.
- `{ "rule": "map", "field": "<column>", "map": { "<source value>": "<severity>" } }`.
- Severity comes only from a mapping rule. Never infer it from description text.
- For New York housing violations the city's classes map as: C to `high`, B to `medium`, A to `low`, I to `info`.

### Blocked fields

List every source column that can contain a person's name or contact details under `blockedFields`: owner, respondent, licensee, operator, inspector, complainant, phone, email, and any free-text column that embeds them. Blocked columns are removed when rows are read. They never reach storage, logs, fixtures, snapshots or prompts. A blocked column must never appear in `fields`. Business trade names are allowed.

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

1. The file matches the mapping schema.
2. Every column it names exists in the saved column list.
3. No blocked field appears in `fields`.
4. The saved sample normalises with rows in equal to records out plus rejects.
5. Every status value in the sample maps to exactly one of open, closed or other.
6. Every date parses, is not in the future, and is not before the dataset's first year.
7. Every record has a working `sourceUrl` pattern.
8. Every category in the sample has a glossary entry (`pnpm test:glossary`).

## Requirements

- WHEN a mapping file names a column that is absent from the dataset's column list, THE SYSTEM SHALL reject the mapping and name the missing column.
- WHEN a raw row is read, THE SYSTEM SHALL remove every blocked field before any other step.
- WHEN a raw row cannot be normalised, THE SYSTEM SHALL add it to the rejects list with a reason and SHALL NOT drop it.
- WHERE a city publishes no unit counts, THE SYSTEM SHALL omit the comparison statistic.

## Portal types

| Portal | Read rows | Read columns | Notes |
|---|---|---|---|
| Socrata | `https://{domain}/resource/{id}.json` with `$select`, `$where`, `$order`, `$limit`, `$offset`, `$q` | `https://{domain}/api/views/{id}/columns.json` | Send the app token in the `X-App-Token` header. Text comparison is case-sensitive, so use `upper()`. Handle HTTP 429. |
| CKAN | `{portal}/api/3/action/datastore_search` with `resource_id`, `filters`, `q`, `limit`, `offset` | The `fields` list in the same response | **Confirm** whether SQL search is enabled on the portal |
| ArcGIS | `{service}/FeatureServer/{layer}/query` with `where`, `outFields`, `orderByFields`, `resultOffset`, `resultRecordCount`, `f=json` | `{service}/FeatureServer/{layer}?f=json` | Respect the service's maximum record count |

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
| Boston | CKAN, data.boston.gov | Building violations | Building and Property Violations | **confirm** resource ID | Dataset exists |
| Boston | CKAN | Restaurant inspections | Food Establishment Inspections | **confirm** resource ID | Described as legacy. **Confirm** it is current. |
| Detroit | ArcGIS, data.detroitmi.gov | Blight tickets | Blight Tickets | **confirm** service and layer | Dataset exists |
| Detroit | ArcGIS | Restaurant inspections | Restaurant Inspections | **confirm** service and layer | Dataset exists |
| More cities | Mostly Socrata | Both purposes | **Confirm.** Candidates: Seattle and King County, San Francisco, Los Angeles, Dallas, Kansas City, Cincinnati, Montgomery County MD. | | |

Column names are unconfirmed for every dataset except the New York facts below. Read them from the portal. Also confirm, per city, whether it publishes unit counts and official building identifiers, and whether each Socrata dataset still answers on the `/resource/` path.

## Per-city notes

- **New York.** Violations carry classes A, B, C and I. Show the class beside the shared severity.
- **Chicago.** The dataset carries a notice that the data is historical and should not be relied on by lenders and title companies. Show it.
- **Austin.** These are complaint cases, not violations. Label them as complaints.
- **Detroit.** Tickets are issued to property owners. Block every name field. Use the current tickets dataset, not the one marked deprecated.
- **All cities.** Copy the portal's own disclaimer and terms link into `city.json`.

## Verified New York facts

Checked against the live portal on 2026-11-23. Every column named here appears in `cities/nyc/fixtures/<datasetKey>.columns.json`. Dataset metadata is saved in `cities/nyc/fixtures/<datasetKey>.meta.json` and value counts in `<datasetKey>.profile.json`.

### Terms (all three datasets)

- NYC.gov terms of use: https://www.nyc.gov/main/terms-of-use
- The datasets carry no license field.

### `housing-violations` (`wvxf-dwi5`)

- About 11.4 million rows.
- Status: read from `violationstatus`. Values are `Open` and `Close` (mixed case). `currentstatus` does not map one-to-one to open or closed. Do not use it for open/closed.
- Severity: `class` with values A, B, C, I. Map C to `high`, B to `medium`, A to `low`, I to `info`. Keep the class as `sourceSeverityLabel`.
- Blocked fields: `apartment`, `novdescription` (it embeds the apartment number).
- First year: 1959 (from `novissueddate`).
- `inspectiondate` contains a few invalid years (0217, 0219, 0800). Reject those rows with a reason. Never drop them and never correct them.
- Official record page: `https://hpdonline.nyc.gov/hpdonline/building/{buildingid}/overview`. This page is per building, so the placeholder is the `buildingid` column, not `{sourceId}`. The mapping format must support this before the mapping uses it. Settle it in the kit-core spec.

### `housing-complaints` (`ygpa-z7cr`)

- One row per problem. The unique id is `problem_id`.
- Status: read from `problem_status`. Values are `OPEN` and `CLOSE`.
- Blocked fields: `apartment`.
- First year: 2003.
- No per-record official page has been verified. Section 5 allows `sourceUrl` to be the dataset link (`https://data.cityofnewyork.us/d/ygpa-z7cr`) until one is confirmed.

### `restaurant-inspections` (`43nn-pn8j`)

- One row per violation per inspection. There is no single unique id column. The mapping format has one `sourceId` column, so how a record id is formed for this dataset must be settled in the kit-core spec with the user. Do not invent a column.
- Blocked fields: `phone`.
- `dba` is the public trade name. It is allowed and maps to `tradeName`.
- `1900-01-01` is a placeholder date for establishments not yet inspected (one row per such `camis`). Reject those rows with a reason stating that the date is the placeholder for an establishment not yet inspected.
- First real year: 2007.
- `critical_flag` values: `Critical`, `Not Critical`, `Not Applicable`.
- Official record page: `https://a816-health.nyc.gov/ABCEatsRestaurants/#!/Search/{camis}`. This page is per establishment, so the placeholder is the `camis` column. The same template rule as for housing violations applies.
