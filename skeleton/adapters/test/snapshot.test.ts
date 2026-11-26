/**
 * Unit tests for snapshots (design.md, "Snapshots"; task 11.4): every schema rule, file names, serialising, the
 * stores, the file writer, choosing the newest snapshot, and reading and searching a snapshot. Nothing uses the network.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseMapping } from "@civic-data-kit/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fileSnapshotStore, loadLiveCity, writeSnapshotFile } from "../src/node";
import { searchQueryFor } from "../src/queries";
import {
  buildSnapshot,
  classifySnapshotFile,
  memorySnapshotStore,
  newestSnapshot,
  SNAPSHOT_MAX_BYTES,
  SnapshotSchema,
  searchSnapshot,
  serialisedRowBytes,
  serialiseSnapshot,
  snapshotColumns,
  snapshotCovers,
  snapshotFileName,
  snapshotRows,
  utf8Length,
  type Snapshot,
} from "../src/snapshot";
import { parseLiveCity } from "../src/live-driver";
import { FAKE_SOURCES } from "./fake-portals";
import { REPO_ROOT } from "./recorded";
import { snapshotsDir, TEST_CITY_JSON, TEST_CITY_KEY, TEST_COLUMN_LIST, tempCityRoot, testCity, testMapping, testMappingJson, writeJson } from "./test-city";

const mapping = testMapping();
const city = testCity();
const TAKEN_AT = "2026-11-24T06:00:00.000Z";

/** Rows as a Socrata portal sends them, with a blocked field, an unrequested column and values the filter drops. */
const ROWS: Array<Record<string, unknown>> = [
  { rec_id: "R1", place_id: "P1", house: "413", street: "CENTRAL PARK WEST", boro: "MANHATTAN", zip: "10025", event_date: "2026-01-02T10:00:00.000", status: "OPEN", cat: "A1", descr: "Peeling paint", owner_name: "Alex Novak", inspector_notes: "x" },
  { rec_id: "R2", place_id: "P2", house: "1", street: "MAIN ST", event_date: "2025-05-06T11:00:00.000", status: "CLOSE", cat: "B2", descr: "No heat", zip: null, boro: { nested: true } },
  { rec_id: "R3", street: "O'HARA'S WAY", house: "12A", event_date: "2024-03-04T12:00:00.000", cat: "C3", descr: "Mice", score: 3 },
];

function build(overrides: Partial<Parameters<typeof buildSnapshot>[0]> = {}): Snapshot {
  const built = buildSnapshot({ mapping, columns: TEST_COLUMN_LIST, takenAt: TAKEN_AT, sourceUpdatedAt: "2026-11-23T23:06:06.000Z", scope: { kind: "places", placeIds: ["testcity:pid:P2", "testcity:pid:P1"] }, rows: ROWS, ...overrides });
  if (!built.ok) throw new Error(JSON.stringify(built.problems));
  return built.value;
}

/** The paths of the issues a value gives, or `[]` when it passes the schema. */
function issuePaths(value: unknown): string[] {
  const parsed = SnapshotSchema.safeParse(value);
  return parsed.success ? [] : parsed.error.issues.map((i) => i.path.join("."));
}

const valid = (): Record<string, unknown> => JSON.parse(JSON.stringify(build())) as Record<string, unknown>;
const withChange = (change: (s: Record<string, unknown>) => void): Record<string, unknown> => {
  const s = valid();
  change(s);
  return s;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SnapshotSchema", () => {
  it("accepts a snapshot built by buildSnapshot, with or without sourceUpdatedAt", () => {
    expect(issuePaths(valid())).toEqual([]);
    expect(issuePaths(withChange((s) => delete s.sourceUpdatedAt))).toEqual([]);
    expect(issuePaths(withChange((s) => (s.scope = { kind: "all" })))).toEqual([]);
  });

  it("refuses each broken rule at its path", () => {
    const cases: Array<[string, (s: Record<string, unknown>) => void, string]> = [
      ["another format version", (s) => (s.snapshotVersion = 2), "snapshotVersion"],
      ["a city that is not a key", (s) => (s.city = "Test City"), "city"],
      ["a dataset key that is not a key", (s) => (s.datasetKey = "things_1"), "datasetKey"],
      ["a takenAt without an offset", (s) => (s.takenAt = "2026-11-24T06:00:00"), "takenAt"],
      ["a takenAt that is a date", (s) => (s.takenAt = "2026-11-24"), "takenAt"],
      ["a sourceUpdatedAt without an offset", (s) => (s.sourceUpdatedAt = "2026-11-23 23:06:06"), "sourceUpdatedAt"],
      ["a source block that fails core's schema", (s) => (s.source = { ...FAKE_SOURCES.ckan, baseUrl: "https://ckan.example.org/" }), "source.baseUrl"],
      ["a source block with an unknown key", (s) => (s.source = { ...FAKE_SOURCES.socrata, token: "x" }), "source"],
      ["no columns", (s) => ((s.columns = []), (s.types = {}), (s.rows = [])), "columns"],
      ["columns out of order", (s) => (s.columns = [...(s.columns as string[])].reverse()), "columns"],
      ["a repeated column", (s) => (s.columns = ["boro", "boro", ...(s.columns as string[]).slice(1)]), "columns"],
      ["a column that is not a plain identifier", (s) => (s.columns = [":@computed_region_x", ...(s.columns as string[])]), "columns.0"],
      ["a column with no type", (s) => delete (s.types as Record<string, string>).zip, "types"],
      ["a type for a column that is not in columns", (s) => ((s.types as Record<string, string>).owner_name = "text"), "types"],
      ["an empty type", (s) => ((s.types as Record<string, string>).zip = ""), "types.zip"],
      ["an unknown scope", (s) => (s.scope = { kind: "some" }), "scope.kind"],
      ["a places scope with no place", (s) => (s.scope = { kind: "places", placeIds: [] }), "scope.placeIds"],
      ["a places scope out of order", (s) => (s.scope = { kind: "places", placeIds: ["testcity:pid:P2", "testcity:pid:P1"] }), "scope.placeIds"],
      ["a repeated place", (s) => (s.scope = { kind: "places", placeIds: ["testcity:pid:P1", "testcity:pid:P1"] }), "scope.placeIds"],
      ["a place of another city", (s) => (s.scope = { kind: "places", placeIds: ["nyc:pid:P1"] }), "scope.placeIds.0"],
      ["an all scope with places", (s) => (s.scope = { kind: "all", placeIds: ["testcity:pid:P1"] }), "scope"],
      ["a row key that is not a column", (s) => ((s.rows as Array<Record<string, unknown>>)[0] = { owner_name: "x" }), "rows.0"],
      ["a null row value", (s) => ((s.rows as Array<Record<string, unknown>>)[0] = { zip: null }), "rows.0.zip"],
      ["an object row value", (s) => ((s.rows as Array<Record<string, unknown>>)[0] = { zip: { a: 1 } }), "rows.0.zip"],
      ["an array row value", (s) => ((s.rows as Array<Record<string, unknown>>)[0] = { zip: ["1"] }), "rows.0.zip"],
      ["a row that is not an object", (s) => ((s.rows as unknown[])[0] = "row"), "rows.0"],
      ["an unknown key", (s) => (s.owner = "x"), ""],
    ];
    for (const [what, change, path] of cases) expect(issuePaths(withChange(change)), what).toContain(path);
  });
});

describe("buildSnapshot", () => {
  it("keeps only the requested columns, never a blocked field, an unrequested column or a value that is not plain", () => {
    const s = build();
    expect(s.columns).toEqual(snapshotColumns(mapping));
    expect(s.columns).not.toContain("owner_name");
    expect(s.rows).toEqual([
      { rec_id: "R1", place_id: "P1", house: "413", street: "CENTRAL PARK WEST", boro: "MANHATTAN", zip: "10025", event_date: "2026-01-02T10:00:00.000", status: "OPEN", cat: "A1", descr: "Peeling paint" },
      { rec_id: "R2", place_id: "P2", house: "1", street: "MAIN ST", event_date: "2025-05-06T11:00:00.000", status: "CLOSE", cat: "B2", descr: "No heat" },
      { rec_id: "R3", street: "O'HARA'S WAY", house: "12A", event_date: "2024-03-04T12:00:00.000", cat: "C3", descr: "Mice" },
    ]);
    expect(JSON.stringify(s)).not.toContain("Alex Novak");
  });

  it("takes each column's type from the column list, sorts the places and removes repeats, and copies the source", () => {
    const s = build({ scope: { kind: "places", placeIds: ["testcity:pid:P2", "testcity:pid:P1", "testcity:pid:P2"] } });
    expect(s.types).toEqual(Object.fromEntries(s.columns.map((c) => [c, c === "event_date" ? "calendar_date" : "text"])));
    expect(s.scope).toEqual({ kind: "places", placeIds: ["testcity:pid:P1", "testcity:pid:P2"] });
    expect(s.source).toEqual(mapping.source);
    expect(s.source).not.toBe(mapping.source);
  });

  it("leaves sourceUpdatedAt out when the portal publishes no update time", () => {
    expect(Object.hasOwn(build({ sourceUpdatedAt: undefined }), "sourceUpdatedAt")).toBe(false);
  });

  it("fails, naming the column, when the column list lacks a requested column", () => {
    const built = buildSnapshot({ mapping, columns: TEST_COLUMN_LIST.filter((c) => c.fieldName !== "zip"), takenAt: TAKEN_AT, scope: { kind: "all" }, rows: [] });
    expect(built).toEqual({ ok: false, problems: [{ path: "columns", message: `the dataset's column list lacks the requested column "zip"` }] });
  });

  it("fails for a takenAt without an offset or a place of another city", () => {
    expect(buildSnapshot({ mapping, columns: TEST_COLUMN_LIST, takenAt: "2026-11-24T06:00:00", scope: { kind: "all" }, rows: [] }).ok).toBe(false);
    expect(buildSnapshot({ mapping, columns: TEST_COLUMN_LIST, takenAt: TAKEN_AT, scope: { kind: "places", placeIds: ["nyc:pid:1"] }, rows: [] }).ok).toBe(false);
  });
});

describe("snapshotFileName", () => {
  it("is <datasetKey>.<UTC date of takenAt>.json", () => {
    expect(snapshotFileName("restaurant-inspections", "2026-11-24T06:00:00.000Z")).toBe("restaurant-inspections.2026-11-24.json");
    expect(snapshotFileName("things", "2026-11-24T23:30:00-05:00")).toBe("things.2026-11-25.json");
    expect(snapshotFileName("things", "2026-11-25T01:00:00+05:00")).toBe("things.2026-11-24.json");
  });
});

describe("serialiseSnapshot", () => {
  it("writes the keys in the format's order, two-space indentation and one line per row with its keys in column order", () => {
    const s = build({ rows: ROWS.slice(1, 3), scope: { kind: "places", placeIds: ["testcity:pid:P2"] } });
    expect(serialiseSnapshot(s)).toBe(
      [
        "{",
        '  "snapshotVersion": 1,',
        '  "city": "testcity",',
        '  "datasetKey": "things",',
        '  "takenAt": "2026-11-24T06:00:00.000Z",',
        '  "sourceUpdatedAt": "2026-11-23T23:06:06.000Z",',
        '  "source": {',
        '    "portal": "socrata",',
        '    "domain": "data.example.org",',
        '    "id": "abcd-1234",',
        '    "landingUrl": "https://data.example.org/d/things"',
        "  },",
        '  "columns": [',
        ...["boro", "cat", "descr", "event_date", "house", "place_id", "rec_id", "status", "street"].map((c) => `    "${c}",`),
        '    "zip"',
        "  ],",
        '  "types": {',
        '    "boro": "text",',
        '    "cat": "text",',
        '    "descr": "text",',
        '    "event_date": "calendar_date",',
        '    "house": "text",',
        '    "place_id": "text",',
        '    "rec_id": "text",',
        '    "status": "text",',
        '    "street": "text",',
        '    "zip": "text"',
        "  },",
        '  "scope": {',
        '    "kind": "places",',
        '    "placeIds": [',
        '      "testcity:pid:P2"',
        "    ]",
        "  },",
        '  "rows": [',
        '    {"cat":"B2","descr":"No heat","event_date":"2025-05-06T11:00:00.000","house":"1","place_id":"P2","rec_id":"R2","status":"CLOSE","street":"MAIN ST"},',
        '    {"cat":"C3","descr":"Mice","event_date":"2024-03-04T12:00:00.000","house":"12A","rec_id":"R3","street":"O\'HARA\'S WAY"}',
        "  ]",
        "}",
        "",
      ].join("\n"),
    );
  });

  it("writes the same text for the same content, whatever the key order of the object, with LF endings and no byte order mark", () => {
    const s = build();
    const text = serialiseSnapshot(s);
    const reordered = JSON.parse(JSON.stringify({ ...s, rows: s.rows.map((r) => Object.fromEntries(Object.entries(r).reverse())), source: Object.fromEntries(Object.entries(s.source).reverse()) })) as Snapshot;
    expect(serialiseSnapshot(reordered)).toBe(text);
    expect(serialiseSnapshot(s)).toBe(text);
    expect(text.charCodeAt(0)).not.toBe(0xfeff);
    expect(text).not.toContain("\r");
    expect(text.endsWith("}\n")).toBe(true);
    expect(JSON.parse(text)).toEqual(s);
  });

  it("writes an empty row list on one line", () => {
    expect(serialiseSnapshot(build({ rows: [] }))).toContain('  "rows": []\n}\n');
  });

  it("refuses a snapshot that fails the schema", () => {
    expect(() => serialiseSnapshot({ ...build(), columns: [] })).toThrow(/does not pass the snapshot schema at columns/);
  });
});

describe("utf8Length and serialisedRowBytes", () => {
  it("count UTF-8 bytes as the platform encodes them", () => {
    for (const text of ["", "abc", "é", "Café Façade", "😀", "a😀b", "㎞", "東京", "\u0000", "'\\\""]) expect(utf8Length(text), text).toBe(Buffer.byteLength(text, "utf8"));
  });

  it("never add up to more than the file, so a read stopped by the running total is always too large", () => {
    const s = build();
    const rows = s.rows.reduce((sum, row) => sum + serialisedRowBytes(row, s.columns), 0);
    const text = serialiseSnapshot(s);
    expect(rows).toBeLessThan(utf8Length(text));
    const lines = text.split("\n").filter((l) => l.startsWith("    {"));
    // Each row line, without the comma that follows it, plus a comma and a line feed.
    expect(rows).toBe(lines.reduce((sum, l) => sum + utf8Length(l.replace(/,$/, "")) + 2, 0));
  });
});

describe("snapshot stores", () => {
  it("memorySnapshotStore lists one city's files of one dataset, by the <datasetKey>. prefix and the .json suffix", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const store = memorySnapshotStore([
      { city: "testcity", name: "things.2026-11-24.json", json: { a: 1 } },
      { city: "testcity", name: "things.json", json: undefined },
      { city: "testcity", name: "things-two.2026-11-24.json", json: {} },
      { city: "testcity", name: "things.2026-11-24.json.tmp", json: {} },
      { city: "other", name: "things.2026-11-24.json", json: {} },
    ]);
    expect(await store.list("testcity", "things")).toEqual([
      { name: "things.2026-11-24.json", json: { a: 1 } },
      { name: "things.json", json: undefined },
    ]);
    expect(await store.list("testcity", "things-two")).toEqual([{ name: "things-two.2026-11-24.json", json: {} }]);
    expect(await store.list("nowhere", "things")).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fileSnapshotStore reads cities/<city>/snapshots/ in name order, lists a file that is not JSON with json undefined, and makes no request", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const root = tempCityRoot();
    const dir = snapshotsDir(root, TEST_CITY_KEY);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "things.2026-11-24.json"), `\uFEFF${JSON.stringify({ b: 2 })}`, "utf8");
    writeFileSync(join(dir, "things.2026-11-20.json"), JSON.stringify({ a: 1 }), "utf8");
    writeFileSync(join(dir, "things.2026-11-21.json"), "{ not json", "utf8");
    writeFileSync(join(dir, "things.2026-11-22.json.tmp"), "{}", "utf8");
    writeFileSync(join(dir, "other.2026-11-24.json"), "{}", "utf8");
    mkdirSync(join(dir, "things.folder.json"));
    const store = fileSnapshotStore(root);
    expect(await store.list(TEST_CITY_KEY, "things")).toEqual([
      { name: "things.2026-11-20.json", json: { a: 1 } },
      { name: "things.2026-11-21.json", json: undefined },
      { name: "things.2026-11-24.json", json: { b: 2 } },
    ]);
    expect(await store.list(TEST_CITY_KEY, "missing")).toEqual([]);
    expect(await store.list("nowhere", "things")).toEqual([]);
    expect(await store.list("..", "things")).toEqual([]);
    expect(await store.list(TEST_CITY_KEY, "../things")).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("writeSnapshotFile", () => {
  it("writes the text of serialiseSnapshot, the same bytes on every run, as UTF-8 without a byte order mark and with LF endings", () => {
    const root = tempCityRoot();
    const s = build();
    const first = writeSnapshotFile(root, s);
    expect(first.name).toBe("things.2026-11-24.json");
    const bytes = readFileSync(first.path);
    expect(bytes.toString("utf8")).toBe(serialiseSnapshot(s));
    expect(first.bytes).toBe(bytes.length);
    expect([...bytes.subarray(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
    expect(bytes.includes(0x0d)).toBe(false);
    const second = writeSnapshotFile(root, JSON.parse(JSON.stringify(s)) as Snapshot);
    expect(readFileSync(second.path).equals(bytes)).toBe(true);
    expect(readdirSync(snapshotsDir(root, TEST_CITY_KEY))).toEqual(["things.2026-11-24.json"]);
  });

  it("replaces a file of the same name", () => {
    const root = tempCityRoot();
    writeSnapshotFile(root, build());
    const replaced = writeSnapshotFile(root, build({ scope: { kind: "all" } }));
    expect(JSON.parse(readFileSync(replaced.path, "utf8")).scope).toEqual({ kind: "all" });
    expect(readdirSync(snapshotsDir(root, TEST_CITY_KEY))).toEqual(["things.2026-11-24.json"]);
  });

  it("writes nothing for a snapshot above the 10 MB limit or one that fails the schema", () => {
    const root = tempCityRoot();
    const big = build({ rows: [{ rec_id: "R1", descr: "x".repeat(SNAPSHOT_MAX_BYTES) }] });
    expect(() => writeSnapshotFile(root, big)).toThrow(/exceeds the 10000000-byte \(10 MB\) limit for snapshots committed to Git/);
    expect(() => writeSnapshotFile(root, { ...build(), columns: [] })).toThrow(/snapshot schema/);
    expect(existsSync(snapshotsDir(root, TEST_CITY_KEY))).toBe(false);
  });
});

describe("classifySnapshotFile and newestSnapshot", () => {
  const named = (s: Snapshot, name = snapshotFileName(s.datasetKey, s.takenAt)) => ({ city: TEST_CITY_KEY, name, json: JSON.parse(serialiseSnapshot(s)) as unknown });

  it("refuses a file that is not JSON, fails the schema, is badly named, or is for another city or dataset, as snapshot-invalid naming the file", () => {
    const s = build();
    const cases: Array<[string, { name: string; json: unknown }, RegExp]> = [
      ["not JSON", { name: "things.2026-11-24.json", json: undefined }, /^snapshot things\.2026-11-24\.json is not valid JSON$/],
      ["fails the schema", { name: "things.2026-11-24.json", json: { ...JSON.parse(serialiseSnapshot(s)), snapshotVersion: 2 } }, /does not pass the snapshot schema at snapshotVersion$/],
      ["another day in the name", named(s, "things.2026-11-23.json"), /is not named things\.2026-11-24\.json/],
      ["no date in the name", named(s, "things.json"), /is not named things\.2026-11-24\.json/],
      ["another dataset in the name", named(s, "things.latest.2026-11-24.json"), /is not named things\.2026-11-24\.json/],
    ];
    const otherCity = { ...JSON.parse(serialiseSnapshot(s)), city: "othercity", scope: { kind: "all" } };
    const otherDataset = { ...JSON.parse(serialiseSnapshot(s)), datasetKey: "other-things" };
    cases.push(["another city", { name: "things.2026-11-24.json", json: otherCity }, /is for the city "othercity", not "testcity"/]);
    cases.push(["another dataset", { name: "things.2026-11-24.json", json: otherDataset }, /is for the dataset "other-things", not "things"/]);
    for (const [what, file, message] of cases) {
      const check = classifySnapshotFile(file, city, mapping);
      expect(check.kind, what).toBe("invalid");
      if (check.kind === "invalid") {
        expect(check.problem.code, what).toBe("snapshot-invalid");
        expect(check.problem.message, what).toMatch(message);
        expect(check.problem.message, what).not.toContain("Peeling paint");
      }
    }
  });

  it("refuses a valid file whose source differs from the mapping's, or that lacks a requested column, as snapshot-incompatible", () => {
    const otherSource = build({ mapping: testMapping({ source: { ...FAKE_SOURCES.socrata, id: "wxyz-9876" } }) });
    const incompatible = classifySnapshotFile(named(otherSource), city, mapping);
    expect(incompatible).toMatchObject({ kind: "incompatible", problem: { code: "snapshot-incompatible", message: "snapshot things.2026-11-24.json was taken from another source than the mapping's" } });
    const json = testMappingJson();
    const fewer = parseMapping({ ...json, fields: { ...(json.fields as object), postcode: undefined } });
    if (!fewer.ok) throw new Error("the narrower mapping is invalid");
    const lacking = buildSnapshot({ mapping: fewer.value, columns: TEST_COLUMN_LIST, takenAt: TAKEN_AT, scope: { kind: "all" }, rows: ROWS });
    if (!lacking.ok) throw new Error("the narrower snapshot is invalid");
    expect(classifySnapshotFile(named(lacking.value), city, mapping)).toMatchObject({
      kind: "incompatible",
      problem: { code: "snapshot-incompatible", message: 'snapshot things.2026-11-24.json lacks a requested column: "zip"', columns: ["zip"] },
    });
    expect(classifySnapshotFile(named(build()), city, mapping).kind).toBe("usable");
  });

  it("picks the usable snapshot with the latest takenAt and reports every refused file", async () => {
    const older = build({ takenAt: "2026-11-20T06:00:00.000Z" });
    const newer = build({ takenAt: "2026-11-22T06:00:00.000Z" });
    const newestButBroken = { city: TEST_CITY_KEY, name: "things.2026-11-24.json", json: { snapshotVersion: 1 } };
    const newestButElsewhere = named(build({ takenAt: "2026-11-25T06:00:00.000Z", mapping: testMapping({ source: { ...FAKE_SOURCES.socrata, id: "wxyz-9876" } }) }));
    const store = memorySnapshotStore([named(older), newestButBroken, named(newer), newestButElsewhere]);
    const newest = await newestSnapshot(store, city, mapping);
    expect(newest.name).toBe("things.2026-11-22.json");
    expect(newest.snapshot).toEqual(newer);
    expect(newest.problems.map((p) => p.code)).toEqual(["snapshot-invalid", "snapshot-incompatible"]);
    expect(newest.problems.map((p) => p.message.split(" ")[1])).toEqual(["things.2026-11-24.json", "things.2026-11-25.json"]);
  });

  it("compares takenAt as an instant, and on a tie keeps the file listed first", async () => {
    const a = build({ takenAt: "2026-11-24T06:00:00.000Z", rows: ROWS.slice(0, 1) });
    const b = build({ takenAt: "2026-11-24T01:00:00.000-05:00", rows: ROWS.slice(1, 2) });
    const later = build({ takenAt: "2026-11-24T01:00:01.000-05:00", rows: ROWS.slice(2, 3) });
    expect((await newestSnapshot(memorySnapshotStore([named(a), named(b)]), city, mapping)).snapshot).toEqual(a);
    expect((await newestSnapshot(memorySnapshotStore([named(b), named(a)]), city, mapping)).snapshot).toEqual(b);
    expect((await newestSnapshot(memorySnapshotStore([named(a), named(later), named(b)]), city, mapping)).snapshot).toEqual(later);
  });

  it("gives no snapshot and no problem when there is no file", async () => {
    expect(await newestSnapshot(memorySnapshotStore([]), city, mapping)).toEqual({ problems: [] });
  });
});

describe("reading a snapshot", () => {
  it("snapshotCovers is true for scope all, and for scope places only for a listed place", () => {
    expect(snapshotCovers(build({ scope: { kind: "all" } }), "testcity:pid:P9")).toBe(true);
    expect(snapshotCovers(build(), "testcity:pid:P1")).toBe(true);
    expect(snapshotCovers(build(), "testcity:pid:P9")).toBe(false);
  });

  it("snapshotRows keeps the rows where every condition holds as a portal compares it, through the mapping's current column filter", () => {
    const s = build({ rows: [...ROWS, { rec_id: "R4", place_id: " P1 ", cat: "A1" }] });
    expect(snapshotRows(s, mapping, [{ column: "place_id", value: "P1" }]).map((r) => r.rec_id)).toEqual(["R1"]);
    expect(snapshotRows(s, mapping, [{ column: "place_id", value: " P1 " }]).map((r) => r.rec_id)).toEqual(["R4"]);
    expect(snapshotRows(s, mapping, [{ column: "place_id", value: "P1" }, { column: "cat", value: "A1" }]).map((r) => r.rec_id)).toEqual(["R1"]);
    expect(snapshotRows(s, mapping, [{ column: "place_id", value: "p1" }])).toEqual([]);
    expect(snapshotRows(s, mapping, [{ column: "zip", value: "10025" }, { column: "cat", value: "B2" }])).toEqual([]);
    expect(snapshotRows(s, mapping, []).map((r) => r.rec_id)).toEqual(["R1", "R2", "R3", "R4"]);
    // On a number column the values compare as numbers, as the portals compare them.
    const numbers = build({ columns: TEST_COLUMN_LIST.map((c) => (c.fieldName === "house" ? { ...c, dataTypeName: "number" } : c)), rows: [{ rec_id: "N1", house: "413" }, { rec_id: "N2", house: 413 }, { rec_id: "N3", house: "4130" }, { rec_id: "N4" }] });
    expect(snapshotRows(numbers, mapping, [{ column: "house", value: "413" }]).map((r) => r.rec_id)).toEqual(["N1", "N2"]);
    expect(snapshotRows(numbers, mapping, [{ column: "house", value: "413.0" }]).map((r) => r.rec_id)).toEqual(["N1", "N2"]);
    expect(snapshotRows(numbers, mapping, [{ column: "house", value: "4l3" }])).toEqual([]);
    // A column the mapping now blocks is left out of every row.
    const json = testMappingJson();
    const stricter = parseMapping({ ...json, fields: { ...(json.fields as object), description: undefined }, blockedFields: ["owner_name", "descr"] });
    if (!stricter.ok) throw new Error("the stricter mapping is invalid");
    for (const row of snapshotRows(s, stricter.value, [])) expect(Object.keys(row)).not.toContain("descr");
  });

  it("searchSnapshot matches with the search plan and the snapshot's types, returns distinct place columns in column order, and keeps to the limit", () => {
    const rows = [
      { rec_id: "R1", place_id: "P1", house: "413", street: "CENTRAL PARK WEST", boro: "MANHATTAN", zip: "10025" },
      { rec_id: "R2", place_id: "P1", house: "413", street: "Central Park West", boro: "MANHATTAN", zip: "10025" },
      { rec_id: "R3", place_id: "P1", house: "413", street: "CENTRAL PARK WEST", boro: "MANHATTAN", zip: "10025" },
      { rec_id: "R4", house: "413", street: "CENTRAL PARK W", boro: "MANHATTAN" },
      { rec_id: "R5", place_id: "P2", house: "4130", street: "CENTRAL PARK WEST" },
      { rec_id: "R6", place_id: "P3", house: "1", street: "MAIN ST" },
    ];
    const s = build({ rows, scope: { kind: "all" } });
    const hits = searchSnapshot(s, searchQueryFor(mapping, "413 central park", 10));
    expect(hits).toEqual([
      { boro: "MANHATTAN", house: "413", street: "CENTRAL PARK W" },
      { boro: "MANHATTAN", house: "413", place_id: "P1", street: "CENTRAL PARK WEST", zip: "10025" },
      { boro: "MANHATTAN", house: "413", place_id: "P1", street: "Central Park West", zip: "10025" },
    ]);
    expect(searchSnapshot(s, searchQueryFor(mapping, "413 central park", 1))).toEqual(hits.slice(0, 1));
    expect(searchSnapshot(s, searchQueryFor(mapping, "main", 10))).toEqual([{ house: "1", place_id: "P3", street: "MAIN ST" }]);
    expect(searchSnapshot(s, searchQueryFor(mapping, "  %_ ", 10))).toEqual([]);
  });

  it("searchSnapshot refuses, as the adapters do, a query that names a blocked field or is invalid", () => {
    const s = build({ scope: { kind: "all" } });
    const query = searchQueryFor(mapping, "main", 10);
    expect(() => searchSnapshot(s, { ...query, blockedFields: ["HOUSE"] })).toThrow(expect.objectContaining({ name: "PortalError", code: "invalid-query", columns: ["house"] }));
    expect(() => searchSnapshot(s, { ...query, limit: 0 })).toThrow(expect.objectContaining({ code: "invalid-query" }));
    expect(() => searchSnapshot(s, { ...query, columns: ["place_id"], address: "street" })).toThrow(expect.objectContaining({ code: "invalid-query", columns: ["street"] }));
    const narrower = { ...query, address: "street", columns: ["place_id", "street"] };
    expect(searchSnapshot(s, narrower)).toEqual([{ place_id: "P2", street: "MAIN ST" }]);
  });
});

describe("parseLiveCity and loadLiveCity", () => {
  it("parseLiveCity validates the city and each mapping, and refuses a mapping of another city or a repeated dataset key", () => {
    const parsed = parseLiveCity(TEST_CITY_JSON, [testMappingJson(), testMappingJson({ datasetKey: "others" })]);
    expect(parsed.ok && parsed.value.mappings.map((m) => m.datasetKey)).toEqual(["things", "others"]);
    const twice = parseLiveCity(TEST_CITY_JSON, [testMappingJson(), testMappingJson()]);
    expect(twice).toEqual({ ok: false, problems: [{ file: "mappings[1]", path: "datasetKey", message: '"things" is given by more than one mapping' }] });
    const elsewhere = parseLiveCity({ ...TEST_CITY_JSON, key: "othercity" }, [testMappingJson()]);
    expect(elsewhere).toEqual({ ok: false, problems: [{ file: "mappings[0]", path: "city", message: 'is "testcity" but the city key is "othercity"' }] });
    const broken = parseLiveCity({ ...TEST_CITY_JSON, timezone: "Mars/Olympus" }, [{ ...testMappingJson(), blockedFields: ["descr"] }]);
    expect(broken.ok).toBe(false);
    if (!broken.ok) expect(broken.problems.map((p) => p.file)).toEqual(expect.arrayContaining(["city", "mappings[0]"]));
  });

  it("loadLiveCity reads the New York city folder", () => {
    const loaded = loadLiveCity(REPO_ROOT, "nyc");
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.value.city.key).toBe("nyc");
      expect(loaded.value.mappings.map((m) => m.datasetKey).sort()).toEqual(["housing-complaints", "housing-violations", "restaurant-inspections"]);
    }
  });

  it("loadLiveCity refuses a mapping whose dataset key differs from its file name, a missing city and a key that is not a key", () => {
    const root = tempCityRoot();
    writeJson(join(root, "cities", TEST_CITY_KEY, "renamed.mapping.json"), testMappingJson({ datasetKey: "others" }));
    writeJson(join(root, "cities", TEST_CITY_KEY, "fixtures", "renamed.columns.json"), TEST_COLUMN_LIST);
    writeJson(join(root, "cities", TEST_CITY_KEY, "fixtures", "renamed.sample.json"), []);
    expect(loadLiveCity(root, TEST_CITY_KEY)).toEqual({ ok: false, problems: [{ file: "cities/testcity/renamed.mapping.json", path: "datasetKey", message: 'is "others" but the file name gives "renamed"' }] });
    expect(loadLiveCity(root, "nowhere").ok).toBe(false);
    expect(loadLiveCity(root, "../cities").ok).toBe(false);
  });
});
