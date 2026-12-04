# Implementation Plan: lease-check

After every task: `pnpm verify` and a `docs/kiro-log.md` entry (build-spec section 17.9). The task is done only when `pnpm verify` passes.

Property-test tasks and accessibility-check tasks are required. Every property test runs at least 200 cases. No test in `pnpm verify` uses the network beyond the local servers. Take every option of Next.js, the AWS CLI and every library from the installed package's types or the official documentation, and every version from "Verified facts" in this spec, kit-ui or design-system, or from the npm registry in the task that adds it.

Tasks marked **Deadline** are the ones the deadline run needs (docs/decisions/013). They come first, in this order. Every other task stays planned and is done after them. The deadline tasks need the `kit-ui` deadline tasks first (kit-ui tasks 1 to 10).

- [x] 1. App folder and configuration (**Deadline**)
  - [x] 1.1 Write `apps/lease-check/package.json`, `next.config.ts`, `postcss.config.mjs` and `tsconfig.json` as in design.md "Files"
    - Read the versions of `postcss`, `@types/react` and `@types/react-dom` from the npm registry and record them in the Kiro log. Install. Confirm that pnpm asks for no build approval beyond `allowBuilds` and writes no `minimumReleaseAgeExclude` entry; if it does either, stop and report it. Run `pnpm audit --audit-level high`; if it reports an advisory, stop and report it.
    - Run `next build` with an empty page and settle open question 1 of design.md: record in the Kiro log whether Next.js 15.5.29 builds with the workspace's TypeScript 7, and what was set. If it cannot build at all, stop and ask.
    - _Requirements: 1.1, 1.2, 1.4_
  - [x] 1.2 Write `app.config.ts` with every switch off and the deadline parts, and a unit test that it passes `AppConfigSchema`
    - _Requirements: 2.1, 2.2, 2.3_
  - [x] 1.3 Write `messages/en.ts` with the keys the deadline screens use, from design.md "Wording"
    - Run the `plain-language-reviewer` agent on it and apply its findings.
    - _Requirements: 13.1, 13.2, 13.4_
  - [x] 1.4 Write `app/layout.tsx`: the kit-ui stylesheet and fonts, the page metadata with the option names recorded in kit-ui task 5.1, and `KitDocument`
    - _Requirements: 1.3, 1.4_

- [x] 2. Home (**Deadline**)
  - [x] 2.1 Write `app/page.tsx` with `HomeScreen`
    - _Requirements: 1.3, 3.1, 3.2, 4.1, 4.2, 4.3, 4.4_
  - [x] 2.2 Choose the journey places from the places in `cities/nyc/snapshots/housing-*.json`, check each live with the Socrata MCP tools (a building with open and closed records in both datasets; a building ID with no rows in either; a building the snapshots do not hold), record them with their evidence in the Kiro log, and record the search responses with `pnpm test:e2e:record`
    - Run `pnpm test:live` first. Run `pnpm check:privacy` on the recordings.
    - _Requirements: 16.1_
  - [x] 2.3 Write `skeleton/ui/e2e/lease-check/search.spec.ts`
    - _Requirements: 3.1, 4.1 to 4.4, 16.1_

- [x] 3. Building report (**Deadline**)
  - [x] 3.1 Write `app/report/page.tsx` with `ReportScreen` and the deadline parts: `address`, `summary`, `open-records`, `records`, `sources`
    - _Requirements: 1.3, 5.1, 5.2, 5.3, 5.5, 5.6, 5.7_
  - [x] 3.2 Record the report responses and write `report.spec.ts`, including property LC4 (every portal request reads a Lease Check dataset)
    - _Requirements: 3.2, 5.2, 5.3, 5.5, 5.6, 16.2_

- [x] 4. States (**Deadline**)
  - [x] 4.1 Record the responses of the state journeys and write `states.spec.ts`: loading, no records found, incomplete, portal not responding with the snapshot, stale data, link not found
    - _Requirements: 16.3_

- [x] 5. The approved look (**Deadline**)
  - [x] 5.1 Write `look.spec.ts`; compare Home and the report side by side with the reference images at 390 px in both themes, and at 1280 px; fix every visible difference not in design.md "Known differences from the reference images"
    - Record each remaining difference and its reason in the Kiro log, with the paths of the side-by-side pages.
    - _Requirements: 14.1, 14.2, 14.3, 16.5_

- [x] 6. Footer, the city's disclaimer and terms (**Deadline**)
  - [x] 6.1 Write `app/method/page.tsx` with `MethodScreen`, and `footer.spec.ts`
    - _Requirements: 1.3, 14.4, 16.4_

- [x] 7. Deployment (**Deadline**)
  - [x] 7.1 Write `scripts/deploy-app.ts` and the root command `pnpm deploy:app`, as in design.md "Deployment"
    - Choose the zip library (open question 3): read its version and licence from the npm registry and record them. Read the AWS CLI command that reads a job's status, and its status values, from the AWS CLI reference and record them.
    - Unit tests, with no AWS call: the argument check, the app ID table, the zip's entry names (relative, forward slashes, `index.html` at the root), and that no output line holds the upload URL.
    - Write C45 into `.kiro/steering/tech.md`.
    - _Requirements: 15.1, 15.3, 15.5_
  - [x] 7.2 After `pnpm verify` passes, run `pnpm deploy:app lease-check` and record the job ID, the result and the public-address checks in the Kiro log
    - Before it, confirm that Chicago's files are in `cities/chicago` (design.md open question 2); if not, deploy with New York and record that Chicago follows.
    - _Requirements: 3.4, 15.1, 15.2, 15.4, 15.6_

- [ ] 8. End-to-end tests (**Deadline**)
  - [ ] 8.1 Run every Lease Check journey in every project, both themes, with axe, and fix every failure
    - _Requirements: 16.1 to 16.5_
  - [ ] 8.2 Run `pnpm test:e2e:live https://main.d1fslx9m5womam.amplifyapp.com` and record the results in the Kiro log; update PLAN.md
    - _Requirements: 15.4, 16.6_

- [ ] 9. Plain-language explanations
  - [ ] 9.1 Write `app/glossary/page.tsx` with `GlossaryScreen` (after kit-ui tasks 11 and 16), and `glossary.spec.ts`
    - _Requirements: 6.1, 6.2, 6.3_

- [ ] 10. Save, share and print
  - [ ] 10.1 Write `app/saved/page.tsx` with `SavedScreen` (after kit-ui task 12), and `saved.spec.ts`
    - _Requirements: 11.1_
  - [ ] 10.2 Write `share.spec.ts` (after kit-ui task 13)
    - _Requirements: 11.2_
  - [ ] 10.3 Write `print.spec.ts` (after kit-ui task 14)
    - _Requirements: 11.3_

- [ ] 11. Timeline
  - [ ] 11.1 Add the `timeline-years` part to the report (after kit-ui task 15), and `timeline.spec.ts`
    - _Requirements: 5.1, 5.4_

- [ ] 12. Questions to ask the landlord
  - [ ] 12.1 Write `skeleton/ui/src/screens/report/questions.tsx` and the question wording of design.md in `messages/en.ts`
    - Run the `plain-language-reviewer` agent on the questions and apply its findings.
    - _Requirements: 9.1, 9.2, 9.4, 9.5, 13.3, 13.4_
  - [ ] 12.2 Property test LC1: questions
    - _Requirements: 9.1, 9.2, 9.3, 9.5_
  - [ ] 12.3 Add the `questions` part to the report, and `questions.spec.ts`
    - _Requirements: 5.1, 9.1, 9.3_

- [ ] 13. English and Spanish
  - [ ] 13.1 Write `messages/es.ts` with Spanish drafts of every key, each marked for review
    - _Requirements: 12.1, 12.3_
  - [ ] 13.2 Property test LC3: wording parity, plural forms and the five question rules
    - _Requirements: 12.1, 13.3_
  - [ ] 13.3 Turn on `lang.es` once kit-ui task 19.6 is done, and test the Spanish pages in every journey
    - _Requirements: 12.2, 12.3_

- [ ] 14. Switched-off features, each when its service exists
  - [ ] 14.1 Explain this building (after kit-ui task 19.2): the `ai` part and its journey
    - _Requirements: 7.1, 7.2, 7.3_
  - [ ] 14.2 Ask about this building (after kit-ui task 19.3): the `ask` part and its journey
    - _Requirements: 8.1, 8.2, 8.3_
  - [ ] 14.3 Map (after kit-ui task 19.4): the `map` part and its journey
    - _Requirements: 5.1_

- [ ] 15. Comparison with similar-size buildings
  - [ ] 15.1 Write `skeleton/ui/src/screens/report/comparison.tsx` (after kit-ui task 19.5 and specs 10 and 12), and add the `comparison` part
    - _Requirements: 10.1 to 10.4_
  - [ ] 15.2 Property test LC2: comparison hidden
    - _Requirements: 10.1, 10.2, 10.3_

- [ ] 16. Quality
  - [ ] 16.1 Visual baselines of every Lease Check report state, with kit-ui task 20.2
    - _Requirements: 14.1, 16.5_
  - [ ] 16.2 Run the `accessibility-auditor`, `plain-language-reviewer` and `privacy-reviewer` agents on `apps/lease-check` and the Lease Check parts, apply their findings, and record them in `docs/reports/accessibility.md`
    - _Requirements: 13.1, 13.4, 16.5_

- [ ] 17. Documentation
  - [ ] 17.1 Write C46 into docs/build-spec.md section 9.1
    - _Requirements: 10.1_
  - [ ] 17.2 Write `docs/decisions/016-lease-check.md` from design.md "Decisions"
    - _Requirements: all_
  - [ ] 17.3 Add Lease Check to `README.md`: what it does, its public address, how to run it locally, how to deploy it
    - _Requirements: 15.6_

- [ ] 18. Final check
  - [ ] 18.1 Run `pnpm verify`, `pnpm test:conformance`, `pnpm test:glossary` and `pnpm check:privacy`
    - Confirm that every acceptance criterion in requirements.md is covered by at least one test or review step, list the mapping in the Kiro log entry, and add a test for any criterion that has none.
    - Confirm that no test is skipped and that every property test runs at least 200 cases.
    - _Requirements: all_
