# Experiments

This file records the comparison required by docs/build-spec.md section 17.9: the same mapping file built once by plain chat and once with spec, steering and MCP. For each approach, count the wrong column names and the failed conformance checks.

- **Approach:** `plain chat` or `spec, steering and MCP`.
- **Dataset:** the city and dataset key, for example `nyc/housing-violations`.
- **Wrong column names:** columns named in the mapping file that are absent from the saved column list in `cities/<city>/fixtures/<datasetKey>.columns.json`.
- **Failed conformance checks:** the numbers of the conformance checks (docs/build-spec.md section 8.3) that failed on the first run.
- **Notes:** anything unusual, and the path to the evidence (test output or transcript).

## Results

No runs recorded yet.

| Approach | Dataset | Wrong column names | Failed conformance checks | Notes |
|---|---|---|---|---|
