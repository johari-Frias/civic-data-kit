# Requirements: kit-ui

## Introduction

`kit-ui` builds the five shared screens of build-spec section 12.2 in `skeleton/ui/src/screens/`, as part of the package `@civic-data-kit/ui`: Home, Report, Glossary, Method and sources, and Saved. It covers build-spec sections 12.2 (shared screens), 12.3 (states every screen must handle), 12.4 (accessibility, for screens), 12.5 (languages), 12.6 (wording) and 12.7 (sharing and print). The screens are composed from the `design-system` components and read city data through the live driver of `portal-adapters` (build-spec 9.1).

It delivers:

- the screens and every screen part named in build-spec 12.2, composed by each app from its own configuration and wording;
- the way an app reads its cities at build time and hands them to the live driver in the browser, so that adding a city is adding files under `cities/` and rebuilding;
- the report address that carries a place to the report page, including the column values of an `addr:` place (portal-adapters decision 12);
- every state of build-spec 12.3 on every screen that can reach it;
- the feature switches of build-spec 14.3 as they apply to screens: with every switch off, both apps work fully on the live driver, and a part behind a switch that is off is not rendered and makes no request;
- sharing, saving in the browser and a clean printed report;
- the end-to-end test harness that both app specs use: a static build served locally, city portals replaced by recorded responses, and a separate command that runs the same journeys against a deployed app and the real portals.

The apps themselves, their wording and the parts only one app uses belong to spec 5 (`lease-check`) and spec 6 (`inspection-finder`). The components belong to spec 3 (`design-system`). Message review workflows beyond the strings the screens show belong to spec 17 (`i18n`). The services behind the switched-off features belong to their own specs: the warehouse driver and the report API (specs 9 to 12), the AI summary and its checker (spec 14), the question-answering agent (spec 16), the map style from Amazon Location Service (specs 8 and 11) and the comparison statistic (spec 10). This spec builds the screen side of each, behind its switch.

The deadline run (docs/decisions/013) ships both apps on the live driver with every switch off. Under that decision, screens and states that docs/design.md does not design are built in the approved look from the design-system tokens and components, and listed in PLAN.md under "Needs you" for the owner's later review (design.md "Screen designs"). Nothing in build-spec sections 12.2 to 12.7 is removed: the tasks the deadline does not need stay planned in tasks.md.

The design depends on facts read from official documentation on 2026-12-04. Each is listed with its source and the time it was checked under "Verified facts" in design.md.

### Changes to other specs and to docs/build-spec.md that this spec makes

Approving this spec approves the changes below. They continue the numbering of the `design-system` changes (C28 to C36). The task that writes each one is named in tasks.md.

| # | Change | Why |
|---|---|---|
| C37 | Shared screens live in `skeleton/ui/src/screens/`. Files there may import the browser-safe main entry of `@civic-data-kit/adapters`. No file in `skeleton/ui/src` imports `@civic-data-kit/adapters/node` or `@civic-data-kit/core/cities`, and files in `skeleton/ui/src/components/` still import nothing from `@civic-data-kit/adapters`. `@civic-data-kit/ui` gains `@civic-data-kit/adapters` (`workspace:*`) as a dependency. This changes design-system requirement 1.4, its design ("Files" and "Testing strategy", boundaries) and the boundary test of its task 1.2. | Lead engineer's decision of 3 December 2026: build-spec 3.2 puts the shared screens in `skeleton/ui`, and screens call the live driver. Components stay free of data access. |
| C38 | `@civic-data-kit/ui` gains two exports: `./server` (`skeleton/ui/server/index.ts`, outside `src`), a Node-only reader of an app's cities in `cities/` at build time, and `./app.css` (`src/app.css`), the one stylesheet an app imports, which imports Tailwind CSS and the kit's styles. This adds two entries to the exports of design-system requirement 1.1. | Route files must stay thin (lead engineer's decision 3), and the code that reads city files is shared by both apps, so it belongs in the skeleton. The reader sits outside `src`, so the browser-safe boundary of C37 still holds for everything a page loads. App folders hold no stylesheet of their own (decision 2). |
| C39 | Screens navigate with plain links that load the next page. kit-ui does not set React Aria's `RouterProvider`. This changes the sentence in design-system design "Files" that says kit-ui sets it. | Each page of a static export is its own HTML file (decision 014), screens may not import `next/*` (design-system requirement 1.4), and a full page load gives each report a fresh driver and a correct document title with no client router. |
| C40 | The `skeleton/ui` catalogues gain the strings the screens show on their own, under keys that start with `screen.`, with the same parity tests, plural forms and Spanish review marks as the component strings. This extends design-system requirement 6.1 from components to screens. | Screens are part of `skeleton/ui`. App text still arrives from the app's own catalogue (design-system open question 5). |
| C41 | Build-spec section 12.7 gains: "While the apps are static exports (docs/decisions/014), report addresses are `/report/?city={key}&place={placeId}`, with `&m={match}` for `addr:` places, and every page carries the app's description and preview image. Report pages with a description and preview image of their own place need server rendering and are built with the Git-connected Amplify app of the `infrastructure` spec." | Decision 014 records that a static export cannot render a page for each place. The requirement stays; this says when each part is met. |
| C42 | `.kiro/steering/tech.md` gains `pnpm test:e2e` (builds both apps and runs the end-to-end journeys on the static builds with recorded portal responses), `pnpm test:e2e:live <url>` (the same journeys against a deployed app and the real portals, not part of `pnpm verify` or CI) and `pnpm test:e2e:record` (records the portal responses the journeys use). `pnpm verify` also runs `pnpm test:e2e`, after `pnpm test:ui`. | Lead engineer's decision 9. Build-spec 16.1 asks for end-to-end tests of both apps, and 16.4 asks for the relevant tests to pass on every task. |
| C43 | `pnpm check:privacy` also checks the recorded portal responses under `skeleton/ui/e2e/recordings/`, with the checks it applies to the adapter fixtures: every recording names a mapping, holds no blocked field and no email address, and carries no token. This changes the privacy check of the `kit-core` spec (`scripts/privacy.ts`). | The recordings are real city data saved in the repository, so the same protection must cover them (operating rule 5, build-spec 15). |
| C44 | The design-system `RecordRow` shows the `GlossaryPopover` trigger ("What this means") after the official wording line when the row's glossary entry is reviewed, and nothing otherwise. This adds a line to the record row of design-system design "Records" and its stories. | Build-spec 2.4 asks for a plain-language explanation of each violation type and 2.5 for glossary links on the business report. The record row is where a user reads the type, and the row has no slot for the popover today. |

The maintainer approves this spec as a whole, including the decisions recorded in design.md.

## Glossary

- **Screen:** one of the five shared screens of build-spec 12.2, a client component in `skeleton/ui/src/screens/`.
- **Screen part:** a block of a screen, such as the address card, the record list or the AI panel.
- **Route:** a page file in an app folder (`apps/<app>/app/**/page.tsx`) that renders one screen with the app's configuration and wording.
- **App configuration:** the object in `apps/<app>/app.config.ts` that names the app, its feature switches and its links.
- **App wording:** the app's English and Spanish catalogues in `apps/<app>/messages/`.
- **Feature switch:** one of `warehouse`, `ai.explain`, `ai.ask`, `map`, `comparison` and `lang.es` (build-spec 14.3).
- **City bundle:** the JSON an app reads at build time for each of its cities: the city file, the mappings of the app's datasets, the reviewed glossary entries for them and their snapshots.
- **Live driver:** the data driver of build-spec 9.1 and portal-adapters, created in the browser with `createLiveDriver`.
- **Report address:** the address of a report page, `/report/?city={key}&place={placeId}`, with `&m={match}` for an `addr:` place.
- **Match:** the column values of a search hit that select an `addr:` place's rows in each dataset (`PlaceHit.match`).
- **Complete report:** a report whose `complete` is true: every dataset of the app covers the place, and none was read by an address spelling (portal-adapters decision 22).
- **Snapshot mode:** a dataset served from its newest snapshot because the portal did not answer (`DatasetState.read` is `snapshot`).
- **Stale:** a dataset older than its freshness threshold (`DatasetState.stale`).
- **Static build:** the `out/` folder that `next build` writes for an app with `output: "export"`.
- **Recorded responses:** portal responses recorded from the real portals and replayed to the browser in tests.
- **Journey:** one end-to-end test path through an app, such as searching for an address and opening its report.
- **Undesigned screen:** a screen or state that docs/design.md does not design, built in the approved look and listed for the owner's review (decision 013).

## Requirements

### Requirement 1: Screens in the skeleton

**User Story:** As a developer, I want the shared screens written once in the skeleton, so that both apps use the same screens and app folders stay small.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide the Home, Report, Glossary, Method and sources, and Saved screens in `skeleton/ui/src/screens/`, exported from `@civic-data-kit/ui`.
2. THE SYSTEM SHALL compose every screen from the `design-system` components and tokens, and SHALL use no colour value outside `tokens.css` (design-system property DS1).
3. THE SYSTEM SHALL import into `skeleton/ui/src/screens/` only the browser-safe main entry of `@civic-data-kit/adapters`, and SHALL import nothing from `@civic-data-kit/adapters` into `skeleton/ui/src/components/` (C37).
4. THE SYSTEM SHALL import no `next/*` module, no Node.js API, no `@civic-data-kit/adapters/node` and no `@civic-data-kit/core/cities` anywhere in `skeleton/ui/src`.
5. THE SYSTEM SHALL let each app compose a screen with its own configuration and wording only, so that an app folder holds configuration, routes and app wording and no copy of shared code.
6. THE SYSTEM SHALL render each route as a call to one screen with the app's configuration, wording and city bundles, with no other logic in the route file.

### Requirement 2: App configuration and feature switches

**User Story:** As a developer forking the kit, I want one small configuration file per app, so that I can turn features on when their services exist.

#### Acceptance Criteria

1. THE SYSTEM SHALL read each app's configuration from `apps/<app>/app.config.ts`, holding the app key, the feature switches `{ warehouse, "ai.explain", "ai.ask", map, comparison, "lang.es" }` and the link to the other app.
2. THE SYSTEM SHALL validate the configuration at build time, and SHALL fail the build with a message naming the field WHEN it is invalid.
3. WHEN a switch is on, THE SYSTEM SHALL require the address of the service it needs in the configuration, and SHALL fail the build when it is missing.
4. WHILE a switch is off, THE SYSTEM SHALL render no part of the screen behind it, SHALL load no code that only that part needs, and SHALL make no request for it.
5. WHILE every switch is off, THE SYSTEM SHALL provide every other feature of both apps unchanged, through the live driver alone.
6. THE SYSTEM SHALL ship both apps for the deadline run with every switch off (decision 013).

### Requirement 3: City data at build time

**User Story:** As a developer adding a city, I want the apps to pick up the city's files when they are built, so that adding a city never needs app code changes.

#### Acceptance Criteria

1. WHEN an app is built, THE SYSTEM SHALL read every `cities/<city>/city.json` whose `apps` lists the app, and SHALL leave out every other city.
2. THE SYSTEM SHALL include, for each city kept, the mapping files whose `app` is the app, the reviewed glossary entries for those datasets, and the snapshot files of those datasets.
3. THE SYSTEM SHALL pass no glossary entry that is not reviewed to the browser.
4. IF a kept city's files fail `parseLiveCity`, or a kept city has no dataset for the app, THEN THE SYSTEM SHALL fail the build and name the file and the problem.
5. WHEN a city's files are added under `cities/` and the app is rebuilt, THE SYSTEM SHALL offer that city with no change outside `cities/`.
6. THE SYSTEM SHALL read city files only at build time, and SHALL make no request for city files from the browser.

### Requirement 4: The data driver in the browser

**User Story:** As a renter or a diner, I want the app to read the city's records directly from the city, so that it works with no back end.

#### Acceptance Criteria

1. THE SYSTEM SHALL create one live driver per page load from the city bundles, with `parseLiveCity`, `createLiveDriver` and `memorySnapshotStore`, and the driver's default retry policy.
2. THE SYSTEM SHALL call the driver with the app's key, so that only the app's datasets are read.
3. THE SYSTEM SHALL make requests only to the page's own origin and to the portals named in the app's mappings, while every switch is off.
4. WHERE the `warehouse` switch is on, THE SYSTEM SHALL read through the warehouse driver at the configured address, and IF that API does not respond, THEN THE SYSTEM SHALL fall back to the live driver.
5. THE SYSTEM SHALL validate every driver result it renders with core's schemas, and SHALL treat a result that fails as an error (requirement 15).

### Requirement 5: Report address

**User Story:** As a renter, I want a report to have its own address, so that I can come back to it and share it.

#### Acceptance Criteria

1. THE SYSTEM SHALL link to a report at `/report/?city={key}&place={placeId}`, with the values encoded for a URL.
2. WHEN the place ID uses the `addr:` form and the search hit has a match, THE SYSTEM SHALL add `&m=` with the base64url encoding of the match as JSON, and SHALL add `m` for no other place.
3. WHEN the report page opens, THE SYSTEM SHALL read the address in the browser and call `readPlace` with the city, the app, the place ID and, for an `addr:` place, the decoded match.
4. THE SYSTEM SHALL decode exactly what it encoded, for any city key, place ID and match (property KU1).
5. IF the address names no city of the app, holds no place, or holds a place or match that the driver refuses, THEN THE SYSTEM SHALL show the link-not-found state of requirement 15 and make no portal request.
6. THE SYSTEM SHALL put nothing in the report address other than the city, the place and the match.

### Requirement 6: Home screen

**User Story:** As a renter or a diner, I want to pick my city, type what I am looking for and get results, so that I can open a report.

#### Acceptance Criteria

1. THE SYSTEM SHALL show on Home the app's top bar, the home drawing, the app's headline and one-line explanation, the search card with the city picker, a link to the Method and sources screen, and the footer.
2. THE SYSTEM SHALL offer in the city picker every city of the app, by name, and SHALL select the city named by `?city=` when it is one of them.
3. WHEN the user types at least 3 characters and pauses for 300 milliseconds, THE SYSTEM SHALL search the chosen city through the driver and show at most 8 suggestions.
4. THE SYSTEM SHALL show only the suggestions for the latest text typed, whatever order the answers arrive in (property KU10).
5. WHEN the user chooses a suggestion, THE SYSTEM SHALL open that place's report address.
6. WHEN the user submits the search, THE SYSTEM SHALL show the results for the text as a list of at most 20 places, each linking to its report address.
7. WHEN a search finds no place and every dataset was searched in full, THE SYSTEM SHALL say that no place matches and include "No records were found, and this does not prove there are no problems."
8. WHEN a search could not search every dataset in full, THE SYSTEM SHALL say which sources were searched only in part or not at all, and SHALL NOT say that no records were found.
9. THE SYSTEM SHALL keep the text input and the submit button working while suggestions are loading or unavailable.

### Requirement 7: Report screen

**User Story:** As a renter or a diner, I want one page with everything the city has on record about the place, plain words first.

#### Acceptance Criteria

1. THE SYSTEM SHALL compose the report from the parts the app chooses, in its order, from: the top bar, notices, the address card, the summary, the AI panel, Ask, the timeline, the records, the map, the questions, the comparison, the app's own parts, the sources and the footer.
2. WHEN a user selects a place, THE SYSTEM SHALL show the number of open and closed records, the most recent record date and the time the data was loaded.
3. WHERE a place has records whose status is other, THE SYSTEM SHALL also show their number with the word for that status.
4. THE SYSTEM SHALL show the open and closed counts for each shared severity that has records, with the city's own labels for it, and SHALL never compare severity across cities.
5. THE SYSTEM SHALL show counts equal to the report's summary and records (property KU3).
6. THE SYSTEM SHALL show the address card with the place's address, or trade name and address for a business, its locality and the freshness badge, WHEN the report has a place.
7. THE SYSTEM SHALL write the plain sentence and its supporting sentence from the app's wording and the summary, before the counts.
8. THE SYSTEM SHALL provide the timeline in two forms for the app to choose: the "Reports by year" chart from `summary.byYear`, and a history timeline of dated events, newest first.
9. WHEN the report has loaded, THE SYSTEM SHALL set the page title to the place's address or trade name and the app's name, and SHALL announce that the report is shown.

### Requirement 8: Records on the report

**User Story:** As a renter, I want to read every record in plain words beside the city's own wording, narrow the list, and open the official record.

#### Acceptance Criteria

1. THE SYSTEM SHALL show the open records first, newest first, under the app's heading, and then a link to the full list with its count.
2. THE SYSTEM SHALL show the full record list with the filters for status, record kind and shared severity, newest first.
3. THE SYSTEM SHALL show every record of the report in the full list when no filter is chosen, and SHALL link every record to its official record, `sourceUrl` (property KU4).
4. THE SYSTEM SHALL introduce official text with "The city wrote:" by the rule of build-spec 12.6: the record's description when it has one; otherwise the reviewed glossary `sourceText` for its category, labelled as the city's standard wording for that type of record; otherwise no "The city wrote:" line.
5. THE SYSTEM SHALL show official wording exactly as the city published it.
6. WHERE a reviewed glossary entry exists for a record's category, THE SYSTEM SHALL offer its plain explanation in the glossary popover beside the record.
7. WHEN the user follows a link to the records behind a question or an AI sentence, THE SYSTEM SHALL show exactly those records with a way to show all records again.

### Requirement 9: Sources and freshness

**User Story:** As a renter, I want to see where each figure comes from and when it was loaded, so that I can judge it.

#### Acceptance Criteria

1. THE SYSTEM SHALL show with every figure a link to its source and the time its data was loaded.
2. THE SYSTEM SHALL show the report's freshness as the earliest load time of the datasets that cover the place, in the freshness badge.
3. THE SYSTEM SHALL list on the report every dataset of the app with its name, a link to the city's page for it, how it was read, when it was loaded and, where the mapping has one, the city's notice about the dataset, introduced by "The city wrote:".
4. THE SYSTEM SHALL name each dataset with the app's name for it, and, where the app has none, with a name built from the city's name and the record kind, so that a new city needs no app change.

### Requirement 10: Glossary screen

**User Story:** As a renter, I want all the plain explanations for my city in one place, beside the city's own wording.

#### Acceptance Criteria

1. THE SYSTEM SHALL show on the Glossary screen every reviewed glossary entry of the chosen city for the app's datasets, grouped by dataset, with the plain explanation in the active language beside "The city's standard wording for this type of record:" and the source text unchanged.
2. THE SYSTEM SHALL show no entry that is not reviewed.
3. WHEN a city has no reviewed entry for the app, THE SYSTEM SHALL say that no plain explanations have been reviewed for that city yet, and that records still show the city's own wording.
4. THE SYSTEM SHALL let the user choose another city of the app.

### Requirement 11: Method and sources screen

**User Story:** As a tenant organiser or a journalist, I want to know how the data is loaded and what the labels mean, so that I can explain it to others.

#### Acceptance Criteria

1. THE SYSTEM SHALL explain on the Method and sources screen how the data is loaded: read from the city's portal when the page asks, a saved copy with its date when the portal does not answer, and a report marked incomplete when a source cannot be read.
2. THE SYSTEM SHALL explain what the shared severity levels mean, and for each city and dataset of the app, which of the city's own labels is shown at which shared level, without comparing cities.
3. THE SYSTEM SHALL list for each city every dataset of the app with its name, a link to the city's page for it, how often the city updates it, after how many days it counts as out of date, and the city's notice where the mapping has one.
4. THE SYSTEM SHALL show each city's own disclaimer, introduced by "The city wrote:", and a link to its terms of use.
5. WHERE the `comparison` and `warehouse` switches are on, THE SYSTEM SHALL explain how the comparison with similar-size buildings is worked out, and otherwise SHALL show no comparison section.

### Requirement 12: Saved places

**User Story:** As a renter comparing flats, I want to save buildings in this browser and come back to them, without an account.

#### Acceptance Criteria

1. THE SYSTEM SHALL let the user save and unsave the place of a report from the report.
2. THE SYSTEM SHALL keep saved places in the browser's local storage only, one list per app, holding for each place only its city, place ID, match, address, trade name for a business, and the time it was saved.
3. THE SYSTEM SHALL show on the Saved screen every saved place, newest first, each linking to its report address and each with a button to remove it.
4. WHEN nothing is saved, THE SYSTEM SHALL say that no places are saved in this browser and how to save one.
5. IF local storage cannot be read or written, or holds a value that fails validation, THEN THE SYSTEM SHALL say that saving is not available in this browser, keep the rest of the screen working, and not overwrite the stored value.
6. THE SYSTEM SHALL send saved places nowhere.

### Requirement 13: Loading state

**User Story:** As a renter on a slow phone, I want to see that the report is coming.

#### Acceptance Criteria

1. WHILE a report or a search is being read, THE SYSTEM SHALL show the loading state of the design without animation and announce it to screen readers.
2. WHEN the reading ends, THE SYSTEM SHALL replace the loading state with the result in the same place, and move no focus unless the user asked for the change.

### Requirement 14: Empty and incomplete reports

**User Story:** As a renter, I want an honest message when nothing is found, and never a false "nothing found".

#### Acceptance Criteria

1. WHEN no records exist for a place and the report is complete, THE SYSTEM SHALL say "No records were found, and this does not prove there are no problems." and list the datasets searched with when each was loaded.
2. WHEN the report is not complete, THE SYSTEM SHALL NOT say that no records were found, SHALL name the sources that could not be read, and SHALL offer to try again (property KU5).
3. WHEN the report is not complete but holds records, THE SYSTEM SHALL show them with a notice that the counts leave out the sources that could not be read.
4. WHEN a report for an `addr:` place is shown, THE SYSTEM SHALL say that rows spelling the address another way were not read.

### Requirement 15: Error states

**User Story:** As a renter, I want a plain message when something goes wrong, and a way out.

#### Acceptance Criteria

1. IF a report address cannot be read (requirement 5.5), THEN THE SYSTEM SHALL say that the link does not point to a place the app can show, with a link to Home.
2. IF reading fails for a reason other than a portal problem, THEN THE SYSTEM SHALL show the error state with a plain message, no code, and a button to try again.
3. THE SYSTEM SHALL show no error code, stack trace or technical message to the user, and SHALL write no logs.

### Requirement 16: Stale data

**User Story:** As a renter, I want to know when the city's data may be out of date.

#### Acceptance Criteria

1. WHEN a dataset is older than its freshness threshold, THE SYSTEM SHALL show a stale-data notice on every screen that uses it: the search results on Home and the report.
2. THE SYSTEM SHALL show the stale state of the freshness badge WHEN the report is stale.
3. THE SYSTEM SHALL show the stale-data notice exactly when a dataset used by the screen is stale (property KU6).

### Requirement 17: Portal not responding and snapshot mode

**User Story:** As a renter, I want the app to keep working when the city's data service is down, and to tell me so.

#### Acceptance Criteria

1. IF the data portal does not respond, THEN THE SYSTEM SHALL show the newest snapshot labelled "Snapshot from {date}" with the snapshot's date.
2. WHEN any dataset of a screen is read from a snapshot, THE SYSTEM SHALL show the snapshot notice on that screen and the snapshot state of the freshness badge (property KU6).
3. IF the portal does not respond and no snapshot holds the place, THEN THE SYSTEM SHALL show the incomplete state of requirement 14.2.
4. THE SYSTEM SHALL show in the sources list which datasets were read from a snapshot and the date of each.

### Requirement 18: Offline

**User Story:** As a renter on a train, I want to know when I have lost the connection.

#### Acceptance Criteria

1. WHILE the browser reports that it is offline, THE SYSTEM SHALL show the offline notice on every screen.
2. WHEN the browser goes back online, THE SYSTEM SHALL remove the notice.
3. WHILE offline, THE SYSTEM SHALL keep showing what was already loaded, and SHALL read new reports from the snapshots bundled with the app.

### Requirement 19: AI summary and its states

**User Story:** As a renter, I want an optional AI summary that is labelled, tied to the records and never in the way.

#### Acceptance Criteria

1. WHILE the `ai.explain` switch is off, THE SYSTEM SHALL render no AI panel, make no AI request and provide every other feature unchanged.
2. WHERE the `ai.explain` switch is on, THE SYSTEM SHALL request the summary of the place after the report is shown, and SHALL show the AI panel's loading, ready, rejected and unavailable states.
3. WHEN an AI reply cites a record that does not belong to the place, or states a number that differs from the computed value, THE SYSTEM SHALL discard the reply and show the standard summary with the rejected state.
4. THE SYSTEM SHALL label every AI text "AI summary. Check the records below.", link every sentence and theme to the records it cites, and label AI text in another language as machine translated.
5. THE SYSTEM SHALL never wait for AI text before showing the report.

### Requirement 20: Ask about a place

**User Story:** As a renter, I want to ask a question about a building and get an answer only from its records.

#### Acceptance Criteria

1. WHILE the `ai.ask` switch is off, THE SYSTEM SHALL render no question field and make no request for it.
2. WHERE the `ai.ask` switch is on and the app uses Ask, THE SYSTEM SHALL offer a labelled question field on the report, send the question with the place to the configured service, and show the answer in the AI colours with its label and links to the records it cites.
3. WHEN the records do not answer the question, THE SYSTEM SHALL show "I can't tell from these records."
4. IF the service does not answer, THEN THE SYSTEM SHALL say that answers are not available right now and keep the report unchanged.
5. THE SYSTEM SHALL keep no question or answer after the page is closed.

### Requirement 21: Map and map unavailable

**User Story:** As a diner or a renter, I want a map of the place when maps are available, and the same facts in a list.

#### Acceptance Criteria

1. WHILE the `map` switch is off, THE SYSTEM SHALL show the list of places alone, load no map code and make no map request.
2. WHERE the `map` switch is on, THE SYSTEM SHALL show the map with its list twin, using the configured style address.
3. IF the map cannot be drawn, THEN THE SYSTEM SHALL show the map-unavailable notice and keep the list.
4. THE SYSTEM SHALL show in the list everything the map shows.

### Requirement 22: Comparison with similar buildings

**User Story:** As a renter, I want to see how a building compares with similar-size buildings in the same city, with the method shown.

#### Acceptance Criteria

1. WHILE the `comparison` switch or the `warehouse` switch is off, THE SYSTEM SHALL show no comparison and make no request for it (portal-adapters decision 13).
2. WHERE a city publishes no unit counts, THE SYSTEM SHALL omit the comparison statistic.
3. WHERE both switches are on and the warehouse supplies a comparison for the place, THE SYSTEM SHALL show the comparison card with a link to its method on the Method and sources screen.
4. THE SYSTEM SHALL compare a place only with places in its own city, and SHALL show no rank or score.

### Requirement 23: Accessibility of screens

**User Story:** As a renter who uses a screen reader, a keyboard or large text, I want every screen to work for me.

#### Acceptance Criteria

1. THE SYSTEM SHALL meet WCAG 2.2 level AA on every screen in every state, in both themes, at phone and desktop width.
2. THE SYSTEM SHALL give every page a title that names the screen and the app, one top-level heading, the landmarks header, main and footer, and a link to skip to the main content.
3. THE SYSTEM SHALL let every journey be completed with the keyboard alone, in a logical order, with a visible focus ring and no focus trap.
4. WHEN a state changes without a page load, THE SYSTEM SHALL announce it as a status message and SHALL not move focus unless the user asked for the change.
5. THE SYSTEM SHALL give charts, the timeline and the building outline on reports their screen-reader text, and SHALL keep a list that carries everything the map shows.
6. THE SYSTEM SHALL need no sideways scrolling at 320 CSS pixels wide, outside the map and a chart's labelled scroll area.
7. THE SYSTEM SHALL run axe with the rules of design-system requirement 26.2 on every screen and state in the end-to-end tests, and fail on any violation.
8. THE SYSTEM SHALL record every check, its result and every fix in `docs/reports/accessibility.md`.

### Requirement 24: Languages

**User Story:** As a Spanish speaker, I want every screen in Spanish.

#### Acceptance Criteria

1. THE SYSTEM SHALL take every user-facing string from the `skeleton/ui` catalogues or the app's catalogues, and SHALL hard-code none in a screen or a route.
2. THE SYSTEM SHALL format dates and numbers with the platform's `Intl` APIs for the active locale.
3. WHILE the `lang.es` switch is off, THE SYSTEM SHALL show English only, render no language switch and build no Spanish pages.
4. WHERE the `lang.es` switch is on, THE SYSTEM SHALL provide every screen in Spanish at its own address, with the page's `lang` set in the HTML, and the language switch linking each page to the same page in the other language.
5. THE SYSTEM SHALL mark Spanish interface text for human review, and SHALL label AI text in another language as machine translated.
6. WHILE the locale is Spanish, THE SYSTEM SHALL show no English interface text.

### Requirement 25: Wording

**User Story:** As a renter, I want short, plain sentences that say what the city reported and never judge anyone.

#### Acceptance Criteria

1. THE SYSTEM SHALL use short sentences and common words, say "record" and never "offence", and say what the city reported, not what is true.
2. THE SYSTEM SHALL never address or describe an owner, a landlord or a business, and SHALL write nothing that judges one.
3. THE SYSTEM SHALL include "No records were found, and this does not prove there are no problems." in every empty state of records.
4. THE SYSTEM SHALL put a plain sentence first and the numbers after it.
5. THE SYSTEM SHALL pass every screen string and every app string through the `plain-language-reviewer` agent before its task is closed.

### Requirement 26: Sharing

**User Story:** As a tenant organiser, I want to send a report to someone with one tap.

#### Acceptance Criteria

1. THE SYSTEM SHALL give every report a stable address (requirement 5).
2. WHEN the user chooses share on a report, THE SYSTEM SHALL offer the device's share sheet where the browser has one, and otherwise copy the report address and say that the link was copied.
3. IF neither is available, THEN THE SYSTEM SHALL show the report address in a field the user can select and copy.
4. THE SYSTEM SHALL give every page a description and a preview image for link previews.
5. WHERE the app is served with server rendering, THE SYSTEM SHALL render each report page on the server with a description and preview image of its own place (C41).
6. THE SYSTEM SHALL add no tracking parameter to a shared address.

### Requirement 27: Print

**User Story:** As a tenant organiser, I want a clean printed report with every source written out.

#### Acceptance Criteria

1. WHEN the user chooses print on a report, THE SYSTEM SHALL open the browser's print dialog with the print layout.
2. THE SYSTEM SHALL print every record of the report, whatever the filters, with the address of every source link written out.
3. THE SYSTEM SHALL print the footer disclaimer, the city's disclaimer and terms, the date printed and when the data was loaded.
4. THE SYSTEM SHALL leave out of print the controls, the map and the switched-off parts, and SHALL print AI text only with its label.

### Requirement 28: Footer, city terms and theme

**User Story:** As a renter, I want every page to tell me these are the city's records and not legal advice, and to show the city's own terms.

#### Acceptance Criteria

1. THE SYSTEM SHALL end every page with "These are the city's records. They are not a verdict, and this is not legal advice." and one link: on Home to the other app, on every other screen to the Method and sources screen.
2. THE SYSTEM SHALL show in the footer of Home, the report and the Glossary screen the chosen city's disclaimer, unchanged and introduced by "The city wrote:", and a link to its terms of use.
3. THE SYSTEM SHALL show the theme switch in the footer of every page, and SHALL apply a saved theme before the first paint.

### Requirement 29: Privacy

**User Story:** As a person named in a city record, I want the apps never to show my name, and as a visitor, I want no tracking.

#### Acceptance Criteria

1. THE SYSTEM SHALL display only fields of `Place`, `CivicRecord`, `Summary`, `Question`, `GlossaryEntry` and `DatasetState`, the city file and the mapping notices, none of which holds a person's name.
2. THE SYSTEM SHALL contain no analytics, tracker or telemetry, and SHALL load no font, script or style from another origin.
3. THE SYSTEM SHALL store in the browser only the theme choice and the saved places, and SHALL send neither anywhere.
4. THE SYSTEM SHALL write no logs from screens, and SHALL put no search text in an address other than a report address.
5. THE SYSTEM SHALL keep the reference screens' invented sample content out of `skeleton/ui/src` and out of every app folder.

### Requirement 30: The approved look

**User Story:** As the maintainer, I want the built screens to look as I approved, and the new ones to follow the same look.

#### Acceptance Criteria

1. THE SYSTEM SHALL lay out every screen in the single centred column of docs/design.md section 5, with the paddings and gaps of its screen kind, in both themes, at phone and desktop width.
2. THE SYSTEM SHALL compare the Lease Check Home and report screens, built with recorded data, side by side with the reference images at 390 CSS pixels wide in the light and the dark theme, and SHALL fix every visible difference that the recorded content and the switched-off parts do not explain.
3. THE SYSTEM SHALL check in the end-to-end tests the measured sizes of the designed elements on the built screens against docs/design.md.
4. THE SYSTEM SHALL build every undesigned screen and state in the approved look from the design-system tokens and components only, and SHALL list each one in PLAN.md under "Needs you" for the owner's review (decision 013).

### Requirement 31: End-to-end tests

**User Story:** As a contributor, I want every journey of both apps checked on the real build, offline, after every task, and against the live apps on request.

#### Acceptance Criteria

1. THE SYSTEM SHALL run the end-to-end journeys of both apps with Playwright on Chromium, Firefox and WebKit, at phone and desktop size, against each app's static build served locally.
2. THE SYSTEM SHALL replace every request to a city portal with recorded responses in `pnpm verify`, and SHALL fail a test that makes any other request outside the local server.
3. THE SYSTEM SHALL fix the browser's clock in replayed journeys to the time the responses were recorded, so that freshness and staleness are the same on every run.
4. THE SYSTEM SHALL test the loading, empty, incomplete, error, stale, snapshot, offline and link-not-found states by holding, failing or replaying portal responses.
5. THE SYSTEM SHALL provide `pnpm test:e2e:live <url>`, which runs the same journeys against a deployed app and the real portals, outside `pnpm verify` and CI.
6. THE SYSTEM SHALL provide `pnpm test:e2e:record`, which records the responses the journeys need from the real portals, keeps only the requested columns, and saves no token.
7. THE SYSTEM SHALL take screenshots of every report state in the replayed journeys and compare them with baselines, failing on a change beyond the tolerance.
8. THE SYSTEM SHALL contain no skipped test, and SHALL run every property test with fast-check, at least 200 runs each.
