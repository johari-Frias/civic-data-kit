---
inclusion: fileMatch
fileMatchPattern: ["skeleton/warehouse/**", "services/ingest/**"]
---

# Warehouse and loading pipeline

Source: docs/build-spec.md section 9. The warehouse is an optional module behind the `warehouse` feature switch. With it off, both apps work through the live driver.

## Data drivers

The kit reads data through one interface with two implementations.

- **Live driver.** Queries the portal directly through the adapter. If the portal fails, it serves the newest file in `snapshots/` with a visible "snapshot from {date}" label.
- **Warehouse driver.** A nightly pipeline copies each dataset into the database. Deployed apps read from the database through the API. If the API is unavailable, the apps fall back to the live driver.

## Loading pipeline (Python)

One AWS Step Functions state machine run per dataset, started nightly by EventBridge. Steps:

1. **Check.** Read the portal's column list. Compare it with the saved fixture. If columns were added, renamed or removed, record a schema change and stop this dataset. Other datasets continue.
2. **Extract.** Page through rows changed since the last successful run, or all rows on a first run. Remove blocked fields immediately.
3. **Store raw.** Write the rows to S3, partitioned by city, dataset and load date.
4. **Normalise.** Apply the mapping. Write records and rejects.
5. **Upsert.** Insert or update by record `id`. Running the same load twice changes nothing.
6. **Model.** Run the SQL models and their tests.
7. **Measure.** Write data quality results.
8. **Publish.** Update the dataset's load time and bump its data version.

- A failed step leaves the previous good data in place.
- The Python normaliser reads the same mapping files as the TypeScript one. An agreement test runs the saved samples through both and requires identical output.
- Use Python 3.12 managed with uv. Test with pytest and Hypothesis.
- Take Step Functions syntax from the `aws-step-functions` power or official documentation.

## Database tables (Aurora PostgreSQL)

| Table | Holds |
|---|---|
| `cities` | City key, name, configuration |
| `datasets` | City, dataset key, kind, source, last load, data version, freshness state |
| `places` | The `Place` shape, a geometry column, a trigram-indexed normalised address |
| `records` | The `CivicRecord` shape |
| `rejects` | Rows that failed to normalise, with reason, blocked fields removed |
| `load_runs` | One row per pipeline run with status and counts |
| `schema_changes` | Detected column changes, with before and after |
| `data_quality` | Per dataset and run: completeness per field, duplicate count, reject count, freshness |
| `glossary_terms` | Reviewed glossary entries |
| `ai_summaries` | Cached AI summaries keyed by place, language, data version, prompt version and model |
| `place_stats` | Per place counts used for the comparison statistic |

Indexes: trigram on `places.normalised_address` and `places.trade_name`, spatial on `places.geom`, and `(place_id, event_date)` on `records`.

All SQL is parameterised. **Confirm** the Aurora setup for PostGIS and `pg_trgm` from official documentation before relying on it.

## SQL models (dbt Core)

- Three layers: raw (as loaded), cleaned (typed, de-duplicated), served (what the API reads, including `place_stats`).
- Every model has tests for uniqueness, non-null keys and accepted values.
- Publish the lineage graph in the docs (`docs/architecture.md`).
- **Confirm** the dbt version that supports PostgreSQL before pinning it.

## Comparison statistic

- For buildings with a published unit count: violations per unit, compared with other buildings in the same city and the same size band.
- Show it as plain words with the method one tap away.
- Omit it wherever unit counts are not published.
- Never show it across cities.

## Requirements

- WHEN a raw row is read, THE SYSTEM SHALL remove every blocked field before any other step.
- WHEN a raw row cannot be normalised, THE SYSTEM SHALL add it to the rejects list with a reason and SHALL NOT drop it.
- WHEN the portal's column list differs from the saved fixture, THE SYSTEM SHALL stop loading that dataset, keep the previous data and record a schema change.
- IF the API does not respond, THEN THE SYSTEM SHALL fall back to the live driver.
- WHERE a city publishes no unit counts, THE SYSTEM SHALL omit the comparison statistic.

## Correctness properties (docs/build-spec.md section 16.2)

Write a Hypothesis or fast-check property test for each:

10. Loading a dataset twice leaves the database unchanged.
11. For any raw row, no blocked field survives into records, rejects, logs, fixtures or prompts.
12. For any input rows, the TypeScript and Python normalisers produce identical records.
