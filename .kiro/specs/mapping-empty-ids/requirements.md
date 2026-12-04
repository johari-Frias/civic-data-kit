# Bugfix requirements: mapping-empty-ids

Approved by the lead under the deadline-run standing approval (docs/decisions/013): Chicago is a deadline city and the defect merges different businesses into one report.

## Introduction

The privacy-reviewer agent found that Chicago's food inspections (`4ijn-s7e5`) hold 843 rows whose licence number `license_` is `0`, across 368 addresses and 326 trade names (`cities/chicago/fixtures/food-inspections.profile.json`, `license_.rowsWithZero` and `zeroCoversDistinctAddresses`; `docs/deployments/chicago.md`, "What was unusual"). The mapping `cities/chicago/food-inspections.mapping.json` takes the place from `license_` (`place.idField`), and the normaliser treats every non-empty value as an identifier. So all 843 rows become the single place `chicago:license:0`. One Inspection Finder report then shows the inspections of hundreds of different businesses under one trade name and one address.

The city uses `0` where an establishment has no licence number. Rows with no licence at all (19 rows) already fall back to `{city}:addr:{normalisedAddress}`. The mapping format has no way to say that `0` also means "no identifier", and unknown keys are an error, so the fix is a change to the mapping format in `skeleton/core`.

Live check on 2026-12-04 (portal, direct; `docs/deployments/chicago.md`, "Evidence"): the portal returns the value as the text `"0"` (`$select=license_, count(*) AS n&$where=license_ = 0 OR license_ IS NULL&$group=license_` gave `{"license_":"0","n":"843"}` and `{"n":"19"}`). The 843 rows form 369 address and ZIP pairs and 316 address keys under the core address normaliser, one of them empty: a single row whose `address` is a space and whose `zip` is empty.

This spec also carries three Chicago changes found by the same review: the trade-name column, one glossary entry, and the place address of licences that cover two locations.

### Change to docs/build-spec.md that this spec makes

| # | Change | Why |
|---|---|---|
| C49 | The `place` block gains optional `emptyIdValues`: values of `idField` that mean the row has no identifier. They are compared trimmed and without regard to case. A row whose `idField` holds one of them gets the place ID `{city}:addr:{normalisedAddress}`, as a row with an empty `idField` does, or is rejected as `no-place` when it has no address either. | Chicago food inspections publish licence `0` for 843 rows of different businesses. Without the key they all join the one place `chicago:license:0`. |

Task 4 writes C49 into docs/build-spec.md section 6.2 and `.kiro/steering/city-mapping.md`, and records it as `docs/decisions/018-empty-identifier-values.md`.

## Glossary

- **Empty identifier value:** a value listed in `place.emptyIdValues`.
- **Address fallback:** the existing rule that a row with no identifier gets the place `{city}:addr:{normalisedAddress}`, or the reject `no-place` when its address key is empty.
- **Folded:** trimmed and upper-cased, as status values are compared (`fold` in `skeleton/core/src/status.ts`).

## Bug analysis

### 1. Current behaviour (defect)

1.1 WHEN a row's `place.idField` holds a value that the city uses to mean "no identifier", such as Chicago's licence `0`, THE SYSTEM builds the place ID `{city}:{idScheme}:{value}` from it.

1.2 WHEN several rows of different businesses hold that value, THE SYSTEM joins them into one place, with the trade name, address and coordinates of the first row read, and one report lists all their records.

1.3 WHEN a mapping file states which identifier values mean "no identifier", THE SYSTEM rejects the mapping, because the key is unknown.

### 2. Expected behaviour

2.1 THE SYSTEM SHALL accept an optional `place.emptyIdValues` list in a mapping: at least one value, each a non-empty text after trimming, no two the same once folded.

2.2 WHEN a row's `place.idField` value, folded, equals a folded value in `place.emptyIdValues`, THE SYSTEM SHALL treat the identifier as empty and give the row the address fallback.

2.3 WHEN such a row also has an empty address key, THE SYSTEM SHALL add it to the rejects list with the reason `no-place`, and SHALL NOT drop it.

2.4 THE SYSTEM SHALL never build a place ID, or the place's `officialIds` entry for its scheme, from an empty identifier value.

2.5 WHEN a mapping lists `emptyIdValues`, THE SYSTEM SHALL still request `place.idField` and keep its value in reject rows as published.

2.6 WHEN the search of the live driver finds a row with an empty identifier value, THE SYSTEM SHALL give the hit the `addr:` place and its match conditions, as for a row with no identifier. The live driver takes its hits' places from the normaliser, so this needs no change outside `skeleton/core`.

2.7 THE Chicago food inspections mapping SHALL list `"0"` in `place.emptyIdValues`.

### 3. Unchanged behaviour

3.1 WHEN a mapping has no `emptyIdValues`, THE SYSTEM SHALL normalise every batch exactly as before.

3.2 WHEN a row's `place.idField` value is not an empty identifier value, THE SYSTEM SHALL build the same place ID as before.

3.3 THE SYSTEM SHALL keep reading every other use of the `idField` column (a `sourceId` reference, a `recordUrlTemplate` placeholder, an `officialIds` entry) as published. The key concerns place identity only.

3.4 THE SYSTEM SHALL keep correctness properties P1 (conservation), P2 (idempotence), P4 (date validity), P7 (duplicate removal), P9 (blocked fields) and P10 (requested columns) for mappings with `emptyIdValues`.

3.5 Every New York and Chicago mapping SHALL keep passing the conformance suite and the glossary tests.

### 4. Chicago trade names

4.1 THE Chicago food inspections mapping SHALL take `tradeName` from `{ "first": ["aka_name", "dba_name"] }`: the name the public knows the establishment by, and the legal name only when it is empty. The data description PDF defines AKA as "the name the public would know the establishment as" and DBA as the "legal name of the establishment", which for a sole proprietor can be a person's name. `aka_name` is empty on 2,425 of 319,170 rows (profile `filled`), so `dba_name` stays as the second choice.

4.2 WHILE `tradeName` is a first-of list, THE SYSTEM SHALL search Chicago trade names on both columns. The adapters build the trade-name search from `fields.tradeName` (`searchQueryFor` in `skeleton/adapters/src/queries.ts`; each column of a first-of list in `skeleton/adapters/src/search.ts`), so the search follows the mapping with no other key.

4.3 `aka_name` becomes a requested column, so it stays in `cities/chicago/fixtures/food-inspections.sample.json`.

### 5. Chicago glossary

5.1 THE draft glossary entry for building-violations code `EL0084` SHALL say in its plain wording that the details are on the city's record page, without pointing to the inspector's comments, which the kit blocks. It stays `"reviewed": false`, and its `sourceText` stays the city's wording.

### 6. Licences that cover two locations (left as they are)

6.1 THE SYSTEM SHALL keep one place per licence number, with the first address read as its address.

Reason and evidence (live reads on 2026-12-04 at 07:18Z, portal, direct): of 49,440 licences other than `0`, 16,989 have two raw `address` spellings and 157 three or more, but under the core address normaliser only 339 have two addresses and 5 have three. Most raw pairs differ only by a trailing space. Licence 25152 covers two real locations at the same time: `4831 S Hermitage` (21 inspections, 2010-06-14 to 2026-05-29) and `436 - 440 E 79TH ST` (42 inspections, 2010-10-07 to 2026-05-14). The licence is the city's own identifier for the establishment, and every inspection under it is the city's record of that licence, so the record list is right. Splitting a place by licence and address would change every Chicago food place ID, break shared links and turn spelling variants into separate places. Showing every address of a place needs a change to `Place`, whose fields are fixed without the user's approval (domain model). This is listed for the maintainer in `docs/deployments/chicago.md`, "Open questions".

## Correctness properties

- **ME1. No place from an empty identifier.** For any valid mapping with `emptyIdValues`, and any batch, no place ID and no `officialIds[idScheme]` holds a value that folds to a listed value.
- **ME2. Empty means empty.** For any mapping that names `idField` only in `place`, and any batch, the result with `emptyIdValues` equals the result on the same batch with every listed identifier cell removed, apart from the rows kept in rejects.
- **ME3. Nothing else changes.** For any mapping and any batch in which no `idField` value folds to a listed value, the result with `emptyIdValues` equals the result without it.
- **P1, P2, P4, P7, P9 and P10** (kit-core) run over mappings that may carry `emptyIdValues`.

Property 12 of build-spec section 16.2 (the TypeScript and Python normalisers agree) covers the key once the Python normaliser exists (spec 9, `warehouse-ingest`). There is no Python normaliser yet.
