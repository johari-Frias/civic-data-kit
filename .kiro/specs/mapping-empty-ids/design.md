# Bugfix design: mapping-empty-ids

## Overview

The mapping `place` block gains an optional list, `emptyIdValues`, of `idField` values that mean the row has no identifier. The normaliser reads the identifier through one small function that returns "missing" for those values, so the rows take the existing address fallback. Nothing outside `skeleton/core` changes in code: the live driver, search, snapshots and screens all take place IDs from `normaliseBatch`. Chicago's food mapping lists `"0"`, takes its trade name from `aka_name` first, and its snapshot and Inspection Finder recordings are saved again because the requested columns change.

## Root cause

`normaliseBatch` (`skeleton/core/src/normalise.ts`, "Place identity") reads the identifier as `cell(row, m.place.idField)`. `cell` returns any non-empty trimmed text, and a number as its text, so licence `0` (the text `"0"` from Socrata) is a valid identifier and every such row gets `chicago:license:0`. The mapping schema (`skeleton/core/src/mapping.ts`, `place` in `BaseMappingSchema`) is a strict object with `idScheme`, `idField` and `officialIds`, so a mapping cannot name the value, and the defect cannot be fixed under `cities/` alone.

## Fix

### Schema (`skeleton/core/src/mapping.ts`)

```ts
place: z.strictObject({
  idScheme: …,
  idField: Column,
  officialIds: …,
  emptyIdValues: z.array(z.string().trim().min(1, …)).min(1, …).optional(),
}),
```

- Each value is trimmed by the schema, and must not be empty.
- The list holds at least one value. Leave the key out when the dataset has none.
- In `MappingSchema`'s refinement, two values that are the same once folded are an error at `place.emptyIdValues`, as two severity map keys are.
- The key names values, not columns, so `columnReferences`, `requestedColumns` and `checkColumns` are unchanged.

### Normaliser (`skeleton/core/src/normalise.ts`)

```ts
/** The place identifier of a row, or undefined when it is missing or one of the mapping's empty identifier values (C49). */
function placeIdValue(row: RawRow, place: Mapping["place"]): string | undefined
```

It reads `cell(row, place.idField)` and returns undefined when the folded value is in the folded `emptyIdValues`. `normaliseBatch` calls it in place of `cell(row, m.place.idField)`. The rest of the place identity code is unchanged, so:

- a listed value takes the address fallback, or the reject `no-place`, whose detail then names the value (`{idField} "{value}" is an empty identifier value and the address …`; a missing identifier keeps `{idField} is missing and the address …`);
- the scheme's `officialIds` entry is set only from a real identifier, as before;
- the stripped row in a reject keeps the published value, because `strip` runs before and is unchanged.

The folded list is built once per batch. `fold` comes from `status.ts`.

### Why the key is on `place` and covers place identity only

| Option | Result |
|---|---|
| **`place.emptyIdValues` (chosen)** | Says where the value matters. One read in the normaliser. A mapping without it behaves as before. |
| A dataset-wide list of empty values for every column | Changes `sourceId`, record links, search matches and `officialIds` too. Record IDs built from a join could change. No dataset needs it yet. |
| A rule such as "numbers of 0 or less are empty" | Hides a city-specific fact in code. Other cities use other placeholders. |
| Filtering `license_ != 0` in the adapters | Drops the 843 rows, which breaks "never drop a row", and the adapters' queries do not know mappings' meanings. |
| Changing the Chicago data by hand | Not possible: the rows are read live from the portal. |

### Reports addressed to `chicago:license:0`

A report address that names `chicago:license:0`, for example one shared before the fix, still reads the rows with `license_ = 0`. They now normalise to `addr:` places, so the place has no records and no place, and the report shows the no-records state, as for any licence number the city does not use. Showing "link not found" instead would need the screens to read the mappings when they parse a report address (`skeleton/ui/src/screens/address.ts`), which this fix does not change. Listed in decision 018 as a consequence.

### Python normaliser

There is none yet. Spec 9 (`warehouse-ingest`) writes it, and property 12 (both normalisers agree) then covers `emptyIdValues`. Decision 018 records this.

## Chicago changes

| File | Change |
|---|---|
| `cities/chicago/food-inspections.mapping.json` | `"emptyIdValues": ["0"]` in `place`; `"tradeName": { "first": ["aka_name", "dba_name"] }`. The first-of form is in `FieldRefSchema` (`skeleton/core/src/mapping.ts`): `{ first: [Column, Column, …] }`, at least two columns. |
| `cities/chicago/glossary.json` | EL0084's plain wording: the details are on the city's record page. Still `reviewed: false`. |
| `cities/chicago/fixtures/food-inspections.sample.json` | Unchanged: `aka_name` is now a requested column. |
| `cities/chicago/snapshots/food-inspections.<date>.json` | Saved again with `pnpm snapshot:save` for the same four licences, after `pnpm test:live`. The snapshot must hold every requested column, and `aka_name` is new (`snapshot-incompatible` otherwise). |
| `skeleton/ui/e2e/recordings/inspection-finder/` | The four Chicago journeys (`report-chicago-…` twice, `search-chicago-…` twice) are recorded again. Their recorded requests name the requested columns in `$select`, and the search `$where` and `$group` name the trade-name columns, so replay refuses the old requests. AMERICANO 1816 (`chicago:license:2939260`) has the same `aka_name` and `dba_name` in all 10 sample rows, so `AMERICANO` in `skeleton/ui/e2e/inspection-finder/journey.ts` is unchanged. |
| `docs/deployments/chicago.md` | The new key, the trade-name choice and its open question, the licence-0 counts, the licences with two locations, the new snapshot. |

Licence 0 after the fix, from the live read on 2026-12-04: 842 rows in 315 `addr:` places, and 1 row rejected as `no-place` (address a space, no ZIP), in place of 843 rows in one place. Addresses are keyed with the ZIP, because the mapping maps `postcode`.

## Correctness properties

Each runs at least 200 cases (`RUNS` in `skeleton/core/test/arbitraries.ts`), in `skeleton/core/test/empty-ids.property.test.ts`.

- **ME1. No place from an empty identifier.** For any mapping from `mappingArb` with `emptyIdValues` drawn from the identifier values the rows use and from values they do not use (`"0"`, ` p3 `, `"N/A"`), and any batch whose identifier cells may hold them in any letter case and spacing: no place ID ends in `:{idScheme}:{v}` and no `officialIds[idScheme]` equals `v` for a value `v` that folds to a listed one.
- **ME2. Empty means empty.** For the same mappings, limited to those whose `sourceId` and `recordUrlTemplate` do not name `idField` (requirement 3.3): `normaliseBatch` with `emptyIdValues` gives the same records, places, reject positions, reasons and duplicate links as `normaliseBatch` without the key on the batch with every listed identifier cell deleted. Reject rows differ only in the deleted cell, and reject details only for `no-place`, whose detail names the empty value (`license_ "0" is an empty identifier value and the address is missing`).
- **ME3. Nothing else changes.** For any mapping and any batch in which no identifier folds to a listed value: the result with `emptyIdValues` deep-equals the result without it.
- **Existing properties.** `mappingArb` gains an optional `emptyIdValues` (a non-empty subset of `"P3"` and `"0"`), so P1, P2, P4, P7, P9 and P10 in `normalise.property.test.ts` run over mappings with the key.

## Testing

- **Failing test first.** `skeleton/core/test/empty-ids.test.ts` loads the Chicago food mapping and normalises two rows built from a sample row, with `license_` `"0"` and two different addresses. It expects two `chicago:addr:` places and no `chicago:license:0`. Before the fix it fails on `chicago:license:0`.
- **Unit tests** in the same file: the schema accepts the key, trims values, and rejects an empty list, an empty value and two values that fold to the same; a listed value with no address is `no-place` and the reject row keeps the published value; a number cell `0` is matched like the text `"0"`; values match without regard to case and spacing; an unlisted value still builds its place ID; `requestedColumns` is unchanged by the key.
- **Conformance and glossary**: `pnpm test:conformance`, `pnpm test:glossary`.
- **End to end**: `pnpm test:e2e` in `pnpm verify` replays the re-recorded Chicago journeys.
- **Privacy**: `pnpm check:privacy` after the snapshot and the recordings.

## Coordination

A separate Bugfix spec, `live-driver-row-count`, changes the live driver's metadata read in `skeleton/adapters/src/` and uses change number C48; this spec uses C49 and does not edit `skeleton/adapters/src/`. The re-recorded Chicago journeys hold whatever requests the driver makes when they are recorded. If that spec removes a request from the driver, its own re-recording replaces these four journeys too.
