# 001. Changes to the mapping format and domain model for kit-core

## Status

Accepted with the `kit-core` spec. C14 was revised after approval.

## Context

`docs/build-spec.md` sections 5 and 6 were written before any city data was read. The three New York datasets, read from the live portal on 2026-11-23, do not fit that format. The evidence is in `cities/nyc/fixtures/` and `docs/deployments/nyc.md`. The full table of changes is at the top of `.kiro/specs/kit-core/requirements.md`.

## Decision

The mapping format and the domain model change as follows.

| # | Change | Reason |
|---|---|---|
| C1 | A mapping has a `place` block with `idScheme`, `idField` and optional `officialIds`. The place ID is `{city}:{scheme}:{value}`, or `{city}:addr:{normalisedAddress}` when the identifier is missing. | New York violations and complaints share HPD building IDs, and joining on them is more reliable than joining on address text. |
| C2 | A field is one column, a `join` of columns or the `first` non-empty column of a list. | New York addresses span two columns, the restaurant data has no single ID column, and its "no violations" rows have no violation description. |
| C3 | `recordUrlTemplate` placeholders may name any requested column. The template is optional, and without it a record links to the dataset's landing page. | The verified official pages are one per building (`{buildingid}`) and one per restaurant (`{camis}`). |
| C4 | A mapping must state `firstYear`. | Conformance check 6 needs a dataset's first year. |
| C5 | A mapping may carry a `notice`, the dataset's own caveat copied word for word. | Notices belong to one dataset, as with Chicago's notice and the New York restaurant dataset's own. |
| C6 | Severity rules gain `labelField` and `default`. | HPD complaint types describe how urgently HPD responds, not seriousness, so they are shown as the city's label while severity stays `unknown`. |
| C7 | Status rules gain an `other` list. | Conformance check 5 can then catch status values that nobody has classified. |
| C8 | `Place` gains optional `locality` and `postcode`. | The same street address exists in more than one New York borough. |
| C9 | `CivicRecord` gains optional `grade`, as the city publishes it. | The letter grade is the inspection result New York diners know, while `result` keeps the outcome text. |
| C10 | A row whose record ID already appeared in the batch is rejected with the reason `duplicate`. | The live restaurant data contains exact duplicate rows. |
| C11 | Places are also built from rejected rows whose place identity is valid. | A restaurant not yet inspected has only a placeholder row dated 1900-01-01, and it should still be found and shown as having no records. |
| C12 | The questions module returns a rule ID, numbers and record IDs, not sentences. | Section 12.5 forbids hard-coded user-facing strings, so the wording lives in the message catalogues (decision 002). |
| C13 | A mapping may carry `privacyReview`: checked columns that hold no personal data, each with the reason. | The privacy check flags column names that look personal, and this records a person's decision about such a column without a code change. |
| C14 | `novdescription` stays blocked in New York housing violations, `apartment` stays blocked in both housing datasets, and the `housing-violations` mapping waits for the maintainer's decision on how violation wording is shown. | Revised after approval: the re-fetched sample showed a person's first name and part of a phone number in 2 of 42 rows, and Rule 5 forbids storing or showing a person's name. |

## Options considered

- **Keep the original format and fit New York into it.** Rejected. Places would be joined on address text, and the restaurant data would need a single ID column that does not exist. Rule 3 forbids inventing one.
- **Write New York-specific code.** Rejected. Adding a city must mean adding files under `cities/<city>/` and nothing else.
- **Extend the shared format and model.** Chosen. Every city can use the same changes.
- **For C14, show `novdescription` as published.** This was the approved version. It was withdrawn after the re-fetched sample, because the column can hold a person's name.

## Consequences

- `docs/build-spec.md` sections 5, 6.2, 6.4, 7.3, 8.1, 8.3 and 22, and the `domain-model` and `city-mapping` steering files, describe the new format.
- Every mapping must state `place` and `firstYear`.
- The Python normaliser in the `warehouse-ingest` spec must follow the same rules, because property 12 requires identical output.
- The `portal-adapters` spec adds the `source` block for CKAN and ArcGIS.
- Until the maintainer decides how violation wording is shown, the kit has no New York housing violation records.
