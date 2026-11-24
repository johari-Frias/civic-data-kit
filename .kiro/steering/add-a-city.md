---
inclusion: manual
---

# Adding a city

Source: docs/build-spec.md section 19. Use the `data-detective` agent for discovery and mapping and the `privacy-reviewer` agent for the privacy review. The `add-a-city` skill and the `.kiro/workflows/add-a-city.workflow.json` workflow run these steps.

## Steps

1. Create `cities/<city>/city.json` with the portal's terms and disclaimer, copied from the portal.
2. For each purpose (housing records for Lease Check, restaurant inspections for Inspection Finder), find the dataset with the MCP server or the portal's catalogue.
3. Save the column list and a sample as fixtures (`fixtures/<datasetKey>.columns.json`, `fixtures/<datasetKey>.sample.json`), with blocked fields removed.
4. Draft the mapping file `<datasetKey>.mapping.json`. List blocked fields. Choose the severity rule, or `none`.
5. Run the conformance suite: `pnpm test:conformance`. Fix until it passes.
6. Run the privacy reviewer. Fix every finding. Run `pnpm check:privacy`.
7. Draft glossary entries in `glossary.json` for every category in the sample, in English and Spanish. Mark them `"reviewed": false`. Run `pnpm test:glossary`.
8. Save a snapshot in `snapshots/` for fallback.
9. Add the city to the relevant deployment profiles in `deployments/`.
10. Write `docs/deployments/<city>.md`: what the data looked like, what was unusual, what failed and how it was resolved.

## Rules

- No code outside `cities/` should change. If it must, the skeleton has a gap: stop, fix the skeleton through a spec, then continue.
- Never write a dataset ID, column name or value you did not read from the portal, an MCP tool or the saved fixtures.
- Never mark a glossary entry `"reviewed": true`. Only a person does that.
- Do not finish until `pnpm test:conformance`, `pnpm test:glossary` and `pnpm check:privacy` pass.
- Append an entry to `docs/kiro-log.md` when done.
