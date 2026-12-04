# 018. Identifier values that mean "no identifier"

## Status

Accepted with the Bugfix spec `.kiro/specs/mapping-empty-ids/` (change C49), approved by the lead under the deadline-run standing approval (decision 013).

## Context

- Chicago's food inspections (`4ijn-s7e5`) publish licence number `0` on 843 rows, across 368 addresses and 326 trade names (`cities/chicago/fixtures/food-inspections.profile.json`). The portal returns the value as the text `"0"`.
- The mapping takes the place from `license_`. The normaliser treated every non-empty value as an identifier, so all 843 rows joined one place, `chicago:license:0`, and one report listed the inspections of hundreds of businesses under one trade name and address.
- Rows with no identifier already take the address fallback, `{city}:addr:{normalisedAddress}`. The mapping format could not say that `0` is no identifier either, and unknown keys are an error.

## Decision

- The `place` block gains optional `emptyIdValues`: values of `idField` that mean the row has no identifier. Values are compared trimmed and without regard to case, as status values are. The list holds at least one value, none empty, and no two the same once compared that way.
- A row whose identifier is a listed value takes the address fallback, or is rejected as `no-place` when its address is empty too. The reject detail names the value.
- The key concerns the place only. `sourceId`, `recordUrlTemplate` placeholders and `officialIds` read the column as published. The column stays a requested column.
- Chicago's food mapping lists `["0"]`.

## Options considered

- **`place.emptyIdValues` (chosen).** Says where the value matters, adds one read to the normaliser, and leaves every mapping without the key unchanged.
- **A list of empty values for every column.** Would also change record IDs, record links, search matches and official identifiers. No dataset needs that.
- **A fixed rule in code, such as "0 or less is empty".** Hides a city's fact in the kit. Other cities use other placeholders.
- **Leaving the rows out in the adapters' queries.** Drops 843 rows, which the kit never does silently, and the queries do not know what a value means.

## Consequences

- On the live data of 2026-12-04, the 843 rows become 315 `addr:` places (842 rows) and 1 `no-place` reject (address a space, no ZIP).
- A report address that names `chicago:license:0`, for example one shared before the fix, finds no place and shows the no-records state, as for any licence number the city does not use. Showing "link not found" would need the screens to read the mappings when they parse a report address.
- The Python normaliser (spec 9, `warehouse-ingest`) must honour the key. Property 12 (both normalisers agree) then checks it.
- New cities: count the identifier column's placeholder values on the live portal when adding a dataset (`.kiro/steering/city-mapping.md`, "Place").
