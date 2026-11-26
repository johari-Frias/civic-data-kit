# Requirements: kit-core

## Introduction

`kit-core` is the shared heart of the Civic Data Kit, in `skeleton/core`. It covers docs/build-spec.md sections 5 (domain model), 6 (city configuration), 8.1 (core modules) and 8.3 (conformance suite), with correctness properties 1, 2, 3, 4, 6 and 8 from section 16.2. It also covers the agreed property tests for severity mapping and duplicate removal.

It ships New York City as the reference city, because New York goes first. Its three datasets were read from the live portal on 2026-11-23. The saved evidence is in `cities/nyc/fixtures/`.

Reading portals belongs to the `portal-adapters` spec, and so do fallback snapshots and the `source` block for CKAN and ArcGIS. This spec defines the Socrata `source` block only, and `portal-adapters` extends it.

### Changes to docs/build-spec.md that this spec makes

The live New York data does not fit the format in sections 5 and 6 as written. Approving this spec approves the changes below. Task 15 writes them back into docs/build-spec.md and the steering files, so that the build specification stays the single source of truth.

| # | Change | Why |
|---|---|---|
| C1 | A mapping gets a `place` block. It names the column that holds the city's own identifier for the place and a short scheme name, for example `hpd-building` with column `buildingid`. The place ID becomes `{city}:{scheme}:{value}`. It falls back to `{city}:addr:{normalisedAddress}` when the identifier is missing. | New York violations and complaints share HPD building IDs. Joining on them is more reliable than joining on address text (section 10). |
| C2 | A field can be one column, a `join` of several columns, or the `first` non-empty column of a list. | New York addresses span two columns. The restaurant data has no single ID column. Its "no violations" rows have no violation description. |
| C3 | Placeholders in `recordUrlTemplate` may name any column the mapping requests, not only `{sourceId}`. The template is optional. Without it, the record links to the dataset's landing page. | The verified official pages are one page per building (`{buildingid}`) and one per restaurant (`{camis}`). |
| C4 | A mapping must state `firstYear`. | Conformance check 6 needs a dataset's first year. |
| C5 | A mapping may carry a `notice`: the dataset's own caveat, copied word for word. | Section 7.3 requires Chicago's notice to be shown, and that notice belongs to one dataset. The New York restaurant dataset has its own. |
| C6 | Severity rules gain `labelField` and `default`. `labelField` keeps the city's own label even when the rule is `none`. | HPD labels complaints EMERGENCY, NON EMERGENCY and so on. These labels describe how urgently HPD responds. They are not the seriousness scale used for violations, so they are shown as the city's label and the shared severity stays `unknown`. |
| C7 | Status rules gain an `other` list. | Conformance check 5 then catches status values that nobody has classified. |
| C8 | `Place` gains optional `locality` and `postcode`. | The same street address exists in more than one borough, for example in Manhattan and Brooklyn. |
| C9 | `CivicRecord` gains optional `grade`: a letter grade or placard, as the city publishes it. | New York's letter grade is the main inspection result diners know. `result` keeps the inspection outcome text, which includes closures. |
| C10 | A row whose record ID has already appeared in the batch goes to the rejects list with the reason `duplicate`. | The live restaurant data contains exact duplicate rows. |
| C11 | Places are also built from rejected rows whose place identity is valid. | A restaurant that has not been inspected yet has one placeholder row dated 1900-01-01. That row is rejected, but the restaurant should still be found and shown as having no records. |
| C12 | The questions module returns a rule ID, numbers and record IDs, not sentences. | Section 12.5 forbids hard-coded user-facing strings. The wording lives in the English and Spanish message catalogues. |
| C13 | A mapping may carry `privacyReview`: columns whose names look personal but that were checked and hold no personal data, each with the reason. | The privacy check flags column names such as `owner_name`. A city may publish a column whose name looks personal but holds none. This lets the person adding that city record the decision without changing code. |
| C14 | **Revised after approval. Decided.** `novdescription` stays blocked in New York housing violations, and so does `apartment` in both housing datasets. The maintainer decided how violation wording is shown on 2026-11-24 (C15). | The approved version showed `novdescription` unchanged. A re-fetch of the sample with that column found a person's first name and part of a phone number in 2 of 42 rows, typed after the apartment number. Rule 5 forbids storing or showing a person's name, so the column cannot be shown as it is. The apartment column on a complaint ties the complaint to the household that made it, so it is never requested. |
| C15 | **Approved by the maintainer on 2026-11-24.** `CivicRecord.description` becomes optional, and so does the mapping's `fields.description`. A mapping that maps no description must map `category`. The record's wording then comes from the glossary entry for its category: the entry's `sourceText` is the city's standard wording for that type of record, shown only after a person reviews it. The record links to the official page for the full text. The New York `housing-violations` mapping maps no description and takes `category` from `ordernumber`. | New York's only description column for housing violations, `novdescription`, can contain a tenant's first name and part of a phone number (2 of 42 sample rows), so it stays blocked (C14). HPD's data dictionary gives a standard wording for each order number. |

## Glossary

- **Raw row:** one row as a portal returns it: an object of column name to value.
- **Batch:** the list of raw rows given to one normaliser call.
- **Requested columns:** every column a mapping refers to. These are the only columns ever asked of a portal.
- **City timezone:** the `timezone` in `city.json`.

## Requirements

### Requirement 1: Domain model

**User Story:** As a developer, I want one fixed shape for places, records and summaries, so that every city and both apps work from the same data.

#### Acceptance Criteria

1. THE SYSTEM SHALL define the types `Severity`, `Status`, `RecordKind`, `Place`, `CivicRecord` and `Summary` with the field names in docs/build-spec.md section 5, plus `Place.locality`, `Place.postcode` and `CivicRecord.grade` (C8, C9), and with `CivicRecord.description` optional (C15).
2. THE SYSTEM SHALL provide a zod schema for each type, and each schema SHALL accept exactly the values its type allows.
3. WHEN a value fails a schema, THE SYSTEM SHALL report the path of every invalid field.
4. WHERE a record has a description, THE SYSTEM SHALL keep `CivicRecord.description` as the source text, with surrounding whitespace removed and nothing else changed.
5. THE SYSTEM SHALL export the model, schemas and every pure function of this spec from `@civic-data-kit/core` without using any Node.js-only API, so that browsers can use them.

### Requirement 2: City configuration

**User Story:** As a developer adding a city, I want the city's settings checked when they are loaded, so that mistakes are caught before any data is read.

#### Acceptance Criteria

1. THE SYSTEM SHALL validate `city.json` against a schema with `key`, `name`, `region`, `timezone`, `mapCentre` (`lat`, `lon`, `zoom`), `apps` and `terms` (`url`, `disclaimer`).
2. WHEN `timezone` is not an IANA time zone known to the platform, THE SYSTEM SHALL reject the file and name the field.
3. WHEN the folder name of a city differs from its `key`, THE SYSTEM SHALL reject the city and name both values.
4. WHEN any file of a city fails validation, THE SYSTEM SHALL report the file path and the path of each invalid field.

### Requirement 3: Mapping files

**User Story:** As a developer adding a city, I want each mapping file checked against the dataset's real column list, so that a wrong or invented column name can never reach the apps.

#### Acceptance Criteria

1. THE SYSTEM SHALL validate every mapping file against the mapping schema in the design, including the changes C1 to C7, C13 and C15, and SHALL reject unknown keys.
2. WHEN a mapping file names a column that is absent from the dataset's column list, THE SYSTEM SHALL reject the mapping and name the missing column.
3. WHEN a mapping refers to a blocked field in `fields`, `place`, the status field, the severity fields or `recordUrlTemplate`, THE SYSTEM SHALL reject the mapping and name the field.
4. WHEN a value appears in more than one of the status lists `open`, `closed` and `other`, comparing trimmed text without regard to case, THE SYSTEM SHALL reject the mapping and name the value.
5. WHEN `recordUrlTemplate` is present and is not an absolute `https` URL once its placeholders are filled, THE SYSTEM SHALL reject the mapping.
6. WHEN `placeKind` is `building` and the mapping names `tradeName`, or `placeKind` is `business` and the mapping names `unitCount`, THE SYSTEM SHALL reject the mapping.
7. THE SYSTEM SHALL compute the requested columns of a mapping, and that list SHALL contain no blocked field.
8. WHEN a mapping maps neither `description` nor `category`, THE SYSTEM SHALL reject the mapping and name the field `fields.description` (C15).

### Requirement 4: Blocked fields

**User Story:** As a person whose name may appear in public records, I want my name removed before anything else happens, so that the kit can never store, show or log it.

#### Acceptance Criteria

1. WHEN a raw row is read, THE SYSTEM SHALL remove every blocked field before any other step.
2. THE SYSTEM SHALL never place a blocked field's value in a record, a place or a rejects entry.
3. THE SYSTEM SHALL match blocked field names exactly, including case.

### Requirement 5: Normalising rows

**User Story:** As a maintainer, I want every row either turned into a record or kept with a reason, so that no data disappears without trace.

#### Acceptance Criteria

1. THE SYSTEM SHALL turn a batch of raw rows into records, places and rejects using one mapping, the city timezone, a load time and the current time.
2. THE SYSTEM SHALL form each record ID as `{city}:{datasetKey}:{sourceId}`.
3. WHEN a raw row cannot be normalised, THE SYSTEM SHALL add it to the rejects list with a reason code, a plain explanation and the row's position in the batch, and SHALL NOT drop it.
4. THE SYSTEM SHALL produce exactly one record or one rejects entry for every raw row in the batch.
5. WHEN a row's record ID equals the ID of a record already produced from an earlier row in the batch, THE SYSTEM SHALL reject the row with the reason `duplicate` and SHALL keep the earlier record (C10).
6. WHEN the same batch is normalised again with the same inputs, THE SYSTEM SHALL produce identical records, places and rejects.
7. WHEN a template placeholder in `recordUrlTemplate` has no value for a row, THE SYSTEM SHALL use the dataset's landing page as the record's `sourceUrl`.
8. THE SYSTEM SHALL set `closedDate` only on records whose status is `closed`.
9. WHEN latitude or longitude is missing, not a number, outside its valid range, or both are zero, THE SYSTEM SHALL leave both out of the place and SHALL keep the record.
10. WHEN the mapping maps a description and a row has no value for it, or the mapping maps no description and a row has no category, THE SYSTEM SHALL reject the row with the reason `no-description` (C15).

### Requirement 6: Dates

**User Story:** As a renter, I want every date shown to be a real date, so that a typing error in the city's data does not mislead me.

#### Acceptance Criteria

1. THE SYSTEM SHALL read dates given as `YYYY-MM-DD`, as date-times with `T` or one space before the time and with or without a time zone (`Z`, `±HH:mm`, `±HHmm` or `±HH`), or as numbers of milliseconds since 1970-01-01 UTC. The space and the short zone forms were added by portal-adapters change C27 for Boston.
2. THE SYSTEM SHALL record dates as `YYYY-MM-DD`. A date-time with no time zone keeps its own date. Any other date-time, and any millisecond value, is converted to the date in the city timezone.
3. WHEN an event date is missing or does not name a real calendar day, THE SYSTEM SHALL reject the row with the reason `invalid-date`.
4. WHEN an event date is later than today in the city timezone, THE SYSTEM SHALL reject the row with the reason `future-date`.
5. WHEN an event date falls in a year before the mapping's `firstYear`, THE SYSTEM SHALL reject the row with the reason `before-first-year`.
6. WHEN a record's status is `closed` and its closed date is present but does not name a real calendar day, is later than today in the city timezone, or falls before `firstYear`, THE SYSTEM SHALL reject the row with the reason `invalid-closed-date`.
7. WHILE a record's status is not `closed`, THE SYSTEM SHALL ignore its closed date column.

### Requirement 7: Status

**User Story:** As a renter, I want to know clearly whether each problem is still open, so that I know what to ask about.

#### Acceptance Criteria

1. THE SYSTEM SHALL map every status value to exactly one of `open`, `closed` and `other`.
2. THE SYSTEM SHALL compare status values after trimming whitespace and without regard to case.
3. WHEN a value is in none of the mapping's lists, or the mapping has no status field, THE SYSTEM SHALL use the mapping's `default`.

### Requirement 8: Severity

**User Story:** As a renter, I want each record's seriousness shown on one shared scale next to the city's own label, so that I can read it without learning each city's codes.

#### Acceptance Criteria

1. WHEN the severity rule is `map`, THE SYSTEM SHALL set severity from the mapping's table, comparing trimmed values without regard to case, and SHALL use the rule's `default`, or `unknown` when no default is given, for values not in the table.
2. WHEN the severity rule is `none`, THE SYSTEM SHALL set severity to `unknown`.
3. THE SYSTEM SHALL set `sourceSeverityLabel` to the trimmed source value of the severity field or `labelField`, when that value is present.
4. THE SYSTEM SHALL never derive severity from description text.

### Requirement 9: Places

**User Story:** As a renter, I want all of a building's records gathered under one place, so that its report is complete.

#### Acceptance Criteria

1. WHEN the mapping's place identifier column has a value, THE SYSTEM SHALL form the place ID as `{city}:{scheme}:{value}` (C1).
2. WHEN the place identifier column is missing or empty and an address is present, THE SYSTEM SHALL form the place ID as `{city}:addr:{normalisedAddress}`.
3. WHEN a row has neither a place identifier nor an address, THE SYSTEM SHALL reject the row with the reason `no-place`.
4. WHEN several rows share a place ID, THE SYSTEM SHALL produce one place, taking each field from the first row in batch order that has a value for it.
5. THE SYSTEM SHALL build places from every row whose place identity is valid, including rows rejected for another reason (C11).
6. THE SYSTEM SHALL set `tradeName` only for businesses and `unitCount` only for buildings.

### Requirement 10: Address normalisation

**User Story:** As a renter, I want "413 Central Park West" and "413 CENTRAL PARK W" to find the same building, so that small differences in typing do not hide records.

#### Acceptance Criteria

1. THE SYSTEM SHALL normalise an address to capital letters, without accents or punctuation, with single spaces, with street suffixes and directions abbreviated as in USPS Publication 28, and with ordinal numbers written as plain numbers.
2. THE SYSTEM SHALL keep a hyphen or slash that joins two digits, as in Queens house numbers such as `37-12`.
3. WHEN a normalised address is normalised again, THE SYSTEM SHALL return it unchanged.
4. THE SYSTEM SHALL build a place's `normalisedAddress` from its address, locality and postcode, in that order.

### Requirement 11: Summaries

**User Story:** As a renter, I want counts I can trust, so that the plain sentence at the top of a report is true.

#### Acceptance Criteria

1. WHEN a summary is built for a place, THE SYSTEM SHALL count only that place's records.
2. THE SYSTEM SHALL report the total, the open count, the closed count, and open and closed counts for each of the five severities.
3. THE SYSTEM SHALL report the most recent record by event date, choosing the greater record ID when dates are equal.
4. THE SYSTEM SHALL report counts by year for every year from the earliest to the latest record, including years with no records.
5. THE SYSTEM SHALL carry the given `dataLoadedAt` and `stale` values unchanged.

### Requirement 12: Freshness

**User Story:** As a renter, I want to be told when data is old, so that I do not trust a stale picture.

#### Acceptance Criteria

1. THE SYSTEM SHALL measure a dataset's age from the source's last update time when it is known, and from the load time otherwise.
2. WHEN a dataset's age is greater than its `staleAfterDays`, THE SYSTEM SHALL mark it stale.
3. WHEN several datasets feed one report, THE SYSTEM SHALL mark the report stale if any of them is stale.

### Requirement 13: Questions to ask the landlord

**User Story:** As a renter, I want questions to ask the landlord drawn from the building's records, so that I can have a better conversation before signing.

#### Acceptance Criteria

1. THE SYSTEM SHALL derive questions from a building's records with the fixed rules in the design, and each question SHALL carry its rule ID, its numbers and the IDs of the records behind it (C12).
2. THE SYSTEM SHALL cite at least one record in every question and SHALL cite only records of that building.
3. WHEN a building has no records, THE SYSTEM SHALL return no questions.
4. THE SYSTEM SHALL return questions in a fixed order, so that the same records always give the same list.

### Requirement 14: Glossary

**User Story:** As a renter, I want official codes explained in plain words, and only by text a person has checked.

#### Acceptance Criteria

1. THE SYSTEM SHALL validate `glossary.json` against a schema in which every entry has `datasetKey`, `category`, `plain.en`, `plain.es`, `sourceText`, `reviewedBy` and `reviewed`.
2. WHEN an entry is marked reviewed, THE SYSTEM SHALL require a non-empty `reviewedBy`.
3. THE SYSTEM SHALL return only reviewed entries to callers that show text to users.
4. WHEN two entries share the same dataset and category, THE SYSTEM SHALL reject the file and name the entry.

### Requirement 15: Conformance suite

**User Story:** As a developer adding a city, I want one command that tells me exactly what is wrong with my mapping, so that I can fix it without reading the kit's code.

#### Acceptance Criteria

1. THE SYSTEM SHALL run the eight checks of docs/build-spec.md section 8.3 on every mapping file under `cities/`, with `pnpm test:conformance`.
2. WHEN a check fails, THE SYSTEM SHALL name the city, the dataset, the check and each offending column, value or row position.
3. THE SYSTEM SHALL require every distinct status value in the sample to appear in exactly one of the mapping's `open`, `closed` and `other` lists.
4. THE SYSTEM SHALL require the sample to produce at least one record.
5. THE SYSTEM SHALL re-check every record made from the sample, independently of the normaliser: each date names a real calendar day, is not later than today in the city timezone, and is not before `firstYear`.
6. THE SYSTEM SHALL require every placeholder in `recordUrlTemplate` to be filled for every record made from the sample.
7. THE SYSTEM SHALL require a glossary entry, reviewed or not, for every category in the records made from the sample, and SHALL run this check with `pnpm test:glossary` as well.
8. THE SYSTEM SHALL require every saved sample to contain no blocked field.

### Requirement 16: Privacy check

**User Story:** As a maintainer, I want an automatic check that blocks personal data from reaching the repository.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `pnpm check:privacy`, which exits with a failure and lists every finding when any check fails.
2. WHEN a saved sample or snapshot file of a dataset contains a key that is one of that dataset's blocked fields, THE SYSTEM SHALL report the file and the key.
3. WHEN a column in a dataset's column list has a name that suggests a person or contact details, and the column is neither blocked nor listed under `privacyReview`, THE SYSTEM SHALL report the column (C13).
4. WHEN a mapping refers to one of its blocked fields, THE SYSTEM SHALL report it.

### Requirement 17: New York reference city

**User Story:** As a renter in New York, I want my city supported first, using the city's real data.

#### Acceptance Criteria

1. THE SYSTEM SHALL include `cities/nyc/` with `city.json`, `glossary.json` and mapping files for `housing-violations` (`wvxf-dwi5`), `housing-complaints` (`ygpa-z7cr`) and `restaurant-inspections` (`43nn-pn8j`). The `housing-violations` mapping maps no description and takes `category` from `ordernumber` (C14, C15).
2. THE SYSTEM SHALL take every column name and value in those files from the saved live fixtures.
3. THE SYSTEM SHALL map housing violation classes as C to `high`, B to `medium`, A to `low` and I to `info`, and SHALL keep the class as the city's label.
4. THE SYSTEM SHALL map restaurant `critical_flag` values as `Critical` to `high`, `Not Critical` to `low` and `Not Applicable` to `info`, and SHALL keep the flag as the city's label.
5. THE SYSTEM SHALL keep complaint severity `unknown`, with the complaint `type` as the city's label (C6).
6. THE SYSTEM SHALL pass the conformance suite and the privacy check for all three datasets.
7. THE SYSTEM SHALL mark every New York glossary entry as not reviewed until a person reviews it.
8. THE SYSTEM SHALL take the wording of `housing-violations` records from glossary entries whose `sourceText` is the "Full Description" for each order number in HPD's data dictionary, `HPD_Code_Violations_Data_Dictionary.xlsx`, attached to the dataset at https://data.cityofnewyork.us/d/wvxf-dwi5 (C15).
