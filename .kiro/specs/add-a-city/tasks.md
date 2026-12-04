# Implementation Plan: add-a-city

> Approved under the owner's standing approval for specs 3 to 7 that match the build specification (`docs/decisions/013-deadline-run-scope.md`).

After every task:
- Run `pnpm verify`, `pnpm test:conformance`, `pnpm test:glossary` and `pnpm check:privacy`. The task is done only when they pass.
- Append an entry to `docs/kiro-log.md` (build-spec section 17.9).

Property-test tasks are required: the properties AC1 to AC8 in design.md run in `pnpm verify` and the three city commands. Never write a dataset ID, column name, value or terms link that was not read from the live portal, the socrata MCP server or the saved fixtures. Every read is logged with its UTC time and whether it went through the MCP server or straight to the portal.

Tasks marked **Deadline** are the ones needed to show the process with Austin (docs/decisions/013). They come first, in this order. Every other task stays planned. Adding Austin changes only the allowed paths in design.md, "Paths a city may change". Another job works on `inspection-finder` task 9 in `skeleton/ui/src/` and `skeleton/ui/e2e/inspection-finder/`; this spec edits neither.

- [x] 1. Skill against the build specification (**Deadline**)
  - [x] 1.1 Fix gap G1 in `.kiro/skills/add-a-city/SKILL.md`: step 8 names `pnpm test:live` first, `pnpm snapshot:save` in the format of build-spec section 6.5, scope `places` for a dataset whose full snapshot would be larger than 10 MB, and `pnpm check:privacy` after
    - Change nothing else in the skill.
    - _Requirements: 1.3, 1.4_

- [x] 2. Austin: city and datasets (**Deadline**)
  - [x] 2.1 Run the `data-detective` agent (or its steps as `.kiro/agents/data-detective.md` defines them, logged): verify `6wtj-zbtb` on `data.austintexas.gov` and `ecmv-9xxi` on `datahub.austintexas.gov` with `socrata_get_dataset` and `socrata_query_dataset`, read both column lists and metadata from the portal, and confirm both answer on `/resource/{id}.json`
    - _Requirements: 4.1 to 4.7, 15.1_
  - [x] 2.2 Write `cities/austin/city.json` with the terms link and disclaimer copied from the City of Austin Open Data Terms of Use, both apps, and the map centre from both datasets' coordinates
    - _Requirements: 3.1 to 3.4_
  - [x] 2.3 Save `cities/austin/fixtures/<datasetKey>.columns.json`, `.meta.json`, `.profile.json` and `.sample.json` for `code-complaints` and `food-inspections`, with no blocked field and no `cachedContents`
    - Scan every free-text column in memory for names, phone numbers and email addresses, printing counts only.
    - _Requirements: 5.1 to 5.5, 8.3_

- [x] 3. Austin: mappings and conformance (**Deadline**)
  - [x] 3.1 Write `cities/austin/code-complaints.mapping.json` (`kind` `complaint`) and `cities/austin/food-inspections.mapping.json`, quoting the column for every field
    - _Requirements: 6.1 to 6.7, 15.2, 15.3_
  - [x] 3.2 Run `pnpm test:conformance` and fix the Austin files until it passes (AC1 to AC4). Record any skeleton gap in PLAN.md "Needs you" and `docs/deployments/austin.md` instead of changing code
    - _Requirements: 7.1 to 7.4, 12.2_

- [x] 4. Austin: privacy review (**Deadline**)
  - [x] 4.1 Run the `privacy-reviewer` agent on `cities/austin/` (or its checks as `.kiro/agents/privacy-reviewer.md` defines them, logged) and fix every finding
    - _Requirements: 8.1, 8.2, 8.4_
  - [x] 4.2 Run `pnpm check:privacy` (AC5)
    - _Requirements: 8.5_

- [x] 5. Austin: glossary drafts (**Deadline**)
  - [x] 5.1 Draft `cities/austin/glossary.json` for every category in both samples, in English and Spanish, from the official wording, every entry `"reviewed": false` with an empty `reviewedBy`
    - _Requirements: 9.1, 9.2, 9.4_
  - [x] 5.2 Run `pnpm test:glossary` and check with a script that no Austin entry is reviewed (AC6)
    - _Requirements: 9.3_

- [x] 6. Austin: snapshots (**Deadline**)
  - [x] 6.1 Run `pnpm test:live`, then `pnpm snapshot:save --city austin --dataset <datasetKey>` with `--place` for each sample place (scope `places`, design.md decision 3), then `pnpm check:privacy`
    - Record the commands, place IDs, row counts, file sizes, `takenAt` and `sourceUpdatedAt` in `docs/deployments/austin.md`.
    - _Requirements: 10.1 to 10.4_

- [x] 7. Austin: both apps offer the city (**Deadline**)
  - [x] 7.1 Build both apps, serve each `out/` folder with `skeleton/ui/e2e/serve-out.ts`, and run the scripted Playwright check in design.md, "The apps offer the city", with an Austin address in Lease Check and an Austin trade name in Inspection Finder (AC8)
    - Save the log and screenshots under `%TEMP%` and record the paths and results in `docs/deployments/austin.md`.
    - _Requirements: 13.1 to 13.3, 15.4_

- [x] 8. Austin: logs and checks (**Deadline**)
  - [x] 8.1 Write `docs/deployments/austin.md`: datasets, terms, notices, mappings with the column for each field, status, privacy review, samples, what was unusual, glossary, snapshots, checks, what failed, open questions and evidence. Record that step 9 waits for `deployments/` (spec 20)
    - _Requirements: 4.3, 6.2, 11.2, 14.1_
  - [x] 8.2 Check with `git status --porcelain` that only the allowed paths changed for Austin (AC7)
    - _Requirements: 12.1_
  - [x] 8.3 Run `pnpm verify`, `pnpm test:conformance`, `pnpm test:glossary` and `pnpm check:privacy`; update PLAN.md row 7 and the Austin line in section 3; append the Kiro log entry
    - Not closed: `pnpm verify` fails on `skeleton/ui/test/e2e/portal.test.ts` ("knows the portal origins of the app's mappings"), which lists the Lease Check portal origins by hand and now also receives `https://data.austintexas.gov`. That is a skeleton gap, recorded in PLAN.md "Needs you" and `docs/deployments/austin.md`; this spec does not change skeleton code. The three city commands and `pnpm test:e2e` pass.
    - _Requirements: 14.2, 14.3_

- [ ] 9. Skill and workflow formats
  - [ ] 9.1 Confirm the skill file format in Kiro's documentation (gap G2) and record the source; change `.kiro/skills/add-a-city/SKILL.md` only where the format differs
    - _Requirements: 1.5_
  - [ ] 9.2 Confirm the workflow file format in Kiro's documentation (gap G4), then give the repeat in `.kiro/workflows/add-a-city.workflow.json` the stop condition the format supports, so it ends when conformance, the privacy review and the glossary check pass and pauses after its last round otherwise (gap G3)
    - _Requirements: 2.1 to 2.7_
  - [ ] 9.3 Run the workflow once on a city folder that already passes, and record that it stops after one round
    - _Requirements: 2.4_

- [ ] 10. Deployment profiles
  - [ ] 10.1 When spec 20 (`deployment-profiles`) creates `deployments/`, add Austin, and every city added before it, to each profile whose apps it serves
    - _Requirements: 11.1_

- [ ] 11. Close the spec
  - [ ] 11.1 Run `pnpm verify` and the three city commands, update PLAN.md row 7, and append the Kiro log entry
    - _Requirements: 14.2, 14.3_
