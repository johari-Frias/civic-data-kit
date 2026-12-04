# Implementation Plan: kit-ui

After every task: `pnpm verify` and a `docs/kiro-log.md` entry (build-spec section 17.9). The task is done only when `pnpm verify` passes.

Property-test tasks and accessibility-check tasks are required. Every property test runs at least 200 cases. No test in `pnpm verify` uses the network beyond the local servers. Take every option of Next.js, React, Playwright and the Web APIs from the installed package's types or the official documentation, and every version from "Verified facts" in design.md or the design-system spec.

Tasks marked **Deadline** are the ones the deadline run needs (docs/decisions/013). They come first, in this order. Every other task stays planned and is done after them. The deadline tasks need these `design-system` tasks first: 5.3, 8, 9, 10, 11, 12, 14.1, 14.3 and 16 (decision 013 orders spec 3 before spec 4, and replaces the stop in design-system task 6 for this run only).

Screens and states marked S in design.md are built in the approved look and listed in PLAN.md under "Needs you" (task 10.1).

- [ ] 1. Screens in the skeleton (**Deadline**)
  - [ ] 1.1 Add `@civic-data-kit/adapters` (`workspace:*`) to `skeleton/ui/package.json`, create `src/screens/index.ts`, and change the boundary test as in design.md "Node tests" (C37)
    - Prove the new test: a temporary file in `src/components/` that imports `@civic-data-kit/adapters`, and one in `src/screens/` that imports `@civic-data-kit/adapters/node`, each fail it. Remove both.
    - Write C37, C38 and C39 into the design-system spec: requirement 1.1 (exports) and 1.4 (imports), design "Files" (the `RouterProvider` sentence) and "Testing strategy" (boundaries), and the task 1.2 description.
    - _Requirements: 1.1, 1.3, 1.4_
  - [ ] 1.2 Write `src/app.css` and add the `./app.css` export (C38)
    - _Requirements: 1.2, 30.1_
  - [ ] 1.3 Extend the design-system check for hard-coded strings to `src/screens/**/*.tsx`
    - _Requirements: 24.1_

- [ ] 2. Configuration and wording shapes (**Deadline**)
  - [ ] 2.1 Write `src/screens/config.ts`: `FEATURE_SWITCHES`, `ReportPart`, `AppConfig`, `AppConfigSchema`, `isOn`, with unit tests for every rule of design.md "App configuration"
    - _Requirements: 2.1, 2.2, 2.3, 2.6_
  - [ ] 2.2 Write `src/screens/app-messages.ts` (`AppMessages`), `logic/datasets.ts` (`datasetName`) and the helper the app specs use to check that an app's `en.ts` and `es.ts` have the same keys and placeholders
    - _Requirements: 9.4, 24.1_
  - [ ] 2.3 Add the `screen.*` keys the deadline screens show to the `skeleton/ui` catalogues, English from design.md, Spanish drafts marked `null` in `review.ts` (C40)
    - Write C40 into design-system requirement 6.1 and its design "Messages and formatting".
    - Run the `plain-language-reviewer` agent on the new keys and apply its findings.
    - _Requirements: 24.1, 24.5, 25.1, 25.2, 25.5_

- [ ] 3. City data at build time (**Deadline**)
  - [ ] 3.1 Write `server/index.ts` (`loadAppBundles`) and the `./server` export, as in design.md "City data at build time"
    - Unit tests against the real `cities/nyc`: Lease Check gets the two housing mappings, Inspection Finder the restaurant mapping, no unreviewed glossary entry, the snapshots of those datasets only.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.6_
  - [ ] 3.2 Property test KU7: the city bundle, on temporary `cities/` folders
    - Include a city whose `apps` does not list the app, a city with no mapping for the app, an invalid mapping, and snapshot files of other datasets.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [ ] 4. The driver in the browser and the report address (**Deadline**)
  - [ ] 4.1 Write `src/screens/data.tsx`: `useCities`, `useDriver`, `useOnline`, and the schema checks of driver results
    - _Requirements: 4.1, 4.2, 4.3, 4.5_
  - [ ] 4.2 Write `src/screens/address.ts`: `reportHref`, `parseReportQuery`, `encodeMatch`, `decodeMatch`
    - _Requirements: 5.1, 5.2, 5.3, 5.5, 5.6_
  - [ ] 4.3 Property test KU1: report address round trip, and refusal of altered addresses
    - _Requirements: 5.1 to 5.6_

- [ ] 5. Shell (**Deadline**)
  - [ ] 5.1 Write `src/screens/document.tsx` (`KitDocument`) and `src/screens/shell.tsx` (`AppShell`): the theme script in the head, the skip link (S9), the home and report top bars, the notices slot, `main`, and the footer with the disclaimer, the one link, the city's disclaimer and terms, and the theme switch
    - Read the Next.js 15 Metadata API from the official documentation and record the option names the routes use (title template, description, preview image) in the Kiro log.
    - Tests: static markup has one `main`, the skip link first, the fixed disclaimer, the city's disclaimer unchanged after "The city wrote:", and no language switch while `lang.es` is off.
    - _Requirements: 23.2, 24.3, 28.1, 28.2, 28.3_

- [ ] 6. Home screen (**Deadline**)
  - [ ] 6.1 Write `src/screens/logic/search.ts`: `searchNotices`, `latestOnly` and the timing constants
    - _Requirements: 6.3, 6.4, 6.7, 6.8, 16.1, 17.2_
  - [ ] 6.2 Property test KU10: the latest text wins, for any order of answers
    - _Requirements: 6.4_
  - [ ] 6.3 Write `src/screens/home.tsx` (`HomeScreen`): city picker with `?city=`, suggestions, submit with the results list (S1), the notices, the link to Method and sources, the footer
    - Unit tests with a driver built on the adapters' fake portals: suggestions after 3 characters, a chosen suggestion's report address, results with no match searched in full (the fixed sentence) and in part (no such sentence), input and button working while suggestions are unavailable.
    - _Requirements: 6.1, 6.2, 6.3, 6.5, 6.6, 6.7, 6.8, 6.9, 16.1, 17.2, 29.4_

- [ ] 7. Report screen (**Deadline**)
  - [ ] 7.1 Write `logic/report-view.ts`, `logic/notices.ts` and `logic/freshness.ts`
    - _Requirements: 7.2, 7.3, 7.4, 9.2, 14.3, 14.4, 16.1, 16.2, 17.1, 17.2_
  - [ ] 7.2 Property test KU3: counts, severity rows, the plain sentence's number
    - _Requirements: 7.2, 7.3, 7.4, 7.5_
  - [ ] 7.3 Property test KU6: notices against dataset states
    - _Requirements: 14.3, 14.4, 16.1, 16.2, 16.3, 17.1, 17.2_
  - [ ] 7.4 Property test KU9: freshness
    - _Requirements: 9.2, 16.2, 17.2_
  - [ ] 7.5 Write `src/screens/report.tsx`: the phases (loading, link not found S7, error with "Try again"), `popstate`, the parts registry, the page title and the announcement
    - _Requirements: 4.5, 5.3, 5.5, 7.1, 7.9, 13.1, 13.2, 15.1, 15.2, 15.3, 23.4_
  - [ ] 7.6 Write the parts `address` and `summary` in `src/screens/report/`
    - _Requirements: 7.2, 7.3, 7.4, 7.6, 7.7, 9.1, 16.2, 17.2_
  - [ ] 7.7 Write the parts `open-records` and `records`: the open list, "See all {n} reports", the full list with filters, the official wording rule, the focused records of S11
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.7_
  - [ ] 7.8 Property test KU4: every record, every link
    - _Requirements: 8.1, 8.2, 8.3_
  - [ ] 7.9 Write the part `sources` (S10)
    - _Requirements: 9.1, 9.3, 9.4, 17.4_
  - [ ] 7.10 Write the empty and incomplete report states, and the report without a place (S8)
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 25.3_
  - [ ] 7.11 Property test KU5: no false "nothing found"
    - _Requirements: 14.1, 14.2, 25.3_

- [ ] 8. Method and sources screen (**Deadline**: the footer of every report and Home link to it, and it carries each city's terms)
  - [ ] 8.1 Write `logic/method-view.ts` and `src/screens/method.tsx` (S4): how the data is loaded, what severity means per city and dataset, the sources, the terms; no comparison section while its switches are off
    - Unit tests: every dataset of every city appears with its landing link and thresholds; every city's severity labels appear under that city only; the disclaimer is unchanged.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 22.1_

- [ ] 9. End-to-end harness (**Deadline**)
  - [ ] 9.1 Write `skeleton/ui/e2e/serve-out.ts`, `skeleton/ui/e2e/playwright.config.ts`, the root command `pnpm test:e2e`, and change `pnpm verify` to run it after `pnpm test:ui` (C42)
    - Turborepo: a `build` task with outputs `out/**` and `.next/**`. `.gitignore`: `apps/*/out/` and `apps/*/.next/`.
    - Unit tests for `serve-out.ts`: a file, `index.html` for a path ending in `/`, 404 for anything else, and no fallback.
    - Write C42 into `.kiro/steering/tech.md` (commands table and "Run `pnpm verify`").
    - _Requirements: 31.1, 31.8_
  - [ ] 9.2 Write `skeleton/ui/e2e/portal.ts` and `fixtures.ts`: portal replay, the fault modes (hold, abort, offline), the fixed clock, the requests check, and record mode with the root command `pnpm test:e2e:record`
    - Unit tests for the matching rule and for a recording that carries a token, which must be refused.
    - Change `scripts/privacy.ts` and its test to check `skeleton/ui/e2e/recordings/` (C43), and prove it with a temporary recording that holds a blocked field.
    - _Requirements: 4.3, 29.2, 31.2, 31.3, 31.4, 31.6_
  - [ ] 9.3 Write `skeleton/ui/e2e/screens.ts`: axe on a page with the design-system tags, the layout measurements of design.md "The look", and the side-by-side page writer for `docs/reports/screens/<app>/index.html`
    - _Requirements: 23.7, 30.2, 30.3_
  - [ ] 9.4 Write the root command `pnpm test:e2e:live <url>`, which runs the journeys against a deployed app without replay or clock and with `--grep-invert @replay`
    - _Requirements: 31.5_

- [ ] 10. Undesigned screens listed for review (**Deadline**)
  - [ ] 10.1 Add to PLAN.md "Needs you" every S design of design.md that a deadline task built, with a screenshot path from task 9.3 for each
    - _Requirements: 30.4_

- [ ] 11. Glossary screen
  - [ ] 11.1 Write `src/screens/glossary.tsx` (S3), with its `screen.*` keys
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 28.2_
  - [ ] 11.2 Property test KU12: only reviewed entries, source text unchanged
    - _Requirements: 10.1, 10.2_

- [ ] 12. Saved places
  - [ ] 12.1 Write `logic/saved-store.ts`: `readSaved`, `toggleSaved`, the schema
    - _Requirements: 12.2, 12.5, 12.6, 29.3_
  - [ ] 12.2 Property test KU8: saved places
    - _Requirements: 12.1 to 12.5_
  - [ ] 12.3 Write the save action of S2 in the `address` part, and `src/screens/saved.tsx` (S5)
    - _Requirements: 12.1, 12.3, 12.4, 12.5_

- [ ] 13. Sharing
  - [ ] 13.1 Write `logic/share.ts` and the share button's behaviour: share sheet, copied link, the copy field
    - _Requirements: 26.1, 26.2, 26.3, 26.6_
  - [ ] 13.2 Write the preview image and the description metadata for every page, read from the Next.js 15 documentation for static exports
    - _Requirements: 26.4_

- [ ] 14. Print
  - [ ] 14.1 Write `logic/print-view.ts`, the print action of S2 and the report's `PrintLayout`
    - _Requirements: 27.1, 27.2, 27.3, 27.4_
  - [ ] 14.2 Property test KU11: print view
    - _Requirements: 27.2, 27.3, 27.4_

- [ ] 15. Timeline parts
  - [ ] 15.1 Write the parts `timeline-years` (`YearChart` from `summary.byYear`) and `timeline-history` (`HistoryTimeline`)
    - _Requirements: 7.8, 23.5_

- [ ] 16. Glossary popover in record rows
  - [ ] 16.1 Write C44 into the design-system spec, add the popover trigger to `RecordRow` with its stories, and use it in the `records` part
    - _Requirements: 8.6_

- [ ] 17. Offline
  - [ ] 17.1 Show the offline notice on every screen from `useOnline`, and test it in a journey with the context set offline
    - _Requirements: 18.1, 18.2, 18.3_

- [ ] 18. Switches
  - [ ] 18.1 Property test KU2, static part: every switch combination, every screen, and dynamic `import()` as the only way into `src/screens/optional/`
    - _Requirements: 2.4, 2.5, 19.1, 20.1, 21.1, 22.1, 24.3_

- [ ] 19. Switched-off features, each built when its service exists
  - [ ] 19.1 Warehouse driver with fallback to the live driver (after spec 12, `report-api`)
    - _Requirements: 4.4_
  - [ ] 19.2 AI summary part with its states (after spec 14, `ai-explain`)
    - _Requirements: 19.1 to 19.5_
  - [ ] 19.3 Ask part (S6) (after spec 16, `ai-ask`)
    - _Requirements: 20.1 to 20.5_
  - [ ] 19.4 Map part and the list twin (after specs 8 and 11 provide the map style)
    - _Requirements: 21.1 to 21.4_
  - [ ] 19.5 Comparison part and the comparison section of Method and sources (after specs 10 and 12)
    - _Requirements: 11.5, 22.1 to 22.4_
  - [ ] 19.6 Spanish: the page addresses of open question 2 once the lead engineer has answered it, the Spanish `screen.*` drafts, the language switch, `lang` in the HTML
    - _Requirements: 24.2 to 24.6_

- [ ] 20. Accessibility and quality
  - [ ] 20.1 Keyboard journeys, reflow at 320 px and text spacing for every screen and state, in every project
    - _Requirements: 23.1, 23.3, 23.4, 23.6_
  - [ ] 20.2 Visual baselines of every report state in the replayed journeys, with the tolerance rule of design-system "Visual tests"; extend the Linux baseline workflow of design-system task 20.4 to them
    - _Requirements: 31.7_
  - [ ] 20.3 Run the `accessibility-auditor`, `plain-language-reviewer` and `privacy-reviewer` agents on `skeleton/ui/src/screens`, apply their findings, and record checks, results and fixes in `docs/reports/accessibility.md`
    - _Requirements: 23.8, 25.5, 29.1, 29.2, 29.4, 29.5_

- [ ] 21. Documentation
  - [ ] 21.1 Write C41 into docs/build-spec.md section 12.7
    - _Requirements: 26.5_
  - [ ] 21.2 Write `docs/decisions/015-kit-ui-screens-and-data.md` from design.md "Decisions"
    - _Requirements: all_
  - [ ] 21.3 Add a "Screens" section to `skeleton/ui/README.md`: the screens, the parts, how an app composes them, the commands `pnpm test:e2e`, `pnpm test:e2e:live` and `pnpm test:e2e:record`
    - _Requirements: 1.5, 31.5, 31.6_

- [ ] 22. Report pages rendered on the server (after the `infrastructure` spec provides the Git-connected Amplify app with server rendering)
  - [ ] 22.1 Render each report page on the server with a description and preview image of its own place
    - _Requirements: 26.5_

- [ ] 23. Final check
  - [ ] 23.1 Run `pnpm verify`, `pnpm test:conformance`, `pnpm test:glossary` and `pnpm check:privacy`
    - Confirm that every acceptance criterion in requirements.md is covered by at least one test or review step, list the mapping in the Kiro log entry, and add a test for any criterion that has none.
    - Confirm that no test is skipped and that every property test runs at least 200 cases.
    - _Requirements: 31.8, all_
