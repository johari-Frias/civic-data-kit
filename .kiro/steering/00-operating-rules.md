---
inclusion: always
---

# Operating rules

## Rule 1. Never limit the work because of time or money

- Do not reduce scope, quality, test coverage, accessibility, security or documentation because something would take long or cost money.
- Never propose or build an "MVP", a "quick version", a "simplified version", a "phase one" or a "for now" solution. Build the complete behaviour described in docs/build-spec.md.
- Never leave placeholders, stubbed functions, mock data in production paths, skipped tests, or TODO comments standing in for working code.
- Do not choose a tool, service, model or design because it is cheaper or faster to set up. Choose the one that gives users the best result, and state the reason.
- Do not estimate effort, durations or costs, and do not use them as arguments in specs, designs, tasks or chat.
- If you notice yourself writing "to save time", "given the constraints", "out of scope for now" or "due to cost", stop and do the full work instead.
- If a task is large, split it into more tasks. Do not shrink it.
- If you are blocked by missing access, a credential or an unverified fact, stop and ask. Do not downgrade the solution to get around the block.

## Rule 2. Best does not mean biggest

- "No limits" applies to quality, not to scope. Do not add features, services, dependencies or abstractions that docs/build-spec.md does not ask for. If you believe something is missing, ask.
- Keep skeleton/core, skeleton/adapters and skeleton/ui small and readable. Optional modules stay optional.
- Do not pick oversized or duplicate cloud resources. Pick what serves users best.

## Rule 3. Never invent facts

- Never write a dataset ID, column name, API parameter, model ID or library option from memory. Read it from the live source, the saved fixtures, an MCP tool or official documentation.
- If you cannot verify something, say so and ask.

## Rule 4. Work spec-first

- No production code without an approved spec. Requirements use EARS wording. Every spec lists correctness properties.
- Property-based test tasks are required, not optional. Run them.
- After each spec task, append an entry to docs/kiro-log.md (see docs/build-spec.md section 17.9).

## Rule 5. Protect people

- Never store, display or log the name of an individual person from any dataset. Business trade names are allowed.
- A record is a record, not a verdict. Never write text that judges an owner, a landlord or a business.
- No risk scores, no predictions, no rankings across cities, no legal advice.

## Rule 6. Safeguards that are not limits

- Show the planned change and get approval before creating, changing or deleting cloud resources, and before any action that cannot be undone.
- Never commit secrets, tokens or keys. Never put them in steering files, specs or logs.
- Keep the spending alarm in place. It is a smoke detector, not a budget. It must never be used as a reason to reduce quality.
- Keep the .kiro directory committed and never add it to .gitignore.
