# 004. Record wording when a dataset has no safe description column

## Status

Accepted. The maintainer approved it on 2026-11-24 as change C15 to the `kit-core` spec. It decides the question that C14 in decision 001 left open.

## Context

- Every record had to have a `description`: the city's own text, shown unchanged after "The city wrote:".
- New York's housing violations dataset (`wvxf-dwi5`) has one description column, `novdescription`. In a re-fetched sample of 42 rows, 2 rows held a tenant's first name and part of a phone number. Rule 5 forbids storing or showing a person's name, so the column stays blocked (C14).
- Without a description, the kit could not build New York housing violation records.
- HPD's data dictionary for the dataset, `HPD_Code_Violations_Data_Dictionary.xlsx`, has an "Order Number" tab. It gives a "Full Description" for each of 417 order numbers. The file is attached to the dataset at https://data.cityofnewyork.us/d/wvxf-dwi5.

## Decision

- `CivicRecord.description` is optional, and so is the mapping's `fields.description`.
- A mapping that maps no description must map `category`. The schema rejects it otherwise, at the path `fields.description`.
- The record's wording then comes from the glossary entry for its category. The entry's `sourceText` is the city's standard wording for that type of record. Like every glossary entry, it is shown only after a person reviews it. The record links to the official page for the full text.
- The normaliser rejects a row as `no-description` when the mapping maps a description column and it is empty, or when the mapping maps no description and the row has no category.
- "The city wrote:" shows the record's description when it has one. Otherwise it shows the reviewed glossary `sourceText` for the record's category, labelled as the city's standard wording for that type of record. When neither exists, there is no "The city wrote:" line. The screen shows only the plain-language title, if it is reviewed, and the link to the official record.
- The New York `housing-violations` mapping maps no description. Its category is `ordernumber`. Each glossary entry's `sourceText` is the "Full Description" for that order number in HPD's data dictionary. Each record links to `https://hpdonline.nyc.gov/hpdonline/building/{buildingid}/overview`.

## Options considered

The maintainer was offered two options.

1. **Standard wording for each order number, from the reviewed glossary, with a link to HPD for the full text.** Chosen. The wording is HPD's own, a person reviews each entry before it is shown, and it holds nothing typed about one household.
2. **HPD's text from `novdescription`, cut before "LOCATED AT".** Rejected. Cutting the text cannot guarantee that no name appears before that point.

## Consequences

- `cities/nyc/housing-violations.mapping.json` now exists, so the kit builds New York housing violation records.
- 23 order numbers in the sample have draft glossary entries, all unreviewed. A violation shows HPD's wording only after a person reviews the entry for its order number.
- Conformance check 8 now also guards the wording: every category in the sample must have a glossary entry.
- The Python normaliser in the `warehouse-ingest` spec must apply the same `no-description` rule, because property 12 requires identical output.
- Any city whose description column is not safe to show can use the same approach, with files under `cities/<city>/` only.
