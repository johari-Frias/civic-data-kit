# Tasks: load times in the reader's time zone

After every task: `pnpm verify` and a `docs/kiro-log.md` entry.

- [x] 1. Reproduce
  - [x] 1.1 Write `skeleton/ui/e2e/lease-check/time-zone.spec.ts` (TZ2) and see it fail on the current code
    - _Requirements: 1.1, 1.2_
- [x] 2. Fix
  - [x] 2.1 Change `formatDateTime` to name the zone, and `UiProvider` to use the browser's zone after hydration
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  - [x] 2.2 Property test TZ1, and the updated unit examples and stories
    - _Requirements: 1.2, 5, 6_
- [x] 3. Release
  - [x] 3.1 `pnpm verify`, deploy both apps, check a live report's load time in a scripted browser set to New York time
    - _Requirements: 1.1, 1.2_
