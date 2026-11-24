---
inclusion: auto
name: plain-language
description: Wording rules for user-facing text. Use when writing labels, summaries, empty states or error messages.
---

# Plain-language wording

Source: docs/build-spec.md sections 2.6, 12.6, 12.8 and 13.5, and operating rule 5. Apply these rules to every user-facing string, glossary entry, AI prompt instruction and error message, in English and Spanish.

## Rules

- Use short sentences and common words. No jargon.
- Say "record", not "offence".
- Say what the city reported, not what is true. For example "The city recorded a leak", not "The building has a leak".
- A record is a record, not a verdict. Never judge an owner, a landlord or a business.
- Never address or describe an owner. Never name an individual person. Business trade names are allowed.
- No predictions, no risk words, no rankings across cities, no legal advice. Never advise anyone to sue or withhold rent.
- Put a plain sentence first, then the numbers. For example "3 things are still open here.", with the counts as pills beneath.
- Introduce each piece of official text with "The city wrote:". Never change the official wording.
- Show the city's own severity label beside the shared severity. Never compare severity across cities.

## Fixed text

| Where | Text |
|---|---|
| Every empty state | No records were found, and this does not prove there are no problems. |
| Every AI panel label | AI summary. Check the records below. |
| Footer on every page | These are the city's records. They are not a verdict, and this is not legal advice. |
| Ask, when the records do not answer | I can't tell from these records. |
| Snapshot mode | Snapshot from {date} |

## Other rules

- Every figure shows its source link and when the data was loaded.
- Error messages follow the same rules: a plain message in short sentences, no codes or jargon shown as the message.
- No hard-coded user-facing strings. Put every string in the English and Spanish message catalogues. Mark Spanish text for human review.
- Label AI text in other languages as machine translated.
