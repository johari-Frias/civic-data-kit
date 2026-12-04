# Implementation Plan: design-system

After every task:

- Run `pnpm verify`. The task is done only when it passes.
- Append an entry to `docs/kiro-log.md` (build-spec section 17.9).

Property-test tasks and accessibility-check tasks are required. Every property test runs at least 200 cases. No test in `pnpm verify` uses the network beyond the local preview server. Take every option of React, React Aria Components, Tailwind CSS, Storybook, Vitest, Playwright, axe, MapLibre GL JS and Fontsource from the installed package's types or its official documentation, and every version from "Verified facts" in design.md. Build nothing marked N in design.md before task 6 has its approval. Tasks marked **Needs the maintainer** stop until the maintainer answers.

- [x] 1. Set up the package
  - [x] 1.1 Create `skeleton/ui` with `package.json`, `tsconfig.json` and `vitest.config.ts`
    - `package.json`: name `@civic-data-kit/ui`, `"type": "module"`, exports `"."` → `./src/index.ts`, `"./styles.css"` → `./src/styles/index.css`, `"./fonts"` → `./src/fonts.ts`; dependencies `@civic-data-kit/core` (`workspace:*`), `react-aria-components`, `maplibre-gl` and the three `@fontsource` packages; peer dependencies `react` and `react-dom` `^19.0.0` and `tailwindcss` `^4.3.5`; development dependencies at the versions of design.md "Stack and versions"; scripts `typecheck` and `test` as in core.
    - `tsconfig.json` extends `tsconfig.base.json` and adds the `DOM` library and `"jsx": "react-jsx"`. If the installed compiler reports side-effect imports of `.css` files, add the declaration Fontsource documents (V25).
    - `vitest.config.ts` defines the Node project `ui` with `test/**/*.test.{ts,tsx}`. Confirm that the root `vitest.config.ts` picks it up.
    - Install. Confirm that pnpm asks for no build approval other than `esbuild` and writes no `minimumReleaseAgeExclude` entry (V27, V28). If it does either, stop and report it.
    - Run `pnpm audit --audit-level high`. If it reports an advisory, stop and report it.
    - _Requirements: 1.1, 1.2, 1.3, 1.6_
  - [x] 1.2 Create `src/index.ts` and the boundary test
    - The test checks that no file in `src` imports `node:`, `next/`, `@civic-data-kit/adapters/node` or `@civic-data-kit/core/cities`, or uses `process.`, `require(`, `Buffer` or `__dirname`; that no file in `src/components` imports `@civic-data-kit/adapters`; and that only `server/` imports `@civic-data-kit/core/cities` (changed by kit-ui C37 and C38).
    - _Requirements: 1.4, 1.7_

- [x] 2. Tokens, themes and typefaces
  - [x] 2.1 Write `src/styles/tokens.css`, `theme.css`, `base.css` and `index.css` as in design.md "Tokens and themes" and "Type, shape and spacing"
    - Copy every value from docs/design.md section 3.2. Add the C28 tokens with the values of requirements.md. Write the device-setting block and the print block.
    - `theme.css` resets `--color-*` and `--shadow-*`, maps every token with `@theme inline`, and defines the type styles, radii and spacing of design.md.
    - `base.css`: the dot grid, the focus ring, reduced motion, text wrapping.
    - _Requirements: 2.1, 2.2, 2.3, 2.7, 5.1, 5.2, 5.3, 5.4_
  - [x] 2.2 Unit test DS3: token parity with docs/design.md section 3.1
    - Parse the markdown table and every block of `tokens.css`. Allow only the C28 tokens and the entries of `token-adjustments.json` (empty until task 3.2).
    - _Requirements: 2.1, 2.2, 2.6_
  - [x] 2.3 Unit test DS1: no raw colours outside `tokens.css`, and the `--color-*` and `--shadow-*` resets present
    - Plant a hex colour, an `rgb()` value, an arbitrary Tailwind colour and a named colour in temporary files, and check that each is reported.
    - _Requirements: 2.3, 2.4_
  - [x] 2.4 Write `src/theme/resolve.ts`, `store.ts` and `script.ts`
    - _Requirements: 3.1, 3.3, 3.4, 3.5, 3.6, 3.7_
  - [x] 2.5 Property test DS10: theme resolution, with `THEME_SCRIPT` run in a Node `vm` context
    - Generate saved values (missing, `light`, `dark`, other text), device settings, and storage that throws.
    - _Requirements: 3.1, 3.5, 3.6_
  - [x] 2.6 Write `src/fonts.ts`, copy the three `LICENSE` files into `skeleton/ui/licenses/`, and write the tests
    - Tests: exactly the six imports of design.md; each licence file equals the installed package's `LICENSE` and names the SIL Open Font License, Version 1.1; no file in `skeleton/ui` names `fonts.googleapis.com` or `fonts.gstatic.com`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

- [x] 3. Contrast
  - [x] 3.1 Write `src/logic/contrast.ts` and property test DS4 for the function
    - Symmetry, range 1 to 21, 21 for black on white, 1 for a colour on itself, for any two colours.
    - _Requirements: 27.1_
  - [x] 3.2 Measure the pair table, adjust the failing tokens, and write `docs/reports/accessibility.md`
    - The test reads `tokens.css`, measures every pair of design.md "Pair table" in both themes, checks each minimum, and checks that the table between `<!-- contrast-table:start -->` and `<!-- contrast-table:end -->` in the report equals the computed one. Include the "not required" pairs with their reasons.
    - Record the measured values of the original tokens in the Kiro log. For each failing required pair (P22 and P23 in the pre-check), change the token in `tokens.css` by the rule in design.md "Adjustment rule", and record it in `token-adjustments.json`.
    - Write the original values, the new values and every ratio into the report, and list them for the maintainer in task 6 (N25).
    - _Requirements: 2.6, 26.9, 27.1, 27.2, 27.3, 27.4_
  - [x] 3.3 Unit test DS5: each adjusted value passes every required pair it is in, and the value one step closer to the original fails one
    - _Requirements: 27.3_

- [x] 4. Messages and formatting
  - [x] 4.1 Write `src/messages/keys.ts`, `en.ts`, `es.ts`, `review.ts` and `format.ts`, and `src/format/dates.ts` and `numbers.ts`
    - English wording from design.md (component sections and "New designs for review"); the fixed texts exactly as plain-language.md; Spanish drafts, each marked `null` in `review.ts`.
    - Run the `plain-language-reviewer` agent on both catalogues and apply its findings.
    - _Requirements: 6.1, 6.3, 6.4, 6.5_
  - [x] 4.2 Unit and property test DS11: catalogue parity, plural forms from `Intl.PluralRules`, review marks, no placeholder left by `t()`
    - _Requirements: 6.2, 6.3, 6.4_
  - [x] 4.3 Property test DS12: calendar dates keep their day in every time zone; relative load times are never in the future
    - _Requirements: 6.5, 6.6, 10.1_
  - [x] 4.4 Write `src/provider.tsx` (`UiProvider`, `useUi`) with React Aria's `I18nProvider`, and the static check for hard-coded strings in `src/components/*.tsx`
    - _Requirements: 6.1, 6.8_

- [ ] 5. Storybook and the test harness
  - [x] 5.1 Write `.storybook/main.ts`, `preview.tsx`, `preview.css`, `scripts/storybook.ts` and the root command `pnpm storybook`
    - Framework `@storybook/react-vite`, addons `@storybook/addon-a11y` and `@storybook/addon-vitest`, `core.disableTelemetry: true`, the default `reactDocgen` (V13), `@tailwindcss/vite` in `viteFinal`, `staticDirs` for `.storybook/static`.
    - Read the installed `@storybook/react-vite` preset and record in the Kiro log whether it needs `@vitejs/plugin-react`. Add that package only if it does.
    - Globals `theme` (light, dark) and `locale` (en, es) with toolbar items (V12); the decorator sets `data-theme` and `lang` and wraps `UiProvider` with a fixed clock; `parameters.a11y.test: "error"` and `runOnly` with the six tags of design.md.
    - Write `stories/foundations.stories.tsx`: every token with its name and measured ratios, the type styles and the icons.
    - Write `stories/data.ts`: invented places, records, summaries and glossary entries with fixed dates, in English and Spanish, naming no person and no real building or business. Have the `privacy-reviewer` agent check it.
    - _Requirements: 25.1, 25.2, 25.3, 26.2, 29.2_
  - [x] 5.2 Write `vitest.stories.config.ts` with the four story projects, add them to the root `vitest.config.ts`, and write `test/stories-setup.ts`
    - Install the Playwright browsers with `pnpm exec playwright install chromium firefox webkit`.
    - `stories-setup.ts` holds the DS2 colour check and the Spanish-text check of design.md "Story projects".
    - Prove both checks: a temporary story with an inline colour fails DS2, and a temporary Spanish story with an English catalogue string fails the Spanish check. Remove both stories afterwards.
    - _Requirements: 2.5, 6.7, 26.2, 31.1_
  - [ ] 5.3 Write `playwright.config.ts`, the story-index helper, the root command `pnpm test:ui`, and change `pnpm verify` to run it
    - `webServer` runs `vite preview --outDir storybook-static --port <fixed> --strictPort` after `storybook build` (V16). Read the story index's file name and format from the build output and record them in the Kiro log.
    - Projects of design.md "Playwright suite". Add one smoke test that opens the foundations story in every project.
    - CI: add a step that installs the Playwright browsers with `--with-deps` before `pnpm verify`, and set `STORYBOOK_DISABLE_TELEMETRY=1` for the job.
    - _Requirements: 26.3, 31.1, 31.2, 31.3, 29.2_

- [ ] 6. Review the new designs (**Needs the maintainer**)
  - [ ] 6.1 Write mock-up stories for N1 to N26 in `skeleton/ui/design-review/`
    - Static markup with the token utilities only, following design.md "New designs for review". Each mock-up works in both themes and both languages through the globals, and has a 390 px and a 320 px story.
    - N25 shows the original and the adjusted `input-border` side by side with the ratios from task 3.2.
    - The mock-ups pass the story projects' checks (axe, DS2, the Spanish-text check), so the designs shown are already accessible.
    - _Requirements: 30.1, 30.2, 25.4_
  - [ ] 6.2 Save screenshots of every mock-up and write the review sheet, then stop for the maintainer
    - Screenshots of each mock-up in both themes and both languages at 390 px and device scale factor 2, in `docs/design-review/design-system/`.
    - `docs/design-review/design-system.md` lists each design with its screenshots, the proposal from design.md, and the open questions of design.md with their recommendations.
    - **Needs the maintainer:** stop here. Do not start task 7 until the maintainer has approved, changed or rejected each design and answered the open questions.
    - _Requirements: 30.1, 30.2_
  - [ ] 6.3 Apply the maintainer's answers
    - Change the mock-ups and design.md until each design is approved. Record every answer in design.md "Decisions on the open questions", with the parts of the spec that apply it.
    - _Requirements: 30.3_

- [ ] 7. Record the approved designs
  - [ ] 7.1 Write C28 to C32 and C34 to C36 into docs/design.md (sections 3, 4, 5, 6.2, 8, 9 and a new section for the approved designs) and docs/build-spec.md section 12.8
    - _Requirements: 30.3_
  - [ ] 7.2 Update `.kiro/steering/ui-and-accessibility.md` to match: the tokens, the theme decision, the typefaces, the approved designs, the focus ring, the target-size exception
    - _Requirements: 30.3_
  - [ ] 7.3 Save the approved screenshots in `docs/design-reference/approved/` and add the approved designs' colour pairs to the pair table, the test and the report
    - _Requirements: 27.1, 30.3_
  - [ ] 7.4 Write decision record `docs/decisions/010` (tokens, themes, typefaces, contrast and the adjusted values, rem sizes, wording, the outline maximum, target size)
    - _Requirements: 2.6, 27.3_

- [x] 8. Foundation elements
  - [x] 8.1 Write `src/icons.tsx` with the designed icons from the reference HTML and the approved new icons
    - Unit tests: 24 by 24 view box, no fill, `currentColor` stroke, the stroke widths of design.md, hidden from screen readers unless named.
    - _Requirements: 5.5, 5.6, 5.7_
  - [x] 8.2 Write `Page`, `Card`, `Button`, `IconButton`, `TextLink`, `Chip`, `AppMark` and `Notice`, with stories for each variant and state
    - _Requirements: 2.7, 5.4, 8.1, 8.3, 8.4, 8.5, 10.4, 10.5_
  - [x] 8.3 Write `StatusPill`, with stories
    - _Requirements: 8.2_
  - [x] 8.4 Property test DS7 for status pills; the chip and tag parts join in tasks 12.4 and 14.3
    - _Requirements: 8.2_
  - [x] 8.5 Write `LanguageSwitch`, `ThemeSwitch` and `Footer`, with stories and `play` tests for the keyboard and the theme change
    - _Requirements: 3.2, 3.3, 3.4, 6.8, 23.1, 23.2, 24.1, 24.2, 24.3_

- [x] 9. Building outline
  - [x] 9.1 Write `src/logic/outline-layout.ts` and `src/components/building-outline.tsx` from the geometry in design.md
    - _Requirements: 7.1, 7.2, 7.4, 7.6, 7.7_
  - [x] 9.2 Property test DS6: markers, cells, order, text alternative, same markup for the same count
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 7.6_
  - [x] 9.3 Stories: home; report with 0, 1, 3, 8, 9 and 250 open, on the page and on a card
    - _Requirements: 25.1_

- [x] 10. Search card
  - [x] 10.1 Write `CityPicker` on React Aria `Select`
    - _Requirements: 9.1, 9.7_
  - [x] 10.2 Write `SearchBox` on React Aria `ComboBox`, with the suggestion list and states of N11 and the live count
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 9.6_
  - [x] 10.3 Write `SearchCard`, with stories for every state of design.md's inventory and `play` tests: type, move with the arrow keys, choose with Enter, close with Escape, submit with no suggestions available
    - _Requirements: 9.1 to 9.7, 25.4_

- [x] 11. Freshness badge and notices
  - [x] 11.1 Write `FreshnessBadge` and the `Notice` kinds of N16 and N17, with stories and a `play` test that a notice added after render is announced as a status message
    - _Requirements: 10.1 to 10.5_

- [x] 12. Severity and summary cards
  - [x] 12.1 Write `SeverityTag`, with stories
    - _Requirements: 11.1 to 11.4_
  - [x] 12.2 Write `src/logic/severity-rows.ts`, `AddressCard`, `PlainSentenceCard` and `LatestInspectionCard`, with stories
    - _Requirements: 12.1 to 12.5_
  - [x] 12.3 Property test DS17: summary counts and severity rows equal `summarise`
    - _Requirements: 12.3, 12.5_
  - [x] 12.4 Extend property test DS7 to severity tags
    - _Requirements: 11.1, 11.4_

- [x] 13. Timeline
  - [x] 13.1 Write `src/logic/year-chart.ts` and `YearChart`, with the screen-reader table and the scroll area of N5
    - _Requirements: 13.1, 13.2, 13.3_
  - [x] 13.2 Property test DS8: columns, counts, heights and the table
    - _Requirements: 13.1, 13.2_
  - [x] 13.3 Write `HistoryTimeline`, with stories
    - _Requirements: 13.4_

- [ ] 14. Records
  - [x] 14.1 Write `src/logic/official-wording.ts` and `RecordRow`, with stories for each wording case of build-spec 12.6
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.8_
  - [x] 14.2 Property test DS14: official wording and titles; unreviewed entries change nothing
    - _Requirements: 14.2, 14.3, 14.4, 16.3_
  - [x] 14.3 Write `src/logic/filters.ts`, `RecordFilters` and `RecordList`, with stories and `play` tests for choosing filters, the live count and clearing; extend DS7 to chosen chips
    - _Requirements: 14.1, 14.5, 14.6, 14.7_
  - [x] 14.4 Property test DS9: filters
    - _Requirements: 14.5_
  - [ ] 14.5 Write `RecordDetail` and `GlossaryPopover`, with stories and a `play` test that focus moves into the popover and back on Escape
    - _Requirements: 15.1, 15.2, 16.1, 16.2, 16.3_

- [ ] 15. AI panel, questions and comparison
  - [ ] 15.1 Write `AiPanel` with the states of N12, with stories
    - _Requirements: 18.1 to 18.5_
  - [ ] 15.2 Property test DS15: AI display
    - _Requirements: 18.1, 18.2_
  - [ ] 15.3 Write `QuestionsList` and `ComparisonCard`, with stories
    - `QuestionsList` and its stories (`Report/QuestionsList`) were written with lease-check task 12.1 (4 December 2026); `ComparisonCard` is still to do.
    - _Requirements: 19.1, 19.2, 20.1, 20.2, 20.3_

- [x] 16. Empty, error and loading states
  - [x] 16.1 Write `EmptyState`, `ErrorState` and `LoadingState`, with stories
    - _Requirements: 21.1 to 21.4_
  - [x] 16.2 Property test DS13: the empty state never says no records were found for an incomplete report
    - _Requirements: 21.1, 21.2_

- [ ] 17. Map with list twin
  - [ ] 17.1 Write `src/logic/map-features.ts`, `PlaceList`, `PlaceMap` (dynamic import of `maplibre-gl`) and `MapWithList`, the MapLibre control styles in `base.css`, and `.storybook/static/map-style.json`
    - _Requirements: 17.1 to 17.8_
  - [ ] 17.2 Property test DS16: the list twin
    - _Requirements: 17.1, 17.2, 17.4, 17.5_
  - [ ] 17.3 Stories and `play` tests: map and list, selection from the list and from a marker, unavailable (a missing style path), switched off (no `maplibre-gl` module and no request), distances, no places
    - Record in the Kiro log which browsers create a map context headless, and fix the per-browser assertions of design.md "Playwright suite".
    - _Requirements: 17.3, 17.4, 17.5, 17.7, 25.1_

- [x] 18. Print layout
  - [x] 18.1 Write `PrintLayout` and `src/styles/print.css`, with a story and a Playwright print test
    - _Requirements: 22.1 to 22.4_
    - Done with kit-ui task 14.1: stories `Report/PrintLayout` (on screen, printing, a business, 320 px). The Playwright print tests run on the apps' reports in print media in the end-to-end harness (`skeleton/ui/e2e/<app>/print.spec.ts`), because the Storybook Playwright suite of task 5.3 does not exist yet.

- [ ] 19. Accessibility checks
  - [ ] 19.1 Make every story pass the four story projects: axe with no violation, DS2, the Spanish-text check
    - Fix the component, never the rule. Disabling a rule is not allowed.
    - _Requirements: 2.5, 6.7, 26.1, 26.2_
  - [ ] 19.2 Write the Playwright axe suite: every story, both themes, both languages, three browsers, two sizes
    - _Requirements: 26.1, 26.3_
  - [ ] 19.3 Write the keyboard and focus tests for every interactive story
    - _Requirements: 8.3, 26.4_
  - [ ] 19.4 Write the target-size, reflow, text-spacing and reduced-motion tests
    - _Requirements: 8.4, 13.3, 17.7, 26.5, 26.6, 26.7, 26.8_
  - [ ] 19.5 Write test DS18: every request goes to the page's origin, for every story
    - _Requirements: 4.1, 17.8, 29.1_
  - [ ] 19.6 Write the server-rendering check: every story rendered with `renderToString` and hydrated with `hydrateRoot` in the story projects, failing on any hydration error or mismatch
    - _Requirements: 1.5_
  - [ ] 19.7 Run the `accessibility-auditor`, `plain-language-reviewer` and `privacy-reviewer` agents on `skeleton/ui`, apply their findings, and record checks, results and fixes in `docs/reports/accessibility.md`
    - _Requirements: 26.9, 29.3, 29.5_

- [ ] 20. Visual tests
  - [ ] 20.1 Copy the four reference images into `test/visual/reference/`, write the hash test, and write `test/visual/reference.stories.tsx`
    - Include the unit test that keeps the reference screens' invented content out of `src`.
    - _Requirements: 28.1, 28.2, 29.4_
  - [ ] 20.2 Write the reference comparison with its negative controls, and set the tolerance
    - Follow design.md "Visual tests". Save the diff images as evidence and name them in the Kiro log, with the chosen `threshold` and `maxDiffPixelRatio`.
    - Compare each built screen with its reference image side by side and fix every visible difference before setting the tolerance.
    - If no tolerance passes all four comparisons and fails every negative control, stop and show the diffs to the maintainer (**Needs the maintainer** in that case only).
    - _Requirements: 28.1, 28.3, 28.5_
  - [ ] 20.3 Record the component baselines on this machine (Windows) for the projects of design.md
    - _Requirements: 28.4_
  - [ ] 20.4 Add `.github/workflows/ui-baselines.yml`, a manual workflow that records the Linux baselines and uploads them as an artifact (**Needs the maintainer**)
    - **Needs the maintainer:** once the repository is on GitHub, run the workflow, download the artifact and commit the Linux baselines. Until then, CI cannot run (PLAN.md).
    - _Requirements: 28.4, 31.3_
  - [ ] 20.5 Compare each component built from an N design with its approved image in `docs/design-reference/approved/`, side by side, and fix every visible difference
    - _Requirements: 30.3_

- [ ] 21. Documentation
  - [ ] 21.1 Write C33 into `.kiro/steering/tech.md` (commands, `pnpm verify`, stack facts), and mark spec 3 done in PLAN.md
    - _Requirements: 31.1_
  - [ ] 21.2 Write decision records `docs/decisions/009`, `011` and `012` for the decisions listed in design.md "Decisions"
    - _Requirements: all_
  - [ ] 21.3 Write `skeleton/ui/README.md`: what the package is, the commands, how to add a component with its stories, and the typefaces with versions, sources and licence
    - _Requirements: 4.3_
  - [ ] 21.4 Remove the mock-up stories in `skeleton/ui/design-review/`, now replaced by the component stories; keep the approved images
    - _Requirements: 25.1_

- [ ] 22. Final check
  - [ ] 22.1 Run `pnpm verify`, `pnpm test:conformance`, `pnpm test:glossary` and `pnpm check:privacy`
    - Confirm that every acceptance criterion in requirements.md is covered by at least one test or review step, and list the mapping in the Kiro log entry. Add a test for any criterion that has none.
    - Confirm that no test is skipped, and that every property test runs at least 200 cases.
    - _Requirements: 31.4, 31.5, all_
