# Implementation Plan: kit-core

After every task:

- Run `pnpm verify`. The task is done only when it passes.
- Append an entry to `docs/kiro-log.md` (build-spec section 17.9).

Property-test tasks are required. Every property test runs at least 200 cases.

- [x] 1. Set up the core package and its tests
  - [x] 1.1 Configure the package
    - Add `skeleton/core/vitest.config.ts` with the project name `core`, and confirm that the root `vitest.config.ts` picks it up. Take the projects option syntax from the installed Vitest types.
    - Add `@civic-data-kit/core` as a `workspace:*` development dependency of the root package, because `scripts/check-privacy.ts` imports it.
    - Add a `test` script to the core package so that Turborepo can run it.
    - Set `"enabled": false` on the `privacy-check` hook in `.kiro/hooks/kit.json`, with a description saying that task 13 turns it back on. The script does not exist yet.
    - _Requirements: 1.5_
  - [x] 1.2 Create `src/result.ts` with `Problem` and `Result`, and an empty-safe `src/index.ts`
    - Write a smoke test so that `pnpm verify` runs at least one test.
    - _Requirements: 2.4_

- [x] 2. Domain model
  - [x] 2.1 Write `src/model.ts`: zod schemas and inferred types for Severity, Status, RecordKind, Place, CivicRecord and Summary, including `locality`, `postcode` and `grade`
    - Use strict objects. Check `YYYY-MM-DD` as a real calendar day, and ISO date-times with an offset.
    - _Requirements: 1.1, 1.2, 1.3_
  - [x] 2.2 Unit tests for the schemas
    - Each schema accepts a valid value and rejects each kind of invalid field, with its path.
    - _Requirements: 1.2, 1.3_

- [x] 3. City and glossary files
  - [x] 3.1 Write `src/city.ts` with `CitySchema` and `parseCity`
    - _Requirements: 2.1, 2.2, 2.4_
  - [x] 3.2 Write `src/glossary.ts` with `GlossarySchema`, `parseGlossary`, `reviewedEntries` and `findEntry`
    - _Requirements: 14.1, 14.2, 14.3, 14.4_
  - [x] 3.3 Unit tests: an unknown timezone, a reviewed entry without `reviewedBy`, a repeated dataset and category, and unreviewed entries hidden by default
    - _Requirements: 2.2, 14.2, 14.3, 14.4_

- [x] 4. Mapping files
  - [x] 4.1 Write `src/mapping.ts` with the schema from the design, `parseMapping`, `requestedColumns` and `checkColumns`
    - Include every rule beyond the types: overlapping status values, severity keys that collide, the template filled with `x`, the `placeKind` rules, blocked fields referenced anywhere, and the reserved `addr` scheme.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_
  - [x] 4.2 Unit tests: one per schema rule, each naming the offending column or value
    - _Requirements: 3.1–3.6_
  - [x] 4.3 Property test P10: requested columns are safe
    - Generate valid mappings over a synthetic column set. Check that no blocked field is requested, and that every column the normaliser reads is in `requestedColumns`. Instrument the row object with a proxy that records the keys read.
    - _Requirements: 3.7_

- [x] 5. Reading values
  - [x] 5.1 Write `src/values.ts` with `cell`, `readField` (including `keepEmptyParts`), `parseNumber` and `parseCoordinates`
    - _Requirements: 5.9_
  - [x] 5.2 Unit tests: every `FieldRef` form, whitespace, `null`, objects, numbers, and coordinates that are missing, out of range or both zero
    - _Requirements: 5.9_

- [x] 6. Dates
  - [x] 6.1 Write `src/dates.ts` with `parseSourceDate`, `todayIn` and the ordered date checks
    - Use `Intl.DateTimeFormat` for timezone conversion.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_
  - [x] 6.2 Unit tests
    - Socrata floating timestamps, `Z` and offset forms, millisecond values around midnight in `America/New_York`, 29 February in leap and non-leap years, `0217-07-05T00:00:00.000`, `1900-01-01T00:00:00.000`, and tomorrow's date.
    - _Requirements: 6.1–6.7_

- [x] 7. Status and severity
  - [x] 7.1 Write `src/status.ts` (`mapStatus`) and `src/severity.ts` (`mapSeverity`)
    - _Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4_
  - [x] 7.2 Property test P3: status totality
    - _Requirements: 7.1, 7.2, 7.3_
  - [x] 7.3 Property test P5: severity mapping
    - _Requirements: 8.1, 8.2, 8.3, 8.4_

- [x] 8. Address normalisation
  - [x] 8.1 Copy the street suffix table from the live USPS Publication 28 Appendix C1 into `src/address-data.ts`
    - Record the source URL and the date read at the top of the file. Add the direction table and the ordinal words.
    - Write a test that every abbreviation maps to itself.
    - _Requirements: 10.1_
  - [x] 8.2 Write `src/address.ts` with `normaliseAddress` and `placeAddressKey`
    - _Requirements: 10.1, 10.2, 10.4_
  - [x] 8.3 Unit tests with New York forms
    - Cover `413 CENTRAL PARK WEST`, `3 AVENUE`, `3rd Ave.`, `37-12 82nd Street`, `AVENUE OF THE AMERICAS`, accented text and `&`.
    - _Requirements: 10.1, 10.2_
  - [x] 8.4 Property test P8: address idempotence
    - Use arbitrary Unicode strings and strings built from address-like tokens.
    - _Requirements: 10.3_

- [x] 9. Normaliser
  - [x] 9.1 Write `test/arbitraries.ts`
    - Generate mappings with every `FieldRef` form and both severity rules.
    - Generate messy raw rows, including blocked fields that hold person-like names.
    - Generate batches with repeated rows.
    - _Requirements: 5.1_
  - [x] 9.2 Write `src/normalise.ts` with `normaliseBatch`, following the ten steps in the design
    - _Requirements: 4.1, 4.2, 4.3, 5.1–5.9, 6.3–6.7, 9.1–9.6_
  - [x] 9.3 Unit tests with rows from the New York fixtures
    - Cover the 1900 placeholder, an invalid year, an exact duplicate, a place with no coordinates, a template falling back to the landing page, and `closedDate` on an open record.
    - _Requirements: 5.5, 5.7, 5.8, 5.9, 9.4, 9.5_
  - [x] 9.4 Property test P1: conservation
    - _Requirements: 5.3, 5.4_
  - [x] 9.5 Property test P2: idempotence
    - _Requirements: 5.6_
  - [x] 9.6 Property test P4: date validity
    - _Requirements: 6.1–6.7_
  - [x] 9.7 Property test P7: duplicate removal
    - _Requirements: 5.5_
  - [x] 9.8 Property test P9: blocked fields never pass through
    - _Requirements: 4.1, 4.2, 4.3_

- [x] 10. Summaries and freshness
  - [x] 10.1 Write `src/summary.ts` (`summarise`) and `src/freshness.ts` (`datasetAgeDays`, `isStale`, `anyStale`)
    - _Requirements: 11.1–11.5, 12.1–12.3_
  - [x] 10.2 Unit tests
    - Cover ties for the most recent record, years with no records, no records at all, and an age exactly equal to the threshold.
    - _Requirements: 11.3, 11.4, 12.2_
  - [x] 10.3 Property test P6: summary counts
    - _Requirements: 11.1, 11.2, 11.4_

- [x] 11. Questions to ask the landlord
  - [x] 11.1 Write `src/questions.ts` (`questionsFor`) with the five rules, their order and their thresholds from the design
    - _Requirements: 13.1, 13.2, 13.3, 13.4_
  - [x] 11.2 Unit tests: one per rule, the limit of 3 categories, and a business with records
    - _Requirements: 13.1, 13.3_
  - [x] 11.3 Property test P11: questions are grounded
    - _Requirements: 13.1, 13.2, 13.3, 13.4_

- [x] 12. City loader and conformance suite
  - [x] 12.1 Write `src/cities.ts` (Node only) with `findRepoRoot`, `listCityKeys` and `loadCity`
    - Export it as `@civic-data-kit/core/cities`. Check that `src/index.ts` imports nothing from it.
    - _Requirements: 2.3, 2.4_
  - [x] 12.2 Write `src/conformance.ts` with `checkMapping` and the eight checks from the design
    - _Requirements: 15.1–15.8_
  - [x] 12.3 Write `test/conformance.test.ts` and `test/glossary.test.ts`, which run on every city under `cities/`
    - Confirm that `pnpm test:conformance` and `pnpm test:glossary` select them.
    - _Requirements: 15.1, 15.2, 15.7_
  - [x] 12.4 Unit tests for `checkMapping`
    - Use small in-memory cities where each check fails on its own, and confirm that the message names the item.
    - _Requirements: 15.2–15.8_

- [x] 13. Privacy check
  - [x] 13.1 Write `scripts/check-privacy.ts` with the three checks from the design
    - _Requirements: 16.1, 16.2, 16.3, 16.4_
  - [x] 13.2 Tests with a temporary city folder holding a planted blocked key, an unreviewed personal-looking column, a mapping that references a blocked field, and a snapshot that matches no dataset
    - _Requirements: 16.2, 16.3, 16.4_
  - [x] 13.3 Turn the `privacy-check` hook back on and widen its matcher to include `cities/`
    - _Requirements: 16.1_

- [x] 14. New York reference city
  - [x] 14.1 Fetch the `housing-violations` sample again, with `novdescription` included and `apartment` still excluded
    - Use the same buildings: `buildingid` 376108, 9176, 31602 and 116247.
    - Update the profile file's notes. Run `pnpm check:privacy`.
    - Done: the re-fetch showed a person's first name and part of a phone number in 2 of 42 rows. The re-fetched file was discarded, `novdescription` stays blocked, and C14 was revised.
    - _Requirements: 17.2_
  - [x] 14.2 Read from the live dataset pages and `fixtures/*.meta.json`: the update frequency, any dataset notice, and the NYC.gov terms disclaimer wording
    - Compute the map centre from the restaurant dataset's average coordinates.
    - Record the evidence in `docs/deployments/nyc.md`.
    - _Requirements: 17.2_
  - [x] 14.3 Write `cities/nyc/city.json` and the three mapping files, exactly as in the design's New York table
    - Done: `city.json` and all three mappings. `housing-violations` follows C15 (task 17).
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5_
  - [x] 14.4 Draft `cities/nyc/glossary.json` for every category in the three samples, in English and Spanish, with every entry marked `"reviewed": false`
    - Use only the official wording as the source.
    - For violations, `sourceText` is the "Full Description" of each order number in HPD's data dictionary (C15, task 17.4).
    - _Requirements: 14.1, 17.7_
  - [x] 14.5 Run `pnpm test:conformance`, `pnpm test:glossary` and `pnpm check:privacy` until all pass
    - Fix only files under `cities/nyc/`. A failure that needs a code change is a gap in the skeleton: stop and report it.
    - Done: conformance, glossary and privacy checks pass for all three datasets.
    - _Requirements: 17.6_
  - [x] 14.6 Run the `privacy-reviewer` agent on `cities/nyc/`, and the `plain-language-reviewer` agent on the glossary
    - Apply their findings. Record what they found in `docs/deployments/nyc.md`.
    - _Requirements: 17.6, 17.7_

- [x] 15. Keep the build specification the single source of truth
  - [x] 15.1 Write changes C1 to C14 into `docs/build-spec.md` sections 5, 6 and 8.3
    - _Requirements: all_
  - [x] 15.2 Update `.kiro/steering/domain-model.md` and `.kiro/steering/city-mapping.md` to match
    - Remove the New York notes that this spec has settled: the blocked `novdescription`, and the open questions about record IDs and templates.
    - _Requirements: all_
  - [x] 15.3 Write decision records `docs/decisions/001` to `003` for the decisions listed in the design
    - _Requirements: all_

- [x] 16. Final check
  - [x] 16.1 Run `pnpm verify`, `pnpm test:conformance`, `pnpm test:glossary` and `pnpm check:privacy`
    - Confirm that every requirement in requirements.md is covered by at least one test. List the mapping in the Kiro log entry.
    - _Requirements: all_

- [x] 17. Optional description and New York housing violations (C15)
  - [x] 17.1 Make `CivicRecord.description` and the mapping's `fields.description` optional, and require `category` in a mapping that maps no description
    - The schema reports the missing category at `fields.description`.
    - Unit tests: a mapping with neither is rejected at `fields.description`, and one with `category` and no description passes. The generators in `test/arbitraries.ts` also produce mappings with no description.
    - _Requirements: 1.1, 1.4, 3.1, 3.8_
  - [x] 17.2 Apply the `no-description` rule in step 7 of the normaliser
    - Unit tests with New York violation rows: records have no `description`, and a row with no order number is rejected as `no-description`.
    - _Requirements: 5.3, 5.10_
  - [x] 17.3 Write `cities/nyc/housing-violations.mapping.json`, exactly as in the design's New York table
    - _Requirements: 17.1, 17.2, 17.3_
  - [x] 17.4 Draft glossary entries for the order numbers in the `housing-violations` sample, with `sourceText` from HPD's data dictionary
    - 23 entries, each marked `"reviewed": false`.
    - _Requirements: 14.1, 17.7, 17.8_
  - [x] 17.5 Write C15 into `docs/build-spec.md`, the steering files and this spec, and write decision record `docs/decisions/004-wording-without-a-description-column.md`
    - _Requirements: all_
