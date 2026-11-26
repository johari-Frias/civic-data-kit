# Kiro log

This log records how Kiro was used to build the Civic Data Kit (docs/build-spec.md section 17.9). Append one entry after each spec task. Never edit or delete earlier entries.

Each entry has:

- **Spec and task:** the spec name and task number, or the setup or chore it belongs to.
- **Kiro features used:** spec, steering file, hook, agent, MCP tool, power, property test, surface.
- **What happened:** what was done, including any property-test counterexample and how it was resolved.
- **Evidence:** the path to test output, a screenshot or a trace.

Bugfix specs and Quick Specs are recorded here too.

---

## Setup: Kiro configuration

- **Spec and task:** Setup from docs/build-spec.md section 17, before the first spec.
- **Kiro features used:** steering files, custom agents, hooks, skill, workflow, MCP configuration. Surface: IDE.
- **What happened:** Created the Kiro configuration described in section 17.
  - Steering files in `.kiro/steering/`:
    - `00-operating-rules.md` (always), copied verbatim from section 1.
    - `product.md` (always), from section 2.
    - `tech.md` (always), from section 4 and the workspace commands.
    - `structure.md` (always), from section 3.
    - `domain-model.md` (fileMatch `skeleton/core/**`, `services/**`), from section 5.
    - `city-mapping.md` (fileMatch `cities/**`), from sections 6 and 7, plus the New York facts verified against the live portal on 2026-11-23.
    - `portals.md` (fileMatch `skeleton/adapters/**`, `services/ingest/**`), from section 7.1.
    - `warehouse.md` (fileMatch `skeleton/warehouse/**`, `services/ingest/**`), from section 9.
    - `api.md` (fileMatch `services/api/**`), from section 11.
    - `ui-and-accessibility.md` (fileMatch `**/*.tsx`), from section 12 and `docs/design.md`.
    - `ai-rules.md` (fileMatch `skeleton/ai/**`, `services/ask-agent/**`), from section 13.
    - `infrastructure.md` (fileMatch `infra/**`), from section 14.
    - `plain-language.md` (auto), from section 12.6.
    - `add-a-city.md` (manual), from section 19.
  - Custom agents in `.kiro/agents/`: `data-detective.md` (as written in section 17.3), `plain-language-reviewer.md`, `accessibility-auditor.md`, `privacy-reviewer.md`.
  - Hooks in `.kiro/hooks/kit.json`: `mapping-conformance`, `glossary-coverage`, `privacy-check`, `accessibility-review`, `prompt-change-evaluation`, `tests-after-each-task`. The last runs `pnpm verify` instead of `pnpm typecheck && pnpm test --run`, so that the hook command has no `&&` on Windows.
  - Skill: `.kiro/skills/add-a-city/SKILL.md`.
  - Workflow: `.kiro/workflows/add-a-city.workflow.json`.
  - MCP configuration: `.kiro/settings/mcp.json` with the `socrata` and `opengov-chicago` servers, both disabled until the maintainer reviews them. This file could not be written by the agent because a permission rule blocks agent writes under `.kiro/settings/`. The maintainer must create it by hand.
- **Evidence:** `.kiro/`

## kit-core: tasks 1 to 15

- **Spec and task:** `kit-core`, tasks 1 to 13, 14.1, 14.2, 14.4, 14.6 and 15. Tasks 14.3, 14.5 and 16 stay open for the `housing-violations` mapping (see C14 in `.kiro/specs/kit-core/requirements.md`).
- **Kiro features used:** spec (requirements, design and tasks approved by the maintainer); steering (`00-operating-rules`, `product`, `tech`, `structure`, and the `domain-model` and `city-mapping` fileMatch files); custom agents `privacy-reviewer` and `plain-language-reviewer`; sub-agents for live data collection and glossary drafting; property-based tests with fast-check. Surface: IDE. No MCP server or power was used: both MCP servers are disabled until the maintainer reviews them.
- **What happened:**
  - Built `@civic-data-kit/core`: model and schemas, city, mapping and glossary files, value and date reading, status, severity, address normalisation (USPS Publication 28 tables copied from the live pages), the normaliser, summaries, freshness, questions to ask the landlord, the conformance suite and the Node-only city loader. Built the privacy check in `scripts/privacy.ts`.
  - Property tests P1 to P11 pass at 200 runs each. No property test produced a counterexample. Two unit tests failed on the first run and were fixed: `12½` merged into `121 2` (vulgar fractions now keep a space before them), and blocked-field paths printed `join.1` instead of `join[1]`.
  - New York: `city.json`, the `housing-complaints` and `restaurant-inspections` mappings and a 26-entry draft glossary pass conformance. The live check found 225 exact duplicate restaurant rows, which the normaliser rejects as `duplicate`.
  - A re-fetch of the violations sample with `novdescription` found a person's first name and part of a phone number in 2 of 42 rows. The file was discarded, the column stays blocked, and C14 was revised. The privacy reviewer also found that the deployment log quoted part of that text; the quote was removed before any commit.
  - The privacy reviewer's findings led to new privacy-check rules: apartment tokens, free-text columns, case-insensitive key matching and email addresses. The plain-language reviewer's wording fixes were applied to seven glossary entries.
  - Changes C1 to C14 were written into `docs/build-spec.md`, the steering files and `docs/decisions/001` to `003`.
- **Evidence:** `pnpm verify` (14 test files, 113 tests), `pnpm test:conformance` (20 tests), `pnpm test:glossary` (3 tests). `pnpm check:privacy` reports only the four unmapped `housing-violations` fixtures. Data evidence: `docs/deployments/nyc.md`.
## kit-core: tasks 14, 16 and 17 (C15)

- **Spec and task:** `kit-core`, tasks 14.3, 14.5, 16 and the new task 17 (optional description and New York housing violations, change C15 approved by the maintainer).
- **Kiro features used:** spec change recorded in requirements, design and tasks; steering (`domain-model`, `city-mapping`, `ui-and-accessibility`); sub-agents for glossary drafting, CI setup and documentation; property-based tests. Surface: IDE.
- **What happened:**
  - `description` is now optional on records and mappings. A mapping without it must map `category`, and a row with neither is rejected as `no-description`. The mapping generator in the property tests now covers mappings without a description; P1 to P11 still pass.
  - Wrote `cities/nyc/housing-violations.mapping.json` with `apartment` and `novdescription` blocked. Violations and complaints for the same HPD building share one place ID.
  - Added 23 draft glossary entries whose `sourceText` is the "Full Description" from HPD's data dictionary. No row text was read for this.
  - Added the pre-commit hook and the CI workflow, with action versions checked against their release pages.
- **Evidence:** `pnpm verify` (14 test files, 128 tests), `pnpm test:conformance` (29 tests, three datasets), `pnpm test:glossary` (4 tests), `pnpm check:privacy` (passed).
## portal-adapters: task 1

- **Spec and task:** `portal-adapters`, task 1 (1.1 and 1.2): the `@civic-data-kit/adapters` package.
- **Kiro features used:** spec (requirements, design and tasks approved by the maintainer); steering (`00-operating-rules`, `tech`, `structure`, and the `portals` fileMatch file); the `tests-after-each-task` hook command (`pnpm verify`). Surface: IDE.
- **What happened:**
  - Created `skeleton/adapters` with `package.json` (exports `.` and `./node`, dependencies `@civic-data-kit/core` and zod, `typecheck` and `test` scripts as in core), `tsconfig.json` (adds the `DOM` library, includes `src`, `test`, `live`, `scripts` and both Vitest config files) and `vitest.config.ts` (project `adapters`). The root `vitest.config.ts` picks it up through `skeleton/*/vitest.config.ts`: `vitest --run --project adapters` runs it.
  - Added `@civic-data-kit/adapters` as a `workspace:*` development dependency of the root package and ran `pnpm install`. No dependency needs a build script, so `allowBuilds` is unchanged.
  - `src/index.ts` exports nothing yet; later tasks add each module. The browser-safety test checks that no file in `src` except `node.ts` uses `node:` imports, bare Node.js built-in imports, `require(`, `process.`, `Buffer` or `__dirname`, and that no browser-safe file imports `./node`.
- **Evidence:** `pnpm verify` (15 test files, 132 tests; the adapters project has 1 file and 4 tests). `pnpm check:privacy` passed.

## portal-adapters: task 2

- **Spec and task:** `portal-adapters`, task 2 (2.1 to 2.3): the CKAN and ArcGIS source blocks in `kit-core` (C16, C17).
- **Kiro features used:** spec; steering (`00-operating-rules`, `tech`, `structure`, `domain-model`, `city-mapping`); property-based tests with fast-check. Surface: IDE.
- **What happened:**
  - `skeleton/core/src/mapping.ts`: the mapping's `source` is now `SourceSchema`, a union chosen by `portal` of `SocrataSourceSchema` (unchanged), `CkanSourceSchema` and `ArcgisSourceSchema`. All four schemas and the types `SocrataSource`, `CkanSource` and `ArcgisSource` are exported. Every form is a strict object. `baseUrl` and `serviceUrl` must be absolute `https` URLs with no user name, password, query or fragment (an empty `?` or `#` counts); `baseUrl` must not end in `/`; the `serviceUrl` path must end in `/FeatureServer`; `resourceId` must be a lower-case UUID; `layerId` must be a whole number of 0 or more. Each problem is reported at the field's path, for example `source.baseUrl`.
  - `skeleton/core/test/source.test.ts`: 20 unit tests, one per rule, each asserting the field path and message: trailing slash, query, fragment, `http`, user name and password, text that is not a URL, upper-case UUID, a URL not ending in `/FeatureServer` (also `/FeatureServer/0` and `/FeatureServer/`), negative, fractional and text `layerId`, an unknown key in each form, an unknown portal, a missing field, and an `http` landing URL. The valid CKAN and ArcGIS cases use Boston's resource ID (V24) and Detroit's Blight Tickets service (V36, V44).
  - `skeleton/core/test/arbitraries.ts`: the mapping generator now draws `source` from all three forms (a 600-mapping sample gave 211 Socrata, 188 CKAN and 201 ArcGIS). P1 to P11 pass on it with 200 runs each. No counterexample was found.
  - `.kiro/specs/kit-core/design.md` was updated, because the portal-adapters design changes core: the `Mapping` type shows the three source forms, the schema rules point to the portal-adapters design, and the generator description names all three forms.
  - The three New York mappings still pass `pnpm test:conformance` unchanged.
- **Evidence:** `pnpm verify` (16 test files, 152 tests; core 14 files, 140 tests). `pnpm test:conformance` (29 tests). `pnpm check:privacy` passed.

## portal-adapters: task 3

- **Spec and task:** `portal-adapters`, task 3 (3.1 to 3.10): the shared building blocks.
- **Kiro features used:** spec; steering (`00-operating-rules`, `tech`, `structure`, `portals`); property-based test with fast-check (PA5). Surface: IDE.
- **What happened:**
  - Wrote `src/types.ts` (the interface, `RowQuerySchema`, `SearchQuerySchema`, `EqualsSchema`, `AdapterContext`), `src/errors.ts` (`PortalError`, the twelve problem codes, `endpointOf`), `src/rows.ts` (`toRawRow`, `isPlainIdentifier`, `validateRowQuery`, `validateSearchQuery`), `src/queries.ts`, `src/column-types.ts` (one function per portal, so no code chooses by portal type), `src/http.ts` (`getJson`, both retry policies, the timeout, `Retry-After` in seconds and as an HTTP date), `src/search.ts` and `src/paging.ts` (`readPages`, `pageSizeFor`). `src/index.ts` exports them.
  - Checked one new fact and added it to "Verified facts" as V46: the `Retry-After` and HTTP-date grammar in RFC 9110 (all three date formats must be accepted).
  - Clarified the design where the code needed a rule the design did not state, and recorded each in design.md: the cleaned search text is cut to 100 characters again after NFKD and upper-casing, because `㎞` becomes `KM` (without this, PA1's 100-character bound fails); Socrata pages without `Last-Modified` on the first page re-read the first page after the first version read, as CKAN and ArcGIS do, which closes the same gap; a later Socrata page without the header is `data-changed`; a portal that publishes no version gives two absent versions, which count as equal; blocked fields are compared without regard to case in query validation; `where` and search-reference columns must be among the query's `columns`; the default problem for an unmapped status; `Retry-After` applies only between attempts; `missingSearchColumns` reports `schema-drift` before a plan is built. Added `test/scripted-fetch.ts` to the file list.
  - One unit test failed on the first run: `parseHttpDate` read the asctime year from the wrong capture group and returned `NaN`. Fixed the index, and `utc` now refuses any part that is not a whole number.
  - PA5 (`test/pa5-retry-limits.property.test.ts`) runs 200 cases of random policies and six-outcome sequences (each retried status, final statuses, network errors, timeouts, ArcGIS error objects with codes 400, 429, 500 and 503, non-JSON and wrongly shaped bodies, `Retry-After` in seconds, as a past or future date and invalid) against a model of the policy. It found no counterexample.
- **Evidence:** `pnpm verify` (24 test files, 256 tests; adapters 9 files, 108 tests). `pnpm check:privacy` passed.

## portal-adapters: task 4

- **Spec and task:** `portal-adapters`, task 4 (4.1 to 4.4): the test infrastructure.
- **Kiro features used:** spec; steering (`00-operating-rules`, `tech`, `portals`); property-based tests with fast-check (generator checks at 200 runs). Surface: IDE.
- **What happened:**
  - `test/dialects.ts`: strict parsers for Socrata `$where` (row conditions and search plans), CKAN SQL and ArcGIS `where` (row conditions and plans), in exactly the forms of the design's rendering table. The CKAN parser treats a backslash before a quote as an error (V31). Plan literals must hold only the cleaned search alphabet, LIKE patterns only one final `%`, and with a type table each form must suit its column's type. 15 unit tests, including round trips of five plans through the design's renderings, written in the test independently of the adapters.
  - `test/fake-fetch.ts`: serves recorded fixtures by method, origin, path and the multiset of query parameters; refuses any other request, a token the test did not set, and a token parameter, naming only the endpoint; fails at once on a recording with a token. It fails the test through Vitest's `onTestFinished`, so an adapter that catches the rejection cannot hide it. A probe test confirmed that a throw in `onTestFinished` fails the test. 7 unit tests.
  - `test/fake-portals.ts`: in-memory Socrata, CKAN and ArcGIS portals over one logical table, encoding values as each portal does (V18, V30, V34, V39), with each portal's page cap and last-page signal, a dataset version that changes with every change to the table, and injection of statuses, `Retry-After`, malformed bodies, shifted pages and repeated rows. A request that breaks the kit's rules (`$q`, `q`, `full_text`, no `$select`, `outFields=*`, geometry, a page above the cap, a query the dialect parser refuses, an unknown parameter, a token parameter) is answered as the portal would and recorded as a violation that fails the test. Details no verified fact fixes are marked "fake:" in the code. 26 unit tests, including one showing that kit-core reads each portal's encoding of a date as the same day in four time zones.
  - `test/arbitraries.ts`: logical tables (text, number, date and empty values; a text or number house column; ArcGIS date or date-only), mappings that differ only in `source`, row and search queries, adversarial text (quotes, backslashes, `%`, `_`, `;`, `--`, `/*`, `OR 1=1`, `&`, `#`, `=`, newlines, emoji, combining marks, characters that NFKD lengthens, and strings of up to 1 000 characters), and blocked and unrequested columns holding generated person-like names, phone numbers in the 555-01xx range and example.org email addresses, each marked so a leak can be found. `test/arbitraries.test.ts` checks the generators at 200 runs.
  - New facts, each added to "Verified facts": V47, the exact `dateFieldsTimeReference` of the live Detroit Blight Tickets layer (only that key was printed); V48, the ArcGIS documentation on time references, which says a `null` reference means UTC; V49, the CKAN documentation's examples of `date` and `timestamp`.
  - Spec fix: task 4.3 asked for the UTC form "recorded in task 8.2", which comes after task 4. The form was read from the live layer document instead (V47), and tasks.md and design.md now say that task 8.2 confirms it against the recording.
  - Failures on the first runs, all in test code: TypeScript did not narrow after never-returning helpers (fixed with explicit type annotations); one fake test used Socrata's default `$limit` of 1 000 against a cap of 3; the fake reported a token parameter twice. No property test produced a counterexample.
- **Evidence:** `pnpm verify` (28 test files, 308 tests; adapters 13 files, 160 tests). `pnpm check:privacy` passed.

## portal-adapters: task 5

- **Spec and task:** `portal-adapters`, task 5 (5.1 and 5.2): the fixture recorder and the privacy check for adapter fixtures.
- **Kiro features used:** spec; steering (`00-operating-rules`, `tech`, `structure`, `portals`); hook (`privacy-check` matcher widened). Surface: IDE.
- **What happened:**
  - `src/adapters.ts`: `createAdapters(context)` with an empty registry, as task 5.1 asks. `for(source)` chooses by `source.portal` (the only file that does) and, with no adapter registered, throws `PortalError` `unsupported` naming the portal type. Tasks 6.1, 7.1 and 8.1 add the adapters; task 9.1 finishes the file.
  - `scripts/record-fixtures.ts` and the root command `pnpm fixtures:record` (`--entry <name>` to record only some entries). It loads each entry's mapping, runs the operation through `createAdapters` with `BATCH_RETRY` and a recording `fetch`, keeps only the `content-type`, `last-modified` and `retry-after` headers, reduces metadata bodies to the keys the adapters read (Socrata columns and view, CKAN fields, totals and `last_modified`, the ArcGIS layer keys including `dateFieldsTimeReference`), keeps row and error bodies as received, and writes `test/fixtures/<portal>/<name>.<n>.json`, replacing the entry's earlier files. It refuses, and writes nothing for, an entry with a blocked key (without regard to case), an email address, a token parameter, a row key outside the requested columns and the row identifier, a request without a response, a body that is not JSON or not of the expected shape, an endpoint it cannot reduce, a mapping that fails, an error that is not a `PortalError`, or no request at all. It prints only file names, statuses, row counts and problems. `test/fixtures/plan.json` is `{ "entries": [] }`; the command reports that there is nothing to record and exits 0. No fixture was recorded from a live portal.
  - 25 unit tests run the recorder against the three fake portals through small scripted adapters in the test: every reduction, every refusal, the row identifier of each portal, no row values in the output, replacing an entry's files, the command's exit codes, and a round trip in which the fake `fetch` replays the written fixtures with no failure.
  - `scripts/privacy.ts`: `checkPrivacy` now also runs `checkAdapterFixtures` over `skeleton/adapters/test/fixtures/`: test mappings and the column lists beside them, `plan.json`, and every recording (mapping, blocked keys, email addresses, URL naming a blocked field, token parameter). The column-list rules were moved into one function shared with the city check. 8 new tests on temporary folders plant each case: a blocked key, an email address, a URL naming a blocked field, a token parameter, no mapping (and a missing, outside and invalid one), a column list with an unblocked personal-looking column, a column list with no mapping, and plan entries. The `privacy-check` hook's matcher in `.kiro/hooks/kit.json` now includes `skeleton/adapters`.
  - design.md "Recorded fixtures" now records the details the design left open: the plan entry fields, `--entry`, reduction by URL path, the further refusals, the allowed row identifiers, the token-parameter rule, where `FixtureSchema` lives, and the three parts of the fixture privacy check.
  - Failures on the first runs, all in test code: one scripted adapter let a rejected `fetch` escape as a `TypeError` instead of `unreachable`, which the recorder correctly refused as "not a PortalError"; the test now converts it as `getJson` does. No property test was part of this task.
- **Evidence:** `pnpm verify` (29 test files, 341 tests: adapters 14 files and 185 tests, core 14 and 140, scripts 1 and 16). `pnpm check:privacy` passed. `pnpm test:conformance` and `pnpm test:glossary` passed.

## portal-adapters: task 6

- **Spec and task:** `portal-adapters`, task 6 (Socrata adapter), sub-tasks 6.1 to 6.3. Also recorded decisions 16 to 19 in design.md for tasks 7 and 8.
- **Kiro features used:** approved spec; steering (`portals`, `city-mapping`, `domain-model`); sub-agent; the `fixtures:record` command. Surface: IDE.
- **What happened:**
  - Wrote `src/socrata.ts`. Adapters now check their source block against core's schema for their own portal form before building any URL, and report every failure by rejecting the promise.
  - Recorded 18 Socrata fixtures from data.cityofnewyork.us (restaurant column list, metadata, six pages of rows for one restaurant, address and name searches, a schema-drift error and a missing dataset; violation rows and search). Only requested columns were asked for; blocked fields were never requested.
  - The run stopped before writing this log entry because the session hit a usage limit. The work was checked again before commit.
- **Evidence:** `pnpm verify` (30 test files, 365 tests), `pnpm check:privacy` (passed, covering `cities/` and `skeleton/adapters/test/fixtures/`).

## portal-adapters: task 7

- **Spec and task:** `portal-adapters`, task 7 (CKAN adapter), sub-tasks 7.1 to 7.3, with decisions 18 (column-list plan entries) and 19 (Boston date forms in the CKAN fake).
- **Kiro features used:** approved spec; steering (`00-operating-rules`, `tech`, `portals`, `city-mapping`, `domain-model`); the `privacy-reviewer` custom agent as a sub-agent; the `fixtures:record` and `check:privacy` commands. Surface: ACP client.
- **What happened:**
  - `src/ckan.ts`: the CKAN adapter, registered in `src/adapters.ts`. Column lists come from `datastore_search` with `limit=0`, without `_id` and `_full_text`. Metadata comes from `resource_show` `last_modified`, read as UTC, and the exact `total`. Rows come from `datastore_search` with `fields`, JSON `filters`, `sort=_id` and `include_total=false`, paged by the `limit` in each response and checked against `last_modified`. Address search goes through `datastore_search_sql`, built from the search plan. A `Validation Error` naming an invalid value is `schema-drift`, a `Not Found Error` is `not-found`, and an `Authorization Error` or HTTP 403 is `rejected-query`.
  - Decision 18: `plan.json` accepts column-list entries (`name`, `operation: "listColumns"`, `source`, `blockedFields`) that name no mapping, and their recordings carry `blockedFields` in place of `mapping`. `scripts/privacy.ts` treats those blocked fields as it treats a mapping's. It reports an entry or recording that names both, one whose `blockedFields` is not a list of column names, and an entry with `blockedFields` that is not a `listColumns` entry with a valid source block. 4 recorder tests and 4 privacy tests cover this.
  - Decision 19: the CKAN fake writes dates as `YYYY-MM-DD HH:mm:ss` or `YYYY-MM-DD HH:mm:ss+00`, chosen per column, and the generators choose one form per table. The fake still types date columns `timestamp`, marked "fake:", so that the three fakes list the same kit types.
  - Live work, in this order, with sequential requests and the batch retry policy: the Boston column list, recorded with a column-list entry (no row values); `boston-building-violations.columns.json`, written from that recording through the adapter; the test mapping, written from those column names, with its status values, first year and record identity taken from aggregate queries; the `privacy-reviewer` agent's check of the blocked list against the column list, which reported no findings; `sam_id` 1021, chosen from a query that returned only `sam_id` values and row counts; then the metadata, row, search and error entries. The agent noted that the column-list entry repeats the mapping's blocked list; a unit test now checks that the two lists are equal. `pnpm check:privacy` passed after recording.
  - Fixtures recorded in `skeleton/adapters/test/fixtures/ckan/`: `boston-violations-columns.1` (the column list, no rows), `boston-violations-meta.1` and `.2`, `boston-violations-rows.1` to `.7` (6 rows over three pages of 2 and an empty last page, with the version read before and after), `boston-violations-search.1` and `.2` (1 hit), `boston-violations-drift.1` (HTTP 409) and `boston-violations-missing.1` (HTTP 404).
  - `test/ckan.test.ts`: 25 tests. They include the Boston rows rejected as `invalid-date` with the place `boston:sam:1021` still built (decision 4), `last_modified` read as UTC from the recorded `resource_show` response (decision 8), HTTP 403 built from the error object in the CKAN API guide, and a response `limit` lower than asked, shown with the fake CKAN portal.
  - Spec changes in design.md: "CKAN adapter" now says that equal conditions on one column are sent once and that conditions on one column that cannot all hold make no request; that a validation error names a column only when the request named it; and that an empty `info.label` falls back to the field ID. "Recorded fixtures", "Test mappings" and "Testing strategy" now describe decisions 18 and 19 and the Boston mapping's choices. New verified facts V50 to V52.
  - Open point for the maintainer, before task 10.3: with decision 19, rows from the CKAN fake are rejected as `invalid-date` wherever their event date is present, while the Socrata and ArcGIS fakes give records. PA3 (requirement 13.1) cannot hold for those rows until the later `kit-core` date-format spec, so task 10.3 needs a decision.
  - Failures on the first runs, all in test code: one test expected `PortalError` to have no `portalCode` key, but the class always declares the field. PowerShell 5.1's `ConvertFrom-Json` hides `__type` keys, which looked like a portal change until the raw files were read.
- **Evidence:** `pnpm verify` (31 test files, 399 tests: adapters 16 files and 239 tests, core 14 and 140, scripts 1 and 20). `pnpm check:privacy` passed.
## portal-adapters: decision 20 (kit-core change C27)

- **Spec and task:** `portal-adapters`, decision 20, which supersedes decision 4, and the kit-core change C27. Follows task 7.
- **Kiro features used:** spec change recorded in both specs; steering (`domain-model`, `portals`); unit and property tests. Surface: IDE.
- **What happened:** task 7 showed that every Boston row was rejected as `invalid-date`, which would have blocked property PA3 (task 10.3). `parseSourceDate` now also reads one space before the time and the zone forms `±HHmm` and `±HH`, the forms read live from Boston (V32). The CKAN test now asserts that the recorded Boston rows become valid records on one place, and the fake-portal test asserts that both Boston forms read back to the same local date.
- **Evidence:** `pnpm verify` (31 test files, 400 tests).

## portal-adapters: task 8

- **Spec and task:** `portal-adapters`, task 8 (ArcGIS adapter), sub-tasks 8.1 to 8.4, with decisions 15 and 16 (UTC time reference) and 18 (column-list plan entry).
- **Kiro features used:** approved spec; steering (`00-operating-rules`, `tech`, `portals`, `city-mapping`, `domain-model`); the `privacy-reviewer` custom agent as a sub-agent, twice; the `fixtures:record` and `check:privacy` commands. Surface: ACP client.
- **What happened:**
  - `src/arcgis.ts`: the ArcGIS adapter, registered in `src/adapters.ts`. The layer document gives the column list (without `objectIdField`, `alias` or `name` as the display name), `maxRecordCount`, pagination and distinct support, `editingInfo.lastEditDate` and the time reference, kept for 15 minutes and read fresh for metadata and paging versions. Rows come from `query` ordered by `OBJECTID ASC`, `returnGeometry=false`, paged while `exceededTransferLimit` is true, with `resultRecordCount` capped at `maxRecordCount`. Text conditions are quoted, number conditions bare, and a value that cannot match a number column makes no query. Search uses the plan with `UPPER(...) LIKE`, distinct values ordered by the place columns. Error objects with HTTP 200: `'outFields' parameter is invalid` is `schema-drift`, `was not found` is `not-found`, any other is `rejected-query`; codes 429 and 5xx are retried.
  - Decisions 15 and 16: a layer states UTC only when `dateFieldsTimeReference` is `null` or exactly the form read from Detroit. A missing key or any other value makes `fetchRows`, `searchAddresses` and `getDatasetMeta` throw `unsupported` before any query, while `listColumns` answers. Every recorded Detroit layer document states exactly that form, so task 8.2 confirmed it.
  - Live work, in this order, sequential, with the batch retry policy: the column list, recorded with a column-list entry; `detroit-blight-tickets.columns.json`, written from that recording through the adapter; aggregate queries (counts, a date range, year counts, the layer's indexes, street parts) with no blocked column named; the test mapping, written from the column names; the `privacy-reviewer` agent's check of the blocked list against the column list, which reported no findings and suggested two count-only checks of `address` and `ordinance_law`, both run; the sample `parcel_id`, chosen from a statistics query that returned only `parcel_id` values and counts; then the metadata, row, search, drift and missing-layer entries.
  - `parcel_id` has no index on the layer, so a read by `parcel_id` alone scanned the layer and ended at its time limit of about 55 seconds. The row entry therefore adds the parcel's indexed `neighborhood` as a second condition. The address search ended at the time limit on four attempts between 20:05 and 20:21 UTC, so its recording holds that error object; search hits are tested with the fake ArcGIS portal.
  - Task 8.4: the `privacy-reviewer` agent found that the query responses describe `zip_code` as "Zip code where the ticket was mailed", so it may hold an owner's mailing address. `zip_code` is now blocked, the mapping maps no postcode, and the column list, rows and search were recorded again. No recording holds a `zip_code` key or names it in a URL. `pnpm check:privacy` passed after each recording.
  - Fixtures recorded in `skeleton/adapters/test/fixtures/arcgis/`: `detroit-blight-columns.1` (layer document, no rows), `detroit-blight-meta.1` and `.2`, `detroit-blight-rows.1` to `.9` (9 rows over pages of 2, 2, 2, 2 and 1, the first page read twice, with three layer documents for the versions), `detroit-blight-search.1` and `.2` (no rows, the time-limit error), `detroit-blight-drift.1` and `.2` (`'outFields' parameter is invalid`) and `detroit-blight-missing.1` (layer 9 not found).
  - `test/arcgis.test.ts`: 37 tests. The recorder test that expected ArcGIS to have no adapter now expects all three portal types to record.
  - Spec changes in design.md: "ArcGIS adapter" now states decision 16 (a `null` reference states UTC) and the confirmed form; that a condition on a column the layer does not list is `schema-drift`; that a search asks for `min(limit, maxRecordCount)` rows; and which endpoint and attempt count the layer refusals report. The fixture table and "Test mappings" describe the Detroit entries and mapping. New verified facts V53 and V54. tasks.md 8.2 records the extra blocked column.
  - Open points for the maintainer: a Detroit place read by `parcel_id` alone, and an address search, did not finish within the layer's time limit on 2026-11-26. The interactive policy waits 15 seconds, so the live driver would fall back to snapshots for Detroit. Task 13's live smoke test searches every Detroit layer and is likely to fail there. Both need a decision before task 13 and before Detroit is added as a city.
- **Evidence:** `pnpm verify` (32 test files, 437 tests: adapters 17 files and 276 tests, core 14 and 141, scripts 1 and 20; none skipped). `pnpm check:privacy` passed.
