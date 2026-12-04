# Implementation Plan: inspection-finder

After every task: `pnpm verify` and a `docs/kiro-log.md` entry (build-spec section 17.9). The task is done only when `pnpm verify` passes.

Property-test tasks and accessibility-check tasks are required. Every property test runs at least 200 cases. No test in `pnpm verify` uses the network beyond the local servers. Take every option of Next.js, the Web APIs and every library from the installed package's types or the official documentation, and every version from "Verified facts" in this spec, lease-check, kit-ui or design-system.

Tasks marked **Deadline** are the ones the deadline run needs (docs/decisions/013). They come first, in this order. Every other task stays planned and is done after them. The deadline tasks need the `kit-ui` deadline tasks (kit-ui tasks 1 to 10) and `lease-check` tasks 1.1 and 7.1 first: the app settings Lease Check settles, and the deployment script.

- [x] 1. App folder and configuration (**Deadline**)
  - [x] 1.1 Write `apps/inspection-finder/package.json`, `next.config.ts`, `postcss.config.mjs` and `tsconfig.json` with the settings and versions lease-check task 1.1 recorded
    - Install. Confirm that pnpm asks for no build approval beyond `allowBuilds` and writes no `minimumReleaseAgeExclude` entry; if it does either, stop and report it.
    - _Requirements: 1.1, 1.2, 1.4_
  - [x] 1.2 Write `app.config.ts` with every switch off and the deadline parts, and a unit test that it passes `AppConfigSchema`
    - _Requirements: 2.1, 2.2, 2.3_
  - [x] 1.3 Write `messages/en.ts` with the keys the deadline screens use, from design.md "Wording"
    - Run the `plain-language-reviewer` agent on it and apply its findings.
    - _Requirements: 15.1, 15.2, 15.3, 15.4_
  - [x] 1.4 Write `app/layout.tsx` as Lease Check's
    - _Requirements: 1.3, 1.4_

- [x] 2. Home (**Deadline**)
  - [x] 2.1 Write `app/page.tsx` with `HomeScreen`
    - _Requirements: 1.3, 3.1, 3.2, 4.1 to 4.4_
  - [x] 2.2 Choose the journey places from the places in `cities/nyc/snapshots/restaurant-inspections.*.json`, check each live with the Socrata MCP tools (a business with several inspections and at least one critical violation; a `camis` value with no rows; a business the snapshot does not hold), record them with their evidence in the Kiro log, and record the search responses with `pnpm test:e2e:record`
    - Run `pnpm test:live` first. Run `pnpm check:privacy` on the recordings.
    - _Requirements: 18.1_
  - [x] 2.3 Write `skeleton/ui/e2e/inspection-finder/search.spec.ts`: search by trade name and by address
    - _Requirements: 3.1, 4.1 to 4.4, 18.1_

- [x] 3. Business report (**Deadline**)
  - [x] 3.1 Write `app/report/page.tsx` with `ReportScreen` and the deadline parts: `address`, `summary`, `records`, `sources`
    - _Requirements: 1.3, 6.1 to 6.5_
  - [x] 3.2 Record the report responses and write `report.spec.ts`, including property IF4
    - _Requirements: 3.2, 6.2 to 6.5, 18.2, 18.7_

- [x] 4. States (**Deadline**)
  - [x] 4.1 Record the responses of the state journeys and write `states.spec.ts`: loading, no records found, incomplete, portal not responding with the snapshot, stale data, link not found
    - _Requirements: 18.3_

- [x] 5. The approved look (**Deadline**)
  - [x] 5.1 Write `look.spec.ts`; check Home and the report against Lease Check's layout measurements at 390 px in both themes and at 1280 px, and fix every difference
    - Save the screenshots of designs F1 and F2 and add both to PLAN.md "Needs you" with their paths.
    - _Requirements: 16.1, 16.2, 16.3, 18.5_

- [x] 6. Footer, the city's disclaimer and terms (**Deadline**)
  - [x] 6.1 Write `app/method/page.tsx` with `MethodScreen`, and `footer.spec.ts`
    - _Requirements: 1.3, 18.4_

- [x] 7. Deployment (**Deadline**)
  - [x] 7.1 After `pnpm verify` passes, run `pnpm deploy:app inspection-finder` and record the job ID, the result and the public-address checks in the Kiro log
    - Before it, confirm that Chicago's files are in `cities/chicago` (design.md open question 2); if not, deploy with New York and record that Chicago follows.
    - _Requirements: 3.4, 17.1, 17.2, 17.3_

- [x] 8. End-to-end tests (**Deadline**)
  - [x] 8.1 Run every Inspection Finder journey in every project, both themes, with axe, and fix every failure
    - _Requirements: 18.1 to 18.5, 18.7_
  - [x] 8.2 Run `pnpm test:e2e:live https://main.d2hc4syzeeboag.amplifyapp.com` and record the results in the Kiro log; update PLAN.md
    - _Requirements: 17.2, 18.6_

- [x] 9. Latest inspection result
  - [x] 9.1 Write `skeleton/ui/src/screens/report/inspections.ts`: `inspectionsOf` and `seriousOf`
    - _Requirements: 7.1, 8.1, 9.1_
  - [x] 9.2 Property test IF1: latest inspection
    - _Requirements: 7.1_
  - [x] 9.3 Write C47 into the design-system spec (requirement 12.4, design "Summary cards" and inventory, N4), change `LatestInspectionCard` and its stories, including more than one result
    - _Requirements: 7.1, 7.2_
  - [x] 9.4 Write the `latest-inspection` part, add it to the report, and write `latest.spec.ts`
    - _Requirements: 6.1, 7.1 to 7.4_

- [x] 10. Serious violations
  - [x] 10.1 Write the `serious` part and add it to the report
    - _Requirements: 6.1, 8.1 to 8.4_
  - [x] 10.2 Property test IF2: serious violations
    - _Requirements: 8.1, 8.2, 8.3_
  - [x] 10.3 Write `serious.spec.ts`
    - _Requirements: 8.1 to 8.4_

- [x] 11. Inspection history timeline
  - [x] 11.1 Add the `timeline-history` part over `inspectionsOf` (after kit-ui task 15)
    - _Requirements: 6.1, 9.1, 9.2_
  - [x] 11.2 Property test IF3: inspection history
    - _Requirements: 9.1_
  - [x] 11.3 Write `history.spec.ts`
    - _Requirements: 9.1, 9.2_

- [ ] 12. Glossary links
  - [ ] 12.1 Write `app/glossary/page.tsx` with `GlossaryScreen` and the "What the codes mean" link on the report (after kit-ui tasks 11 and 16), and `glossary.spec.ts`
    - _Requirements: 10.1, 10.2, 10.3_

- [ ] 13. English and Spanish
  - [ ] 13.1 Write `messages/es.ts` with Spanish drafts of every key, each marked for review
    - _Requirements: 14.1, 14.3_
  - [ ] 13.2 Property test IF5: wording parity and plural forms
    - _Requirements: 14.1_
  - [ ] 13.3 Turn on `lang.es` once kit-ui task 19.6 is done, and test the Spanish pages in every journey
    - _Requirements: 14.2, 14.3_

- [x] 14. Saved, share and print
  - [x] 14.1 Write `app/saved/page.tsx` with `SavedScreen` (after kit-ui task 12), and `saved.spec.ts`
    - _Requirements: 13.1_
  - [x] 14.2 Write `share.spec.ts` (after kit-ui task 13)
    - _Requirements: 12.1_
  - [x] 14.3 Write `print.spec.ts` (after kit-ui task 14)
    - _Requirements: 12.2_

- [ ] 15. Near me (after spec 11 adds the driver's search by location, design.md open question 1)
  - [ ] 15.1 Write `skeleton/ui/src/screens/near-me.tsx` (F6): the button shown only when the driver offers `nearby`, the location asked once on request, the list with distances, the refusal and no-places states
    - _Requirements: 5.1, 5.2, 5.3, 5.5, 5.6_
  - [ ] 15.2 Write `near-me.spec.ts` with property IF6: location only on request, never stored
    - _Requirements: 5.2_

- [ ] 16. Switched-off features, each when its service exists
  - [ ] 16.1 Explain this record (after kit-ui task 19.2): the `ai` part and its journey
    - _Requirements: 11.1, 11.2, 11.3_
  - [ ] 16.2 The near-me map (after kit-ui task 19.4 and task 15): the map beside the list when `map` is on, and its journey
    - _Requirements: 5.4_

- [ ] 17. Documentation
  - [ ] 17.1 Add Inspection Finder to `README.md`: what it does, its public address, how to run it locally, how to deploy it
    - _Requirements: 17.3_
  - [ ] 17.2 Write `docs/decisions/017-inspection-finder.md` from design.md "Decisions"
    - _Requirements: all_

- [ ] 18. Quality
  - [ ] 18.1 Visual baselines of every Inspection Finder report state, with kit-ui task 20.2
    - _Requirements: 16.1, 18.5_
  - [ ] 18.2 Run the `accessibility-auditor`, `plain-language-reviewer` and `privacy-reviewer` agents on `apps/inspection-finder` and the Inspection Finder parts, apply their findings, and record them in `docs/reports/accessibility.md`
    - _Requirements: 15.1, 15.3, 15.4, 18.5_
  - [ ] 18.3 Add F3 to F6 to PLAN.md "Needs you" with their screenshots, as each is built
    - _Requirements: 16.3_

- [ ] 19. Final check
  - [ ] 19.1 Run `pnpm verify`, `pnpm test:conformance`, `pnpm test:glossary` and `pnpm check:privacy`
    - Confirm that every acceptance criterion in requirements.md is covered by at least one test or review step, list the mapping in the Kiro log entry, and add a test for any criterion that has none.
    - Confirm that no test is skipped and that every property test runs at least 200 cases.
    - _Requirements: all_
