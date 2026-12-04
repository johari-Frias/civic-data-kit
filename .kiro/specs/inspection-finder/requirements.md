# Requirements: inspection-finder

## Introduction

`inspection-finder` builds application 2, Inspection Finder, in `apps/inspection-finder`, on the live driver. It covers build-spec section 2.5: a diner looks up a restaurant and sees its latest inspection result, serious violations and history. The app is a static Next.js export deployed to its Amplify app (docs/decisions/014), and reads the city portals from the browser.

It delivers:

- the app folder, holding only configuration, routes and app wording (lead engineer's decision 2);
- the Inspection Finder composition of the `kit-ui` screens: Home with search by business name or address, the business report, Glossary, Method and sources, and Saved;
- the report parts only Inspection Finder uses: the latest inspection result as the city publishes it, the serious violations, and the inspection history timeline;
- "near me" with a list and a map;
- the English wording of the app, and its Spanish wording behind the `lang.es` switch;
- the deployment of the app with `scripts/deploy-app.ts`;
- the end-to-end journeys of the app.

The screens, their states, sharing, print and the test harness belong to spec 4, `kit-ui`. The components belong to spec 3, `design-system`. The deployment script is written in spec 5, `lease-check`. Features whose data or service does not exist yet are built behind their switches, or behind the driver capability they need, and are requirements here with their tasks after the deadline tasks: "Explain this record" (`ai.explain`, spec 14), the map (`map`, specs 8 and 11), "near me" (the nearby search of spec 11, `search-and-geocode`, portal-adapters decision 11) and Spanish (`lang.es`). For the deadline run every switch is off (docs/decisions/013), and the app does everything else in section 2.5 on the live driver.

No Inspection Finder screen is designed in docs/design.md. Every screen is built in the approved look from the design-system tokens and components, and listed in PLAN.md under "Needs you" for the owner's later review (decision 013).

Saving businesses in the browser is not in build-spec 2.5. The Saved screen is one of the shared screens of build-spec 12.2 that each app composes, and lead engineer's decision 2 gives each app a Saved route, so Inspection Finder includes it (requirement 13).

### Changes to other specs that this spec makes

Approving this spec approves the change below. It continues the numbering of the `lease-check` changes (C45 and C46).

| # | Change | Why |
|---|---|---|
| C47 | The design-system `LatestInspectionCard` takes the latest inspection instead of one record: `{ inspection: { eventDate, results, grades, sourceUrl }, freshness }`, where `results` and `grades` are the distinct values the city published for that date, in the order of the records. It shows every result and every grade exactly as published, and a story covers more than one result. This changes design-system requirement 12.4, its design ("Summary cards" and the inventory) and N4. | A city can publish several records for one inspection date, and the card must show what the city published without picking one value (build-spec 2.5, "as the city publishes it"). |

The maintainer approves this spec as a whole, including the decisions recorded in design.md.

## Glossary

- **Diner:** the user of build-spec 2.3 who checks a restaurant's inspection record.
- **Business report:** the kit-ui Report screen as Inspection Finder composes it.
- **Inspection:** the records of one business with the same event date. The inspection's result and grade are the `result` and `grade` values the city published on those records.
- **Latest inspection:** the inspection with the most recent event date.
- **Serious violation:** a record whose shared severity is `high`, shown with the city's own label.
- **Near me:** a search for businesses near the diner's location, given by the browser only after the diner asks.

Other terms are those of the `kit-ui` glossary.

## Requirements

### Requirement 1: App folder

**User Story:** As a developer, I want the Inspection Finder folder to hold only what makes it Inspection Finder.

#### Acceptance Criteria

1. THE SYSTEM SHALL hold in `apps/inspection-finder` only `app/layout.tsx`, `app/page.tsx`, `app/report/page.tsx`, `app/method/page.tsx`, `app/glossary/page.tsx`, `app/saved/page.tsx`, `app.config.ts`, `messages/en.ts`, `messages/es.ts`, `next.config.ts`, `postcss.config.mjs`, `package.json`, `tsconfig.json`, and the files Next.js generates that the repository ignores.
2. THE SYSTEM SHALL build the app with Next.js 15.5.29 and the app router as a static export (`output: "export"`), writing `apps/inspection-finder/out/`, with the same settings as Lease Check.
3. THE SYSTEM SHALL make each route file one call of a `kit-ui` screen with the app's configuration, wording and city bundles.
4. THE SYSTEM SHALL contain no copy of shared code in the app folder.

### Requirement 2: Configuration

**User Story:** As a developer forking the kit, I want Inspection Finder's settings in one file.

#### Acceptance Criteria

1. THE SYSTEM SHALL configure Inspection Finder in `app.config.ts` with the app key `inspection-finder`, the place kind `business`, its public address, the address of Lease Check for the footer link, the feature switches and the parts of the business report in order.
2. THE SYSTEM SHALL set every feature switch to off for the deadline run.
3. THE SYSTEM SHALL validate the configuration with the kit-ui schema when the app is built, and SHALL fail the build when it is invalid.

### Requirement 3: Cities and datasets

**User Story:** As a diner, I want to choose my city, and as a developer, I want a new city to appear when its files are added.

#### Acceptance Criteria

1. THE SYSTEM SHALL offer every city whose `city.json` lists `inspection-finder` in `apps`, and no other.
2. THE SYSTEM SHALL read, for each city, only the datasets whose mapping `app` is `inspection-finder`.
3. WHEN a city's files are added under `cities/` and the app is rebuilt and deployed, THE SYSTEM SHALL offer that city with no change in `apps/inspection-finder` or `skeleton/`.
4. THE SYSTEM SHALL offer New York City and Chicago for the deadline run, from their files under `cities/` (decision 013).

### Requirement 4: Search by business name or address

**User Story:** As a diner, I want to type a restaurant's name or its address and pick the right one.

#### Acceptance Criteria

1. THE SYSTEM SHALL show on Home the Inspection Finder top bar, the home drawing, the app's headline and one-line explanation, the search card with the label "Business name or address" and the button "Check inspections", the link to Method and sources, and the footer link "Checking a building before you rent? Open Lease Check".
2. WHEN the diner types a business name or an address, THE SYSTEM SHALL suggest businesses with their trade name above their address, from the city's inspection datasets.
3. WHEN the diner chooses a suggestion or a result, THE SYSTEM SHALL open the business report at its report address.
4. WHEN the diner submits the search, THE SYSTEM SHALL list the matching businesses under "Places that match", each with its trade name and address.

### Requirement 5: Near me

**User Story:** As a diner out for the evening, I want the inspected places near me, in a list and on a map.

#### Acceptance Criteria

1. WHERE the data driver offers a search by location, THE SYSTEM SHALL offer a "Near me" button on Home, and otherwise SHALL show no such button.
2. WHEN the diner chooses "Near me", THE SYSTEM SHALL ask the browser for the location then and only then, and SHALL never store the location or put it in an address.
3. WHEN the location is given, THE SYSTEM SHALL list the businesses near it, nearest first, each with its trade name, address, distance and a link to its report.
4. WHERE the `map` switch is on, THE SYSTEM SHALL show the same businesses on a map beside the list, and the list SHALL carry everything the map shows.
5. IF the diner refuses the location, or the browser cannot give it, THEN THE SYSTEM SHALL say so in plain words and keep the search by name or address working.
6. WHEN no business is found near the location, THE SYSTEM SHALL say that no places were found there and offer the search by name or address.

### Requirement 6: Business report

**User Story:** As a diner, I want a restaurant's inspection record on one page, plain words first.

#### Acceptance Criteria

1. THE SYSTEM SHALL show the business report with the title "Inspection check", the address card with the trade name and address, the latest inspection, the plain sentence and its counts, the serious violations, the inspection history, the full record list with filters and the sources, in that order, with the AI panel after the counts where its switch is on.
2. WHEN a diner selects a business, THE SYSTEM SHALL show the number of open and closed records, the number with any other status, the most recent record date, the freshness badge and the time the data was loaded.
3. THE SYSTEM SHALL write the plain sentence as "The city has {count} inspection records for this place." and the supporting sentence with the date of the most recent inspection.
4. THE SYSTEM SHALL show the full record list under "All records" with the filters for status, record kind and severity.
5. THE SYSTEM SHALL link every record to its official record.

### Requirement 7: Latest inspection result

**User Story:** As a diner, I want the latest inspection result exactly as the city published it.

#### Acceptance Criteria

1. THE SYSTEM SHALL show the date of the latest inspection, and every result and grade the city published on that date's records, unchanged and in the order of the records (property IF1).
2. THE SYSTEM SHALL introduce the result with "Result as the city published it:" and show the grade with "Grade: {grade}" only where the city published one.
3. THE SYSTEM SHALL link the latest inspection to its official record.
4. THE SYSTEM SHALL never turn a result or a grade into a score, a rank or a judgement of the business.

### Requirement 8: Serious violations

**User Story:** As a diner, I want to see the violations the city marked as serious.

#### Acceptance Criteria

1. THE SYSTEM SHALL list under "Serious violations" exactly the records whose shared severity is high, newest first, each with its date, the city's own label, the official wording and the link to its official record (property IF2).
2. WHEN the report is complete and holds no serious violation, THE SYSTEM SHALL say that none of these records are marked as serious by the city.
3. WHEN the report is not complete, THE SYSTEM SHALL NOT say that there are no serious violations.
4. THE SYSTEM SHALL show each city's own label beside the shared severity, and SHALL never compare severity across cities.

### Requirement 9: Inspection history timeline

**User Story:** As a diner, I want to see the business's past inspections in order.

#### Acceptance Criteria

1. THE SYSTEM SHALL show under "Inspection history" one item per inspection, newest first, each with its date, the results and grades the city published, the number of records that date, and the link to the official record (property IF3).
2. THE SYSTEM SHALL give the timeline screen-reader text as an ordered list of dated items.

### Requirement 10: Glossary links

**User Story:** As a diner, I want to understand what a violation code means where I read it.

#### Acceptance Criteria

1. WHERE a reviewed glossary entry exists for a record's category, THE SYSTEM SHALL offer its plain explanation beside the record and use it as the record's title.
2. THE SYSTEM SHALL link from the business report to the Glossary screen at `/glossary/`, which lists every reviewed explanation of the chosen city.
3. THE SYSTEM SHALL show no glossary entry that is not reviewed.

### Requirement 11: Explain this record

**User Story:** As a diner, I want an optional AI summary of the record with the same grounding rules as Lease Check.

#### Acceptance Criteria

1. WHILE the `ai.explain` switch is off, THE SYSTEM SHALL show no AI panel and make no AI request.
2. WHERE the `ai.explain` switch is on, THE SYSTEM SHALL show "Explain this record" as the AI panel of kit-ui requirement 19, after the counts.
3. THE SYSTEM SHALL link every sentence of the summary to the records behind it, and SHALL show the standard summary when the checker rejects a reply.

### Requirement 12: Share and print

**User Story:** As a diner, I want to send a report to a friend and print it.

#### Acceptance Criteria

1. THE SYSTEM SHALL let the diner share the report's address from the share button in the report's top bar.
2. THE SYSTEM SHALL let the diner print a clean report with every record and every source address written out.

### Requirement 13: Saved places

**User Story:** As a diner, I want to keep the places I check in this browser.

#### Acceptance Criteria

1. THE SYSTEM SHALL let the diner save a business from its report and see saved businesses on the Saved screen at `/saved/`, kept in this browser only, separately from Lease Check's.

### Requirement 14: English and Spanish

**User Story:** As a Spanish-speaking diner, I want Inspection Finder in Spanish.

#### Acceptance Criteria

1. THE SYSTEM SHALL hold the app's wording in `messages/en.ts` and `messages/es.ts` with the same keys and placeholders (property IF5).
2. WHILE the `lang.es` switch is off, THE SYSTEM SHALL show the English wording only.
3. WHERE the `lang.es` switch is on, THE SYSTEM SHALL show every Inspection Finder page in Spanish at its Spanish address, with the Spanish wording marked for human review until a reviewer's role is recorded for it.

### Requirement 15: App wording

**User Story:** As a diner, I want short, plain words that say what the inspectors recorded.

#### Acceptance Criteria

1. THE SYSTEM SHALL follow `.kiro/steering/plain-language.md` in every string of the app's wording, and SHALL say what the city recorded, never what a business is like.
2. THE SYSTEM SHALL name the New York dataset "Restaurant inspections", and SHALL leave other datasets to kit-ui's name built from the city and the record kind until the app names them.
3. THE SYSTEM SHALL show business trade names as the city published them, and SHALL show no name of a person.
4. THE SYSTEM SHALL pass the app's wording through the `plain-language-reviewer` agent before the task that writes it is closed.

### Requirement 16: The approved look

**User Story:** As the maintainer, I want Inspection Finder to look like Lease Check, so that both apps are one family.

#### Acceptance Criteria

1. THE SYSTEM SHALL build Home and the business report from the layout of the designed Lease Check screens, with the same top bars, cards, spacing and footer, in both themes, at phone and desktop width.
2. THE SYSTEM SHALL build every Inspection Finder screen, part and state from the design-system tokens and components only.
3. THE SYSTEM SHALL list every Inspection Finder screen and part in PLAN.md under "Needs you" for the owner's review, with its screenshots in both themes at 390 CSS pixels wide (decision 013).

### Requirement 17: Deployment

**User Story:** As the maintainer, I want one command that publishes Inspection Finder.

#### Acceptance Criteria

1. THE SYSTEM SHALL publish the app with `pnpm deploy:app inspection-finder` to the Inspection Finder Amplify app's `main` branch, only for a build for which `pnpm verify` has passed.
2. WHEN a deployment ends, THE SYSTEM SHALL check that Home, a report address and the Method and sources page answer at the public address, and report the job's result.
3. THE SYSTEM SHALL serve the app at <https://main.d2hc4syzeeboag.amplifyapp.com>, free and with no sign-in.

### Requirement 18: End-to-end journeys

**User Story:** As a contributor, I want every Inspection Finder journey checked on the real build after every task, and on the live app on request.

#### Acceptance Criteria

1. THE SYSTEM SHALL test, on the static build with recorded responses: picking a city, typing a business name, typing an address, choosing a suggestion, submitting a search, and opening a business report.
2. THE SYSTEM SHALL test that the report shows the open, closed and other counts, the most recent record date, the record list with a link to the official record for every record, and the freshness date, and that the counts equal the records listed.
3. THE SYSTEM SHALL test the loading, no-records-found, incomplete, portal-not-responding, snapshot, stale-data, offline and link-not-found states.
4. THE SYSTEM SHALL test the footer disclaimer and the city's disclaimer and terms on Home, the report and Method and sources.
5. THE SYSTEM SHALL test every journey in both themes at phone and desktop size with axe and no violation.
6. THE SYSTEM SHALL run the journeys whose assertions hold on any data against the public address with `pnpm test:e2e:live`, after each deployment.
7. THE SYSTEM SHALL test that every portal request reads a dataset whose mapping `app` is `inspection-finder` (property IF4).
