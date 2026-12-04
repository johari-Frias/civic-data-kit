# Bugfix: load times are shown in UTC

Approved by the lead under the deadline-run standing approval (docs/decisions/013): it fixes a wrong time on the screens of both live apps (kit-ui requirement "show the time the data was loaded"), found by the demo check on 4 December 2026 after the 11:00 feature freeze, which allows fixes.

## Defect

At 10:32 Eastern on 4 December 2026, with the browser set to New York time, both live apps showed load times such as "3:32 PM", which is the time in UTC. The same is true of "Snapshot from {date}", the sources part, the print header and the Saved screen. A reader has no way to tell that the time is in UTC.

Root cause: `UiProvider` (`skeleton/ui/src/provider.tsx`) formats exact date-times with `timeZone = "UTC"` by default, so that the server prerender and the browser agree, and `KitDocument` never passes another zone. `formatDateTime` (`skeleton/ui/src/format/dates.ts`) does not print the zone.

## Requirements

### Requirement 1: exact date-times in the reader's time zone, with the zone named

1. WHEN a screen runs in a browser, THE SYSTEM SHALL format every exact date-time (load time, snapshot time, saved time, print time) in the browser's own time zone, as `Intl.DateTimeFormat().resolvedOptions().timeZone` gives it.
2. THE SYSTEM SHALL write the time zone's short name after every exact date-time (for example "Dec 4, 2026, 10:32 AM EST"), so that a time is never shown without its zone.
3. WHILE a page is prerendered at build time, THE SYSTEM SHALL format exact date-times in UTC and name UTC, so the prerendered text is still correct.
4. WHERE a caller passes `timeZone` to `UiProvider`, THE SYSTEM SHALL use that zone and not the browser's.

### Unchanged behaviour

5. THE SYSTEM SHALL keep formatting calendar dates (`YYYY-MM-DD`) as the same day in every zone (DS12).
6. THE SYSTEM SHALL keep relative load times ("Loaded 2 days ago") unchanged and never in the future (DS12).

## Correctness properties

- **TZ1.** For any instant and any IANA zone the platform supports, `formatDateTime(iso, locale, zone)` reads back (with `formatToParts`) the year, month, day, hour and minute of that instant in that zone, and ends with that zone's short name from `Intl` for that instant.
- **TZ2.** With the browser's zone set to a zone Z (Playwright `timezoneId`), the report's exact load time is the fixed clock formatted in Z with Z's short name.
