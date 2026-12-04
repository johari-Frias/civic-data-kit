# 009 — Use Storybook 11.0.2 instead of 10.6.9

**Status:** Decided 2026-11-27

## Context

The design-system spec was verified against Storybook 10.6.9 on 2026-11-26.
By the time tasks started, `latest` on npm was 11.0.2 (`@storybook/react-vite` 11.0.2, `@storybook/addon-vitest` 11.0.2).

Storybook 11 is a major release; the spec verified facts (V1–V32) reference 10.x APIs.

## Decision

Use Storybook 11.0.2. The plan rule is to take the reading that matches the build spec most completely. Storybook 11 is the same framework with the same addon names, the same `@storybook/react-vite` package and the same `@storybook/addon-vitest` Vitest plugin. All spec requirements can still be met. Using 10.x on a machine where 11.x is current would require pinning a non-latest major, which adds maintenance burden without benefit.

Updated verified facts: Storybook 11.0.2 (peerDependencies require `storybook ^11.0.2`), `@storybook/addon-vitest` 11.0.2, `@storybook/addon-a11y` 11.0.2, `@storybook/react-vite` 11.0.2.
Vitest: 5.1.2 (workspace already has 5.1.1; 5.1.2 is the latest 5.1.x — will pin workspace to 5.1.2).
Playwright: 1.65.2, `@axe-core/playwright` 4.14.1, `@tailwindcss/vite` 4.3.5.

## Options considered

- Pin Storybook 10.6.9 — rejected; non-latest major with no benefit.
- Storybook 11.0.2 — chosen.

## Consequences

The spec's "Verified facts" section in design.md is updated to reflect these versions before task 1.1 begins.
