/**
 * Unit tests for `pnpm snapshot:save` (`scripts/save-snapshot.ts`; design.md, "Making and refreshing a snapshot";
 * task 11.4). The command runs on a temporary city folder against the fake portals. Nothing uses the network, and
 * nothing is written under `cities/`.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkPrivacy } from "../../../scripts/privacy";
import { main, parseArguments } from "../../../scripts/save-snapshot";
import { SNAPSHOT_MAX_BYTES, SnapshotSchema, snapshotColumns } from "../src/snapshot";
import { FAKE_SOURCES, fakeCkan, fakeSocrata, type FakePortal, type LogicalRow, type LogicalTable } from "./fake-portals";
import { snapshotsDir, TEST_CITY_KEY, TEST_TABLE_COLUMNS, tempCityRoot, testMapping, testMappingJson } from "./test-city";

const DAY = (d: number): Date => new Date(Date.UTC(2026, 10, d, 6, 0, 0));
const quiet = { sleep: async () => undefined, random: () => 0 };

const ROWS: LogicalRow[] = [
  { rec_id: "R1", place_id: "P1", house: "413", street: "CENTRAL PARK WEST", boro: "MANHATTAN", zip: "10025", event_date: "2026-01-02T10:00:00", status: "OPEN", cat: "A1", descr: "Peeling paint", owner_name: "Alex Novak" },
  { rec_id: "R2", place_id: "P1", house: "413", street: "CENTRAL PARK WEST", boro: "MANHATTAN", zip: "10025", event_date: "2025-05-06T11:00:00", status: "CLOSE", cat: "B2", descr: "No heat", owner_name: "Alex Novak" },
  { rec_id: "R3", place_id: "P2", house: "1", street: "MAIN ST", event_date: "2024-03-04T12:00:00", status: "OPEN", cat: "C3", descr: "Mice", owner_name: "Sam Okafor" },
  { rec_id: "R4", house: "12A", street: "O'HARA'S WAY", event_date: "2023-03-04T12:00:00", cat: "A1", descr: "Leak at ceiling", owner_name: null },
];

const table = (rows: LogicalRow[] = ROWS, columns = TEST_TABLE_COLUMNS): LogicalTable => ({ timezone: "America/New_York", columns, rows });

interface Run {
  code: number;
  lines: string[];
}

async function run(root: string, args: string[], fake: FakePortal, day = 24, env: Record<string, string> = {}): Promise<Run> {
  const lines: string[] = [];
  const code = await main(["--city", TEST_CITY_KEY, "--dataset", "things", ...args], { root, fetch: fake.fetch, now: () => DAY(day), env, print: (l) => lines.push(l), ...quiet });
  return { code, lines };
}

const files = (root: string): string[] => (existsSync(snapshotsDir(root, TEST_CITY_KEY)) ? readdirSync(snapshotsDir(root, TEST_CITY_KEY)).sort() : []);
const read = (root: string, name: string): Record<string, unknown> => JSON.parse(readFileSync(join(snapshotsDir(root, TEST_CITY_KEY), name), "utf8")) as Record<string, unknown>;
const bytesOf = (root: string, name: string): Buffer => readFileSync(join(snapshotsDir(root, TEST_CITY_KEY), name));
const rowRequests = (fake: FakePortal) => fake.requests.filter((r) => r.kind.endsWith(":rows"));

/** No printed line holds a row value of the table. */
function expectNoRowValues(lines: readonly string[], rows: readonly LogicalRow[] = ROWS): void {
  // Values of four characters or more, so that a house number such as "1" is not mistaken in a byte count.
  const values = rows.flatMap((r) => Object.entries(r).filter(([k, v]) => typeof v === "string" && v.length >= 4 && k !== "place_id" && k !== "rec_id").map(([, v]) => v as string));
  for (const line of lines) for (const value of values) expect(line, line).not.toContain(value);
}

describe("parseArguments", () => {
  it("takes --city, --dataset and exactly one of --all or at least one --place, sorting places and removing repeats", () => {
    expect(parseArguments(["--city", "nyc", "--dataset", "things", "--all"])).toEqual({ ok: true, value: { city: "nyc", dataset: "things", all: true, places: [] } });
    expect(parseArguments(["--city", "nyc", "--dataset", "things", "--place", "nyc:pid:2", "--place", "nyc:pid:1", "--place", "nyc:pid:2"])).toEqual({
      ok: true,
      value: { city: "nyc", dataset: "things", all: false, places: ["nyc:pid:1", "nyc:pid:2"] },
    });
  });

  it("refuses arguments that are missing, repeated, unknown or both scopes", () => {
    const cases: Array<[string[], RegExp]> = [
      [["--city", "nyc", "--dataset", "things"], /exactly one of --all or at least one --place/],
      [["--city", "nyc", "--dataset", "things", "--all", "--place", "nyc:pid:1"], /exactly one of --all or at least one --place/],
      [["--dataset", "things", "--all"], /--city/],
      [["--city", "NYC", "--dataset", "things", "--all"], /--city must be lower-case/],
      [["--city", "nyc", "--city", "nyc", "--dataset", "things", "--all"], /--city is given twice/],
      [["--city", "nyc", "--dataset", "things", "--place"], /--place needs a value/],
      [["--city", "nyc", "--dataset", "--all"], /--dataset needs a value/],
      [["--city", "nyc", "--dataset", "things", "--all", "--everything"], /unknown argument "--everything"/],
    ];
    for (const [args, message] of cases) {
      const parsed = parseArguments(args);
      expect(parsed.ok, args.join(" ")).toBe(false);
      if (!parsed.ok) expect(parsed.problems.join("\n"), args.join(" ")).toMatch(message);
    }
  });
});

describe("snapshot:save", () => {
  it("--all reads every row with the batch policy and pages of 50 000, and writes only the requested columns, with scope all", async () => {
    const root = tempCityRoot();
    const fake = fakeSocrata({ table: table() });
    const result = await run(root, ["--all"], fake);
    expect(result.code, result.lines.join("\n")).toBe(0);
    expect(files(root)).toEqual(["things.2026-11-24.json"]);
    const snapshot = SnapshotSchema.parse(read(root, "things.2026-11-24.json"));
    expect(snapshot.scope).toEqual({ kind: "all" });
    expect(snapshot.takenAt).toBe("2026-11-24T06:00:00.000Z");
    expect(snapshot.sourceUpdatedAt).toBe("2026-11-23T23:00:01.000Z");
    expect(snapshot.columns).toEqual(snapshotColumns(testMapping()));
    expect(snapshot.rows.map((r) => r.rec_id)).toEqual(["R1", "R2", "R3", "R4"]);
    expect(JSON.stringify(snapshot)).not.toMatch(/owner_name|Alex Novak|Sam Okafor/);
    expect(rowRequests(fake).map((r) => [r.url.searchParams.get("$limit"), r.url.searchParams.get("$where")])).toEqual([["50000", null]]);
    expect(result.lines[0]).toBe("Wrote cities/testcity/snapshots/things.2026-11-24.json: 4 rows, " + bytesOf(root, "things.2026-11-24.json").length + " bytes, scope all.");
    expectNoRowValues(result.lines);
    expect(checkPrivacy(root)).toEqual([]);
  });

  it("--place reads each place by the mapping's identifier column and writes scope places with the places sorted", async () => {
    const root = tempCityRoot();
    const fake = fakeSocrata({ table: table() });
    const result = await run(root, ["--place", "testcity:pid:P2", "--place", "testcity:pid:P1", "--place", "testcity:pid:P9"], fake);
    expect(result.code, result.lines.join("\n")).toBe(0);
    const snapshot = SnapshotSchema.parse(read(root, "things.2026-11-24.json"));
    expect(snapshot.scope).toEqual({ kind: "places", placeIds: ["testcity:pid:P1", "testcity:pid:P2", "testcity:pid:P9"] });
    expect(snapshot.rows.map((r) => r.rec_id)).toEqual(["R1", "R2", "R3"]);
    expect(rowRequests(fake).map((r) => r.url.searchParams.get("$where"))).toEqual(["place_id = 'P1'", "place_id = 'P2'", "place_id = 'P9'"]);
    expect(result.lines[0]).toMatch(/: 3 rows, \d+ bytes, scope places, 3 places\.$/);
    expectNoRowValues(result.lines);
  });

  it("sends a configured Socrata app token only as X-App-Token, and never prints it", async () => {
    const root = tempCityRoot();
    const fake = fakeSocrata({ table: table() });
    const token = "save-snapshot-token-7c1d";
    const result = await run(root, ["--all"], fake, 24, { SOCRATA_APP_TOKEN: token });
    expect(result.code).toBe(0);
    expect(fake.requests.every((r) => r.token === token && !r.url.href.includes(token))).toBe(true);
    for (const line of result.lines) expect(line).not.toContain(token);
    expect(readFileSync(join(snapshotsDir(root, TEST_CITY_KEY), "things.2026-11-24.json"), "utf8")).not.toContain(token);
  });

  it("stops and writes nothing when the live column list lacks a requested column, naming it, before reading any row", async () => {
    const root = tempCityRoot();
    const fake = fakeSocrata({ table: table(ROWS.map(({ zip: _zip, ...r }) => r), TEST_TABLE_COLUMNS.filter((c) => c.name !== "zip")) });
    const result = await run(root, ["--all"], fake);
    expect(result.code).toBe(1);
    expect(result.lines).toEqual([`things: the dataset's live column list lacks the requested column "zip". Nothing was written.`]);
    expect(rowRequests(fake)).toEqual([]);
    expect(files(root)).toEqual([]);
  });

  it("stops when a read fails, writes nothing and leaves existing snapshots unchanged", async () => {
    const root = tempCityRoot();
    expect((await run(root, ["--all"], fakeSocrata({ table: table() }), 20)).code).toBe(0);
    const before = bytesOf(root, "things.2026-11-20.json");
    const failing = fakeSocrata({ table: table(), inject: (r) => (r.kind === "socrata:rows" ? { status: 500, text: "fake: busy" } : undefined) });
    const result = await run(root, ["--all"], failing);
    expect(result.code).toBe(1);
    expect(result.lines.join("\n")).toMatch(/^things: the read failed: socrata https:\/\/data\.example\.org\/resource\/abcd-1234\.json: server-error \(HTTP 500\), after 6 attempts\. Nothing was written, and existing snapshots are unchanged\.$/);
    expect(rowRequests(failing)).toHaveLength(6);
    expect(files(root)).toEqual(["things.2026-11-20.json"]);
    expect(bytesOf(root, "things.2026-11-20.json").equals(before)).toBe(true);
  });

  it("repeats a read that stops with data-changed, up to two more times", async () => {
    const mapping = testMappingJson({ source: FAKE_SOURCES.ckan });
    let changes = 0;
    const flaky = (allowed: number) =>
      fakeCkan({
        table: table(),
        rowsMax: 1,
        beforeRequest: (r, t) => {
          // A change while the second page is read, in the first `allowed` reads.
          if (r.kind === "ckan:rows" && r.url.searchParams.get("offset") === "1" && changes < allowed) {
            changes += 1;
            t.update(1, {});
          }
        },
      });
    const root = tempCityRoot([mapping]);
    const once = await run(root, ["--all"], flaky(2));
    expect(once.code, once.lines.join("\n")).toBe(0);
    expect(SnapshotSchema.parse(read(root, "things.2026-11-24.json")).rows).toHaveLength(4);
    changes = 0;
    const always = await run(tempCityRoot([mapping]), ["--all"], flaky(3));
    expect(always.code).toBe(1);
    expect(always.lines.join("\n")).toMatch(/the read failed: ckan .*: data-changed/);
  });

  it("stops and writes nothing when a row holds an email address, without printing it", async () => {
    const root = tempCityRoot();
    const planted = ROWS.map((r, i) => (i === 2 ? { ...r, descr: "write to alex.novak@example.org" } : r));
    const result = await run(root, ["--all"], fakeSocrata({ table: table(planted) }));
    expect(result.code).toBe(1);
    expect(result.lines).toEqual(["things: the snapshot holds an email address at rows[2].descr.", "things: nothing was written."]);
    expect(files(root)).toEqual([]);
  });

  it("refuses a place ID with another scheme or city before any request", async () => {
    const root = tempCityRoot();
    const fake = fakeSocrata({ table: table() });
    const result = await run(root, ["--place", "testcity:camis:P1", "--place", "nyc:pid:P1", "--place", "testcity:pid:P1"], fake);
    expect(result.code).toBe(1);
    expect(result.lines).toEqual([
      '--place "nyc:pid:P1" must be testcity:pid:<value>, the form of this dataset\'s place IDs.',
      '--place "testcity:camis:P1" must be testcity:pid:<value>, the form of this dataset\'s place IDs.',
    ]);
    expect(fake.requests).toEqual([]);
    expect(files(root)).toEqual([]);
  });

  it("refuses an unknown dataset or city, and bad arguments, before any request", async () => {
    const root = tempCityRoot();
    const fake = fakeSocrata({ table: table() });
    const lines: string[] = [];
    const print = (l: string) => lines.push(l);
    expect(await main(["--city", TEST_CITY_KEY, "--dataset", "others", "--all"], { root, fetch: fake.fetch, print })).toBe(1);
    expect(await main(["--city", "nowhere", "--dataset", "things", "--all"], { root, fetch: fake.fetch, print })).toBe(1);
    expect(await main(["--city", TEST_CITY_KEY, "--dataset", "things"], { root, fetch: fake.fetch, print })).toBe(1);
    expect(lines[0]).toBe('cities/testcity has no mapping for the dataset "others".');
    expect(lines.some((l) => l.startsWith("Usage:"))).toBe(true);
    expect(fake.requests).toEqual([]);
  });
});

describe("snapshot:save replaces the previous snapshot of the same scope (decision 3)", () => {
  it("removes the previous snapshot of the same scope once the new file is written", async () => {
    const root = tempCityRoot();
    expect((await run(root, ["--place", "testcity:pid:P1"], fakeSocrata({ table: table() }), 20)).code).toBe(0);
    const result = await run(root, ["--place", "testcity:pid:P1", "--place", "testcity:pid:P2"], fakeSocrata({ table: table() }), 24);
    expect(result.code).toBe(0);
    expect(files(root)).toEqual(["things.2026-11-24.json"]);
    expect(result.lines.slice(1)).toEqual(["Removed cities/testcity/snapshots/things.2026-11-20.json, the previous snapshot of the same scope."]);
  });

  it("replaces a same-day file of the other scope, because the name holds no scope", async () => {
    const root = tempCityRoot();
    expect((await run(root, ["--all"], fakeSocrata({ table: table() }), 24)).code).toBe(0);
    const result = await run(root, ["--place", "testcity:pid:P1"], fakeSocrata({ table: table() }), 24);
    expect(result.code).toBe(0);
    expect(files(root)).toEqual(["things.2026-11-24.json"]);
    expect(read(root, "things.2026-11-24.json").scope).toEqual({ kind: "places", placeIds: ["testcity:pid:P1"] });
    expect(result.lines).toHaveLength(1);
  });

  it("leaves in place, and lists, a snapshot of the other scope from an earlier day and a file that fails validation", async () => {
    const root = tempCityRoot();
    expect((await run(root, ["--all"], fakeSocrata({ table: table() }), 20)).code).toBe(0);
    expect((await run(root, ["--place", "testcity:pid:P2"], fakeSocrata({ table: table() }), 21)).code).toBe(0);
    writeFileSync(join(snapshotsDir(root, TEST_CITY_KEY), "things.2026-11-22.json"), "{ not json", "utf8");
    const all = bytesOf(root, "things.2026-11-20.json");
    const result = await run(root, ["--place", "testcity:pid:P1"], fakeSocrata({ table: table() }), 24);
    expect(result.code).toBe(0);
    expect(files(root)).toEqual(["things.2026-11-20.json", "things.2026-11-22.json", "things.2026-11-24.json"]);
    expect(bytesOf(root, "things.2026-11-20.json").equals(all)).toBe(true);
    expect(result.lines.slice(1)).toEqual([
      "Left in place cities/testcity/snapshots/things.2026-11-20.json: it has scope all.",
      "Removed cities/testcity/snapshots/things.2026-11-21.json, the previous snapshot of the same scope.",
      "Left in place cities/testcity/snapshots/things.2026-11-22.json: it fails validation: snapshot things.2026-11-22.json is not valid JSON.",
    ]);
  });
});

describe("snapshot:save keeps to the 10 MB limit (decision 1)", () => {
  /** Rows for P1 whose `descr` holds `size` ASCII characters each, and one more row of `extra` characters. */
  const bigRows = (count: number, size: number, extra = 0): LogicalRow[] =>
    Array.from({ length: count }, (_, i) => ({ rec_id: `R${i}`, place_id: "P1", event_date: "2026-01-02T10:00:00", cat: "A1", descr: "x".repeat(i === 0 ? size + extra : size) }));

  it("--all stops during the read when the rows alone pass 10 000 000 bytes, writes nothing and asks for scope places", async () => {
    const root = tempCityRoot([testMappingJson({ source: FAKE_SOURCES.ckan })]);
    const small = await run(root, ["--all"], fakeCkan({ table: table() }), 20);
    expect(small.code).toBe(0);
    const before = bytesOf(root, "things.2026-11-20.json");
    const fake = fakeCkan({ table: table(bigRows(3_000, 6_000)), rowsMax: 1_000 });
    const result = await run(root, ["--all"], fake);
    expect(result.code).toBe(1);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]).toMatch(
      /^things: the snapshot exceeds the 10 MB limit for snapshots committed to Git: the rows read reached (\d+) bytes when the read was stopped, and the limit is 10000000 bytes\. A dataset whose full snapshot is this large needs scope places: list its places with --place\. Nothing was written\.$/,
    );
    const reached = Number(/reached (\d+) bytes/.exec(result.lines[0] as string)?.[1]);
    expect(reached).toBeGreaterThan(SNAPSHOT_MAX_BYTES);
    expect(reached).toBeLessThan(SNAPSHOT_MAX_BYTES + 7_000);
    // The read ended in the second page: the third was never asked for.
    expect(rowRequests(fake).map((r) => r.url.searchParams.get("offset"))).toEqual(["0", "0", "1000"]);
    expect(files(root)).toEqual(["things.2026-11-20.json"]);
    expect(bytesOf(root, "things.2026-11-20.json").equals(before)).toBe(true);
  }, 60_000);

  it("--place stops at the size check when the final text passes the limit, and writes a snapshot of exactly 10 000 000 bytes", async () => {
    // Measure a snapshot just under the limit, then grow one row so the file is exactly the limit, and one byte more.
    const measure = tempCityRoot();
    expect((await run(measure, ["--place", "testcity:pid:P1"], fakeSocrata({ table: table(bigRows(980, 10_000)) }))).code).toBe(0);
    const measured = bytesOf(measure, "things.2026-11-24.json").length;
    expect(measured).toBeLessThan(SNAPSHOT_MAX_BYTES);
    const room = SNAPSHOT_MAX_BYTES - measured;

    const exact = tempCityRoot();
    const written = await run(exact, ["--place", "testcity:pid:P1"], fakeSocrata({ table: table(bigRows(980, 10_000, room)) }));
    expect(written.code, written.lines.join("\n")).toBe(0);
    expect(bytesOf(exact, "things.2026-11-24.json").length).toBe(SNAPSHOT_MAX_BYTES);
    expect(written.lines[0]).toMatch(/: 980 rows, 10000000 bytes, scope places, 1 place\.$/);

    const over = tempCityRoot();
    expect((await run(over, ["--place", "testcity:pid:P1"], fakeSocrata({ table: table() }), 20)).code).toBe(0);
    const before = bytesOf(over, "things.2026-11-20.json");
    const refused = await run(over, ["--place", "testcity:pid:P1"], fakeSocrata({ table: table(bigRows(980, 10_000, room + 1)) }));
    expect(refused.code).toBe(1);
    expect(refused.lines).toEqual([
      "things: the snapshot exceeds the 10 MB limit for snapshots committed to Git: it is 10000001 bytes, and the limit is 10000000 bytes. Nothing was written.",
    ]);
    expect(files(over)).toEqual(["things.2026-11-20.json"]);
    expect(bytesOf(over, "things.2026-11-20.json").equals(before)).toBe(true);
  }, 60_000);
});
