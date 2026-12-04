# Design: add-a-city

> Approved under the owner's standing approval for specs 3 to 7 that match the build specification (`docs/decisions/013-deadline-run-scope.md`).

## Overview

Adding a city is a file-only process. Every app reads its cities at build time with `loadAppBundles(app)` (`skeleton/ui/server/index.ts`), which lists the folders under `cities/` and keeps each city whose `city.json` names the app and which has a mapping for it. The conformance, glossary and privacy suites also walk every folder under `cities/` (`skeleton/core/test/conformance.test.ts`, `skeleton/core/test/glossary.test.ts`, `scripts/check-privacy.ts`). So a new city is checked and shown by the code that already checks and shows New York and Chicago, and no code changes.

The process has three Kiro parts:

| Part | File | Role |
|---|---|---|
| Skill | `.kiro/skills/add-a-city/SKILL.md` | Loaded when someone asks to add a city. Lists the ten steps of build-spec section 19 and the rules. |
| Workflow | `.kiro/workflows/add-a-city.workflow.json` | Runs discovery and mapping, then repeats conformance, privacy review and glossary until all pass (section 17.7). |
| Agents | `.kiro/agents/data-detective.md`, `.kiro/agents/privacy-reviewer.md` | The data-detective finds datasets and drafts mappings with the socrata MCP server. The privacy-reviewer reports privacy findings without editing. |

Hooks in `.kiro/hooks/kit.json` back the process: saving a mapping runs `pnpm test:conformance`, saving a glossary runs `pnpm test:glossary`, and saving any city file runs `pnpm check:privacy`.

```mermaid
flowchart TD
  S1["1 city.json: terms and disclaimer copied"] --> S2["2 find datasets (MCP or catalogue), data-detective"]
  S2 --> S3["3 fixtures: columns, sample, meta, profile"]
  S3 --> S4["4 mappings: blocked fields, severity rule"]
  S4 --> S5{"5 pnpm test:conformance"}
  S5 -- fails --> S4
  S5 -- passes --> S6{"6 privacy-reviewer, pnpm check:privacy"}
  S6 -- findings --> S4
  S6 -- clean --> S7{"7 glossary drafts, pnpm test:glossary"}
  S7 -- fails --> S7
  S7 -- passes --> S8["8 pnpm test:live, then pnpm snapshot:save"]
  S8 --> S9["9 deployment profiles"]
  S9 --> S10["10 docs/deployments/city.md, Kiro log, PLAN.md"]
  S10 --> S11["apps rebuilt: scripted check that both list the city"]
  S4 -. "needs code outside cities/" .-> GAP["skeleton gap: stop, PLAN.md Needs you, city log"]
```

## Skill and workflow against the build specification

Reviewed on 2026-12-04 against docs/build-spec.md sections 17.5, 17.7 and 19 and `.kiro/steering/add-a-city.md`.

### Skill (`.kiro/skills/add-a-city/SKILL.md`)

| Build-spec text | In the skill | Gap |
|---|---|---|
| 17.5 front matter `name: add-a-city` and the description | Same text | None |
| 17.5 "Follow docs/build-spec.md section 19 step by step." | Same | None |
| 17.5 "Use the data-detective agent for discovery and mapping." | Same | None |
| 17.5 "Do not finish until the conformance suite passes and the glossary is drafted." | Same | None |
| 19 steps 1 to 7 | Steps 1 to 7, with the commands | None |
| 19 step 8: "Save a snapshot for fallback with `pnpm snapshot:save`, in the format of section 6.5. A dataset whose full snapshot would be larger than 10 MB uses scope `places`." | "Save a snapshot in `cities/<city>/snapshots/` for fallback." | **Gap G1.** The command, the format and the 10 MB rule are missing, and so is section 6.5's order: `pnpm test:live` before, `pnpm check:privacy` after. Fixed by task 1.1. |
| 19 steps 9 and 10 | Steps 9 and 10, and step 11 the Kiro log | None |
| 19 "No code outside `cities/` should change. If it must, the skeleton has a gap: fix the skeleton through a spec, then continue." | Same, under "Rules" | None |
| 17.5 "**Confirm** the skill file format in Kiro's documentation." | Not recorded as confirmed | **Gap G2.** Task 9.1. Kiro loads the skill as `skill::add-a-city` with its description, which shows the front matter is read, but the documentation check is not recorded. |

### Workflow (`.kiro/workflows/add-a-city.workflow.json`)

| Build-spec text | In the workflow | Gap |
|---|---|---|
| 17.7 "discover datasets, draft mappings" | Step `discover-and-map` (data-detective), steps 1 to 4 of section 19 | None |
| 17.7 "run conformance, review privacy, draft glossary" | Steps `conformance` (data-detective), `privacy-review` (privacy-reviewer), `draft-glossary` (data-detective) inside `check-until-clean` | None |
| 17.7 "repeat until all checks pass" | `"type": "repeat"`, `maxIterations` 5, `onMaxIterations` "pause". The last step ends with "ALL CHECKS PASS" or "CHECKS FAILING", but the repeat names no condition that reads it. | **Gap G3.** Requirement 2.4: as written, the repeat has no stop condition, so it may run all five rounds after the checks pass. The fix depends on the confirmed format (gap G4). Task 9.2. |
| 17.7 "**Confirm** the workflow file format in Kiro's documentation before writing it." | Not recorded as confirmed | **Gap G4.** Task 9.2. |

The Austin run follows the skill (task 1), not the workflow, so gaps G2 to G4 do not block it. They stay planned.

## Paths a city may change

| Path | What |
|---|---|
| `cities/<city>/city.json`, `*.mapping.json`, `glossary.json` | Step 1, 4 and 7 |
| `cities/<city>/fixtures/<datasetKey>.columns.json`, `.sample.json`, `.meta.json`, `.profile.json` | Step 3, in the format of New York's and Chicago's fixtures |
| `cities/<city>/snapshots/<datasetKey>.<YYYY-MM-DD>.json` | Step 8 |
| `deployments/` profiles | Step 9, once spec 20 creates the folder |
| `docs/deployments/<city>.md`, `docs/kiro-log.md`, `PLAN.md` | Step 10 and the logs |

A city that needs anything else has found a skeleton gap. The agent stops that part, writes the gap under "Needs you" in PLAN.md and under "Open questions" in `docs/deployments/<city>.md`, and goes on with the parts that do not depend on it.

## Verifying a fact

Every fact comes from one of three sources, in this order, and its evidence is logged:

1. The socrata MCP server: `socrata_get_dataset` for the field names, types, licence and description; `socrata_query_dataset` for counts, distinct values and place choice.
2. The portal directly: `https://{domain}/api/views/{id}/columns.json` for the column list with display names (the MCP server gives no display names), `https://{domain}/api/views/{id}.json` for `rowsUpdatedAt` and metadata, `https://{domain}/resource/{id}.json` for samples, and the portal's terms page.
3. The saved fixtures, for anything already read.

If the MCP server does not answer, the portal is read directly and the log says so. If neither answers, the fact is not written: the agent stops that part and asks.

Free-text columns are scanned in memory. Only counts and the pattern that matched are printed, never the value of a blocked column or a person's name.

## The apps offer the city

`loadAppBundles` already offers every city whose `city.json` names the app, sorted by name (`HomeScreen` sorts with `localeCompare`). The check for requirement 13 is a scripted, headless Playwright run, outside `pnpm verify`, against each app's `out/` folder:

1. `pnpm --filter @civic-data-kit/lease-check build` and `pnpm --filter @civic-data-kit/inspection-finder build`.
2. `tsx skeleton/ui/e2e/serve-out.ts apps/<app>/out --port <port>` for each app.
3. A Playwright script in Chromium at 390 by 844: open `/?city=<city>`, check that the city picker shows the city and that its dialog lists it; type the chosen address or trade name; wait for the suggestion of the chosen place; open it; check the report's heading, its source link to the dataset's landing page, and the city's disclaimer in the footer. Each step saves a screenshot.
4. The log and screenshots are saved under `%TEMP%`, and their paths and the pass or fail lines go into `docs/deployments/<city>.md`.

The script reads the live portals, like `pnpm test:e2e:live`. It is not part of `pnpm verify`, which never uses the network. The build specification does not ask for recorded end-to-end journeys per city, so this spec adds none to `skeleton/ui/e2e/`.

## Austin

These are the plan's choices before the live reads. Every column and value is confirmed in task 2 and recorded with its evidence in `docs/deployments/austin.md`.

| Dataset key | Portal and ID | App | `kind` | `placeKind` |
|---|---|---|---|---|
| `code-complaints` | Socrata, `data.austintexas.gov`, `6wtj-zbtb` | `lease-check` | `complaint` | `building` |
| `food-inspections` | Socrata, `datahub.austintexas.gov`, `ecmv-9xxi` | `inspection-finder` | `inspection` | `business` |

- The two datasets live on two domains of the same city. Each mapping's `source.domain` names its own portal; `city.json` holds one terms link and disclaimer for the city, copied from the City of Austin Open Data Terms of Use that both portals publish.
- The complaint cases are `kind` `complaint`, so the screens name them with the kind's wording (build-spec section 7.3).
- Columns whose description says they hold the inspector's name and phone number, and free-text columns typed by staff or by the person who complained, are blocked unless a scan of every value shows standard wording only.
- Snapshots use scope `places`. Each app bundles its snapshots into the props of every page (`CityBundle.snapshots` in `skeleton/ui/server/index.ts`), so a full snapshot of a dataset would be sent with every page. Scope `places` keeps the pages small.

## Correctness properties

| ID | Property | Checked by | Requirements |
|---|---|---|---|
| AC1 | Every named column exists in the saved column list | Conformance check 2 (`pnpm test:conformance`) | 6.1, 7.2 |
| AC2 | Rows in equal records out plus rejects, at least one record | Conformance check 4; kit-core property P1 (fast-check) | 7.3 |
| AC3 | Every status value is in exactly one list | Conformance check 5; kit-core property P3 (fast-check) | 6.1 |
| AC4 | No date in the future or before `firstYear` | Conformance check 6; kit-core property P4 (fast-check) | 6.1 |
| AC5 | No blocked field requested or saved | Conformance check 3; `pnpm check:privacy` on fixtures, snapshots and recordings; kit-core P9 and P10 and portal-adapters property 11 (fast-check) | 5.2, 8.3, 10.3 |
| AC6 | Every category has an entry; drafted entries are unreviewed | Conformance check 8 and `pnpm test:glossary`; for "unreviewed", a scripted read of `glossary.json` in task 5 | 9.1, 9.2 |
| AC7 | Only allowed paths change | `git status --porcelain` compared with the allowed paths, in task 8 | 12.1 |
| AC8 | The apps offer the city | kit-ui property KU7 (fast-check, `skeleton/ui/test/screens/ku7-bundle.property.test.ts`); the scripted check above | 13.1, 13.2 |

The fast-check properties run in `pnpm verify` with at least 200 cases each. This spec adds no property code: the properties already range over any city files, and the city-specific checks run over the real `cities/` folder.

## Error handling

| Situation | What the process does |
|---|---|
| The MCP server does not answer | Reads the portal directly and logs that it did |
| A sub-agent cannot be started | Does that agent's steps as its file in `.kiro/agents/` defines them and logs that it did |
| A column or value cannot be verified | Writes nothing for it, stops that part and asks |
| Conformance fails | Fixes the city's files; if only a change elsewhere would fix it, records a skeleton gap |
| A free-text column may hold names | Blocks it, or lists it in `privacyReview` with the scan evidence for a person to confirm |
| A snapshot would be larger than 10 MB | Uses scope `places`; never drops places to make a file fit |
| No `deployments/` folder | Logs that step 9 waits for spec 20 |

## Decisions

1. **No new test code.** The suites that check New York and Chicago already walk every city folder. A city-specific test would duplicate them. Rule 2, "best does not mean biggest".
2. **The "apps offer the city" check is a script outside `pnpm verify`.** It needs the live portals, and `pnpm verify` uses no network. Recorded journeys per city are not asked for by the build specification.
3. **Austin snapshots use scope `places`.** A full snapshot travels with every page of the app (see "Austin").
4. **Fix the skill, keep the workflow as it is for the Austin run.** Gap G1 changes what the agent does in step 8, so it is fixed first. Gaps G3 and G4 need the workflow format confirmed in Kiro's documentation before any edit, and the Austin run does not use the workflow.
