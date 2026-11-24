---
inclusion: fileMatch
fileMatchPattern: ["services/api/**"]
---

# Report API

Source: docs/build-spec.md sections 11, 15 and 16.3. The API runs on Amazon API Gateway with AWS Lambda, in TypeScript.

## Endpoints

| Method and path | Returns |
|---|---|
| `GET /v1/cities` | Cities, their apps, terms and freshness |
| `GET /v1/cities/{city}/search?q=&app=` | Address or business suggestions |
| `GET /v1/cities/{city}/nearby?lat=&lon=&radius=&app=` | Places near a point |
| `GET /v1/places/{placeId}` | Place, summary, comparison statistic, freshness, questions to ask |
| `GET /v1/places/{placeId}/records?kind=&status=&from=&to=&cursor=` | A page of records |
| `GET /v1/places/{placeId}/explain?lang=` | AI summary, or the standard summary with `"ai": false` |
| `POST /v1/places/{placeId}/ask` with `{ question, lang }` | Answer with record citations |
| `GET /v1/glossary/{city}` | Reviewed glossary entries |
| `GET /v1/datasets/health` | Freshness and quality per dataset |

## Rules

- Every response is JSON validated by zod schemas shared with the apps. Import the schemas from `skeleton/core`. Never redefine them in the API.
- Every response carries `dataLoadedAt` and `dataVersion`.
- Errors use one shape with a code and a plain message. Follow the plain-language rules for the message.
- Validate every input with zod. Escape and length-limit user text. Parameterise all SQL.
- AI endpoints (`explain`, `ask`) have stricter request limits than the rest. WAF request limits apply to all routes.
- The browser sends only a place, a language and, for Ask, a question. The server fetches all records itself.
- `glossary` returns only entries with `"reviewed": true`.
- Logs never contain user queries joined with location, and never contain blocked-field values.
- "Near me" coordinates are used for the query only and never stored.
- A search with no match says so clearly and offers nearby addresses.

## Requirements

- WHEN a user selects a place, THE SYSTEM SHALL show the number of open and closed records, the most recent record date and the time the data was loaded.
- WHEN no records exist for a place, THE SYSTEM SHALL say that none were found and that this does not prove there are no problems.
- WHEN an AI reply cites a record that does not belong to the place, THE SYSTEM SHALL discard the reply and show the standard summary.
- WHEN an AI reply states a number that differs from the computed value, THE SYSTEM SHALL discard the reply and show the standard summary.
- WHILE AI features are switched off, THE SYSTEM SHALL provide every other feature unchanged.
- WHERE a city publishes no unit counts, THE SYSTEM SHALL omit the comparison statistic.

## Speed targets (tested in CI)

- Search suggestions: 150 ms at the 95th percentile, measured at the API.
- Report data: 300 ms at the 95th percentile.

## Correctness properties (docs/build-spec.md section 16.2)

Write a fast-check property test for each:

6. Summary counts equal the number of matching records.
7. Paging through a result returns each record exactly once.
14. For any search text, the service answers within its speed target or returns a clear "not found".
