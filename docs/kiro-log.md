# Kiro log

This log records how Kiro was used to build the Civic Data Kit (docs/build-spec.md section 17.9). Append one entry after each spec task. Never edit or delete earlier entries.

Each entry has:

- **Spec and task:** the spec name and task number, or the setup or chore it belongs to.
- **Kiro features used:** spec, steering file, hook, agent, MCP tool, power, property test, surface.
- **What happened:** what was done, including any property-test counterexample and how it was resolved.
- **Evidence:** the path to test output, a screenshot or a trace.

Bugfix specs and Quick Specs are recorded here too.

---

## Setup: Kiro configuration

- **Spec and task:** Setup from docs/build-spec.md section 17, before the first spec.
- **Kiro features used:** steering files, custom agents, hooks, skill, workflow, MCP configuration. Surface: IDE.
- **What happened:** Created the Kiro configuration described in section 17.
  - Steering files in `.kiro/steering/`:
    - `00-operating-rules.md` (always), copied verbatim from section 1.
    - `product.md` (always), from section 2.
    - `tech.md` (always), from section 4 and the workspace commands.
    - `structure.md` (always), from section 3.
    - `domain-model.md` (fileMatch `skeleton/core/**`, `services/**`), from section 5.
    - `city-mapping.md` (fileMatch `cities/**`), from sections 6 and 7, plus the New York facts verified against the live portal on 2026-11-23.
    - `portals.md` (fileMatch `skeleton/adapters/**`, `services/ingest/**`), from section 7.1.
    - `warehouse.md` (fileMatch `skeleton/warehouse/**`, `services/ingest/**`), from section 9.
    - `api.md` (fileMatch `services/api/**`), from section 11.
    - `ui-and-accessibility.md` (fileMatch `**/*.tsx`), from section 12 and `docs/design.md`.
    - `ai-rules.md` (fileMatch `skeleton/ai/**`, `services/ask-agent/**`), from section 13.
    - `infrastructure.md` (fileMatch `infra/**`), from section 14.
    - `plain-language.md` (auto), from section 12.6.
    - `add-a-city.md` (manual), from section 19.
  - Custom agents in `.kiro/agents/`: `data-detective.md` (as written in section 17.3), `plain-language-reviewer.md`, `accessibility-auditor.md`, `privacy-reviewer.md`.
  - Hooks in `.kiro/hooks/kit.json`: `mapping-conformance`, `glossary-coverage`, `privacy-check`, `accessibility-review`, `prompt-change-evaluation`, `tests-after-each-task`. The last runs `pnpm verify` instead of `pnpm typecheck && pnpm test --run`, so that the hook command has no `&&` on Windows.
  - Skill: `.kiro/skills/add-a-city/SKILL.md`.
  - Workflow: `.kiro/workflows/add-a-city.workflow.json`.
  - MCP configuration: `.kiro/settings/mcp.json` with the `socrata` and `opengov-chicago` servers, both disabled until the maintainer reviews them. This file could not be written by the agent because a permission rule blocks agent writes under `.kiro/settings/`. The maintainer must create it by hand.
- **Evidence:** `.kiro/`

## kit-core: tasks 1 to 15

- **Spec and task:** `kit-core`, tasks 1 to 13, 14.1, 14.2, 14.4, 14.6 and 15. Tasks 14.3, 14.5 and 16 stay open for the `housing-violations` mapping (see C14 in `.kiro/specs/kit-core/requirements.md`).
- **Kiro features used:** spec (requirements, design and tasks approved by the maintainer); steering (`00-operating-rules`, `product`, `tech`, `structure`, and the `domain-model` and `city-mapping` fileMatch files); custom agents `privacy-reviewer` and `plain-language-reviewer`; sub-agents for live data collection and glossary drafting; property-based tests with fast-check. Surface: IDE. No MCP server or power was used: both MCP servers are disabled until the maintainer reviews them.
- **What happened:**
  - Built `@civic-data-kit/core`: model and schemas, city, mapping and glossary files, value and date reading, status, severity, address normalisation (USPS Publication 28 tables copied from the live pages), the normaliser, summaries, freshness, questions to ask the landlord, the conformance suite and the Node-only city loader. Built the privacy check in `scripts/privacy.ts`.
  - Property tests P1 to P11 pass at 200 runs each. No property test produced a counterexample. Two unit tests failed on the first run and were fixed: `12½` merged into `121 2` (vulgar fractions now keep a space before them), and blocked-field paths printed `join.1` instead of `join[1]`.
  - New York: `city.json`, the `housing-complaints` and `restaurant-inspections` mappings and a 26-entry draft glossary pass conformance. The live check found 225 exact duplicate restaurant rows, which the normaliser rejects as `duplicate`.
  - A re-fetch of the violations sample with `novdescription` found a person's first name and part of a phone number in 2 of 42 rows. The file was discarded, the column stays blocked, and C14 was revised. The privacy reviewer also found that the deployment log quoted part of that text; the quote was removed before any commit.
  - The privacy reviewer's findings led to new privacy-check rules: apartment tokens, free-text columns, case-insensitive key matching and email addresses. The plain-language reviewer's wording fixes were applied to seven glossary entries.
  - Changes C1 to C14 were written into `docs/build-spec.md`, the steering files and `docs/decisions/001` to `003`.
- **Evidence:** `pnpm verify` (14 test files, 113 tests), `pnpm test:conformance` (20 tests), `pnpm test:glossary` (3 tests). `pnpm check:privacy` reports only the four unmapped `housing-violations` fixtures. Data evidence: `docs/deployments/nyc.md`.
## kit-core: tasks 14, 16 and 17 (C15)

- **Spec and task:** `kit-core`, tasks 14.3, 14.5, 16 and the new task 17 (optional description and New York housing violations, change C15 approved by the maintainer).
- **Kiro features used:** spec change recorded in requirements, design and tasks; steering (`domain-model`, `city-mapping`, `ui-and-accessibility`); sub-agents for glossary drafting, CI setup and documentation; property-based tests. Surface: IDE.
- **What happened:**
  - `description` is now optional on records and mappings. A mapping without it must map `category`, and a row with neither is rejected as `no-description`. The mapping generator in the property tests now covers mappings without a description; P1 to P11 still pass.
  - Wrote `cities/nyc/housing-violations.mapping.json` with `apartment` and `novdescription` blocked. Violations and complaints for the same HPD building share one place ID.
  - Added 23 draft glossary entries whose `sourceText` is the "Full Description" from HPD's data dictionary. No row text was read for this.
  - Added the pre-commit hook and the CI workflow, with action versions checked against their release pages.
- **Evidence:** `pnpm verify` (14 test files, 128 tests), `pnpm test:conformance` (29 tests, three datasets), `pnpm test:glossary` (4 tests), `pnpm check:privacy` (passed).