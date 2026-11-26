/**
 * Shared fast-check settings and generators for the adapter property tests (design.md, "Testing strategy"):
 * logical tables with text, number, date and empty values; mappings over them that differ only in `source`;
 * row and search queries; adversarial text; and blocked and unrequested columns holding generated
 * person-like names, phone numbers and email addresses. Every name here is generated; none is a real person.
 */
import fc from "fast-check";
import { parseMapping, type Mapping } from "@civic-data-kit/core";
import type { Equals, PortalType, RowQuery, SearchQuery } from "../src/types";
import { rowQueryFor, searchQueryFor } from "../src/queries";
import { FAKE_SOURCES, type LogicalColumn, type LogicalRow, type LogicalTable } from "./fake-portals";

/** Every property test runs at least this many cases. */
export const RUNS = { numRuns: 200 } as const;

/** The time limit of a property test that reads the fake portals through the live driver or builds snapshots. */
export const PROPERTY_TIMEOUT_MS = 60_000;

/** A fixed "now", after every generated date. */
export const NOW = new Date("2026-11-24T06:00:00.000Z");

/** Time zones whose clocks do not change between 09:00 and 17:59, the hours the generated dates use. */
export const TIMEZONES = ["America/New_York", "America/Chicago", "America/Los_Angeles", "UTC", "Pacific/Kiritimati", "Pacific/Pago_Pago"] as const;

/** Only values of blocked and unrequested columns hold this mark, so a test can find any that leaked. */
export const MARK = "\u00A7";

export const BLOCKED_COLUMNS = ["owner_name", "owner_phone", "contact_email"] as const;
/** A column that no mapping requests or blocks. It holds person-like values too. */
export const UNREQUESTED_COLUMN = "inspector_notes";

const FIRST_NAMES = ["Alex", "Sam", "Jordan", "Robin", "Casey", "Morgan", "Taylor", "Jamie"];
const LAST_NAMES = ["Ivanova", "Okafor", "Lindqvist", "Moreau", "Tanaka", "Haddad", "Novak", "Quispe"];

/** A generated person-like name, never a real person's. */
export const personName: fc.Arbitrary<string> = fc
  .tuple(fc.constantFrom(...FIRST_NAMES), fc.constantFrom(...LAST_NAMES), fc.boolean())
  .map(([first, last, initial]) => (initial ? `${first} ${last.slice(0, 1)}. ${last}` : `${first} ${last}`));

/** A phone number in the 555-0100 to 555-0199 range set aside for fiction. */
export const phoneNumber: fc.Arbitrary<string> = fc.integer({ min: 0, max: 99 }).map((n) => `(212) 555-01${String(n).padStart(2, "0")}`);

/** An email address at example.org. */
export const emailAddress: fc.Arbitrary<string> = fc
  .tuple(fc.constantFrom(...FIRST_NAMES), fc.constantFrom(...LAST_NAMES))
  .map(([first, last]) => `${first.toLowerCase()}.${last.toLowerCase()}@example.org`);

const marked = (arb: fc.Arbitrary<string>): fc.Arbitrary<string> => arb.map((v) => `${MARK}${v}${MARK}`);

/** Text that tries to break out of a literal, a LIKE pattern or a query, or to grow under NFKD. */
export const ADVERSARIAL_PIECES = [
  "'",
  "''",
  "\\",
  "\\'",
  "%",
  "_",
  ";",
  "--",
  "/*",
  "*/",
  "(",
  ")",
  " OR 1=1",
  "' OR '1'='1",
  "&",
  "#",
  "=",
  "\n",
  "\r\n",
  "\t",
  "\u0000",
  "😀",
  "e\u0301",
  "\u0130",
  "ß",
  "㎞",
  "ﬀ",
  "O'HARA",
  "100% \\ _ ' OR 1=1 --",
  '"',
  "`",
  "$where",
  "%27",
  "\u200B",
] as const;

/** Adversarial search text: pieces, random Unicode and strings of up to 1 000 characters. */
export const adversarialText: fc.Arbitrary<string> = fc.oneof(
  { weight: 3, arbitrary: fc.array(fc.oneof(fc.constantFrom(...ADVERSARIAL_PIECES), fc.string({ unit: "grapheme-ascii", maxLength: 6 })), { maxLength: 12 }).map((parts) => parts.join("")) },
  { weight: 2, arbitrary: fc.string({ unit: "grapheme", maxLength: 40 }) },
  { weight: 2, arbitrary: fc.constantFrom("413 Central Park", "central park w", "413", "37-12 82 St", "O'Hara's", "Joe's Pizza", "1", "main", "  ", "") },
  { weight: 1, arbitrary: fc.string({ unit: "binary", minLength: 101, maxLength: 1_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 101, max: 1_000 }).chain((n) => fc.constantFrom("A", "'", "㎞", "1 ").map((s) => s.repeat(n))) },
);

const CONTROL_RE = /[\u0000-\u001F\u007F]/;

/** An `Equals` value: adversarial but valid (at most 200 characters, no control characters). */
export const equalsValue: fc.Arbitrary<string> = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom("P1", "P2", "P3", "P4", "p1", " P1") },
  { weight: 2, arbitrary: adversarialText.map((t) => [...t.replace(/[\u0000-\u001F\u007F]/g, "")].slice(0, 200).join("")) },
).filter((v) => !CONTROL_RE.test(v) && [...v].length <= 200);

// ---------------------------------------------------------------- logical tables

const opt = <T>(arb: fc.Arbitrary<T>, emptyWeight = 1): fc.Arbitrary<T | null> => fc.oneof({ weight: 4, arbitrary: arb }, { weight: emptyWeight, arbitrary: fc.constant(null) });

const day = fc.integer({ min: Date.UTC(2000, 0, 1), max: Date.UTC(2026, 10, 20) }).map((ms) => new Date(ms).toISOString().slice(0, 10));
const time = fc.tuple(fc.integer({ min: 9, max: 17 }), fc.integer({ min: 0, max: 59 }), fc.integer({ min: 0, max: 59 })).map(([h, m, s]) => [h, m, s].map((n) => String(n).padStart(2, "0")).join(":"));
/** A wall-clock time from 09:00 to 17:59 in the table's time zone. */
export const wallTime: fc.Arbitrary<string> = fc.tuple(day, time).map(([d, t]) => `${d}T${t}`);

/** Text with at least one character that is not a space. */
const someText = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom("Peeling paint", "No heat", "Leak at ceiling", "Mice", "Café Façade & Co", "O'Hara's", "a \\ b", "50% off", "under_score") },
  { weight: 1, arbitrary: fc.string({ unit: "grapheme", minLength: 1, maxLength: 12 }) },
).filter((s) => s.trim() !== "" && !s.includes(MARK));

const decimal = fc.integer({ min: -100_000, max: 100_000 }).map((n) => n / 100);

export interface TableSpec {
  table: LogicalTable;
  /** The house-number column is text or a number column. */
  houseKind: "text" | "number";
}

/** Logical tables over a fixed set of columns, with text, number, date and empty values, and `minRows` to `maxRows` rows. */
export function tableArbOf(rows: { minRows?: number; maxRows?: number } = {}): fc.Arbitrary<TableSpec> {
  const minLength = rows.minRows ?? 0;
  const maxLength = rows.maxRows ?? 30;
  return fc
    .record({
      timezone: fc.constantFrom(...TIMEZONES),
      houseKind: fc.constantFrom("text" as const, "number" as const),
      arcgisDate: fc.constantFrom("esriFieldTypeDate" as const, "esriFieldTypeDateOnly" as const),
      ckanDate: fc.constantFrom("wall" as const, "utc" as const),
    })
    .chain(({ timezone, houseKind, arcgisDate, ckanDate }) => {
      const columns: LogicalColumn[] = [
        { name: "rec_id", kind: "text" },
        { name: "place_id", kind: "text" },
        houseKind === "text" ? { name: "house", kind: "text" } : { name: "house", kind: "number", integer: true },
        { name: "street", kind: "text", label: "Street name" },
        { name: "boro", kind: "text" },
        { name: "zip", kind: "text" },
        { name: "event_date", kind: "date", arcgisDate, ckanDate },
        { name: "closed_date", kind: "date" },
        { name: "status", kind: "text" },
        { name: "sev", kind: "text" },
        { name: "descr", kind: "text" },
        { name: "cat", kind: "text" },
        { name: "score", kind: "number" },
        { name: "units", kind: "number", integer: true },
        { name: "trade", kind: "text" },
        { name: "owner_name", kind: "text" },
        { name: "owner_phone", kind: "text" },
        { name: "contact_email", kind: "text" },
        { name: UNREQUESTED_COLUMN, kind: "text" },
      ];
      const row: fc.Arbitrary<LogicalRow> = fc.record({
        rec_id: opt(fc.integer({ min: 1, max: 40 }).map((n) => `R${n}`), 1),
        place_id: opt(fc.constantFrom("P1", "P2", "P3", "P4"), 1),
        house: houseKind === "text" ? opt(fc.constantFrom("413", "37-12", "1", "12A")) : opt(fc.constantFrom(413, 1, 12, 3712)),
        street: opt(fc.oneof(fc.constantFrom("CENTRAL PARK WEST", "Central Park West", "82 STREET", "O'HARA'S WAY", "MAIN ST"), someText)),
        boro: opt(fc.constantFrom("MANHATTAN", "Brooklyn", "QUEENS")),
        zip: opt(fc.constantFrom("10025", "11217", "02118")),
        event_date: opt(wallTime, 1),
        closed_date: opt(wallTime),
        status: opt(fc.constantFrom("OPEN", "CLOSE", "Pending")),
        sev: opt(fc.constantFrom("A", "B", "C", "x")),
        descr: opt(someText),
        cat: opt(fc.constantFrom("A1", "B2", "C3")),
        score: opt(decimal),
        units: opt(fc.integer({ min: 0, max: 500 })),
        trade: opt(fc.oneof(fc.constantFrom("JOE'S PIZZA", "Café Uno", "SUBWAY"), someText)),
        owner_name: opt(marked(personName)),
        owner_phone: opt(marked(phoneNumber)),
        contact_email: opt(marked(emailAddress)),
        [UNREQUESTED_COLUMN]: opt(marked(fc.oneof(personName, phoneNumber, emailAddress))),
      });
      return fc.array(row, { minLength, maxLength }).map((generated) => ({ table: { timezone, columns, rows: generated }, houseKind }));
    });
}

/** Logical tables of 0 to 30 rows. */
export const tableArb: fc.Arbitrary<TableSpec> = tableArbOf();

// ---------------------------------------------------------------- mappings

export interface MappingSet {
  /** The same mapping for each fake portal; only `source` differs. */
  byPortal: Record<PortalType, Mapping>;
}

/** Mappings over `tableArb`'s columns, one per portal, that differ only in `source`. */
export const mappingSetArb: fc.Arbitrary<MappingSet> = fc
  .record({
    placeKind: fc.constantFrom("building" as const, "business" as const),
    address: fc.constantFrom<Mapping["fields"]["address"]>({ join: ["house", "street"], separator: " " }, "street", { first: ["street", "boro"] }),
    description: fc.boolean(),
    officialIds: fc.boolean(),
    severity: fc.constantFrom<Mapping["severity"]>({ rule: "map", field: "sev", map: { A: "low", B: "medium", C: "high" } }, { rule: "none" }),
    template: fc.boolean(),
    extra: fc.boolean(),
  })
  .map((r) => {
    const fields: Record<string, unknown> = {
      sourceId: "rec_id",
      eventDate: "event_date",
      address: r.address,
      locality: "boro",
      postcode: "zip",
      status: "status",
      closedDate: "closed_date",
      category: "cat",
      score: "score",
    };
    if (r.description) fields.description = "descr";
    if (r.placeKind === "business" && r.extra) fields.tradeName = "trade";
    if (r.placeKind === "building" && r.extra) fields.unitCount = "units";
    const byPortal = Object.fromEntries(
      (Object.keys(FAKE_SOURCES) as PortalType[]).map((portal) => {
        const json: Record<string, unknown> = {
          schemaVersion: 1,
          city: "testcity",
          datasetKey: "things",
          kind: "violation",
          app: r.placeKind === "business" ? "inspection-finder" : "lease-check",
          placeKind: r.placeKind,
          source: FAKE_SOURCES[portal],
          place: { idScheme: "pid", idField: "place_id", ...(r.officialIds ? { officialIds: { zipcode: "zip" } } : {}) },
          fields,
          status: { open: ["OPEN"], closed: ["CLOSE"], default: "other" },
          severity: r.severity,
          blockedFields: [...BLOCKED_COLUMNS],
          firstYear: 2000,
          freshness: { expectedUpdate: "daily", staleAfterDays: 7 },
        };
        if (r.template) json.recordUrlTemplate = "https://www.example.org/places/{place_id}";
        const parsed = parseMapping(json);
        if (!parsed.ok) throw new Error(`mappingSetArb produced an invalid mapping: ${JSON.stringify(parsed.problems)}`);
        return [portal, parsed.value];
      }),
    ) as Record<PortalType, Mapping>;
    return { byPortal };
  });

// ---------------------------------------------------------------- queries

/** A row query for a mapping: no condition, or the place identifier equal to an adversarial value; small pages. */
export function rowQueryArb(m: Mapping): fc.Arbitrary<RowQuery> {
  const where: fc.Arbitrary<Equals[]> = fc.oneof(
    fc.constant(null).map((): Equals[] => []),
    equalsValue.map((value): Equals[] => [{ column: m.place.idField, value }]),
  );
  return fc.tuple(where, fc.integer({ min: 1, max: 7 })).map(([w, pageSize]) => rowQueryFor(m, w, pageSize));
}

/** A search query for a mapping, with adversarial text and any limit from 1 to 50. */
export function searchQueryArb(m: Mapping): fc.Arbitrary<SearchQuery> {
  return fc.tuple(adversarialText, fc.integer({ min: 1, max: 50 })).map(([text, limit]) => searchQueryFor(m, text, limit));
}
