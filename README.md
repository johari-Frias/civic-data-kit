# Civic Data Kit

The Civic Data Kit is an open-source template that turns a city's public records into simple lookup apps. It ships with two apps built from the same template.

- **Lease Check** (`apps/lease-check`). A renter looks up a building and sees its violations and complaints, how serious and how recent they are, and questions to ask before signing.
- **Inspection Finder** (`apps/inspection-finder`). A diner looks up a restaurant and sees its latest inspection result, serious violations and history.

Both apps read from a shared skeleton (`skeleton/`). The skeleton reads city open-data portals, translates each city's columns into one shared model through a mapping file, and draws the shared screens. Both apps are free to use, with no login.

Sources: `docs/build-spec.md` section 2 and `.kiro/steering/product.md`. This README describes the repository as it stands on 4 December 2026.

Source code: <https://github.com/johari-Frias/civic-data-kit>.

## Live apps

| App | Address |
|---|---|
| Lease Check | <https://main.d1fslx9m5womam.amplifyapp.com> |
| Inspection Finder | <https://main.d2hc4syzeeboag.amplifyapp.com> |

Both were last deployed on 4 December 2026 (deployment job 9 of each app) from the source of commit `861ec29`, which shows load times in the reader's time zone with the zone named. Each serves the pages `/`, `/method/`, `/report/`, `/saved/`, `/glossary/` and `/404/`. After deployment job 8, the end-to-end journeys run against the public addresses gave "304 passed" for Lease Check and "1 failed, 321 passed" for Inspection Finder. The one failure came because New York's portal did not answer one read during the run, so the report showed the saved copy before the test expected it (`docs/kiro-log.md`, "Deployment job 8 of both apps"). Job 9 was checked with a scripted browser set to New York time, not with the full live journeys (`docs/kiro-log.md`, "load-time-zone").

## Cities live today

Each city is a folder under `cities/`. All seven datasets below are read from Socrata portals.

| City | App | Dataset | Shown in the app as | Dataset page |
|---|---|---|---|---|
| New York City | Lease Check | HPD housing violations (`wvxf-dwi5`) | Housing violations | <https://data.cityofnewyork.us/d/wvxf-dwi5> |
| New York City | Lease Check | HPD housing complaints (`ygpa-z7cr`) | Housing complaints | <https://data.cityofnewyork.us/d/ygpa-z7cr> |
| New York City | Inspection Finder | Restaurant inspections (`43nn-pn8j`) | Restaurant inspections | <https://data.cityofnewyork.us/d/43nn-pn8j> |
| Chicago | Lease Check | Building violations (`22u3-xenr`) | Chicago violation records | <https://data.cityofchicago.org/d/22u3-xenr> |
| Chicago | Inspection Finder | Food inspections (`4ijn-s7e5`) | Chicago inspection records | <https://data.cityofchicago.org/d/4ijn-s7e5> |
| Austin | Lease Check | Code complaints (`6wtj-zbtb`) | Austin complaint records | <https://data.austintexas.gov/d/6wtj-zbtb> |
| Austin | Inspection Finder | Food inspection scores (`ecmv-9xxi`) | Austin inspection records | <https://datahub.austintexas.gov/d/ecmv-9xxi> |

Each city's terms of use and disclaimer are in its `city.json`. The apps show the disclaimer word for word after "The city wrote:".

| City | Terms of use |
|---|---|
| New York City | <https://www.nyc.gov/main/terms-of-use> |
| Chicago | <https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html> |
| Austin | <https://data.austintexas.gov/stories/s/ranj-cccq> |

What happened while adding each city, including rows the mappings reject and open questions, is in `docs/deployments/nyc.md`, `docs/deployments/chicago.md` and `docs/deployments/austin.md`.

## Product rules

These apply to every screen:

- The apps show records about buildings and businesses. They never show the name of an individual person. Business trade names are allowed.
- A record is a record, not a verdict. No text judges an owner, a landlord or a business. There are no risk scores, no predictions and no rankings.
- Every page has this footer: "These are the city's records. They are not a verdict, and this is not legal advice."
- Each city's own disclaimer and terms of use are shown.
- Every record links to the city's official record. Every source shows when its data was loaded.
- When a dataset is older than its freshness limit, the app shows a notice that the data may be out of date.
- When nothing is found, the app says: "No records were found, and this does not prove there are no problems."
- Severity is never compared across cities. Each city's own label is shown beside the shared severity.

## Built and planned

"Built" means the task is ticked in `PLAN.md` or in a spec's `.kiro/specs/<spec>/tasks.md`. Everything else is planned. Every feature in `docs/build-spec.md` stays planned; none was dropped. The order of work for the deadline run is in `docs/decisions/013-deadline-run-scope.md`.

### Built

- **Shared core** (`skeleton/core`, spec `kit-core`, all tasks done): the shared record model, the mapping format, the normaliser, summaries, freshness, the logic for questions to ask the landlord, the mapping conformance suite and the privacy check.
- **Portal adapters** (`skeleton/adapters`, spec `portal-adapters`, all tasks done): Socrata, CKAN and ArcGIS adapters behind one interface, the live driver that reads portals from the browser, and saved snapshots used when a portal does not answer. The CKAN and ArcGIS adapters are tested with responses recorded from Boston and Detroit. No CKAN or ArcGIS city is live yet.
- **Design system** (`skeleton/ui`, spec `design-system`, tasks 1 to 4, 5.1, 5.2, 8 to 13, 14.1 to 14.4, 16 and 18): design tokens, light and dark themes, the components, the print layout, and Storybook. The questions list of task 15.3 is built too, but task 15.3 is not ticked, because its comparison card is not.
- **Shared screens** (spec `kit-ui`, tasks 1 to 15, 17 and 18):
  - Home with address or name search and suggestions, and a "Saved places" link.
  - The report screen, the Method and sources screen and the Saved places screen.
  - Saving a place in the browser, sharing a report link, and a clean print layout.
  - The timeline parts: a "Reports by year" chart and an inspection history.
  - A glossary screen at `/glossary/`. It shows reviewed entries only. No entry is reviewed yet, so it shows only the sentence "No plain explanations have been reviewed for {city} yet. Records still show the city's own wording." No screen links to it yet.
  - An offline notice on every screen.
  - The loading, empty, error, incomplete, stale, offline, snapshot and link-not-found states.
  - A property test (KU2): both apps ship with every feature switch off, and with any mix of switches each screen is the same as with all off, apart from the language switch.
  - The end-to-end test harness.
- **Lease Check** (spec `lease-check`, tasks 1 to 8, 10 to 12 and 16.2):
  - Search by address with suggestions.
  - A building report with the address, a freshness badge, open and closed counts, counts by severity with the city's labels, the most recent record date, the "Reports by year" chart, what is still open, the full record list with filters, and a source link for every record.
  - Questions to ask the landlord, worked out from the records, in a card titled "Ask the landlord". Each question links to the records behind it.
  - Save, share and print.
  - A review by the accessibility, plain-language and privacy agents, with its findings in `docs/reports/accessibility.md`.
- **Inspection Finder** (spec `inspection-finder`, tasks 1 to 11, 14 and 18.2):
  - Search by business name or address with suggestions.
  - A business report with the latest inspection result as the city published it, the serious violations, the inspection history, the freshness badge, the record list and a source link for every record.
  - Save, share and print.
  - The same agent review as Lease Check.
- **Cities:** New York City, Chicago and Austin, as listed above. Spec `add-a-city` tasks 1 to 8 added Austin.
- **Two Bugfix specs:** `mapping-empty-ids` (a licence number of 0 no longer merges different Chicago businesses) and `live-driver-row-count` (the live driver no longer asks the portal for a full-table count).

### Planned

These tasks are not ticked. Nothing below is built.

- **Glossary text in the apps.** Draft entries exist: 49 for New York, 29 for Chicago and 3 for Austin. All are marked `"reviewed": false`, so no app shows any of them. A person must review each entry first. Still to build: the glossary popover in record rows (`kit-ui` 16, `design-system` 14.5), the link to the glossary screen (`lease-check` 9, `inspection-finder` 12, whose link is "What the codes mean").
- **AI features:** "Explain this building", "Explain this record" and "Ask about this building" (`design-system` 15.1 and 15.2, `kit-ui` 19.2 and 19.3, `lease-check` 14.1 and 14.2, `inspection-finder` 16.1). The `skeleton/ai` module does not exist. The apps work fully without it.
- **Map** with a list view beside it (`design-system` 17, `kit-ui` 19.4, `lease-check` 14.3, `inspection-finder` 16.2).
- **Comparison** with similar-size buildings, only where a city publishes unit counts (`design-system` 15.3, `kit-ui` 19.5, `lease-check` 15).
- **Spanish** (`kit-ui` 19.6, `lease-check` 13, `inspection-finder` 13). The shared screens have Spanish drafts, marked for review. The apps have no Spanish files yet. The `lang.es` switch is off.
- **Near me** in Inspection Finder (`inspection-finder` 15). It needs search by location from `PLAN.md` spec 11.
- **Report pages rendered on the server**, each with its own description and preview image (`kit-ui` 22). It needs the Git-connected Amplify app of the `infrastructure` spec.
- **Reading from the warehouse**, with the live driver as fallback (`kit-ui` 19.1).
- **Design review and checks still to do:** the maintainer's review of the designs built without an approved design, and recording the approved designs (`design-system` 6 and 7); the Storybook browser tests and `pnpm test:ui` (`design-system` 5.3); accessibility checks of every story (`design-system` 19); visual tests and baselines (`design-system` 20, `kit-ui` 20.2, `lease-check` 16.1, `inspection-finder` 18.1); keyboard, reflow and text-spacing journeys for every screen (`kit-ui` 20.1); the agent reviews of `skeleton/ui` and its screens (`design-system` 19.7, `kit-ui` 20.3); adding the designs F3 to F6 to `PLAN.md` (`inspection-finder` 18.3).
- **Documentation:** decision records, the `skeleton/ui` README and spec changes written back into the build spec (`design-system` 21, `kit-ui` 21, `lease-check` 17, `inspection-finder` 17).
- **Final checks** that close each spec (`design-system` 22, `kit-ui` 23, `lease-check` 18, `inspection-finder` 19).
- **Add-a-city process:** confirm the skill and workflow formats in Kiro's documentation, add the cities to deployment profiles, and close the spec (`add-a-city` 9 to 11).
- **Warehouse and services:** the loading pipeline, SQL models, search and geocoding, the report API, AWS infrastructure in CDK, monitoring, deployment profiles, self-maintenance, and the kit packaged as a Kiro power (`PLAN.md` specs 8 to 21). The folders `services/`, `infra/`, `deployments/`, `power/`, `skeleton/warehouse` and `skeleton/ai` do not exist yet.
- **More cities:** Boston (CKAN), Detroit (ArcGIS) and others, to reach eight to ten.

The full checklist is in `PLAN.md`.

## Repository layout

```
.kiro/            steering files, specs, hooks, custom agents, the add-a-city skill and workflow, MCP settings
skeleton/core/    shared model, mapping schema, normaliser, summaries, freshness
skeleton/adapters/ Socrata, CKAN and ArcGIS adapters, live driver, snapshots
skeleton/ui/      design system, shared screens, Storybook, end-to-end journeys
apps/lease-check/         application 1
apps/inspection-finder/   application 2
cities/           one folder per city: city.json, mappings, glossary, fixtures, snapshots
scripts/          privacy check, snapshot saver, deployment script
docs/             build spec, design, Kiro log, decisions, city logs, reports
```

## Run it locally

You need Node 24 and pnpm 11. The repository pins `pnpm@11.17.0` in `package.json`. CI uses Node 24.

Get the code first:

```n git clone https://github.com/johari-Frias/civic-data-kit.git
cd civic-data-kit
```

1. Install the dependencies. This also points Git at the pre-commit hook in `.githooks/`.

   ```
   pnpm install
   ```

2. Install the Playwright browsers. `pnpm verify` runs the end-to-end journeys, which need them. CI installs them with:

   ```
   pnpm --filter @civic-data-kit/ui exec playwright install --with-deps chromium firefox webkit
   ```

3. Run every check: type-check, all tests, then the end-to-end journeys on built copies of both apps.

   ```
   pnpm verify
   ```

4. Build one app. Each app is a Next.js 15 static export, so the build writes the site to `apps/<app>/out/`.

   ```
   pnpm --filter @civic-data-kit/lease-check build
   pnpm --filter @civic-data-kit/inspection-finder build
   ```

5. Serve the `out/` folder with any static file server and open it in a browser. The repository has no serve command of its own. The end-to-end harness serves `out/` with `createOutServer` in `skeleton/ui/e2e/serve-out.ts`.

The apps read the city portals from the browser, so a local copy needs internet access.

Other commands, from the root `package.json`:

| Command | What it does |
|---|---|
| `pnpm typecheck` | Type-checks every package |
| `pnpm test --run` | Runs all unit and property tests once |
| `pnpm test:conformance` | Runs the mapping conformance suite |
| `pnpm test:glossary` | Runs the glossary coverage tests |
| `pnpm check:privacy` | Runs the privacy check on city files, fixtures and recordings |
| `pnpm test:live` | Checks the adapters against the live portals. Not part of `pnpm verify` |
| `pnpm test:e2e` | Builds both apps and runs the journeys with recorded portal answers |
| `pnpm test:e2e:live <url>` | Runs the journeys against a deployed app and the real portals |
| `pnpm test:e2e:record` | Records the portal answers the journeys use |
| `pnpm snapshot:save` | Saves a snapshot of one dataset (`--city <key> --dataset <datasetKey>` with `--all` or `--place <placeId>`) |
| `pnpm fixtures:record` | Records the adapter test fixtures |
| `pnpm storybook` | Opens the component catalogue |
| `pnpm deploy:app <app>` | Builds and deploys one app (below) |

## Deploy

Each app is a static AWS Amplify app with a `main` branch. It is deployed from a local machine (`docs/decisions/014-hosting-amplify-static.md`).

```
pnpm deploy:app lease-check
pnpm deploy:app inspection-finder
```

The script `scripts/deploy-app.ts`:

1. Builds the app and checks that `out/index.html` exists.
2. Zips the `out/` folder.
3. Creates an Amplify manual deployment with the AWS CLI, uploads the zip and starts the deployment.
4. Waits for the job to finish, then checks that every built page and every stylesheet and font of the home page answer from the public address.

It needs the AWS CLI with credentials that may deploy to the two Amplify apps. The region comes from the AWS CLI's own configuration. The script prints no keys, tokens or account identifiers. A failed job leaves the previous deployment live.

A Git-connected Amplify app with server rendering is planned in the `infrastructure` spec. It will replace this manual step.

## Add a city

Adding a city means adding files under `cities/<city>/` and nothing else. If a city needs a code change elsewhere, the skeleton has a gap, and the gap is fixed through a spec first.

Follow `docs/build-spec.md` section 19 and the skill `.kiro/skills/add-a-city/SKILL.md`:

1. Create `cities/<city>/city.json` with the portal's terms and disclaimer.
2. Find each dataset with the MCP server or the portal's catalogue.
3. Save the column list and a sample as fixtures, with blocked fields removed.
4. Draft the mapping file. List the blocked fields. Choose the severity rule, or `none`.
5. Run `pnpm test:conformance` and fix the mapping until it passes.
6. Run the privacy reviewer, then `pnpm check:privacy`.
7. Draft glossary entries for every category in the sample, marked unreviewed. Run `pnpm test:glossary`.
8. Run `pnpm test:live`, then save a snapshot with `pnpm snapshot:save`. Run `pnpm check:privacy` again.
9. Add the city to the deployment profiles (planned; `deployments/` does not exist yet).
10. Write `docs/deployments/<city>.md`.

The workflow `.kiro/workflows/add-a-city.workflow.json` describes the same steps. Its file format is not yet confirmed in Kiro's documentation (`add-a-city` task 9).

Austin is the worked example. `docs/deployments/austin.md` records the datasets, the mappings, the privacy review, the samples, the snapshots, what failed and how it was resolved, and the open questions.

## Licence

MIT. See `LICENSE`.

## Code that existed before

All code in this repository was written new in this repository. No earlier code base was reused.

Two kinds of existing material were used:

- **Design reference.** The four reference screens in `docs/design-reference/` were supplied with the build specification. The icon paths and the building outline geometry in `skeleton/ui` were copied from these reference files.
- **Address tables.** The street suffix and direction tables in `skeleton/core/src/address-data.ts` were copied from USPS Publication 28 (Appendix C1 and Appendix B).

The main open-source libraries, with the licence read from each installed package's `package.json`:

| Library | Version | Licence |
|---|---|---|
| Next.js (`next`) | 15.5.29 | MIT |
| React and React DOM | 19.3.1 | MIT |
| React Aria Components | 1.22.1 | Apache-2.0 |
| Tailwind CSS and `@tailwindcss/postcss` | 4.3.5 | MIT |
| PostCSS | 8.5.34 | MIT |
| MapLibre GL JS (`maplibre-gl`) | 6.19.0 | BSD-3-Clause |
| zod | 4.6.7 | MIT |
| fflate | 0.8.3 | MIT |
| Fontsource DM Sans, Nunito, JetBrains Mono | 5.3.0 | OFL-1.1 |
| TypeScript | 7.0.2 | Apache-2.0 |
| Turborepo (`turbo`) | 2.11.13 | MIT |
| Vitest | 5.1.2 | MIT |
| fast-check | 4.11.0 | MIT |
| tsx | 4.23.15 | MIT |
| Vite | 8.3.8 | MIT |
| Storybook | 11.0.2 | MIT |
| Playwright (`@playwright/test`) | 1.65.2 | Apache-2.0 |
| `@axe-core/playwright` | 4.14.1 | MPL-2.0 |

The two apps install TypeScript 6 beside TypeScript 7, because `next build` in Next.js 15.5.29 does not support TypeScript 7 (`docs/decisions/015-typescript-6-beside-7-for-next.md`).

## More documents

- `docs/build-spec.md`: what to build and how it must behave.
- `docs/design.md` and `docs/design-reference/`: how it looks.
- `docs/kiro-log.md`: how Kiro was used, one entry per task.
- `docs/decisions/`: each significant choice, the options and the reason.
- `docs/reports/accessibility.md` and `docs/reports/screens/`: accessibility checks and screenshots.
