# Implementation plan: mapping-empty-ids

After every task:

- Run the checks the task names. Before task 7 is closed, run `pnpm verify` and `pnpm check:privacy`.
- Append an entry to `docs/kiro-log.md`.

Property-test tasks are required. Every property test runs at least 200 cases. Do not edit `skeleton/adapters/src/` (the `live-driver-row-count` spec is changing it).

- [x] 1. Reproduce the defect
  - [x] 1.1 Write `skeleton/core/test/empty-ids.test.ts` with the Chicago licence-0 test from design.md "Testing", against the mapping file as it is. Run it and record the failure.
    - _Requirements: 1.1, 1.2, 2.2_
- [x] 2. The `emptyIdValues` key
  - [x] 2.1 Add `place.emptyIdValues` to the schema in `skeleton/core/src/mapping.ts`, with the folded-duplicate check
    - _Requirements: 1.3, 2.1_
  - [x] 2.2 Read the place identifier through `placeIdValue` in `skeleton/core/src/normalise.ts`
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3_
  - [x] 2.3 Add `"emptyIdValues": ["0"]` to `cities/chicago/food-inspections.mapping.json`. The task 1.1 test passes.
    - _Requirements: 2.7_
  - [x] 2.4 Unit tests for the schema and the normaliser (design.md "Testing")
    - _Requirements: 2.1 to 2.5, 3.2, 3.3_
- [x] 3. Property tests
  - [x] 3.1 Add optional `emptyIdValues` to `mappingArb` in `skeleton/core/test/arbitraries.ts`
    - _Requirements: 3.4_
  - [x] 3.2 Write ME1, ME2 and ME3 in `skeleton/core/test/empty-ids.property.test.ts`, and run them with the kit-core properties
    - _Requirements: 2.2, 2.4, 3.1, 3.2_
  - [x] 3.3 Run `pnpm test:conformance` and `pnpm test:glossary`
    - _Requirements: 3.5_
- [x] 4. Documentation of the format change
  - [x] 4.1 Write C49 into `docs/build-spec.md` section 6.2 ("Place") and `.kiro/steering/city-mapping.md` ("Place")
  - [x] 4.2 Write `docs/decisions/018-empty-identifier-values.md`. Numbers 009 to 012, 016 and 017 are named by planned tasks of other specs, and 013 to 015 are taken.
- [x] 5. Chicago mapping, glossary and evidence
  - [x] 5.1 Set `tradeName` to `{ "first": ["aka_name", "dba_name"] }` in the food mapping
    - _Requirements: 4.1, 4.2, 4.3_
  - [x] 5.2 Reword the plain text of glossary entry EL0084, keeping `reviewed: false`
    - _Requirements: 5.1_
  - [x] 5.3 Record in `docs/deployments/chicago.md`: the new key and the licence-0 counts before and after, the trade-name choice and its open question (a person scans both name columns of the whole dataset for person names), the licences with two locations, and the glossary change
    - _Requirements: 2.7, 4.1, 6.1_
- [x] 6. Snapshot and recordings
  - [x] 6.1 Run `pnpm test:live`, then save the food snapshot again for licences 3643, 2621936, 2939260 and 3069205 with `pnpm snapshot:save`; record the command, rows and bytes in `docs/deployments/chicago.md`
    - _Requirements: 4.3_
  - [x] 6.2 Record the four Chicago Inspection Finder journeys again (design.md "Chicago changes") and replay them
    - _Requirements: 3.5, 4.2_
- [x] 7. Close
  - [x] 7.1 Run `pnpm verify` and `pnpm check:privacy`; tick the tasks; update the Chicago line in PLAN.md section 3; append the Kiro log entry
