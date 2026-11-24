---
inclusion: always
---

# Repository structure

Source: docs/build-spec.md section 3.

## Rules

- The repository is public on GitHub. The MIT licence is in the root `LICENSE` file.
- `.kiro/` sits at the repository root, is committed, and is never ignored.
- There are exactly two application folders: `apps/lease-check` and `apps/inspection-finder`. Do not create a third.
- All code is written new in this repository. Standard open-source libraries and frameworks are fine. List anything else that existed before in the README.
- Both apps are free to use with no login.
- All text is in English, with Spanish as a translation.
- No secrets in the repository.

## Layout

```
civic-data-kit/
├─ .kiro/
│  ├─ steering/        operating rules and guidance files
│  ├─ specs/           one folder per spec
│  ├─ hooks/           hook definitions
│  ├─ agents/          custom agents
│  ├─ skills/          add-a-city
│  ├─ workflows/       add-a-city workflow
│  └─ settings/mcp.json
├─ skeleton/
│  ├─ core/            shared model, mapping schema, normaliser, summaries, freshness
│  ├─ adapters/        socrata, ckan, arcgis behind one interface
│  ├─ ui/              design system, shared screens, Storybook
│  ├─ warehouse/       optional: Python loader, SQL models, query layer
│  └─ ai/              optional: glossary, summary, checker, test set, harness
├─ apps/
│  ├─ lease-check/         application 1
│  └─ inspection-finder/   application 2
├─ services/
│  ├─ api/             report API
│  ├─ ingest/          loading pipeline
│  └─ ask-agent/       question-answering agent
├─ infra/              AWS CDK
├─ cities/             one folder per city
├─ deployments/        one profile per deployment
├─ power/              the kit packaged as a Kiro power
├─ docs/               build-spec, design.md, design-reference, Kiro log, deployment logs, decision records, reports
├─ LICENSE
└─ README.md
```

## Where code goes

- `skeleton/core`, `skeleton/adapters` and `skeleton/ui` are the lean template. Keep them small and readable.
- `skeleton/warehouse` and `skeleton/ai` are optional modules behind feature switches. The apps must work with them switched off.
- App folders hold configuration, routes and app-specific wording. They never hold copies of shared code. Put shared code in `skeleton/`.
- Adding a city means adding files under `cities/<city>/` and nothing else. If a city needs code changes elsewhere, the skeleton has a gap: fix it through a spec.
- Each spec lives in `.kiro/specs/<name>/` with `requirements.md`, `design.md` and `tasks.md`.
- Record each significant choice in `docs/decisions/NNN-title.md`: the choice, the options, the reason.
