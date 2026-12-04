---
inclusion: always
---

# Technology and commands

Source: docs/build-spec.md section 4 and the workspace files at the repository root.

## Stack

| Area | Choice | Notes |
|---|---|---|
| Languages | TypeScript (strict) for kit, apps, API, infrastructure. Python for the loader and the AI test harness. | Both read the same mapping files |
| Workspace | pnpm workspaces with Turborepo | |
| Front end | Next.js 15, React, server-rendered | Pin version 15. **Confirm** hosting support before upgrading. |
| Styling | Tailwind CSS, accessible component primitives, design tokens | |
| Component catalogue | Storybook | Every shared component has a story |
| Validation | zod | Mapping files, API inputs and outputs, AI replies |
| Map | MapLibre GL JS with Amazon Location Service | A list view must always exist beside the map |
| Address lookup | Amazon Location Service places, plus the warehouse index | |
| Hosting | AWS Amplify Hosting, one Amplify app per application folder | |
| API | Amazon API Gateway with AWS Lambda | |
| Database | Amazon Aurora PostgreSQL with PostGIS and `pg_trgm` | |
| Loader | AWS Step Functions with Python Lambda functions, started nightly by EventBridge | Raw copies kept in S3 |
| SQL models | dbt Core | **Confirm** the version that supports PostgreSQL |
| AI models | Amazon Bedrock | Model chosen by evaluation, not by price. Model ID lives in configuration. |
| Agent | Strands Agents SDK (TypeScript) on Amazon Bedrock AgentCore | |
| AI safety | Own checker plus Amazon Bedrock Guardrails grounding check | |
| Infrastructure | AWS CDK in TypeScript | |
| Monitoring | Amazon CloudWatch alarms, dashboards and synthetic checks. AWS WAF request limits. | |
| Tests | Vitest and fast-check (TypeScript), pytest and Hypothesis (Python), Playwright, axe | |
| Continuous integration | GitHub Actions | Includes a headless Kiro check |

Take exact configuration syntax for AWS services from the matching Kiro power or official documentation, never from memory. Take library options from the installed package's types or its official documentation.

## Workspace facts

- **Package manager:** pnpm 11 workspaces. `pnpm-workspace.yaml` lists the packages `skeleton/*`, `apps/*`, `services/*` and `infra`. Approved dependency build scripts are listed under `allowBuilds` in `pnpm-workspace.yaml`. Add a package there only when it needs a build script, and say why.
- **Task runner:** Turborepo 2 (`turbo.json`).
- **TypeScript:** TypeScript 7, strict, `moduleResolution: "Bundler"`, shared settings in `tsconfig.base.json`. Each package's `tsconfig.json` extends it.
- **Internal packages:** export TypeScript source directly through `exports` in their `package.json` (for example `"./src/index.ts"`). Skeleton packages have no build step. Do not add one.
- **Tests:** Vitest 5. The root `vitest.config.ts` defines `test.projects`. Property tests use fast-check 4.
- **Validation:** zod 4.
- **Scripts:** run TypeScript scripts with tsx.
- **Runtime:** Node 24.
- **Python:** 3.12, managed with uv. Tests use pytest and Hypothesis.

## Root commands

| Command | Does |
|---|---|
| `pnpm test --run` | Runs all tests once |
| `pnpm typecheck` | Type-checks every package |
| `pnpm verify` | Type-check, then all tests, then `pnpm test:e2e` (C42; it runs after `pnpm test:ui` once design-system task 5.3 adds that command) |
| `pnpm test:conformance` | Runs the mapping conformance suite |
| `pnpm test:glossary` | Runs the glossary coverage tests |
| `pnpm check:privacy` | Runs the privacy check |
| `pnpm test:live` | Checks the adapters against the live portals. Not part of `pnpm verify` or CI. Run it before recording fixtures and before saving snapshots. |
| `pnpm test:e2e` | Builds both apps with Turborepo, then runs the end-to-end journeys in `skeleton/ui/e2e/` with Playwright on the static builds, in Chromium, Firefox and WebKit at phone and desktop size, with recorded portal responses and a fixed clock. Part of `pnpm verify`. |
| `pnpm test:e2e:live <url>` | Runs the same journeys against a deployed app and the real portals, without replay or clock, leaving out tests tagged `@replay`. The app is found from its `siteUrl`, or given with `--app <app>`. Not part of `pnpm verify` or CI. |
| `pnpm test:e2e:record` | Records the portal responses the journeys use from the real portals into `skeleton/ui/e2e/recordings/<app>/<journey>/`, keeping only the requested columns and refusing any token. Run `pnpm test:live` first. Then run `pnpm check:privacy`, which also checks the recordings (C43). |
| `pnpm snapshot:save` | Saves a snapshot of one dataset: `--city <key> --dataset <datasetKey>` with `--all`, or with `--place <placeId>` repeated. A Socrata app token is read from `SOCRATA_APP_TOKEN` when set. |
| `pnpm fixtures:record` | Records the adapter test fixtures listed in `skeleton/adapters/test/fixtures/plan.json`. `--entry <name>`, repeated, records only those entries. |
| `pnpm deploy:app <app>` | Runs `scripts/deploy-app.ts` for `lease-check` or `inspection-finder`: builds the app, zips its `out/` folder and publishes it with the Amplify manual deployment of docs/decisions/014, then checks the public address. Not part of `pnpm verify` or CI. |

Run `pnpm verify` before reporting any task as done. It includes `pnpm test:e2e`, so the Playwright browsers must be installed.

## Windows

The workspace is developed on Windows. In hook commands and script commands, do not chain steps with `&&` in the hook command. Chain the steps inside a `package.json` script and call that script from the hook, as `pnpm verify` does.
