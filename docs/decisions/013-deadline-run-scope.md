# 013 — Deadline run: what ships first for Kiroween

**Status:** Decided by the owner on 3 December 2026.

## Context

The project is submitted to Kiroween on 4 December 2026. Operating rule 1 says the work must not be cut because of time. The owner, not the agent, chose what ships first. Nothing in docs/build-spec.md is removed: every spec and task stays planned in PLAN.md and in each spec's tasks.md.

## Decision

For the run that ends at 12:00 US Eastern on 4 December 2026, the owner's scope and stop times win over rule 1. Every other operating rule stays in force: no placeholders, stubs or mock data in what is built, no invented facts, no personal names, no secrets in the repository.

Scope, in this order:

1. Spec 3 `design-system`, spec 4 `kit-ui`, spec 5 `lease-check` and spec 6 `inspection-finder`, on the live driver, with every feature switch off: `warehouse`, `ai.explain`, `ai.ask`, `map`, `comparison`, `lang.es`.
2. Cities: New York City and Chicago in both apps.
3. Only when 1 and 2 are live and verified: spec 7 `add-a-city`, shown by adding Austin.

"Live and verified" means, for each app at its public URL: a working home page (pick a city, type an address or a name, get results); a report with open and closed counts, the most recent record, the record list, a link to the official record for every record, and the freshness date; honest loading, no-records and portal-not-responding states; the approved look in light and dark at phone and desktop width; the not-legal-advice footer and the city's own disclaimer.

Inside each spec, the tasks this list needs are done first. Every other task stays unticked, unchanged.

Clock: feature freeze at 11:00 Eastern on 4 December (after that, only fixes, deploys and documents); stop at 12:00.

Screens and components with no approved design are built in the approved look from the existing tokens, and listed in PLAN.md under "Needs you" for the owner's later review. This replaces the stop in design-system task 6 for this run only. Task 6 stays unticked.

## Options considered

- Build every spec in order with no limit: does not meet the submission date. Not chosen by the owner.
- Ship the two apps on the live driver first, and keep everything else planned: chosen.

## Consequences

- The submission shows both apps working on real city data, with the full kit still planned.
- The README and the submission documents say plainly what is built today and what is planned.
- Tasks left unticked in this run are the next work after the submission.
