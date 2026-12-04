# How Kiro was used: facts

Every fact here comes from `docs/kiro-log.md` or from the files under `.kiro/`. Counts were taken on 4 December 2026 from commit `5c27820`, when the log had 86 entries (the last is "Deployment job 8 of both apps"). Most entries have a "Kiro features used" line, and most end it with "Surface: …". The commands used are under "How the counts were made" at the end.

## Kiro IDE

- **Used.** 54 of the 86 log entries say "Surface: IDE".
- **For what.** Writing and running the specs, steering setup, design-system and shared-screen work, both apps' deadline tasks, Chicago, the `mapping-empty-ids` Bugfix spec, and two chores. Example: the Setup entry ("steering files, custom agents, hooks, skill, workflow, MCP configuration. Surface: IDE").
- **IDE-only features seen in the log.** The `PostFileSave` accessibility hook ran on saved `.tsx` files (see Hooks).
- **Where.** `docs/kiro-log.md`, every "Surface: IDE" line.

## Kiro CLI

- **No log entry names the Kiro CLI as its surface.**
- **Configured, never run.** `.github/workflows/ci.yml` has a job `kiro-review`. On a pull request that changes a `cities/*.mapping.json` file, it installs the Kiro CLI and runs `kiro-cli chat --v3 --no-interactive --trust-tools=read_file,grep_search` with a read-only review prompt. It needs the repository secret `KIRO_API_KEY`. `PLAN.md` lists that secret under "Needs you", and the repository has no GitHub remote yet, so the job has not run.
- **A second surface in the log.** 26 entries say "Surface: ACP client": `portal-adapters` tasks 7 to 16, `live-driver-row-count`, `add-a-city` (Austin), `inspection-finder` tasks 9 to 11 and 14, `kit-ui` tasks 11 to 15, 17 and 18, `lease-check` tasks 10 to 12, and the quality reviews (`lease-check` 16.2 and `inspection-finder` 18.2). The log does not say which Kiro product the ACP client is.
- 6 entries name no surface: the KU10 guard fix, `add-a-city` task 8.3 and deployment jobs 5 to 8.

## Kiro Web

Not used in this repository. No log entry names it.

## Kiro Crew

Not used in this repository. No log entry names it. `docs/build-spec.md` section 20.2 plans a maintainer dashboard as a Kiro Crew app in a separate repository. `PLAN.md` spec 19 (`self-maintenance`) is not started. The Kiro cloud sessions that build-spec section 17.8 plans for adding cities and for the nightly job are not named in the log either.

## Custom agents

Four agent files are in `.kiro/agents/`.

| Agent | Tools in its front matter | Use recorded in the log |
|---|---|---|
| `privacy-reviewer` | `read` | Run in 7 entries: `kit-core` tasks 1 to 15, `portal-adapters` tasks 7, 8 ("twice") and 14, `mapping-empty-ids` (its findings), Austin, and the quality reviews (`lease-check` 16.2, `inspection-finder` 18.2). In the Chicago entry: "The `privacy-reviewer` agent could not be started from this job." |
| `plain-language-reviewer` | `read` | Run in 10 entries: `kit-core` tasks 1 to 15, `design-system` task 4, `kit-ui` task 2, app task 1 of both apps, `kit-ui` tasks 7 and 12, `inspection-finder` tasks 9 and 10, `lease-check` task 12, and the quality reviews |
| `data-detective` | `read`, `write`, `shell`, `@socrata` | Run in 1 entry: Austin ("discovery, fixtures, mappings") |
| `accessibility-auditor` | `read`, `shell` | Run in 1 entry: the quality reviews ("ran axe against both live apps (30 runs, 0 violations)") |

What the agents found, quoted from the log:

- `privacy-reviewer`, `portal-adapters` task 8: "the query responses describe `zip_code` as 'Zip code where the ticket was mailed', so it may hold an owner's mailing address. `zip_code` is now blocked".
- `privacy-reviewer`, `kit-core` tasks 1 to 15: it "found that the deployment log quoted part of that text; the quote was removed before any commit". Its findings "led to new privacy-check rules: apartment tokens, free-text columns, case-insensitive key matching and email addresses".
- `privacy-reviewer`, Austin: "5 findings. `location_address` was blocked".
- `plain-language-reviewer`, `kit-ui` task 2: "reported 13 findings; all applied".
- `plain-language-reviewer`, `lease-check` task 12: three findings applied, for example `repeated-category` "What has been done about them?" instead of "Has the cause been fixed?".
- `accessibility-auditor`, quality reviews: it "found 6 issues by reading the code (2 Medium, 4 Low)". One fix was for "status messages that were not announced (A1)".
- `privacy-reviewer`, quality reviews: it "found 1 (Low), with no person's name, tracker, secret or owner profile". After the fix, snapshot files "lose every blocked field before they are bundled".

The word "sub-agent" appears in 10 entries, for example "a sub-agent wrote the three specs in parallel with another building design-system tasks 8 and 9".

## Hooks

Six hooks are defined in `.kiro/hooks/kit.json`.

| Hook | Trigger | Action | Use recorded in the log |
|---|---|---|---|
| `mapping-conformance` | `PostFileSave` on `cities/*.mapping.json` | `pnpm test:conformance` | No entry records it firing. The same command is run by hand in many entries. |
| `glossary-coverage` | `PostFileSave` on `cities/*/glossary.json` | `pnpm test:glossary` | No entry records it firing. The same command is run by hand in many entries. |
| `privacy-check` | `PostFileSave` on `cities`, `skeleton/core`, `skeleton/adapters`, `skeleton/warehouse`, `services` | `pnpm check:privacy` | `portal-adapters` task 5 widened its matcher to include `skeleton/adapters`. |
| `accessibility-review` | `PostFileSave` on `*.tsx` | Agent prompt: check the component against the accessibility steering file, without editing files | Named in 34 entries. |
| `prompt-change-evaluation` | `PostFileSave` on `skeleton/ai/prompts/*` | `pnpm ai:evaluate` | Never fired. `skeleton/ai/` does not exist, and `pnpm ai:evaluate` is not yet a script in `package.json`. |
| `tests-after-each-task` | `PostTaskExec` | `pnpm verify` | Named in `portal-adapters` task 1. The Setup entry says it runs `pnpm verify` "so that the hook command has no `&&` on Windows". |

What the accessibility hook found, quoted from the log:

- `design-system` task 8: "the main button offered a disabled state with no look of its own, so the option was removed".
- `design-system` tasks 14.1 to 14.4: "'Clear filters' disappears when pressed, so focus now moves to the list's heading".
- `kit-ui` task 5: "`main` had `outline-none`, removed so focus is never hidden".
- `kit-ui` task 12: "the Remove button first focused an element that cannot take focus; now the next row's link or `main`".
- `kit-ui` task 13: "The hook's axe finding (copy field outside a landmark) was fixed by making it a named region."

The Git pre-commit hook in `.githooks/pre-commit` is not a Kiro hook. It runs `pnpm verify` and `pnpm check:privacy`. The log records it stopping two commits: once because an app's `typecheck` script "pointed at a missing file", and once on the flaky KU10 guard ("AssertionError: expected 19 to be greater than 20").

## Spec-driven development compared with plain chat

**Specs.** Nine spec folders are in `.kiro/specs/`, each with `requirements.md`, `design.md` and `tasks.md`.

- Seven feature specs: `kit-core`, `portal-adapters`, `design-system`, `kit-ui`, `lease-check`, `inspection-finder`, `add-a-city`.
- Two Bugfix specs: `mapping-empty-ids` and `live-driver-row-count`. Each is written as current, expected and unchanged behaviour.
- The requirements use EARS wording. The word "SHALL" appears 876 times across the nine `requirements.md` files.
- Top-level tasks: 105 of 138 are ticked. `kit-core` 17 of 17, `portal-adapters` 16 of 16, `design-system` 12 of 22, `kit-ui` 17 of 23, `lease-check` 11 of 18, `inspection-finder` 12 of 19, `add-a-city` 8 of 11, `mapping-empty-ids` 7 of 7, `live-driver-row-count` 5 of 5.
- Approval: the maintainer approved `kit-core` and `portal-adapters`. Specs 3 to 7 were approved under the owner's standing approval for the deadline run (`docs/decisions/013-deadline-run-scope.md`). The two Bugfix specs were approved by the lead under the same decision.
- Changes found while building were written back into the specs as numbered changes, C1 to C49. Example: "Changes C1 to C14 were written into `docs/build-spec.md`, the steering files and `docs/decisions/001` to `003`."
- The Bugfix specs start with a failing test. From `mapping-empty-ids`: "Failing test first: `skeleton/core/test/empty-ids.test.ts` … failed with 'AssertionError: expected [ 'chicago:license:0' ] to not include 'chicago:license:0''".

**Work done without a spec**, as the log records it:

- Two chores: "none beyond the shell".
- Chicago was added by following build-spec section 19 with the `add-a-city` skill, before the `add-a-city` spec existed.
- Two test-only fixes, with no Bugfix spec: the KU10 guard, and `add-a-city` task 8.3 ("Test-only change; no product code changed, so no Bugfix spec").

**The comparison itself.** `docs/experiments.md` is meant to record one mapping built by plain chat and once with spec, steering and MCP. It says "No runs recorded yet." The comparison has not been made.

## Steering

15 steering files are in `.kiro/steering/`. Inclusion, from each file's front matter:

| Inclusion | Files |
|---|---|
| always (5) | `00-operating-rules`, `product`, `structure`, `tech`, `working-habits` |
| fileMatch (8) | `ai-rules`, `api`, `city-mapping`, `domain-model`, `infrastructure`, `portals`, `ui-and-accessibility`, `warehouse` |
| auto (1) | `plain-language` |
| manual (1) | `add-a-city` |

Setup created 14 of them. `working-habits` was added later (commit `81a625b`).

How often each file is named in the "Kiro features used" line of the 85 entries after Setup (79 of them have that line): `tech` 45, `working-habits` 40, `00-operating-rules` 35, `ui-and-accessibility` 35, `plain-language` 29, `portals` 26, `product` 20, `domain-model` 14, `structure` 14, `city-mapping` 11, `add-a-city` 1 (Austin). `ai-rules`, `api`, `infrastructure` and `warehouse` are named in none. Their fileMatch folders do not exist yet.

Steering was also changed when a spec changed the rules. Examples: `portal-adapters` task 15 updated `portals`, `city-mapping` and `tech`; `mapping-empty-ids` updated `city-mapping.md` "Place"; `live-driver-row-count` updated `portals.md`.

## MCP

`.kiro/settings/mcp.json` lists two servers:

- `socrata`, a remote server (`https://socrata.caseyjhand.com/mcp`).
- `opengov-chicago`, run with `npx -y opengov-mcp-server@latest` and `DATA_PORTAL_URL` set to `https://data.cityofchicago.org`.

The agent could not write this file: "a permission rule blocks agent writes under `.kiro/settings/`". The maintainer created it by hand on 3 December (commit `3905b3c`). Until then, `kit-core` recorded: "No MCP server or power was used".

The `socrata` server is named in 4 entries:

- Chicago: `socrata_get_dataset` and `socrata_query_dataset`, "for counts, distinct values, the map centre and place choice". The column lists came from the portal directly, because "the MCP server gives no display names".
- `inspection-finder` task 2.2 and `lease-check` task 2.2: `socrata_query_dataset`, to choose the places the end-to-end journeys use. Lease Check: "each checked on the live portal with the MCP tool on 4 Dec 2026".
- Austin: `socrata_get_dataset` and `socrata_query_dataset`, "which answered every call".

The `opengov-chicago` server: no entry records a call.

The `data-detective` agent is the only agent with an MCP tool (`@socrata`, `includeMcpJson: true`).

## Property-based testing

- **Library.** fast-check 4.11.0, with Vitest. No Python code exists yet, so Hypothesis is not used.
- **Properties in the specs.** 72 correctness properties are named in the specs' requirements and design files: P1 to P11 (`kit-core`), PA1 to PA8 (`portal-adapters`), DS1 to DS18 (`design-system`), KU1 to KU12 (`kit-ui`), LC1 to LC4 (`lease-check`), IF1 to IF6 (`inspection-finder`), AC1 to AC8 (`add-a-city`), ME1 to ME3 (`mapping-empty-ids`), RC1 and RC2 (`live-driver-row-count`).
- **Properties named in test code.** 54 of them are named in `*.test.ts` and `*.test.tsx` files: P1 to P11, PA1 to PA8, 14 DS properties (DS1, DS3 to DS14, DS17), all 12 KU properties (KU1 to KU12), IF1 to IF3, LC1, ME1 to ME3, RC1 and RC2. Three more are checked outside those files: LC4 and IF4 in the end-to-end journeys under `skeleton/ui/e2e/`, and DS2 in the story test helpers (`skeleton/ui/test/stories-setup.ts` and `story-checks.ts`).
- **Not in any test code:** AC1 to AC8, DS15, DS16, DS18, LC2, LC3, IF5 and IF6.
- **Files.** 38 files named `*.property.test.ts` or `*.property.test.tsx` are tracked in Git. No such file is untracked.
- **Runs.** Most properties run 200 cases. Some design-system properties run 250 or 300, and one privacy-check property runs 1,000.

Counterexamples found and fixed, quoted from the log:

- PA2: "Counterexample found by PA2, seed -775680542, shrunk: an empty table, page size 1 … The next page repeated a row identifier, and the read stopped with `paging-inconsistent`, although the dataset version had changed". Fixed in `src/paging.ts`.
- PA6: "one Socrata row whose `place_id` is stored as `"P4 "` … `snapshotRows` compared with core's `cell`, which trims, and gave one." Fixed in `src/snapshot.ts`.
- DS8: "very large counts overflowed the height formula to `Infinity`".
- DS7: "a chosen value the records lack had no visible chip".
- KU1: "one alteration (an `addr:` place turned into an identifier place) gave a valid address; the alteration now also adds a match".
- KU11: its first run found that the "Try again" button of the incomplete empty state was printed. It was fixed.

Negative controls, where the code was broken on purpose to show that the property fails, then restored: ME1 ("Property failed after 5 tests", counterexample `c_pid: " p3 "`), RC1 and RC2 ("Tests 2 failed (2)"), DS13 and PA8.

The log also records properties that found nothing. Example: "Property tests P1 to P11 pass at 200 runs each. No property test produced a counterexample."

## Powers

Not used in this repository. `PLAN.md` "Needs you" says: "Install the Kiro powers listed in build-spec section 17.6 from the Powers panel in the Kiro IDE. Agents cannot install them." Build-spec 17.6 names seven powers: `aws-amplify`, `aws-infrastructure-as-code`, `aws-step-functions`, `aws-observability`, `strands`, `aws-agentcore` and `power-builder`. Packaging the kit as a Kiro power is `PLAN.md` spec 21 (`kit-power`), not started. The `power/` folder does not exist.

## Skill and workflow

- **Skill.** `.kiro/skills/add-a-city/SKILL.md`. Used for Chicago and for Austin, where it was "loaded as `skill::add-a-city`". The `add-a-city` spec fixed one gap in it (G1): step 8 lacked `pnpm test:live`, `pnpm snapshot:save`, the 10 MB rule and `pnpm check:privacy`.
- **Workflow.** `.kiro/workflows/add-a-city.workflow.json`, created in Setup. No entry records a run. The `add-a-city` spec records that its format is not yet confirmed in Kiro's documentation (G2, G4) and that its repeat has no stop condition (G3). Tasks 9.1 to 9.3 are planned.

## How the counts were made

PowerShell, run from the repository root on 4 December 2026 at commit `5c27820`. A log entry is a section that starts with `## ` in `docs/kiro-log.md`.

| Count | Command |
|---|---|
| Log entries and surfaces | `$e = [regex]::Split((Get-Content docs\kiro-log.md -Raw), '(?m)^(?=## )') \| Select-Object -Skip 1`, then `($e \| ? { $_ -match 'Surface: IDE' }).Count`, and the same for `Surface: ACP client` and for entries with no `Surface:` |
| Agents, hooks, MCP and sub-agents in the log | `($e \| ? { $_ -match '<name>' }).Count`, with `accessibility hook\|accessibility-review` for the accessibility hook; each match was then read to tell a run from a mention |
| Steering files named | the same split, on the "Kiro features used" line of each entry after Setup |
| Specs, steering files, agents, hooks | `Get-ChildItem .kiro\specs -Directory`, `Get-ChildItem .kiro\steering -File`, `Get-ChildItem .kiro\agents`, and the `hooks` list in `.kiro\hooks\kit.json` |
| Ticked top-level tasks | lines matching `^- \[x\]` against all lines matching `^- \[.\]` in each `tasks.md` |
| "SHALL" | `[regex]::Matches(<all requirements.md text>, 'SHALL').Count`, case-sensitive |
| Property test files | `git ls-files \| ? { $_ -match '\.property\.test\.tsx?$' }`, and `git ls-files --others --exclude-standard` for untracked files |
| Properties in specs and tests | the IDs P1 to P11, PA1 to PA8, DS1 to DS18, KU1 to KU12, LC1 to LC4, IF1 to IF6, AC1 to AC8, ME1 to ME3, RC1 and RC2, matched as whole words in the specs' `requirements.md` and `design.md` and in tracked `*.test.ts(x)` files under `skeleton/`, `apps/` and `scripts/`; then `git grep -w` for the rest |