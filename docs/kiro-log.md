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
