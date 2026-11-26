/**
 * Property PA7: the newest valid snapshot wins (design.md, "Correctness properties"). Requirements 10.2 and 10.5.
 * For any set of snapshot files, some invalid, some incompatible and some badly named, `newestSnapshot` returns the
 * valid, compatible snapshot with the latest `takenAt`, breaking ties by file name and then by the order the store
 * lists them, and reports every other file it rejected, in that order. Files of another dataset or city are not listed,
 * so they are neither chosen nor reported. Nothing uses the network.
 */
import fc from "fast-check";
import { parseMapping, type Mapping } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { buildSnapshot, memorySnapshotStore, newestSnapshot, serialiseSnapshot, snapshotFileName, type Snapshot, type SnapshotFile } from "../src/snapshot";
import { RUNS } from "./arbitraries";
import { FAKE_SOURCES } from "./fake-portals";
import { TEST_COLUMN_LIST, testCity, testMapping, testMappingJson } from "./test-city";

const city = testCity();
const mapping = testMapping();

/** The same mapping without a postcode, so its snapshots lack the requested column `zip`. */
const narrower: Mapping = (() => {
  const json = testMappingJson();
  const parsed = parseMapping({ ...json, fields: { ...(json.fields as object), postcode: undefined } });
  if (!parsed.ok) throw new Error("the narrower mapping is invalid");
  return parsed.value;
})();
/** The same mapping read from another dataset. */
const elsewhere = testMapping({ source: { ...FAKE_SOURCES.socrata, id: "wxyz-9876" } });

const ROWS = [
  { rec_id: "R1", place_id: "P1", street: "MAIN ST", event_date: "2026-01-02T10:00:00.000", cat: "A1", descr: "Mice" },
  { rec_id: "R2", place_id: "P2", street: "ELM ST", event_date: "2025-01-02T10:00:00.000", cat: "B2", descr: "No heat" },
];

/** Instants on a few days, written with different offsets, so that ties and same-day files occur. */
const takenAtArb = fc
  .tuple(fc.integer({ min: 20, max: 23 }), fc.constantFrom(0, 6, 23), fc.constantFrom(0, 30), fc.constantFrom("Z", "+00:00", "-05:00", "+05:30"))
  .map(([day, hour, minute, zone]) => {
    const ms = Date.UTC(2026, 10, day, hour, minute);
    if (zone === "Z") return new Date(ms).toISOString();
    const offset = zone === "-05:00" ? -300 : zone === "+05:30" ? 330 : 0;
    return `${new Date(ms + offset * 60_000).toISOString().slice(0, 19)}${zone}`;
  });

type Kind =
  | "valid"
  | "not-json"
  | "fails-schema"
  | "badly-named"
  | "other-city-inside"
  | "other-dataset-inside"
  | "other-source"
  | "lacks-column"
  | "other-dataset-file"
  | "other-city-file";

interface Planned {
  kind: Kind;
  file: SnapshotFile & { city: string };
  snapshot?: Snapshot;
  takenAt: string;
}

const KINDS: Kind[] = ["valid", "valid", "valid", "not-json", "fails-schema", "badly-named", "other-city-inside", "other-dataset-inside", "other-source", "lacks-column", "other-dataset-file", "other-city-file"];

function snapshotOf(m: Mapping, takenAt: string, scopeAll: boolean, rows: number): Snapshot {
  const built = buildSnapshot({ mapping: m, columns: TEST_COLUMN_LIST, takenAt, scope: scopeAll ? { kind: "all" } : { kind: "places", placeIds: ["testcity:pid:P1"] }, rows: ROWS.slice(0, rows) });
  if (!built.ok) throw new Error(JSON.stringify(built.problems));
  return built.value;
}

const asJson = (s: Snapshot): Record<string, unknown> => JSON.parse(serialiseSnapshot(s)) as Record<string, unknown>;

const plannedArb: fc.Arbitrary<Planned> = fc
  .record({ kind: fc.constantFrom(...KINDS), takenAt: takenAtArb, scopeAll: fc.boolean(), rows: fc.integer({ min: 0, max: 2 }), breakage: fc.nat() })
  .map(({ kind, takenAt, scopeAll, rows, breakage }) => {
    const s = snapshotOf(mapping, takenAt, scopeAll, rows);
    const name = snapshotFileName("things", takenAt);
    const plan = (file: SnapshotFile & { city?: string }, snapshot?: Snapshot): Planned => ({ kind, file: { city: "testcity", ...file }, takenAt, ...(snapshot === undefined ? {} : { snapshot }) });
    switch (kind) {
      case "valid":
        return plan({ name, json: asJson(s) }, s);
      case "not-json":
        return plan({ name, json: undefined });
      case "fails-schema": {
        const json = asJson(s);
        const broken = [
          () => ({ ...json, snapshotVersion: 2 }),
          () => ({ ...json, columns: [...(json.columns as string[])].reverse() }),
          () => ({ ...json, rows: [{ owner_name: "Alex Novak" }] }),
          () => ({ ...json, takenAt: "2026-11-24T06:00:00" }),
          () => ({ ...json, extra: true }),
          () => [json],
          () => "snapshot",
        ][breakage % 7] as () => unknown;
        return plan({ name, json: broken() });
      }
      case "badly-named": {
        const names = [`things.${takenAt.slice(0, 4)}-01-01.json`, "things.json", `things.latest.json`, `things.${snapshotFileName("x", takenAt).slice(2, 12)}.snapshot.json`];
        const bad = names[breakage % names.length] as string;
        return plan({ name: bad === name ? "things.json" : bad, json: asJson(s) });
      }
      case "other-city-inside":
        return plan({ name, json: { ...asJson(snapshotOf(mapping, takenAt, true, rows)), city: "othercity" } });
      case "other-dataset-inside":
        return plan({ name, json: { ...asJson(s), datasetKey: "others" } });
      case "other-source": {
        const other = snapshotOf(elsewhere, takenAt, scopeAll, rows);
        return plan({ name, json: asJson(other) }, other);
      }
      case "lacks-column": {
        const fewer = snapshotOf(narrower, takenAt, scopeAll, rows);
        return plan({ name, json: asJson(fewer) }, fewer);
      }
      case "other-dataset-file":
        return plan({ name: snapshotFileName("others", takenAt), json: { ...asJson(s), datasetKey: "others" } });
      case "other-city-file":
        return { kind, takenAt, file: { city: "othercity", name, json: asJson(s) } };
    }
  });

/** The same instant written another way: in UTC with `+00:00`, or with `Z` when it already has that offset. */
function sameInstant(takenAt: string): string {
  const iso = new Date(Date.parse(takenAt)).toISOString();
  return takenAt.endsWith("+00:00") ? iso : `${iso.slice(0, 19)}+00:00`;
}

/**
 * Lists of files. Sometimes a valid file is listed again with the same instant written another way and other rows,
 * which gives it the same name, so that ties occur.
 */
const filesArb: fc.Arbitrary<Planned[]> = fc.tuple(fc.array(plannedArb, { maxLength: 8 }), fc.option(fc.tuple(fc.nat(), fc.nat(), fc.boolean()), { nil: undefined })).map(([planned, copy]) => {
  const valid = planned.filter((p) => p.kind === "valid");
  if (copy === undefined || valid.length === 0) return planned;
  const [which, at, scopeAll] = copy;
  const original = valid[which % valid.length] as Planned;
  const takenAt = sameInstant(original.takenAt);
  const s = snapshotOf(mapping, takenAt, scopeAll, 2 - (original.snapshot?.rows.length ?? 0));
  const twin: Planned = { kind: "valid", takenAt, snapshot: s, file: { city: "testcity", name: snapshotFileName("things", takenAt), json: asJson(s) } };
  const out = [...planned];
  out.splice(at % (out.length + 1), 0, twin);
  return out;
});

const REFUSED: Partial<Record<Kind, "snapshot-invalid" | "snapshot-incompatible">> = {
  "not-json": "snapshot-invalid",
  "fails-schema": "snapshot-invalid",
  "badly-named": "snapshot-invalid",
  "other-city-inside": "snapshot-invalid",
  "other-dataset-inside": "snapshot-invalid",
  "other-source": "snapshot-incompatible",
  "lacks-column": "snapshot-incompatible",
};

describe("Property PA7: the newest valid snapshot wins", () => {
  it("returns the valid, compatible snapshot with the latest takenAt, breaking ties by file name, and reports every other file it rejected", async () => {
    const seen = { winner: 0, none: 0, refused: 0, tie: 0 };
    await fc.assert(
      fc.asyncProperty(filesArb, async (planned) => {
        const newest = await newestSnapshot(memorySnapshotStore(planned.map((p) => p.file)), city, mapping);

        // The expected result, worked out from what each file was made to be.
        const listed = planned.filter((p) => p.kind !== "other-dataset-file" && p.kind !== "other-city-file");
        let best: Planned | undefined;
        for (const p of listed) {
          if (p.kind !== "valid") continue;
          const at = Date.parse(p.takenAt);
          const bestAt = best === undefined ? -Infinity : Date.parse(best.takenAt);
          if (best === undefined || at > bestAt || (at === bestAt && p.file.name > best.file.name)) best = p;
        }
        const ties = listed.filter((p) => p.kind === "valid" && best !== undefined && Date.parse(p.takenAt) === Date.parse(best.takenAt)).length;
        const refused = listed.filter((p) => p.kind !== "valid");

        expect(newest.snapshot).toEqual(best?.snapshot);
        expect(newest.name).toBe(best?.file.name);
        expect(newest.problems.map((problem) => problem.code)).toEqual(refused.map((p) => REFUSED[p.kind]));
        // Each problem names its file, and holds no row value.
        newest.problems.forEach((problem, i) => {
          expect(problem.message.startsWith(`snapshot ${refused[i]?.file.name} `), problem.message).toBe(true);
          expect(problem.message).not.toMatch(/Alex Novak|Mice|No heat|MAIN ST/);
        });
        if (best !== undefined) seen.winner += 1;
        else seen.none += 1;
        if (refused.length > 0) seen.refused += 1;
        if (ties > 1) seen.tie += 1;
      }),
      RUNS,
    );
    expect(seen.winner).toBeGreaterThan(RUNS.numRuns / 3);
    expect(seen.none).toBeGreaterThan(5);
    expect(seen.refused).toBeGreaterThan(RUNS.numRuns / 3);
    expect(seen.tie).toBeGreaterThan(RUNS.numRuns / 10);
  });
});
