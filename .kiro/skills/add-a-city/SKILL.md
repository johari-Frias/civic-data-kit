---
name: add-a-city
description: Adds a new city to the Civic Data Kit. Use when asked to add, onboard or map a city or dataset.
---

# Add a city

Follow docs/build-spec.md section 19 step by step.
Use the data-detective agent for discovery and mapping.
Do not finish until the conformance suite passes and the glossary is drafted.

Read `.kiro/steering/add-a-city.md`, `.kiro/steering/city-mapping.md` and `.kiro/steering/portals.md` before starting. The `.kiro/workflows/add-a-city.workflow.json` workflow runs the same steps.

## Steps

1. Create `cities/<city>/city.json` with the portal's terms and disclaimer, copied from the portal.
2. For each purpose, find the dataset with the MCP server or the portal's catalogue. Use the data-detective agent.
3. Save the column list and a sample as fixtures, with blocked fields removed:
   - `cities/<city>/fixtures/<datasetKey>.columns.json`
   - `cities/<city>/fixtures/<datasetKey>.sample.json`
4. Draft the mapping file `cities/<city>/<datasetKey>.mapping.json`. List blocked fields. Choose the severity rule, or `none`. For every field, quote the column found in the column list.
5. Run the conformance suite and fix until it passes:
   ```
   pnpm test:conformance
   ```
6. Run the privacy-reviewer agent on `cities/<city>/`. Fix every finding, then run:
   ```
   pnpm check:privacy
   ```
7. Draft glossary entries in `cities/<city>/glossary.json` for every category in the sample, in English and Spanish, using the official wording as the only source. Mark every entry `"reviewed": false`. Then run:
   ```
   pnpm test:glossary
   ```
8. Save a snapshot in `cities/<city>/snapshots/` for fallback, in the format of build-spec section 6.5. Run `pnpm test:live` first. Then run `pnpm snapshot:save --city <city> --dataset <datasetKey>` with `--all`, or with `--place <placeId>` repeated. A dataset whose full snapshot would be larger than 10 MB uses scope `places`. Then run:
   ```
   pnpm check:privacy
   ```
9. Add the city to the relevant deployment profiles in `deployments/`.
10. Write `docs/deployments/<city>.md`: what the data looked like, what was unusual, what failed and how it was resolved.
11. Append an entry to `docs/kiro-log.md`.

## Rules

- No code outside `cities/` should change. If it must, the skeleton has a gap: stop, fix the skeleton through a spec, then continue.
- Never write a dataset ID, column name or value you did not read from the portal, an MCP tool or the saved fixtures. If you cannot verify one, stop and ask.
- Blocked fields never reach fixtures, snapshots, logs or prompts.
- Never set `"reviewed": true` on a glossary entry. Only a person does that.
- Done means `pnpm test:conformance`, `pnpm test:glossary` and `pnpm check:privacy` all pass.
