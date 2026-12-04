import fc from "fast-check";
import { parseMapping, type Mapping } from "../src/mapping";
import { SEVERITIES, STATUSES, type CivicRecord, type Severity, type Status } from "../src/model";

/** Every property test runs at least this many cases. */
export const RUNS = { numRuns: 200 } as const;

/** A fixed "now": 2026-11-23 15:00 in New York, 2026-11-24 10:00 in Kiritimati. */
export const NOW = new Date("2026-11-23T20:00:00Z");
export const LOADED_AT = "2026-11-23T06:00:00Z";
export const TIMEZONES = ["America/New_York", "America/Chicago", "America/Los_Angeles", "UTC", "Pacific/Kiritimati", "Pacific/Pago_Pago"];

/** Blocked columns of the synthetic dataset, and a marker that only their values contain. */
export const BLOCKED = ["c_owner", "c_phone"] as const;
export const MARK = "\u00A7";

const noMark = (s: string): boolean => !s.includes(MARK);
export const text = fc.oneof(fc.string({ unit: "grapheme-ascii", maxLength: 12 }), fc.string({ unit: "grapheme", maxLength: 8 })).filter(noMark);
const nullish = fc.constantFrom(null, undefined, "", "   ");
const someValue = <T>(arb: fc.Arbitrary<T>): fc.Arbitrary<unknown> => fc.oneof({ weight: 4, arbitrary: arb }, { weight: 1, arbitrary: nullish });

const DAY = 86_400_000;
const msRange = fc.integer({ min: Date.UTC(1990, 0, 1), max: Date.UTC(2026, 10, 30) });
export const dateValue: fc.Arbitrary<unknown> = fc.oneof(
  msRange.map((ms) => new Date(ms).toISOString()),
  msRange.map((ms) => new Date(ms).toISOString().slice(0, 23)),
  msRange.map((ms) => new Date(ms).toISOString().slice(0, 10)),
  msRange.map((ms) => String(ms)),
  msRange.map((ms) => new Date(ms).toISOString().replace("Z", "-05:00")),
  fc.integer({ min: 0, max: 400 }).map((d) => new Date(NOW.getTime() + d * DAY).toISOString().slice(0, 23)),
  fc.constantFrom(
    "0217-07-05T00:00:00.000",
    "1900-01-01T00:00:00.000",
    "2026-02-30",
    "2024-02-29T12:00:00.000",
    "2026-11-24T03:00:00.000",
    "2026-13-01T00:00:00.000",
    "garbage",
    "",
    null,
  ),
);

export const STATUS_VOCAB = ["Open", "OPEN", "Close", "CLOSED", "Pending", "Dismissed", " open ", "n/a"];
const blockedValue = fc.string({ unit: "grapheme-ascii", maxLength: 10 }).map((s) => `${MARK}${s}${MARK}`);

/** Raw rows of the synthetic dataset: messy values, some missing, blocked columns holding marked values. */
export const rawRow: fc.Arbitrary<Record<string, unknown>> = fc.record(
  {
    c_id: someValue(fc.oneof(fc.constantFrom("1", "2", "3", "4", "5"), fc.integer({ min: 1, max: 9 }), text)),
    c_pid: someValue(fc.constantFrom("P1", "P2", "P3")),
    c_bin: someValue(fc.constantFrom("B1", "B2")),
    c_date: dateValue,
    c_closed: dateValue,
    c_status: someValue(fc.constantFrom(...STATUS_VOCAB)),
    c_desc: someValue(text),
    c_desc2: someValue(text),
    c_cat: someValue(fc.constantFrom("A1", "B2", "C3")),
    c_addr: someValue(fc.constantFrom("413 Central Park West", "3rd Ave.", "37 - 12 82nd Street", "Café Façade & Co")),
    c_num: someValue(fc.constantFrom("413", "37-12")),
    c_street: someValue(fc.constantFrom("CENTRAL PARK WEST", "3 AVENUE")),
    c_loc: someValue(fc.constantFrom("MANHATTAN", "Brooklyn")),
    c_zip: someValue(fc.constantFrom("10025", "11217")),
    c_lat: someValue(fc.oneof(fc.double({ min: -95, max: 95, noNaN: true }), fc.constantFrom("40.79", "0", "abc"))),
    c_lon: someValue(fc.oneof(fc.double({ min: -185, max: 185, noNaN: true }), fc.constantFrom("-73.96", "0", "x"))),
    c_sev: someValue(fc.constantFrom("A", "B", "C", "I", "x", "c ")),
    c_label: someValue(fc.constantFrom("EMERGENCY", "HAZARDOUS")),
    c_res: someValue(text),
    c_grade: someValue(fc.constantFrom("A", "B", "Z")),
    c_score: someValue(fc.oneof(fc.constantFrom("12", "abc", "1e3", "Infinity"), fc.integer({ min: 0, max: 99 }))),
    c_trade: someValue(fc.constantFrom("SUBWAY", "Café ☕")),
    c_units: someValue(fc.constantFrom("12", "-1", "3.5", "0")),
    c_owner: blockedValue,
    c_phone: blockedValue,
    c_extra: someValue(text),
    c_obj: fc.constantFrom({ a: 1 }, [1, 2], true, 3.5),
  },
  { requiredKeys: [] },
);

export const rows = fc.array(rawRow, { maxLength: 25 });

/** Rows with repeats, so duplicates are common. */
export const rowsWithRepeats = fc
  .tuple(fc.array(rawRow, { minLength: 1, maxLength: 8 }), fc.array(fc.nat(), { maxLength: 12 }))
  .map(([base, picks]) => [...base, ...picks.map((i) => base[i % base.length] as Record<string, unknown>)]);

const statusRules = fc
  .tuple(fc.array(fc.constantFrom("open", "closed", "other", "none"), { minLength: STATUS_VOCAB.length, maxLength: STATUS_VOCAB.length }), fc.constantFrom(...STATUSES))
  .map(([choices, def]) => {
    const lists: Record<"open" | "closed" | "other", string[]> = { open: [], closed: [], other: [] };
    const seen = new Set<string>();
    choices.forEach((choice, i) => {
      const value = STATUS_VOCAB[i] as string;
      const folded = value.trim().toUpperCase();
      if (choice === "none" || seen.has(folded)) return;
      seen.add(folded);
      lists[choice as "open" | "closed" | "other"].push(value);
    });
    return { open: lists.open, closed: lists.closed, other: lists.other, default: def as Status };
  });

export const statusRulesArb = statusRules;

const severityRule = fc.oneof(
  fc.constant({ rule: "none" as const }),
  fc.constant({ rule: "none" as const, labelField: "c_label" }),
  fc
    .tuple(
      fc.uniqueArray(fc.constantFrom("A", "B", "C", "I"), { maxLength: 4 }),
      fc.array(fc.constantFrom(...SEVERITIES), { minLength: 4, maxLength: 4 }),
      fc.option(fc.constantFrom(...SEVERITIES), { nil: undefined }),
    )
    .map(([keys, values, def]) => ({
      rule: "map" as const,
      field: "c_sev",
      map: Object.fromEntries(keys.map((k, i) => [k, values[i] as Severity])),
      ...(def === undefined ? {} : { default: def }),
    })),
);
export const severityRuleArb = severityRule;

const opt = <T>(arb: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> => fc.option(arb, { nil: undefined });

/** The landing page every generated source block links to, whatever its portal. */
export const LANDING_URL = "https://data.example.org/d/abcd-1234";

/** Source blocks in all three forms (C16, C17). The normaliser reads only `landingUrl`. */
export const sourceArb: fc.Arbitrary<Mapping["source"]> = fc.oneof(
  fc.constant({ portal: "socrata" as const, domain: "data.example.org", id: "abcd-1234", landingUrl: LANDING_URL }),
  fc.uuid().map((resourceId) => ({ portal: "ckan" as const, baseUrl: "https://ckan.example.org", resourceId, landingUrl: LANDING_URL })),
  fc.nat({ max: 20 }).map((layerId) => ({
    portal: "arcgis" as const,
    serviceUrl: "https://services.example.org/arcgis/rest/services/things/FeatureServer",
    layerId,
    landingUrl: LANDING_URL,
  })),
);

/** Valid mappings over the synthetic column set, using every field reference form. */
export const mappingArb: fc.Arbitrary<Mapping> = fc
  .record({
    placeKind: fc.constantFrom("building" as const, "business" as const),
    sourceId: fc.constantFrom<Mapping["fields"]["sourceId"]>("c_id", { join: ["c_id", "c_cat"], separator: "|" }, { first: ["c_id", "c_pid"] }),
    eventDate: fc.constantFrom<Mapping["fields"]["eventDate"]>("c_date", { first: ["c_date", "c_closed"] }),
    description: opt(
      fc.constantFrom<NonNullable<Mapping["fields"]["description"]>>("c_desc", { first: ["c_desc", "c_desc2"] }, { join: ["c_desc", "c_desc2"], separator: " / " }),
    ),
    address: opt(fc.constantFrom<NonNullable<Mapping["fields"]["address"]>>("c_addr", { join: ["c_num", "c_street"], separator: " " })),
    locality: opt(fc.constant("c_loc")),
    postcode: opt(fc.constant("c_zip")),
    coords: fc.boolean(),
    status: opt(fc.constant("c_status")),
    closedDate: opt(fc.constant("c_closed")),
    category: opt(fc.constant("c_cat")),
    result: opt(fc.constant("c_res")),
    grade: opt(fc.constant("c_grade")),
    score: opt(fc.constant("c_score")),
    extra: fc.boolean(),
    officialIds: fc.boolean(),
    emptyIdValues: opt(fc.subarray(["P3", "0"], { minLength: 1 })),
    statusRules,
    severity: severityRule,
    template: opt(fc.constantFrom("https://example.org/r/{c_id}", "https://example.org/p/{c_pid}/x")),
    firstYear: fc.integer({ min: 1995, max: 2015 }),
    source: sourceArb,
  })
  .map((r) => {
    const fields: Record<string, unknown> = {
      sourceId: r.sourceId,
      eventDate: r.eventDate,
      description: r.description,
      address: r.address,
      locality: r.locality,
      postcode: r.postcode,
      lat: r.coords ? "c_lat" : undefined,
      lon: r.coords ? "c_lon" : undefined,
      status: r.status,
      closedDate: r.closedDate,
      category: r.description === undefined ? "c_cat" : r.category,
      result: r.result,
      grade: r.grade,
      score: r.score,
      tradeName: r.placeKind === "business" && r.extra ? "c_trade" : undefined,
      unitCount: r.placeKind === "building" && r.extra ? "c_units" : undefined,
    };
    const json = JSON.parse(
      JSON.stringify({
        schemaVersion: 1,
        city: "testcity",
        datasetKey: "things",
        kind: "violation",
        app: "lease-check",
        placeKind: r.placeKind,
        source: r.source,
        place: { idScheme: "pid", idField: "c_pid", officialIds: r.officialIds ? { bin: "c_bin" } : undefined, emptyIdValues: r.emptyIdValues },
        fields,
        status: r.statusRules,
        severity: r.severity,
        blockedFields: [...BLOCKED],
        recordUrlTemplate: r.template,
        firstYear: r.firstYear,
        freshness: { expectedUpdate: "daily", staleAfterDays: 7 },
      }),
    ) as unknown;
    const parsed = parseMapping(json);
    if (!parsed.ok) throw new Error(`mappingArb produced an invalid mapping: ${JSON.stringify(parsed.problems)}`);
    return parsed.value;
  });

const isoDay = fc.integer({ min: Date.UTC(2015, 0, 1), max: Date.UTC(2026, 10, 23) }).map((ms) => new Date(ms).toISOString().slice(0, 10));

/** Records for two places, with unique IDs. */
export const recordsArb: fc.Arbitrary<CivicRecord[]> = fc
  .array(
    fc.record({
      placeId: fc.constantFrom("testcity:pid:P1", "testcity:pid:P2"),
      kind: fc.constantFrom("violation" as const, "complaint" as const),
      eventDate: isoDay,
      status: fc.constantFrom(...STATUSES),
      severity: fc.constantFrom(...SEVERITIES),
      category: opt(fc.constantFrom("A1", "B2", "C3", "D4")),
    }),
    { maxLength: 40 },
  )
  .map((list) =>
    list.map((r, i) => {
      const record: CivicRecord = {
        id: `testcity:things:${String(i).padStart(3, "0")}`,
        city: "testcity",
        datasetKey: "things",
        kind: r.kind,
        placeId: r.placeId,
        eventDate: r.eventDate,
        status: r.status,
        severity: r.severity,
        description: "text",
        sourceUrl: "https://data.example.org/d/abcd-1234",
        loadedAt: LOADED_AT,
      };
      if (r.category !== undefined) record.category = r.category;
      return record;
    }),
  );
