# Civic Data Kit: end-to-end plan

This file tracks everything needed to finish the Civic Data Kit, from setup to the hackathon submission. It is a checklist, not the specification.

- What to build and how it must behave: `docs/build-spec.md`.
- How it looks: `docs/design.md` and `docs/design-reference/`.
- The detailed tasks of each spec: `.kiro/specs/<spec>/tasks.md`. Each spec's tasks are written when that spec is created.

Status marks: `[x]` done, `[~]` in progress, `[ ]` not started. Items marked **Needs you** wait on the maintainer.

> **Deadline run (3 to 4 December 2026, owner's decision, `docs/decisions/013`).** Ships first: specs 3 to 6 on the live driver with every feature switch off, New York City and Chicago in both apps, then spec 7 with Austin. Feature freeze 11:00 and stop 12:00 Eastern on 4 December. Nothing else in the build spec is dropped: every other spec and task below stays planned.

## Needs you

- [x] **Decide how New York violation wording is shown.** Decided: standard wording per order number from HPD's data dictionary, kept in the reviewed glossary, with a link to HPD's page for the full text (`docs/decisions/004`).
- [x] **Approve the `portal-adapters` spec.** Approved.
- [x] **Approve the `design-system` spec.** Approved under the standing approval (the spec covers build-spec 12.1, 12.4 and 12.8 with nothing cut or added). Logged in `docs/kiro-log.md`.
- [ ] **Review the new component designs** when task 6 of `design-system` shows them in Storybook (severity tags, map, empty and error states, search suggestions, print layout and others), including a darker text-input border: the designed one measures 2.56:1 (dark) and 2.38:1 (light) against the card, below the 3:1 WCAG requires.
- [ ] **Review the New York glossary.** All 49 entries in `cities/nyc/glossary.json` are drafts marked `"reviewed": false`, so none is shown to users. A person reads each one, edits it if needed, and sets `"reviewed": true` with their role in `reviewedBy`.
- [ ] **Connect the GitHub repository.** On 3 December the reply was "pushed", but this repository has no remote and no public `civic-data-kit` repository was found under `johari-frias`. Steps: create the public repository `civic-data-kit` on github.com (no README, licence or .gitignore), then in this folder run `git remote add origin https://github.com/johari-frias/civic-data-kit.git` and `git push -u origin main`. Push `main` only: `backup/before-email-change` holds the old email and must stay local. The run commits locally and pushes as soon as the remote exists.
- [ ] **Review the designs built without an approved design (decision 013):** N1, N2 (other-status pill), N3, N4, N5, N6, N7, N11, N13, N14, N15, N16 (notices), N17, N20 (language switch placement), N21 (theme switch), N22 (footer additions), N23 (focus ring), N24 (ten new icons). Each is described under its number in `.kiro/specs/design-system/design.md` and shown in Storybook (`pnpm storybook`). More are added as they are built. Inspection Finder (`.kiro/specs/inspection-finder/design.md` "Screen designs"), shot at 390 by 844 by `pnpm test:e2e` and shown beside Lease Check's reference in `docs/reports/screens/inspection-finder/index.html`: F1 Home, `docs/reports/screens/inspection-finder/home-light.png` and `home-dark.png`; F2 business report (New York, 5 NAPKIN BURGER), `docs/reports/screens/inspection-finder/report-light.png` and `report-dark.png`; F3 latest inspection (N4 as changed by inspection-finder C47: every result and grade the city published for the newest date), the card under the address card in those same report screenshots (one result, "Grade: A"), and with several results and grades in Storybook, `Summary/LatestInspectionCard` stories `SeveralResults` and `SeveralResultsAt320`; F4 serious violations (inspection-finder task 10: the records the city marked high, each with the severity tag and "City's label: …"), under the plain-sentence card in those same report screenshots (New York, 4 records "City's label: Critical"). Wording question on F4 from the `plain-language-reviewer`: in Chicago and Austin, which publish no severity, every complete report says "None of these records are marked as serious by the city.", which may read as if the city checked and found nothing serious; it suggested "The city does not mark how serious each record is." for those cities, and "Records the city marked as serious" for the heading. Kept as requirement 8.1 and 8.2 fix them; changing them needs a spec change you approve. F5 inspection history (inspection-finder task 11: N6 with "{count} records" after the grade pills, one item per inspection date, newest first), under the serious violations in those same report screenshots (New York, 5 NAPKIN BURGER). Shared screens (`.kiro/specs/kit-ui/design.md` "Screen designs"), shot at 390 by 844 against the live apps on 4 December, each in `-light.png` and `-dark.png` under `docs/reports/screens/`: S1 search results, `lease-check/s1-results-*` and `inspection-finder/s1-results-*`; S3 Glossary screen (kit-ui task 11), shot by the replayed journeys in its only reachable state today, no reviewed entry ("No plain explanations have been reviewed for New York City yet. …"), `lease-check/s3-glossary-empty-*` and `inspection-finder/s3-glossary-empty-*`; no screen links to `/glossary/` yet, because no design or spec names the link: decide where it goes; S4 Method and sources, `lease-check/method-*` and `inspection-finder/method-*`; S7 link not found, `lease-check/s7-link-not-found-*`; S8 report without a place, `lease-check/s8-no-place-*`; S9 skip link, `lease-check/s9-skip-link-*`; S10 sources part, at the foot of `lease-check/report-*`; S12 offline notice, `lease-check/s12-offline-*`. S11 (focused records) now opens from each question of "Ask the landlord" (lease-check task 12), and later from the AI summary; it has no screenshot of its own. Questions card (lease-check task 12, docs/design.md 6.10 is approved; what no design shows is that each question is a link to its records, in `link` colour at weight 700, at least 44 px high, without underline, design-system requirement 19.2): at the foot of `docs/reports/screens/lease-check/report-light.png` and `report-dark.png` (New York, 411 WEST 24 STREET, three questions), and in Storybook `Report/QuestionsList`. Saving, sharing and printing (kit-ui tasks 12 to 14), shot at 390 by 844 by the replayed journeys of `pnpm test:e2e` (Chicago reports), in `-light.png` and `-dark.png` under `docs/reports/screens/` unless named: S2 report actions (Save, Saved, Print), `lease-check/s2-report-actions-*` and `inspection-finder/s2-report-actions-*`; S5 Saved screen, `lease-check/s5-saved-*`, `inspection-finder/s5-saved-*` and empty `lease-check/s5-saved-empty-*`; S12 status messages: saving unavailable `lease-check/s12-saving-unavailable-*`, link copied `lease-check/s12-link-copied-*` and `inspection-finder/s12-link-copied-*`, copy field `lease-check/s12-copy-field-*`; N19 print layout (print media), `lease-check/print-light.png` and `inspection-finder/print-light.png`. Two additions no design shows: a "Saved places" link on Home under the Method and sources link (the only way to reach the Saved screen), and the link-preview image of each app, `apps/lease-check/app/opengraph-image.png` and `apps/inspection-finder/app/opengraph-image.png` (app mark and home drawing, 1200 by 630).
- [x] **Approve a Bugfix spec for the live driver's row count.** Done: Bugfix spec `live-driver-row-count` (C48), approved under decision 013. The live driver reads only the update time (`getDatasetMeta(source, { rowCount: false })`), a failed count no longer drops the update time, the journeys were recorded again without count requests, and `NYC_REPORT_JOURNEY` is gone (`docs/kiro-log.md`).
- [ ] **Approve each AWS change** before it is made. The planned changes are listed in the `infrastructure` spec before anything is created.
- [ ] **Add the `KIRO_API_KEY` secret** to the GitHub repository for the headless Kiro check in CI.
- [x] **Create `.kiro/settings/mcp.json`** by hand. Done by the owner on 3 December; committed.
- [ ] **Choose the final logo.** The designs use a placeholder house icon.
- [ ] **Install the Kiro powers** listed in build-spec section 17.6 from the Powers panel in the Kiro IDE. Agents cannot install them.
- [ ] **Inspection Finder: the text of the report drawing.** The building drawing on Inspection Finder's address card and empty or incomplete state has the text "Building outline with no open records marked" (and "… with {n} open records marked"), a Lease Check wording (`outline.*` in `skeleton/ui/src/messages/en.ts` and `es.ts`, used by `BuildingOutline` for every app; design-system design.md "Building outline" gives only these texts, and the inspection-finder spec gives none). Choose the Inspection Finder wording (or confirm the drawing stays as it is); changing it needs a spec change you approve.
- [ ] **Austin: skeleton gaps (add-a-city).** Each needs a spec before it is fixed; no skeleton code was changed. (1) Done: `skeleton/ui/test/e2e/portal.test.ts` listed the Lease Check portal origins by hand; it now reads them from the mapping files under `cities/` (test-only change, logged). (2) `freshness.expectedUpdate` has no "every two weeks" value; Austin food uses `irregular` and 21 days, which you confirm or replace. (3) No mapping option removes unit markers from an address column, so 9,883 Austin complaint rows (12%) are rejected as `no-place`. Details: `docs/deployments/austin.md`, "Open questions".
- [x] **Firefox teardown timeout in `skeleton/ui/e2e/lease-check/glossary.spec.ts`.** Fixed after the third failure: the journey now has the 120 s budget the report journeys have (`docs/kiro-log.md`, "load-time-zone"). Twice on 4 December (quality reviews and the `load-time-zone` commit), Firefox desktop failed with "Tearing down ""context"" exceeded the test timeout of 30000ms" after the test's checks; it passed when rerun. Not yet traced; it may be the Playwright 1.65 Firefox crash noted in kit-ui task 9 (issue 43967). A Bugfix spec should find the cause.
- [ ] **Badge on a stale saved copy.** When the portal does not answer and the saved copy (snapshot) is itself older than the threshold, the report shows the stale notice, but the address card's badge reads only "Snapshot from {date}", without "It may be out of date." (live run of 4 December, `docs/kiro-log.md` "Deployment job 7"). Decide whether the badge should say both.
- [ ] **Austin: reviews by a person.** Austin was deployed on 4 December with these open, as New York and Chicago were with their trade-name reviews open: the privacy reviewer found no person's name outside trade names, and trade names are allowed (operating rule 5). If a review finds a person's name, remove Austin from the apps by deleting or fixing its mapping and redeploy. Read the 9 values of the blocked complaint `description` (if standard wording, it can show the complaint type); read the 23 flagged `restaurant_name` values; check the 37 food facilities with an APT address; confirm the `process_description` `privacyReview` entry and the "Data Policy" sentences chosen as the disclaimer; decide whether Pending cases are open. Then review the 3 glossary drafts in `cities/austin/glossary.json`.
- [ ] **Agent review findings that need your decision (lease-check 16.2, inspection-finder 18.2).** Details and numbers in `docs/reports/accessibility.md` "Agent reviews". Design or wording changes: (A4) the Save and Print chips are `inset` on a ground of the same colour, so they show no edge; use `card` like the theme switch? (kit-ui S2 says `inset`). (A3) a "{name} removed." announcement on the Saved screen needs new text in both catalogues. (L1) Inspection Finder "The most recent inspection was on {date}." → "The city's most recent inspection record is from {date}."? (L2) Lease Check "None of this building's records are open." → "The city lists none of this building's records as open."? (L3) Lease Check "See all {count} reports" and "Reports by year" → "records"? (L4) "{count} other status" → "{count} with another status"? (L6) the comparison text (N18) should start with a plain sentence before the numbers; decide before lease-check task 15. (L7) confirm "Result as the city published it:" stays (not "The city wrote:"), and that the fixed empty-state sentence is only for a place with no records (not the empty Saved list, filters with no match, or "none open").

## 1. Setup

- [x] Workspace: pnpm, Turborepo, TypeScript, Vitest, fast-check, zod.
- [x] MIT licence, `.gitignore` (private planning files stay out of the repository).
- [x] Build specification and design moved into `docs/`, with the four reference screens.
- [x] Kiro configuration: steering files, custom agents, hooks, the add-a-city skill and workflow.
- [x] New York fixtures read from the live portal.
- [ ] Install the Kiro powers listed in build-spec section 17.6 (see "Needs you").
- [x] Pre-commit script (`.githooks/pre-commit`) and CI (`.github/workflows/ci.yml`) that run the same checks as the hooks.

## 2. Specs, in build order

Each spec gets `requirements.md`, `design.md` and `tasks.md`, approved before code. After each task: `pnpm verify` and an entry in `docs/kiro-log.md`.

| # | Spec | Covers | Status |
|---|---|---|---|
| 1 | `kit-core` | Shared model, mapping format, normaliser, summaries, freshness, questions, conformance, privacy check, New York reference city | `[x]` |
| 2 | `portal-adapters` | Socrata, CKAN and ArcGIS adapters, live driver, snapshots | `[x]` |
| 3 | `design-system` | Tokens, components, Storybook, accessibility checks | `[~]` Tasks 1 to 4, 5.1, 5.2, 8 to 13, 14.1 to 14.4, 16 and 18.1 (print layout) done. Task 6 review replaced for this run by "Needs you" (decision 013). |
| 4 | `kit-ui` | Shared screens and every screen state, sharing, print | `[~]` Deadline tasks 1 to 10 done. Task 15 done (timeline parts `timeline-years` and `timeline-history`). Tasks 12 to 14 done (saved places, sharing with the link-preview image, print). Task 17 done (offline notice on every screen, `offline.spec.ts` in both apps). Task 18 done (property KU2, static part). Task 11 done (Glossary screen at `/glossary/` in both apps, property KU12), not deployed. Tasks 16 and 19 on (glossary popover, AI, map, comparison, Spanish) stay planned or in progress. |
| 5 | `lease-check` | Application 1 on the live driver. Live URL: <https://main.d1fslx9m5womam.amplifyapp.com> | `[~]` Deadline tasks 1 to 8 done and live (deployment job 4) with New York and Chicago; live journeys 160 passed. Task 10 done (save, share and print: `/saved/`, `saved.spec.ts`, `share.spec.ts`, `print.spec.ts`), not deployed. Task 11 done (the "Reports by year" chart, `timeline.spec.ts`), not deployed. Task 12 done ("Ask the landlord": the questions of core's `questionsFor`, each linked to its records, `questions.spec.ts`, property LC1), not deployed. Task 9 and tasks 13 on stay planned or in progress. |
| 6 | `inspection-finder` | Application 2 on the live driver. Live URL: <https://main.d2hc4syzeeboag.amplifyapp.com> | `[~]` Deadline tasks 1 to 8 done and live (deployment job 4) with New York and Chicago; live journeys 166 passed. Task 9 done (the latest inspection result as the city published it, `latest.spec.ts`); not deployed yet, so the live app still lacks the card until the next `pnpm deploy:app inspection-finder`. Tasks 10 (serious violations, `serious.spec.ts`) and 11 (inspection history, `history.spec.ts`) done, not deployed. Task 14 done (saved, share and print: `/saved/`, `saved.spec.ts`, `share.spec.ts`, `print.spec.ts`), not deployed. Tasks 12, 13 and 15 on stay planned. |
| 7 | `add-a-city` | The repeatable add-a-city process with Kiro | `[~]` Spec written and approved under decision 013. Deadline tasks 1 to 7, 8.1 and 8.2 done: skill gap G1 fixed, Austin added under `cities/austin/` and offered by both local builds. Task 8.3 open: `pnpm verify` fails on a skeleton test that lists the cities by hand (see "Needs you"). Tasks 9 to 11 (skill and workflow formats, deployment profiles) stay planned. |
| 8 | `infrastructure` | AWS CDK stacks, environments, secrets | `[ ]` |
| 9 | `warehouse-ingest` | Nightly loading pipeline in Python | `[ ]` |
| 10 | `sql-models` | dbt models and the comparison statistic | `[ ]` |
| 11 | `search-and-geocode` | Address and business search | `[ ]` |
| 12 | `report-api` | The report API | `[ ]` |
| 13 | `ai-glossary` | Drafting glossary entries with AI for human review | `[ ]` |
| 14 | `ai-explain` | Grounded AI summaries and the checker | `[ ]` |
| 15 | `ai-evaluation` | Test set and model comparison | `[ ]` |
| 16 | `ai-ask` | "Ask about this building" agent | `[ ]` |
| 17 | `i18n` | English and Spanish | `[ ]` |
| 18 | `ops-monitoring` | Alarms, dashboards, synthetic checks | `[ ]` |
| 19 | `self-maintenance` | Nightly maintenance job and the maintainer dashboard (Kiro Crew app, separate repository) | `[ ]` |
| 20 | `deployment-profiles` | One deployment per organisation, proven in a second AWS account | `[ ]` |
| 21 | `kit-power` | The kit packaged as a Kiro power | `[ ]` |

Designs still to draw in the chosen look and show before building (design.md section 9): Inspection Finder screens, the map and its list, Glossary, Method and sources, Saved, every screen state, severity labels, the comparison card, search suggestions, Spanish layouts, print layout.

## 3. Cities

Each city follows build-spec section 19 and gets a log in `docs/deployments/<city>.md`.

- [x] New York City: housing violations, housing complaints and restaurant inspections pass conformance, glossary and privacy checks. The glossary still needs a person's review (see "Needs you").
- [~] Chicago: building violations and food inspections mapped, conformance, glossary and privacy checks pass (`docs/deployments/chicago.md`). The privacy-reviewer agent has reviewed `cities/chicago/`, and its findings are fixed by the Bugfix spec `mapping-empty-ids`: licence 0 now counts as no licence (`place.emptyIdValues`, decision 018), so its 843 rows no longer share one place; the trade name reads `aka_name`, then `dba_name`. Open: a person scans `aka_name` and `dba_name` across the whole dataset for person names; 14,835 building violations have no description and are rejected; 344 licences cover more than one address and their report shows the first one read. The 29 glossary entries are unreviewed drafts.
- [~] Austin: code complaints (`6wtj-zbtb`, `kind` `complaint`) and food inspection scores (`ecmv-9xxi`) mapped; conformance, glossary and privacy checks pass; the privacy-reviewer agent reviewed `cities/austin/`; snapshots saved; both apps list Austin in a local build (`docs/deployments/austin.md`). Not deployed. Open: the person reviews and skeleton gaps under "Needs you"; 9,883 complaint rows (12%) are rejected as `no-place`; the 3 glossary entries are unreviewed drafts.
- [ ] Boston (CKAN): building violations, food inspections. Resource IDs are verified, the food data is still updated, and kit-core reads Boston's date forms (C27).
- [ ] Detroit (ArcGIS): blight tickets, restaurant inspections. Services and layers are verified. The restaurant data is split across a layer and two tables, which needs a way to combine them. The blight layer is too slow for live reads by parcel or address (portal-adapters decision 21), so Detroit needs the warehouse for search and reads. Check its identifier columns for mixed letter case (decision 23).
- [ ] Further cities to reach eight to ten, chosen from the candidates in build-spec section 7.2.

## 4. Accounts and cloud

- [ ] Confirm the AWS account and region to use, and that Bedrock model access is enabled.
- [x] Two Amplify apps, one per application folder: static apps deployed from this machine (`docs/decisions/014`).
- [ ] Amazon Location Service key restricted to the apps' domains.
- [ ] A second AWS account to prove deployment profiles.
- [ ] Spending alarm in place.

## 5. Quality

- [ ] Unit, property, conformance, agreement, contract, end-to-end, accessibility, visual and load tests, as in build-spec section 16.
- [ ] Speed targets measured in CI.
- [ ] AI evaluation report comparing at least three models.
- [ ] Accessibility report, with every colour pair measured.

## 6. Documentation

- [ ] `README.md`: what it is, live links, both application folders, how to run, add a city and deploy, data sources and terms, licence.
- [~] `docs/kiro-log.md`, after every task.
- [ ] `docs/experiments.md`: one mapping built by plain chat and once with spec, steering and MCP.
- [~] `docs/deployments/<city>.md` for each city.
- [~] `docs/decisions/` for each significant choice.
- [ ] `docs/reports/`: data quality, AI evaluation, accessibility.
- [ ] `docs/architecture.md`, `docs/deploy.md`, `docs/runbook.md`, `docs/method.md`.

## 7. Hackathon submission

The rules and deadline are on <https://kiroween.devpost.com/rules>.

- [ ] Public GitHub repository with the MIT licence detected, all source and setup instructions, and `.kiro/` at the root.
- [ ] Exactly two application folders: `apps/lease-check` and `apps/inspection-finder`.
- [ ] A working link to each app, free and without login for judges, kept live through judging.
- [ ] Text description, in English.
- [ ] Demo video under three minutes, public on YouTube, with no third-party trademarks or copyrighted music.
- [ ] Kiro write-up covering: Kiro IDE, CLI, Web and Crew; custom agents; hooks; spec-driven development compared with vibe coding; steering; MCP; property-based testing; powers.
- [ ] Optional bonuses: blog post and social post, in the maintainer's own words.
