---
inclusion: always
---

# Product: Civic Data Kit

The Civic Data Kit is an open-source template that turns a city's public records into simple lookup apps. It ships with two apps built from the same template. Source: docs/build-spec.md section 2.

## The three pieces

1. **Skeleton.** A data layer that reads city open-data portals, a mapping format that translates each city's columns into one shared model, and shared screens.
2. **Lease Check** (`apps/lease-check`). A renter looks up a building and sees its violations and complaints, how serious and how recent they are, and questions to ask before signing.
3. **Inspection Finder** (`apps/inspection-finder`). A diner looks up a restaurant and sees its latest inspection result, serious violations and history.

## Users

| User | Need |
|---|---|
| Renter | Understand a building's record before signing a lease, in plain language, on a phone |
| Diner | Check a restaurant's inspection record quickly |
| Tenant organisation, legal-aid clinic, newsroom | A version set up for their city or neighbourhood |
| Developer or city data office | Fork the kit and add their own city |

## Lease Check features

Build all of these:

- Search by address with suggestions.
- Building report with: address, freshness badge, counts of open and closed records by severity, most recent record, timeline, full record list with filters, map, source link for every record.
- Plain-language explanation of each violation type (glossary).
- "Explain this building": an AI summary where every sentence links to the records behind it.
- "Ask about this building": questions answered only from that building's records.
- "Questions to ask the landlord", derived from the records.
- Context: how the building compares with similar-size buildings in the same city, with the method shown. Only where the city publishes unit counts.
- Save buildings in the browser, share a link, print a clean report.
- English and Spanish.

## Inspection Finder features

Build all of these:

- Search by business name or address, and "near me" with a list and a map.
- Business report with: latest inspection result as the city publishes it, serious violations, inspection history timeline, glossary links, source link for every record, freshness badge.
- "Explain this record" AI summary with the same grounding rules.
- Share and print. English and Spanish.

## Product rules

Apply these to every screen, API response and AI reply:

- Show records about buildings and businesses. Never show names of individual people.
- Every figure shows its source link and when the data was loaded.
- Empty results say: no records were found, and this does not prove there are no problems.
- Never compare severity across cities. Show each city's own labels beside the shared severity.
- Show each city's own disclaimer and terms of use.
- Every page has a footer stating that this is not legal advice.
- AI text is always labelled and always optional. The app works fully without it.

## Requirements that apply across the product

- WHEN a user selects a place, THE SYSTEM SHALL show the number of open and closed records, the most recent record date and the time the data was loaded.
- WHEN no records exist for a place, THE SYSTEM SHALL say that none were found and that this does not prove there are no problems.
- WHEN a dataset is older than its freshness threshold, THE SYSTEM SHALL show a stale-data notice on every screen that uses it.
- WHILE AI features are switched off, THE SYSTEM SHALL provide every other feature unchanged.
- WHERE a city publishes no unit counts, THE SYSTEM SHALL omit the comparison statistic.

## Not building

Do not build any of these. If asked, point to this list and ask the user.

- Risk scores or predictions.
- Profiles of owners.
- Reading a user's lease document.
- A third app in this repository.
- Native mobile apps.
- Password accounts.
- Email or SMS alerts.
