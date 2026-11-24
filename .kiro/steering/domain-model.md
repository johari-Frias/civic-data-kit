---
inclusion: fileMatch
fileMatchPattern: ["skeleton/core/**", "services/**"]
---

# Domain model

Source: docs/build-spec.md section 5. Every record from every city is converted into these shapes. The field names are fixed. Do not rename, add or drop fields without a spec change approved by the user.

## Types

```ts
type Severity = "high" | "medium" | "low" | "info" | "unknown";
type Status = "open" | "closed" | "other";
type RecordKind = "violation" | "complaint" | "inspection" | "service-request" | "permit";

interface Place {
  placeId: string;            // `${city}:${officialId}` or `${city}:addr:${normalisedAddress}`
  city: string;               // city key, for example "nyc"
  kind: "building" | "business";
  address: string;            // display form
  normalisedAddress: string;
  lat?: number;
  lon?: number;
  officialIds?: Record<string, string>;  // identifiers the city publishes
  tradeName?: string;         // businesses only, never a person's name
  unitCount?: number;         // buildings only, where published
}

interface CivicRecord {
  id: string;                 // `${city}:${datasetKey}:${sourceId}`
  city: string;
  datasetKey: string;
  kind: RecordKind;
  placeId: string;
  eventDate: string;          // ISO date
  closedDate?: string;
  status: Status;
  severity: Severity;
  sourceSeverityLabel?: string;  // the city's own label
  category?: string;          // glossary key
  description: string;        // original text, unchanged
  result?: string;            // inspections: result as published
  score?: number;
  sourceUrl: string;          // link to the official record or dataset
  loadedAt: string;           // ISO date-time
}

interface Summary {
  placeId: string;
  total: number;
  open: number;
  closed: number;
  bySeverity: Record<Severity, { open: number; closed: number }>;
  mostRecent?: { id: string; eventDate: string };
  byYear: Array<{ year: number; count: number }>;
  dataLoadedAt: string;
  stale: boolean;
}
```

The types and their zod schemas live in the `model` module of `skeleton/core`. Every other package, including the API and the apps, imports them from there and never redefines them.

## Rules

- Never rewrite `description`. Plain-language text comes from the glossary or the AI layer and is shown beside it.
- `severity` comes only from a mapping rule. If a city publishes no severity, it is `unknown`.
- Keep the city's own severity label in `sourceSeverityLabel` so screens can show it beside the shared severity.
- `tradeName` holds a business trade name only. Never put a person's name in any field.
- A record that cannot be normalised goes to a rejects list with a reason. Never drop a row silently.
- Where a city publishes official building identifiers, join records to places by identifier, not by address text (section 10). Use the `addr:` form of `placeId` only when no identifier is published.

## Core modules (`skeleton/core`)

| Module | Responsibility |
|---|---|
| `model` | The types above and their zod schemas |
| `mapping` | Mapping schema, loader, validation against the saved column list |
| `normalise` | Raw row to `CivicRecord` and `Place`, with a rejects list |
| `address` | Address normalisation. Must be idempotent. |
| `summary` | Builds `Summary` from records |
| `freshness` | Decides whether data is stale from load time and the mapping's threshold |
| `questions` | Rule-based "questions to ask" from record categories |
| `conformance` | Test suite every mapping must pass |

## Requirements

- WHEN a mapping file names a column that is absent from the dataset's column list, THE SYSTEM SHALL reject the mapping and name the missing column.
- WHEN a raw row is read, THE SYSTEM SHALL remove every blocked field before any other step.
- WHEN a raw row cannot be normalised, THE SYSTEM SHALL add it to the rejects list with a reason and SHALL NOT drop it.
- WHEN a dataset is older than its freshness threshold, THE SYSTEM SHALL show a stale-data notice on every screen that uses it. (The `freshness` module sets `Summary.stale` so screens can do this.)

## Correctness properties (docs/build-spec.md section 16.2)

Write a fast-check property test for each of these that applies to the code you touch:

1. Normalising any batch loses no row silently: rows in equals records out plus rejects.
2. Normalising twice gives the same result as once.
3. Any status value maps to exactly one of open, closed or other.
4. No normalised date is in the future or before the dataset's first year.
6. Summary counts equal the number of matching records.
8. Address normalisation is idempotent.
11. For any raw row, no blocked field survives into records, rejects, logs, fixtures or prompts.
12. For any input rows, the TypeScript and Python normalisers produce identical records.
