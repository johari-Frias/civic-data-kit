# Implementation Plan: live-driver-row-count (Bugfix)

After every task: `pnpm verify` (output to a file; read the summary lines) and a `docs/kiro-log.md` entry. The task is done only when `pnpm verify` passes. Property-test tasks are required and run at least 200 cases. No test in `pnpm verify` uses the network.

- [x] 1. Reproduce the defect with failing tests
  - [x] 1.1 In `skeleton/adapters/test/live-driver.test.ts`, add a New York read whose fixtures hold no count answer: it must make no count request and keep `sourceUpdatedAt` from `rowsUpdatedAt`. Add a read whose count answers HTTP 500 while the view document answers: `sourceUpdatedAt` must be kept and the metadata read must leave no problem.
  - [x] 1.2 Run them and record the failure output before any fix.
  - _Requirements: 1.1, 1.3, 2.3, 2.4_
- [x] 2. Fix the adapters and the driver
  - [x] 2.1 `types.ts`: `DatasetMetaOptions` and the optional second argument of `getDatasetMeta`; export the type from `index.ts`.
  - [x] 2.2 `socrata.ts` and `ckan.ts`: no count request with `rowCount: false`; with the count, settle both requests independently, reject with the update-time problem, and leave `rowCount` out when only the count failed.
  - [x] 2.3 `arcgis.ts`: no count request with `rowCount: false`; a failed count leaves `rowCount` out; the UTC refusal stays before any count request.
  - [x] 2.4 `live-driver.ts`: `getDatasetMeta(source, { rowCount: false })`.
  - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6, 2.7, 3.1, 3.3, 3.4, 3.5_
- [x] 3. Tests
  - [x] 3.1 Adapter unit tests in `socrata.test.ts`, `ckan.test.ts` and `arcgis.test.ts` with the recorded fixtures: `rowCount: false`, a failed count, a failed update-time request, and the unchanged default.
  - [x] 3.2 Drop the unused count fixtures from the driver tests. Change PA8's `meta-fails` to fail the update-time requests of the metadata read.
  - [x] 3.3 Property tests RC1 and RC2 in `skeleton/adapters/test/rc-row-count.property.test.ts`, 200 runs each, with a guard that each count behaviour was generated.
  - _Requirements: 2.2 to 2.7, 3.1, 3.5, 3.6_
- [x] 4. End-to-end recordings
  - [x] 4.1 Run the journeys in replay with the fix and the existing recordings.
  - [x] 4.2 Run `pnpm test:live`. Record again, one app project at a time, the journeys whose recordings hold a count request (design.md, "Recordings and the end-to-end journeys"). Remove `NYC_REPORT_JOURNEY` and `openNycReportThroughSearch` so that New York's report journeys replay their own recordings. Update a `@replay` expectation only from the new recording.
  - [x] 4.3 Run `pnpm check:privacy`.
  - _Requirements: 3.7_
- [x] 5. Documents and close
  - [x] 5.1 Write C48 into `docs/build-spec.md` section 8.2 and steering `portals.md`; point the portal-adapters design's `getDatasetMeta` rows and live driver step 3 to this spec.
  - [x] 5.2 `pnpm verify` and `pnpm check:privacy`; tick the tasks; append the Kiro log entry; mark the `PLAN.md` "Needs you" item done.
