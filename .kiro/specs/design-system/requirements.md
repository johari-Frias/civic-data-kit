# Requirements: design-system

## Introduction

`design-system` builds the shared look of both apps in `skeleton/ui`, as the package `@civic-data-kit/ui`. It covers docs/build-spec.md sections 12.1 (design system), 12.4 (accessibility) and 12.8 (the chosen look, Friendly X-Ray), with docs/design.md as the source of every colour, typeface, shape and size.

It delivers:

- the design tokens of docs/design.md section 3 for the dark and the light theme, mapped into Tailwind CSS;
- a theme that follows the device setting, with a switch the user can set by hand;
- the three typefaces, self-hosted from their open-licence packages, so that no font is requested from another origin;
- the components listed in build-spec section 12.1 and the building outline drawing, each with Storybook stories for every state;
- accessibility checks (WCAG 2.2 level AA) in Storybook and in Playwright, keyboard and focus tests, and a measured contrast table for every text and control pair in both themes;
- visual tests that compare the two designed screens with the reference images in `docs/design-reference/`.

Screens are not part of this spec. Home, Report, Glossary, Method and sources and Saved belong to spec 4, `kit-ui`, which composes them from these components. The two designed screens are composed here only inside test code, for the comparison with the reference images. Amazon Location Service setup belongs to the `infrastructure` and `search-and-geocode` specs: the map component takes a style URL as input. Message catalogue workflows beyond the strings these components show belong to spec 17, `i18n` (open question 5 in design.md).

docs/design.md section 9 lists what is not designed yet. This spec describes each of those designs in the Friendly X-Ray look (design.md "New designs for review"). Task 6 shows them to the maintainer as Storybook mock-ups and stops. Nothing that docs/design.md does not design is built before the maintainer approves it.

The design depends on facts read from official documentation, from the npm registry, from a trial install outside the repository and from the reference files, on 2026-11-26. Each is listed with its source and the time it was checked under "Verified facts" in design.md.

### Changes to docs/build-spec.md and docs/design.md that this spec makes

Approving this spec approves the changes below. They continue the numbering of the `portal-adapters` changes (C16 to C27). Task 7 writes C28 to C32 and C34 to C36 into docs/design.md, docs/build-spec.md section 12.8 and `.kiro/steering/ui-and-accessibility.md` after the maintainer's design review. Task 21 writes C33 into `.kiro/steering/tech.md`.

| # | Change | Why |
|---|---|---|
| C28 | Four tokens are added. `outline-fill-card` takes the second light value of `outline-fill` ("`#F1F7F3` on a card"; dark `#0F1F17`). `outline-ground` is the home drawing's ground line, read from the reference HTML (dark `#2F6B55`, light `#7FB399`). `search-shadow` is the light theme's search card shadow from design.md section 3.4, and `none` in the dark theme. `focus` is the focus ring colour, with the values of `link` (open question 1 in design.md). No other colour is added. | design.md section 3.2 has no CSS variable for the two values of `outline-fill`, the ground line or the shadow, and section 8 asks for a visible focus ring without naming its colour. Every value comes from design.md or the reference HTML, so no colour is invented. |
| C29 | `input-border` changes to the smallest lightness change that gives 3:1 against `card` and `input-bg` (pre-measured: dark `#2F6B55` to `#34775E`, light `#7FB399` to `#61A181`; task 3.2 measures again and records the final values). | The text input is identified by its border, so WCAG 2.2 success criterion 1.4.11 needs 3:1 against the colours next to it. Measured with the WCAG 2.2 formula: dark 2.56:1 against `card`, light 2.38:1 against `card` and `input-bg` (design.md "Contrast"). design.md section 8 says to adjust a failing token and tell the user. |
| C30 | The theme follows the device setting until the user chooses one, and the user can choose the device setting, light or dark. The choice is saved in the browser only. | design.md section 3.4 lists this as an assumption to confirm. Build-spec section 12.8 states it, and the maintainer confirmed it in the request for this spec on 2026-11-26. |
| C31 | The typefaces are served from the Fontsource packages `@fontsource/nunito`, `@fontsource/dm-sans` and `@fontsource/jetbrains-mono`, bundled with each app build, with their SIL Open Font License texts. No font is requested from Google Fonts or any other origin. | design.md section 10 says to serve the fonts in a way the privacy rules allow. The packages carry the OFL 1.1 licence and the fonts' copyright notices (V25, V26). |
| C32 | The designs the maintainer approves in task 6 are added to docs/design.md as a new section, and section 9 keeps only what is still not designed. Build-spec section 12.8's "Only two Lease Check screens were designed" line points to that section. | design.md section 9 and build-spec section 12.8 ask for these designs to be shown to the user before they are built. |
| C33 | `.kiro/steering/tech.md` gains `pnpm storybook` and `pnpm test:ui`, and `pnpm verify` also runs `pnpm test:ui`. CI installs the Playwright browsers before `pnpm verify`. The stack facts gain React, Tailwind CSS, Storybook, Playwright, axe, React Aria Components and MapLibre GL JS with their versions. | Accessibility and visual checks must run after every task, as the other tests do (build-spec sections 16.1 and 16.4). |
| C34 | design.md section 4 records the values of the reference HTML that its table leaves out: the 16 px card heading uses line height 1.35, the city line 15 px / 1.4, the freshness line 13 px / 1.4 at weight 500, the official wording 13 px / 1.45, question text 15 px / 1.45, the text input and city picker 16 px (the picker at weight 500), and small pills 12 px / 1.5 with 3 px by 10 px padding. | design.md section 10 names the HTML files as the source of exact sizes. |
| C35 | The report building outline shows at most 8 markers, one per cell of its 2 by 4 grid. | design.md section 6.2 asks for "a sensible maximum that still fits". The report drawing has two columns and four floors (reference HTML), and a marker ring 20 px across fits one 42 by 32 px cell. |
| C36 | "Smallest tappable size: 44 px" applies to every target except a link inside a sentence, such as the footer's "Open Inspection Finder". | The reference footer shows that link inline at the line height of 14 px text. WCAG 2.2 success criterion 2.5.8 exempts targets in a sentence (V29). |

The maintainer approves this spec as a whole, including the decisions recorded in design.md.

## Glossary

- **Token:** a named colour, size or type value from docs/design.md, held once as a CSS variable.
- **Theme:** the set of token values for dark or for light.
- **Device setting:** the colour scheme the user chose for the device, read by the browser as `prefers-color-scheme`.
- **Component:** a piece of the shared interface in `skeleton/ui`, such as the search box or the record list.
- **State:** one situation a component must handle, such as loading, empty or stale data.
- **Story:** a Storybook example of one component in one state.
- **Mock-up:** a static Storybook story that shows a proposed design before the component is built.
- **Pair:** a foreground token and the background token it sits on, measured for contrast.
- **Reference image:** one of the four PNG files in `docs/design-reference/`.
- **Catalogue:** the English or Spanish list of user-facing strings that the components show.
- **List twin:** the list beside the map that carries every place and value the map shows.
- **Complete report:** a report in which every dataset of the app covers the place (portal-adapters, `PlaceReport.complete`).

## Requirements

### Requirement 1: Package and stack

**User Story:** As a developer, I want one small package of shared components that both apps and Storybook can use, so that the look is built once.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide the package `@civic-data-kit/ui` in `skeleton/ui`, exporting TypeScript source through `exports` (`.`, `./styles.css`, `./fonts`, and from kit-ui C38 `./app.css` and the Node-only build-time reader `./server`), with no build step.
2. THE SYSTEM SHALL build components with React 19 and React Aria Components at the versions in "Verified facts", and SHALL declare React and React DOM as peer dependencies with the range `^19.0.0`, which Next.js 15 accepts (V2).
3. THE SYSTEM SHALL style components only with Tailwind CSS 4 utilities generated from the design tokens, and SHALL declare Tailwind CSS as a peer dependency.
4. THE SYSTEM SHALL use no Node.js-only API, no `next/*` module, no `@civic-data-kit/adapters/node` and no `@civic-data-kit/core/cities` in `skeleton/ui/src`, and SHALL import nothing from `@civic-data-kit/adapters` in `skeleton/ui/src/components`; the shared screens in `skeleton/ui/src/screens` may import its browser-safe main entry (kit-ui C37).
5. THE SYSTEM SHALL render every component on the server and in the browser with the same markup, so that the apps can render pages on the server.
6. WHEN dependencies are installed, THE SYSTEM SHALL need no build-script approval beyond the entries under `allowBuilds` in `pnpm-workspace.yaml`, and SHALL add no `minimumReleaseAgeExclude` entry.
7. THE SYSTEM SHALL take every domain shape from `@civic-data-kit/core` and SHALL never redefine a domain type.

### Requirement 2: Design tokens

**User Story:** As the maintainer, I want the colours exactly as designed, so that both apps look as I chose and nobody invents a colour.

#### Acceptance Criteria

1. THE SYSTEM SHALL define every colour token of docs/design.md section 3.1, for both themes, with the exact values given there, in one stylesheet, `skeleton/ui/src/styles/tokens.css`.
2. THE SYSTEM SHALL define the tokens of change C28 with the values given there, and no other new colour.
3. THE SYSTEM SHALL map every token into the Tailwind theme, and SHALL remove Tailwind's default colour palette and default shadows, so that no colour utility outside the tokens exists.
4. THE SYSTEM SHALL contain no colour value in any file under `skeleton/ui/src` other than `tokens.css` (property DS1).
5. WHEN a component is rendered in either theme, THE SYSTEM SHALL paint only colours that are token values of that theme (property DS2).
6. WHERE a token changes for contrast (requirement 27), THE SYSTEM SHALL record its original value, its new value and the measured ratios, and SHALL keep every other token equal to docs/design.md (property DS3).
7. THE SYSTEM SHALL draw the page background as `ground` with the dot grid of docs/design.md section 3.3, and SHALL use `search-shadow` on the search card and no other shadow.

### Requirement 3: Themes

**User Story:** As a renter reading at night or in sunlight, I want the app to match my phone's setting and let me change it, so that I can read it comfortably.

#### Acceptance Criteria

1. WHILE the user has not chosen a theme, THE SYSTEM SHALL follow the device setting through CSS alone, so that the right theme shows before any script runs.
2. THE SYSTEM SHALL provide a theme switch with three choices: the device setting, light and dark.
3. WHEN the user chooses light or dark, THE SYSTEM SHALL apply it at once by setting `data-theme` on the root element, and SHALL save the choice in the browser's local storage.
4. WHEN the user chooses the device setting, THE SYSTEM SHALL remove the saved choice and follow the device setting again, including later changes to it.
5. THE SYSTEM SHALL provide a script for the document head that applies a saved choice before the first paint, and the script and the switch SHALL resolve the theme by the same rule (property DS10).
6. IF the saved value is not `light` or `dark`, or local storage cannot be read, THEN THE SYSTEM SHALL follow the device setting.
7. THE SYSTEM SHALL store nothing else about the user and SHALL send the choice nowhere.

### Requirement 4: Typefaces

**User Story:** As a renter, I want the designed typefaces without my visit being reported to a font service, so that the app stays private.

#### Acceptance Criteria

1. THE SYSTEM SHALL serve Nunito 800, DM Sans 400, 500 and 700, and JetBrains Mono 400 and 500 from files bundled with the app build, and SHALL request no font from any other origin, Google Fonts included.
2. THE SYSTEM SHALL take the font files from the Fontsource packages in "Verified facts", licensed under the SIL Open Font License 1.1.
3. THE SYSTEM SHALL ship each typeface's copyright notice and licence text in `skeleton/ui/licenses/`, byte-identical to the licence file of the installed package, and SHALL list the typefaces, their versions, sources and licence in `skeleton/ui/README.md`.
4. THE SYSTEM SHALL use the fallbacks of docs/design.md section 4 and `font-display: swap`, so that text is readable while the fonts load.
5. THE SYSTEM SHALL include the Latin and Latin Extended subsets of each typeface, so that English and Spanish text use the designed typefaces.

### Requirement 5: Type, shape, spacing and icons

**User Story:** As the maintainer, I want every size and shape taken from the design, so that the built screens match the reference images.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide the type styles of docs/design.md section 4 and change C34 as theme variables, in rem units based on 16 px, so that text grows with the browser's text size setting.
2. THE SYSTEM SHALL provide the radii, heights and spacing of docs/design.md section 5 and the reference HTML as theme variables.
3. THE SYSTEM SHALL balance the wrapping of headings and use pretty wrapping on paragraphs where the browser supports it.
4. THE SYSTEM SHALL keep page content in one centred column at most 390 CSS pixels wide, padding included, at every screen width.
5. THE SYSTEM SHALL draw icons as line icons on a 24 px grid with round caps and joins and no fill, with the stroke widths of the reference HTML, and SHALL use no emoji.
6. THE SYSTEM SHALL provide the icons of docs/design.md section 6.1 with the paths of the reference HTML, and the new icons the maintainer approves in task 6.
7. WHEN text beside an icon names its meaning or action, THE SYSTEM SHALL hide the icon from screen readers.

### Requirement 6: Messages and formatting

**User Story:** As a Spanish-speaking renter, I want every word and date in my language, so that I understand the record.

#### Acceptance Criteria

1. THE SYSTEM SHALL take every user-facing string that a component or a shared screen (kit-ui C40, keys starting with `screen.`) shows on its own from an English and a Spanish catalogue in `skeleton/ui`, and SHALL take app-specific text, such as headings, button labels and question wording, from props.
2. THE SYSTEM SHALL keep both catalogues with the same keys and the same placeholders for each key, and SHALL give each plural message every form that the language's plural rules use (property DS11).
3. THE SYSTEM SHALL mark every Spanish message for human review until a reviewer's role is recorded for it.
4. THE SYSTEM SHALL use the fixed text of `.kiro/steering/plain-language.md` exactly: the empty-state sentence, the AI panel label, the footer disclaimer and "Snapshot from {date}", with their Spanish translations.
5. THE SYSTEM SHALL format dates, times, relative times and numbers with the platform's `Intl` APIs for the active locale.
6. THE SYSTEM SHALL show a calendar date (`YYYY-MM-DD`) as that same day in every time zone, and SHALL never describe a load time as being in the future (property DS12).
7. WHILE the locale is Spanish, THE SYSTEM SHALL show no English catalogue text.
8. THE SYSTEM SHALL mark text in a language other than the page's with its `lang` attribute.

### Requirement 7: Building outline

**User Story:** As a renter, I want the building drawing to show how many records are open without suggesting where the problems are.

#### Acceptance Criteria

1. THE SYSTEM SHALL draw the home version (350 by 150) and the report version (104 by 140) of docs/design.md section 6.2, with the shapes, stroke widths and token colours of the reference HTML.
2. THE SYSTEM SHALL hide the home version from screen readers.
3. WHEN the report version is drawn for n open records, THE SYSTEM SHALL draw exactly min(n, 8) markers, each at the centre of a different cell of its 2 by 4 grid, in the fixed order of the design (property DS6).
4. THE SYSTEM SHALL give the report version a text alternative that states n, and, when n is greater than 8, that 8 of them are marked.
5. THE SYSTEM SHALL draw the same markers in the same cells for the same n.
6. THE SYSTEM SHALL fill the main building with `outline-fill` on the page and with `outline-fill-card` on a card.
7. THE SYSTEM SHALL show no text near the drawing that implies a marker shows where a record is in the building.

### Requirement 8: Foundation elements

**User Story:** As a developer, I want the basic pieces of the look ready to use, so that every component is built from the same parts.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide a page surface, a card, the main button, the round icon button, links, chips, status pills, the app mark (logo tile and app name) and a notice, with the shapes, sizes and tokens of docs/design.md sections 5 and 6 and the reference HTML.
2. THE SYSTEM SHALL show the status word ("Open", "Closed", or the approved word for other) in every status pill, with its count when one is given, so that statuses are never told apart by colour alone (property DS7).
3. THE SYSTEM SHALL render every control as a real button, link or labelled form field, operable by keyboard, with a visible focus ring in `focus`.
4. THE SYSTEM SHALL make every target at least 44 by 44 CSS pixels, except a link inside a sentence (C36).
5. THE SYSTEM SHALL draw the logo tile as the placeholder of docs/design.md section 6.3, and SHALL label it as a placeholder in its story until the maintainer approves a final logo.

### Requirement 9: Search box with suggestions

**User Story:** As a renter or a diner, I want suggestions while I type an address or a business name, so that I find the right place quickly.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide the search card of docs/design.md section 6.4: a city picker, a labelled text input with suggestions and the main button, with the label, placeholder and button text given by the app.
2. WHEN the user types, THE SYSTEM SHALL report the text to the app and SHALL show the suggestions the app gives: the address and locality for a building, or the trade name and address for a business.
3. THE SYSTEM SHALL follow the combo box keyboard pattern: Down Arrow and Up Arrow move through suggestions, Enter chooses one, Escape closes the list, and focus stays in the input.
4. THE SYSTEM SHALL show the states idle, loading, suggestions shown, no match and suggestions unavailable, each with its own wording, and SHALL announce the number of suggestions to screen readers.
5. IF suggestions are unavailable, THEN THE SYSTEM SHALL keep the input and the main button working.
6. THE SYSTEM SHALL accept at most 100 characters in the input, the length the adapters search on (portal-adapters requirement 6.1).
7. THE SYSTEM SHALL let the user choose a city from the cities the app gives, by pointer or keyboard.

### Requirement 10: Freshness badge and data notices

**User Story:** As a renter, I want to know how old the data is and when something is wrong with it, so that I do not trust old data by mistake.

#### Acceptance Criteria

1. THE SYSTEM SHALL show when the data was loaded as a relative time, for example "Loaded 2 days ago", in a `time` element that carries the exact date-time, with the exact date and time in the badge's accessible name.
2. WHEN a dataset is stale, THE SYSTEM SHALL show the badge's stale state and a stale-data notice, each with words and an icon, not colour alone.
3. WHEN data comes from a snapshot, THE SYSTEM SHALL show "Snapshot from {date}" in the badge and a notice that the city's data service did not answer.
4. THE SYSTEM SHALL provide notices for being offline, for the map being unavailable and for a report that is not complete, with the wording of the design.
5. WHEN a notice appears after the page has loaded, THE SYSTEM SHALL announce it to screen readers as a status message.

### Requirement 11: Severity tag

**User Story:** As a renter, I want to see how serious the city rated a record, in the city's own words too, without being told one city is worse than another.

#### Acceptance Criteria

1. THE SYSTEM SHALL show the shared severity as a word in a tag that looks the same for every level, so that no level is told apart by colour.
2. WHERE a record has the city's own severity label, THE SYSTEM SHALL show it unchanged beside the shared severity, introduced as the city's label.
3. THE SYSTEM SHALL show in a tag only one record's own severity and its own city's label, and SHALL never compare severity across cities.
4. WHEN severity is `unknown` and the record has no city label, THE SYSTEM SHALL show no tag.

### Requirement 12: Summary cards

**User Story:** As a renter, I want the main facts about a building first, in plain words, with the numbers beneath.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide the address card of docs/design.md section 6.5: the report outline, the address as the heading, the locality, and the freshness badge, without the "Sample data" pill.
2. THE SYSTEM SHALL provide the plain-sentence card of section 6.6: a sentence and a supporting sentence given by the app, the open and closed counts as pills, and the most recent record date.
3. WHERE counts by severity are given, THE SYSTEM SHALL show the open and closed counts for each shared severity that has records, with the city's labels for that severity.
4. THE SYSTEM SHALL provide a card for a business's latest inspection that takes the inspection, `{ eventDate, results, grades, sourceUrl }`, and the freshness, and shows the inspection date, every result and every grade exactly as the city published them and in the order given, and the link to the official record (inspection-finder change C47).
5. THE SYSTEM SHALL show counts in the cards equal to the summary and records they are given (property DS17).

### Requirement 13: Timeline

**User Story:** As a renter or a diner, I want to see how the records spread over time.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide the "Reports by year" chart of docs/design.md section 6.8: one column per year from the earliest to the latest year given, the count above each bar and the year below, with bar heights proportional to the counts and the largest bar 60 px high (property DS8).
2. THE SYSTEM SHALL give the chart a table for screen readers with the same years and counts, and SHALL hide the bars from screen readers.
3. WHEN the columns would be narrower than 28 px, THE SYSTEM SHALL let the chart scroll sideways inside its card, in a labelled scroll area that the keyboard can reach.
4. THE SYSTEM SHALL provide a history timeline: an ordered list of dated events, newest first, each with its date, its result or title, and its official record link.

### Requirement 14: Record list with filters

**User Story:** As a renter, I want to read every record in plain words, with the city's own wording beside it, and narrow the list down.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide the record list of docs/design.md section 6.9: rows with a status pill, the date, the title, the official wording and the official record link, and a final row link given by the app.
2. THE SYSTEM SHALL introduce official text with "The city wrote:" and show the record's description when it has one; otherwise show the reviewed glossary `sourceText` for its category, labelled as the city's standard wording for that type of record; and otherwise show no "The city wrote:" line (property DS14).
3. THE SYSTEM SHALL show official wording exactly as given, and SHALL never show a glossary entry that is not reviewed, even when one is passed in.
4. THE SYSTEM SHALL show a row's title from the reviewed glossary entry in the active language when one exists, and otherwise the name of the record's kind.
5. THE SYSTEM SHALL provide filters for status, record kind and shared severity, offering only values present in the records, each choice showing how many records it leaves (property DS9).
6. THE SYSTEM SHALL show a chosen filter with its word and a check icon, not colour alone, and SHALL announce the number of records shown after a change.
7. WHEN the filters leave no records, THE SYSTEM SHALL say that none of this place's records match the filters and offer to clear them, and SHALL NOT use the empty-state sentence.
8. THE SYSTEM SHALL link every row to its official record (`sourceUrl`), and SHALL show the severity tag in a row where requirement 11 shows one.

### Requirement 15: Record detail

**User Story:** As a renter, I want to see everything the city published about one record, so that I can check it.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide a record detail view with the title, status, event date, closed date, shared severity with the city's label, record kind, category, result, grade and score where present, the official wording by the rule of criterion 14.2, the dataset name, when the data was loaded, and the official record link.
2. THE SYSTEM SHALL show only fields of the record and glossary entry it is given.

### Requirement 16: Glossary popover

**User Story:** As a renter, I want a plain explanation of a record type where I read it.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide a button that opens a popover with the reviewed plain-language explanation of a category and the city's standard wording for it.
2. WHEN the popover opens, THE SYSTEM SHALL move focus into it, and WHEN it closes, by Escape or by its close button, THE SYSTEM SHALL return focus to the button.
3. WHERE no reviewed entry exists for the category, THE SYSTEM SHALL show no glossary button.

### Requirement 17: Map with list twin

**User Story:** As a diner looking for places near me, I want a map and a list that show the same places, so that I can use whichever works for me.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide a map drawn with MapLibre GL JS from a style URL given by the app, with one marker per place, and a list twin with one row per place.
2. THE SYSTEM SHALL show in each list row everything the map shows for that place, and SHALL always render the list, with or without the map (property DS16).
3. WHEN a list row is chosen, THE SYSTEM SHALL select that place on the map, and WHEN a marker is chosen, THE SYSTEM SHALL select its row.
4. IF the map cannot be drawn, because no GPU context can be created or the style fails to load, THEN THE SYSTEM SHALL show the map-unavailable notice in place of the map and keep the list.
5. WHERE the map is switched off, THE SYSTEM SHALL show the list alone, load no map code and make no map request.
6. THE SYSTEM SHALL load MapLibre GL JS only when the map is shown, SHALL keep keyboard panning and zooming, and SHALL label the map as showing the same places as the list.
7. WHILE the user asks for reduced motion, THE SYSTEM SHALL move the map camera without animation.
8. THE SYSTEM SHALL request map data only from the style URL and the sources the style names.

### Requirement 18: AI panel

**User Story:** As a renter, I want an optional AI summary that is clearly labelled and tied to the records, so that I can check every sentence.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide the AI panel of docs/design.md section 6.7 in the `ai-panel` colours, and SHALL always show the label "AI summary. Check the records below." in every state that shows AI text.
2. THE SYSTEM SHALL link every sentence and every theme chip to the records behind it, and SHALL show a sentence or chip only when it cites at least one record of the place (property DS15).
3. THE SYSTEM SHALL provide the states loading, ready, rejected by the checker and unavailable, with the wording of the design, and SHALL label machine-translated text as machine translated.
4. WHILE AI features are switched off, THE SYSTEM SHALL render no AI panel, and every other component SHALL work unchanged.
5. THE SYSTEM SHALL use the `ai-panel`, `on-ai-panel`, `ai-icon`, `ai-chip` and `on-ai-chip` tokens for AI content only.

### Requirement 19: Questions list

**User Story:** As a renter, I want the questions to ask the landlord as a short numbered list.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide the questions card of docs/design.md section 6.10: a heading and questions given by the app, each with a 28 px numbered bubble.
2. THE SYSTEM SHALL present the questions as an ordered list, and SHALL link each question to its records when the app gives a link.

### Requirement 20: Comparison card

**User Story:** As a renter, I want to see how a building's record compares with similar-size buildings in the same city, with the method one tap away.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide a comparison card that states the building's figure and the figure for similar-size buildings in the same city in plain words and numbers, names the city and the size band, and links to the method.
2. WHERE no comparison is given, because the city publishes no unit counts, THE SYSTEM SHALL render nothing.
3. THE SYSTEM SHALL show no comparison across cities, no rank and no score.

### Requirement 21: Empty, error and loading states

**User Story:** As a renter, I want honest messages when there is nothing to show or something went wrong.

#### Acceptance Criteria

1. WHEN a place has no records and the report is complete, THE SYSTEM SHALL say "No records were found, and this does not prove there are no problems." and list the datasets searched with when each was loaded.
2. WHEN the report is not complete, THE SYSTEM SHALL NOT say that no records were found, and SHALL say which sources could not be read (property DS13).
3. IF content cannot be loaded, THEN THE SYSTEM SHALL show the error state with a plain message, no code, and a way to try again.
4. WHILE content loads, THE SYSTEM SHALL show the loading state without animation and announce it to screen readers.

### Requirement 22: Print layout

**User Story:** As a tenant organiser, I want a clean printed report with every source written out.

#### Acceptance Criteria

1. WHEN a page is printed, THE SYSTEM SHALL use the light theme without the dot grid or shadows, hide controls that do nothing on paper, and write out the address of every source link.
2. THE SYSTEM SHALL print every record given to the print layout, the footer disclaimer, the city's disclaimer and terms, the date printed and when the data was loaded.
3. THE SYSTEM SHALL keep each record on one page where it fits, and SHALL print AI text only with its label.
4. THE SYSTEM SHALL leave the map out of print, because the list carries everything it shows.

### Requirement 23: Language switch

**User Story:** As a Spanish speaker, I want to switch to Spanish in one tap.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide the language pill of docs/design.md section 6.3 as a link to the same page in the other language, showing the other language's name in that language, marked with its `lang` and `hreflang`, with an accessible name in the page's language.
2. THE SYSTEM SHALL place the language switch where docs/design.md and the approved designs place it.

### Requirement 24: Footer with disclaimer

**User Story:** As a renter, I want every page to tell me these are the city's records and not legal advice.

#### Acceptance Criteria

1. THE SYSTEM SHALL end every page with the footer text of docs/design.md section 6.11: "These are the city's records. They are not a verdict, and this is not legal advice." and one link given by the app.
2. WHERE the app gives the city's disclaimer and terms of use, THE SYSTEM SHALL show the disclaimer unchanged and link to the terms.
3. THE SYSTEM SHALL hold the theme switch, and on report pages the language switch, where the approved design places them.

### Requirement 25: Stories for every state

**User Story:** As a developer or reviewer, I want to see every component in every state, in both themes and both languages.

#### Acceptance Criteria

1. THE SYSTEM SHALL give every component a Storybook story for each of its states.
2. THE SYSTEM SHALL let every story be shown in both themes and both languages from the Storybook toolbar, and at phone and desktop widths.
3. THE SYSTEM SHALL use invented data in stories, naming no person and no real building or business.
4. THE SYSTEM SHALL include, for each component, a Spanish story with its longest strings at 390 and at 320 CSS pixels wide.

### Requirement 26: Accessibility checks

**User Story:** As a renter who uses a screen reader, a keyboard or large text, I want every component to work for me.

#### Acceptance Criteria

1. THE SYSTEM SHALL meet WCAG 2.2 level AA in every component and state.
2. THE SYSTEM SHALL run axe with the rules tagged `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` and `best-practice` on every story, in both themes and both languages, through Storybook's accessibility addon in Vitest, and SHALL fail the run on any violation.
3. THE SYSTEM SHALL run the same axe rules through Playwright on every story in Chromium, Firefox and WebKit, at phone and desktop size, in both themes and both languages, and SHALL fail on any violation.
4. THE SYSTEM SHALL test with the keyboard alone that every control can be reached in a logical order and operated, that focus is never trapped, and that the focus ring is visible with at least 3:1 contrast against the colours around it.
5. THE SYSTEM SHALL test that every target is at least 44 by 44 CSS pixels, except a link inside a sentence.
6. THE SYSTEM SHALL test that every story at 320 CSS pixels wide, in both languages, needs no sideways scrolling except inside the map and a chart's labelled scroll area.
7. WHILE the user asks for reduced motion, THE SYSTEM SHALL run no animation and no transition.
8. THE SYSTEM SHALL keep every story readable and operable with the text spacing of WCAG 2.2 success criterion 1.4.12.
9. THE SYSTEM SHALL record every check, its result and every fix in `docs/reports/accessibility.md`.

### Requirement 27: Contrast

**User Story:** As a renter with low vision, I want every text and control to be readable in both themes.

#### Acceptance Criteria

1. THE SYSTEM SHALL measure every pair in the design's pair table, in both themes, with the WCAG 2.2 contrast formula, in an automated test (property DS4).
2. THE SYSTEM SHALL require at least 4.5:1 for text, 3:1 for large-scale text, and 3:1 for the visual information that identifies a control or its state and for graphics needed to understand content.
3. IF a pair fails, THEN THE SYSTEM SHALL change that pair's token by the smallest HSL lightness step that passes every pair the token is in, keeping hue and saturation, and SHALL record the change for the maintainer (property DS5).
4. THE SYSTEM SHALL keep the contrast table in `docs/reports/accessibility.md` equal to the values the test computes.

### Requirement 28: Visual tests

**User Story:** As the maintainer, I want the built screens checked against the images I approved, so that the look does not drift.

#### Acceptance Criteria

1. THE SYSTEM SHALL compose the Lease Check home and building report from the components in test-only stories, and SHALL compare each, in both themes, with its reference image at 390 CSS pixels wide and device scale factor 2.
2. THE SYSTEM SHALL compare against byte-identical copies of the reference images, and SHALL fail if a copy differs from its file in `docs/design-reference/`.
3. THE SYSTEM SHALL use a tolerance that passes the built screens and fails every negative control of the design.
4. THE SYSTEM SHALL keep a screenshot baseline for every story in both themes, and SHALL fail on a change beyond the tolerance.
5. THE SYSTEM SHALL never rewrite a reference image or its copy from a test run.

### Requirement 29: Privacy

**User Story:** As a person named in a city record, I want the interface never to show my name, and as a visitor, I want no tracking.

#### Acceptance Criteria

1. WHILE any story is shown, THE SYSTEM SHALL make no request to any origin other than the page's own, except for the map style URL and the sources it names when the map is shown (property DS18).
2. THE SYSTEM SHALL contain no analytics, tracker or telemetry, and SHALL switch off Storybook's telemetry.
3. THE SYSTEM SHALL display only fields of `Place`, `CivicRecord`, `Summary` and `GlossaryEntry` and the props in the design, none of which holds a person's name.
4. THE SYSTEM SHALL keep the invented content of the reference screens in test code only, never in `skeleton/ui/src`.
5. THE SYSTEM SHALL write no logs from components.

### Requirement 30: New designs reviewed before they are built

**User Story:** As the maintainer, I want to approve every design that docs/design.md does not contain before it is built.

#### Acceptance Criteria

1. THE SYSTEM SHALL build no component or state that docs/design.md does not design until its design has been shown as Storybook mock-ups, in both themes, both languages, and at 390 and 320 CSS pixels wide, and the maintainer has approved it.
2. THE SYSTEM SHALL present with the mock-ups the token changes for contrast, the focus ring and the new icons.
3. THE SYSTEM SHALL build only designs the maintainer approved, and SHALL record them in docs/design.md (C32).

### Requirement 31: Commands, CI and offline tests

**User Story:** As a contributor, I want one command that runs every check, offline, after every task.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `pnpm storybook` and `pnpm test:ui`, and `pnpm verify` SHALL run the type check, every Vitest project, including the four story projects, and `pnpm test:ui`.
2. THE SYSTEM SHALL run every test in `pnpm verify` without network access other than to the local test server.
3. THE SYSTEM SHALL install the Playwright browsers in CI before `pnpm verify`.
4. THE SYSTEM SHALL contain no skipped test.
5. THE SYSTEM SHALL run every property test with fast-check, at least 200 runs each.
