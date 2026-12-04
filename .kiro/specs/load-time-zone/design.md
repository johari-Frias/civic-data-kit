# Design: load times in the reader's time zone

## Fix

- `formatDateTime(iso, locale, timeZone = "UTC")` formats with `year: "numeric"`, `month: "short"`, `day: "numeric"`, `hour: "numeric"`, `minute: "2-digit"` and `timeZoneName: "short"`. `Intl.DateTimeFormat` does not allow `timeZoneName` together with `dateStyle` or `timeStyle` (Node 24 throws "Invalid option"), so the fields are named one by one. For `en-US` this gives the same text as `dateStyle: "medium", timeStyle: "short"` plus the zone: "Nov 23, 2026, 3:30 PM EST".
- `UiProvider` keeps the zone in state. It starts at the `timeZone` prop, or "UTC" when none is given, so the prerender and the first browser render agree and React hydrates without a text mismatch. When no prop is given, an effect after hydration sets the state to `Intl.DateTimeFormat().resolvedOptions().timeZone`, and every exact date-time renders again in that zone. Server rendering runs no effect, so prerendered pages and the `renderToString` unit tests stay in UTC.
- The apps load city data after hydration, so a reader never sees a UTC load time on a working page.

## Options not taken

- The city's time zone (`city.json` `timezone`): right for a city tool, but every caller of `ui.dateTime` would need the city, and the Saved screen lists places from several cities. The reader's own zone with the zone named is correct for every screen.
- Leave UTC and only name it: correct, but makes every reader convert times.

## Tests

- Unit: the `formatDateTime` and `UiProvider` examples now end with the zone name.
- Property TZ1 in `skeleton/ui/test/format.property.test.ts`, 200 runs, zones drawn from `Intl.supportedValuesOf("timeZone")`.
- End-to-end TZ2 in `skeleton/ui/e2e/lease-check/time-zone.spec.ts`: the recorded New York report journey with `timezoneId` "America/New_York" and "Asia/Tokyo". It is written first and fails before the fix.
- The freshness badge stories compute their expected text in the browser's zone.
