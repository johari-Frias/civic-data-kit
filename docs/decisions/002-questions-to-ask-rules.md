# 002. Rules for "Questions to ask the landlord"

## Status

Accepted with the `kit-core` spec.

## Context

Lease Check shows "Questions to ask the landlord", derived from a building's records (`docs/build-spec.md` section 2.4). Section 12.5 forbids hard-coded user-facing strings, and both apps are in English and Spanish. Rule 5 says a record is a record, not a verdict, and forbids risk scores. AI features are optional, and the app must work fully without them.

## Decision

`questionsFor` in `skeleton/core/src/questions.ts` applies five fixed rules to one building's own records. A business gets no questions. `today` is the current date in the city timezone. The rules run in this order, and a rule that matches no record gives no question:

| Order | Rule ID | Matches | Numbers |
|---|---|---|---|
| 1 | `open-serious` | Open records with severity `high` | `count` |
| 2 | `open-other` | Open records with any other severity | `count` |
| 3 | `open-over-a-year` | Open records with an event date more than 365 days before today | `count`, `oldestYear` |
| 4 | `repeated-category` | Each category with 3 or more records with an event date 0 to 1,095 days before today. At most 3 categories, by count, highest first, then by category name. | `category`, `count` |
| 5 | `recent-complaints` | Complaint records with an event date 0 to 365 days before today | `count` |

Each question is a rule ID, its numbers and the IDs of the records behind it, sorted. A building with no records gets no questions. The same records always give the same list.

The thresholds are constants in `questions.ts`. Changing one is a spec change.

The English and Spanish wording for each rule ID lives in the message catalogues, which belong to the `i18n` and `lease-check` specs. The wording asks and never judges.

## Options considered

- **The core module returns finished English sentences.** Rejected. Section 12.5 forbids hard-coded user-facing strings, and the core module would then have to hold Spanish text too.
- **The AI layer writes the questions.** Rejected. AI text is optional, and the questions must be there when AI features are switched off.
- **Fixed rules that return a rule ID, numbers and record IDs.** Chosen.

## Consequences

- Wording sits in one place per language, so it can be translated and checked against the plain-language rules without touching the core module.
- The output is data, so tests can check it exactly: every question cites at least one record, and only records of that building (property P11).
- The `i18n` and `lease-check` specs must provide a message for each of the five rule IDs in English and Spanish.
- A new rule needs a new rule ID, messages in both catalogues and a spec change.
