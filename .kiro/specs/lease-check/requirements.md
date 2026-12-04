# Requirements: lease-check

## Introduction

`lease-check` builds application 1, Lease Check, in `apps/lease-check`, on the live driver. It covers build-spec section 2.4: a renter looks up a building and sees its violations and complaints, how serious and how recent they are, and questions to ask before signing. The app is a static Next.js export deployed to its Amplify app (docs/decisions/014), and reads the city portals from the browser.

It delivers:

- the app folder, holding only configuration, routes and app wording (lead engineer's decision 2);
- the Lease Check composition of the `kit-ui` screens: Home with address search, the building report, Glossary, Method and sources, and Saved;
- the two report parts only Lease Check uses: questions to ask the landlord and the comparison with similar-size buildings;
- the English wording of the app, and its Spanish wording behind the `lang.es` switch;
- the deployment script and the deployment of the app;
- the end-to-end journeys of the app.

The screens, their states, sharing, print and the test harness belong to spec 4, `kit-ui`. The components belong to spec 3, `design-system`. The features whose service does not exist yet are built behind their switches and are requirements here, with their tasks after the deadline tasks: "Explain this building" (`ai.explain`, spec 14), "Ask about this building" (`ai.ask`, spec 16), the map (`map`, specs 8 and 11), the comparison (`comparison` and `warehouse`, specs 10 and 12) and Spanish (`lang.es`). For the deadline run every switch is off (docs/decisions/013), and the app does everything else in section 2.4 on the live driver.

Lease Check's Home and building report are the two screens docs/design.md designs. The reference images in `docs/design-reference/` are the measure of their look.

### Changes to other specs and to docs/build-spec.md that this spec makes

Approving this spec approves the changes below. They continue the numbering of the `kit-ui` changes (C37 to C44).

| # | Change | Why |
|---|---|---|
| C45 | `.kiro/steering/tech.md` gains `pnpm deploy:app <app>`, which runs `scripts/deploy-app.ts`: it builds the app, zips its `out/` folder and publishes it with the Amplify manual deployment of docs/decisions/014. It is not part of `pnpm verify` or CI. | Lead engineer's decision 10. The command must be listed with the other root commands. |
| C46 | The last bullet of build-spec section 9.1 reads: "It has no comparison statistic, which needs `place_stats` from the warehouse (section 9.6). With the `warehouse` switch or the `comparison` switch off, Lease Check hides the comparison." | Lead engineer's decision 7: the comparison is behind both switches, consistent with section 14.3 and portal-adapters decision 13. |

The maintainer approves this spec as a whole, including the decisions recorded in design.md.

## Glossary

- **Renter:** the user of build-spec 2.3 who checks a building before signing a lease.
- **Building report:** the kit-ui Report screen as Lease Check composes it.
- **Question:** one of core's `Question` values (`questionsFor`, decision 002): a rule ID, its numbers and the IDs of the records behind it.
- **Comparison:** the figure for a building beside the typical figure of similar-size buildings in the same city (build-spec 9.6), shown by the design-system `ComparisonCard`.
- **Deployment:** publishing the app's static build to its Amplify app with the manual deployment of decision 014.
- **Reference image:** one of `docs/design-reference/home-{light,dark}.png` and `report-{light,dark}.png`.

Other terms are those of the `kit-ui` glossary.

## Requirements

### Requirement 1: App folder

**User Story:** As a developer, I want the Lease Check folder to hold only what makes it Lease Check, so that the shared code is written once.

#### Acceptance Criteria

1. THE SYSTEM SHALL hold in `apps/lease-check` only `app/layout.tsx`, `app/page.tsx`, `app/report/page.tsx`, `app/method/page.tsx`, `app/glossary/page.tsx`, `app/saved/page.tsx`, `app.config.ts`, `messages/en.ts`, `messages/es.ts`, `next.config.ts`, `postcss.config.mjs`, `package.json`, `tsconfig.json`, and the files Next.js generates that the repository ignores.
2. THE SYSTEM SHALL build the app with Next.js 15.5.29 and the app router as a static export (`output: "export"`), writing `apps/lease-check/out/`.
3. THE SYSTEM SHALL make each route file one call of a `kit-ui` screen with the app's configuration, wording and city bundles.
4. THE SYSTEM SHALL contain no copy of shared code in the app folder.

### Requirement 2: Configuration

**User Story:** As a developer forking the kit, I want Lease Check's settings in one file.

#### Acceptance Criteria

1. THE SYSTEM SHALL configure Lease Check in `app.config.ts` with the app key `lease-check`, the place kind `building`, its public address, the address of Inspection Finder for the footer link, the feature switches and the parts of the building report in order.
2. THE SYSTEM SHALL set every feature switch to off for the deadline run.
3. THE SYSTEM SHALL validate the configuration with the kit-ui schema when the app is built, and SHALL fail the build when it is invalid.

### Requirement 3: Cities and datasets

**User Story:** As a renter, I want to choose my city, and as a developer, I want a new city to appear when its files are added.

#### Acceptance Criteria

1. THE SYSTEM SHALL offer every city whose `city.json` lists `lease-check` in `apps`, and no other.
2. THE SYSTEM SHALL read, for each city, only the datasets whose mapping `app` is `lease-check`.
3. WHEN a city's files are added under `cities/` and the app is rebuilt and deployed, THE SYSTEM SHALL offer that city with no change in `apps/lease-check` or `skeleton/`.
4. THE SYSTEM SHALL offer New York City and Chicago for the deadline run, from their files under `cities/` (decision 013).

### Requirement 4: Search by address with suggestions

**User Story:** As a renter, I want to type an address and pick the right building from suggestions.

#### Acceptance Criteria

1. THE SYSTEM SHALL show on Home the Lease Check top bar, the home drawing, the headline "See a building's bones before you sign.", the intro "Type an address and see what the city has on record, in plain words.", the search card with the label "Address", the placeholder "Start typing an address" and the button "Check building", the link to Method and sources, and the footer link "Checking a restaurant instead? Open Inspection Finder".
2. WHEN the renter types an address, THE SYSTEM SHALL suggest buildings with their address and locality, from the city's housing datasets.
3. WHEN the renter chooses a suggestion or a result, THE SYSTEM SHALL open the building report at its report address.
4. WHEN the renter submits an address, THE SYSTEM SHALL list the matching buildings under "Buildings that match".

### Requirement 5: Building report

**User Story:** As a renter, I want a building's record in plain words, with how serious and how recent each record is.

#### Acceptance Criteria

1. THE SYSTEM SHALL show the building report with the title "Building check", the address card, the plain sentence and its counts, the timeline, the open records, the full record list with filters, the map where its switch is on, the questions, the comparison where its switches are on, and the sources, in that order, with the AI panel and Ask after the counts where their switches are on.
2. WHEN a renter selects a building, THE SYSTEM SHALL show its address, the freshness badge, the number of open and closed records by severity with the city's own labels, the most recent record date and the time the data was loaded.
3. THE SYSTEM SHALL write the plain sentence as "{count} things are still open here.", "1 thing is still open here." or "Nothing on record is still open here.", and the supporting sentence with the number of closed records and the month of the most recent record.
4. THE SYSTEM SHALL show the timeline as the "Reports by year" chart.
5. THE SYSTEM SHALL show the open records under "What is still open", newest first, then "See all {count} reports", and the full list under "All records" with the filters for status, record kind and severity.
6. THE SYSTEM SHALL link every record, violation or complaint, to its official record.
7. THE SYSTEM SHALL show violations and complaints of the same building together whenever their datasets share the building's identifier.

### Requirement 6: Plain-language explanations

**User Story:** As a renter, I want a plain explanation of each violation type.

#### Acceptance Criteria

1. WHERE a reviewed glossary entry exists for a record's category, THE SYSTEM SHALL offer its plain explanation beside the record and use it as the record's title.
2. THE SYSTEM SHALL list every reviewed explanation of the chosen city on the Glossary screen at `/glossary/`.
3. THE SYSTEM SHALL show no glossary entry that is not reviewed.

### Requirement 7: Explain this building

**User Story:** As a renter, I want an optional AI summary of the building where every sentence links to its records.

#### Acceptance Criteria

1. WHILE the `ai.explain` switch is off, THE SYSTEM SHALL show no AI panel and make no AI request.
2. WHERE the `ai.explain` switch is on, THE SYSTEM SHALL show "Explain this building" as the AI panel of kit-ui requirement 19, after the counts.
3. THE SYSTEM SHALL link every sentence of the summary to the records behind it, and SHALL show the standard summary when the checker rejects a reply.

### Requirement 8: Ask about this building

**User Story:** As a renter, I want to ask a question and get an answer only from this building's records.

#### Acceptance Criteria

1. WHILE the `ai.ask` switch is off, THE SYSTEM SHALL show no question field and make no request for it.
2. WHERE the `ai.ask` switch is on, THE SYSTEM SHALL offer "Ask about this building" as kit-ui requirement 20 describes, answered only from this building's records.
3. WHEN the records do not answer a question, THE SYSTEM SHALL answer "I can't tell from these records."

### Requirement 9: Questions to ask the landlord

**User Story:** As a renter, I want questions to ask before I sign, drawn from the records.

#### Acceptance Criteria

1. WHEN the report holds questions, THE SYSTEM SHALL show them under "Ask the landlord" as a numbered list, in the order `questionsFor` gives them.
2. THE SYSTEM SHALL word each question from the app's wording for its rule ID, with its numbers, so that the same records always give the same questions.
3. THE SYSTEM SHALL link each question to exactly the records behind it (property LC1).
4. THE SYSTEM SHALL word every question as a question to ask, and SHALL never judge, describe or address an owner or landlord in it.
5. WHEN the report holds no questions, THE SYSTEM SHALL show no questions card.

### Requirement 10: Comparison with similar-size buildings

**User Story:** As a renter, I want to see how a building compares with similar-size buildings in the same city, with the method shown.

#### Acceptance Criteria

1. WHILE the `comparison` switch or the `warehouse` switch is off, THE SYSTEM SHALL hide the comparison and make no request for it.
2. WHERE a city publishes no unit counts, THE SYSTEM SHALL omit the comparison statistic.
3. WHERE both switches are on and the warehouse supplies a comparison for the building, THE SYSTEM SHALL show the comparison card with a link to how it is worked out (property LC2).
4. THE SYSTEM SHALL compare a building only with buildings in its own city, and SHALL show no rank or score.

### Requirement 11: Save, share and print

**User Story:** As a renter comparing flats, I want to save buildings in this browser, send a report to someone and print it.

#### Acceptance Criteria

1. THE SYSTEM SHALL let the renter save a building from its report and see saved buildings on the Saved screen at `/saved/`, kept in this browser only.
2. THE SYSTEM SHALL let the renter share the report's address from the share button in the report's top bar.
3. THE SYSTEM SHALL let the renter print a clean report with every record and every source address written out.

### Requirement 12: English and Spanish

**User Story:** As a Spanish-speaking renter, I want Lease Check in Spanish.

#### Acceptance Criteria

1. THE SYSTEM SHALL hold the app's wording in `messages/en.ts` and `messages/es.ts` with the same keys and placeholders (property LC3).
2. WHILE the `lang.es` switch is off, THE SYSTEM SHALL show the English wording only.
3. WHERE the `lang.es` switch is on, THE SYSTEM SHALL show every Lease Check page in Spanish at its Spanish address, with the Spanish wording marked for human review until a reviewer's role is recorded for it.

### Requirement 13: App wording

**User Story:** As a renter, I want short, plain words that say what the city recorded.

#### Acceptance Criteria

1. THE SYSTEM SHALL follow `.kiro/steering/plain-language.md` in every string of the app's wording.
2. THE SYSTEM SHALL name the New York datasets "Housing violations" and "Housing complaints", and SHALL leave other datasets to kit-ui's name built from the city and the record kind until the app names them.
3. THE SYSTEM SHALL give every question rule of decision 002 its wording in both catalogues (property LC3).
4. THE SYSTEM SHALL pass the app's wording through the `plain-language-reviewer` agent before the task that writes it is closed.

### Requirement 14: The approved look

**User Story:** As the maintainer, I want Lease Check to look like the screens I approved.

#### Acceptance Criteria

1. THE SYSTEM SHALL show Home and the building report as docs/design.md sections 7.1 and 7.2 lay them out, in both themes, at phone and desktop width.
2. THE SYSTEM SHALL compare Home and the building report, built with recorded data, side by side with the reference images at 390 CSS pixels wide in the light and the dark theme, and SHALL fix every visible difference that the recorded content, the switched-off parts and the "Sample data" pill of the mock-up do not explain.
3. THE SYSTEM SHALL record each remaining difference and its reason in the Kiro log entry of the task that compares them.
4. THE SYSTEM SHALL build the Glossary, Method and sources, and Saved screens and every state in the approved look, and list them in PLAN.md under "Needs you" (decision 013).

### Requirement 15: Deployment

**User Story:** As the maintainer, I want one command that publishes Lease Check, so that the public address shows the checked build.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `pnpm deploy:app lease-check`, which builds the app, zips the contents of `out/` and publishes the zip to the Lease Check Amplify app's `main` branch with the manual deployment of decision 014.
2. THE SYSTEM SHALL deploy only a build for which `pnpm verify` has passed.
3. THE SYSTEM SHALL write no account identifier, key or token into the repository, the console output or the Kiro log.
4. WHEN a deployment ends, THE SYSTEM SHALL check that Home, a report address and the Method and sources page answer at the public address, and report the job's result.
5. IF any step fails, THEN THE SYSTEM SHALL stop, name the step, and leave the previous deployment live.
6. THE SYSTEM SHALL serve the app at <https://main.d1fslx9m5womam.amplifyapp.com>, free and with no sign-in.

### Requirement 16: End-to-end journeys

**User Story:** As a contributor, I want every Lease Check journey checked on the real build after every task, and on the live app on request.

#### Acceptance Criteria

1. THE SYSTEM SHALL test, on the static build with recorded responses: picking a city, typing an address, choosing a suggestion, submitting a search, and opening a building report.
2. THE SYSTEM SHALL test that the report shows the open and closed counts by severity, the most recent record date, the record list with a link to the official record for every record, and the freshness date, and that the counts equal the records listed.
3. THE SYSTEM SHALL test the loading, no-records-found, incomplete, portal-not-responding, snapshot, stale-data, offline and link-not-found states.
4. THE SYSTEM SHALL test the footer disclaimer and the city's disclaimer and terms on Home, the report and Method and sources.
5. THE SYSTEM SHALL test every journey in both themes at phone and desktop size with axe and no violation.
6. THE SYSTEM SHALL run the journeys whose assertions hold on any data against the public address with `pnpm test:e2e:live`, after each deployment.
