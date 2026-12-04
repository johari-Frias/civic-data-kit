/**
 * kit-ui tasks 12.1 and 12.2: the saved-places store (requirements 12.1 to 12.6) and property KU8: for any list of
 * places and toggles, reading after writing gives the same list; toggling twice restores it; a stored value that fails
 * the schema is reported and left unchanged; no field other than those of `SavedPlace` is stored.
 */
import type { Equals } from "@civic-data-kit/adapters";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isSaved, newestSavedFirst, readSaved, savedKey, toggleSaved, type PlaceToSave, type SavedPlace, type SavedStorage } from "../../src/screens/logic/saved-store";

const RUNS = { numRuns: 200 } as const;
const CONTROL_RE = /[\u0000-\u001F\u007F]/;
const FIELDS = ["address", "city", "match", "placeId", "savedAt", "tradeName"];

/** Local storage in memory, with a log of every write. */
class MemoryStorage implements SavedStorage {
  readonly items = new Map<string, string>();
  writes = 0;
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.writes += 1;
    this.items.set(key, value);
  }
}

/** Storage whose every call throws, as in a browser that blocks it. */
const blocked: SavedStorage = {
  getItem() {
    throw new Error("blocked");
  },
  setItem() {
    throw new Error("blocked");
  },
};

const key = fc.stringMatching(/^[a-z0-9]{1,8}(-[a-z0-9]{1,8}){0,2}$/);
const text = (maxLength: number) => fc.string({ unit: "grapheme", minLength: 1, maxLength }).filter((s) => !CONTROL_RE.test(s));
const equals: fc.Arbitrary<Equals> = fc.record({ column: fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,20}$/), value: fc.string({ unit: "grapheme", maxLength: 30 }).filter((s) => !CONTROL_RE.test(s)) });
const match = fc.dictionary(key, fc.array(equals, { minLength: 1, maxLength: 4 }), { minKeys: 1, maxKeys: 3 });
const app = fc.constantFrom("lease-check" as const, "inspection-finder" as const);

/** A place the driver accepts: an identifier place, or an `addr:` place with or without a match; with or without a trade name. */
const place: fc.Arbitrary<PlaceToSave> = fc
  .record({
    city: key,
    addr: fc.boolean(),
    scheme: key.filter((s) => s !== "addr"),
    value: text(40),
    match: fc.option(match, { nil: undefined }),
    address: text(60),
    tradeName: fc.option(text(40), { nil: undefined }),
  })
  .map(({ city, addr, scheme, value, match: m, address, tradeName }) => {
    const out: PlaceToSave = { city, placeId: addr ? `${city}:addr:${value}` : `${city}:${scheme}:${value}`, address };
    if (addr && m !== undefined) out.match = m;
    if (tradeName !== undefined) out.tradeName = tradeName;
    return out;
  });

/** A pool of distinct places (by city and place ID) and a list of toggles, each naming a place of the pool. */
const scenario = fc
  .uniqueArray(place, { minLength: 1, maxLength: 8, selector: (p) => `${p.city}\u0000${p.placeId}` })
  .chain((pool) => fc.record({ pool: fc.constant(pool), toggles: fc.array(fc.nat({ max: pool.length - 1 }), { maxLength: 30 }) }));

/** The time of the i-th toggle: one second apart, so the newest is known. */
const timeOf = (i: number): Date => new Date(Date.UTC(2026, 11, 4, 12, 0, i));

const id = (p: Pick<SavedPlace, "city" | "placeId">): string => `${p.city}\u0000${p.placeId}`;

describe("readSaved", () => {
  it("reads nothing stored as an empty list", () => {
    expect(readSaved(new MemoryStorage(), "lease-check")).toEqual({ ok: true, places: [] });
  });
  it("is not available without storage, or when storage throws", () => {
    expect(readSaved(undefined, "lease-check")).toEqual({ ok: false });
    expect(readSaved(blocked, "lease-check")).toEqual({ ok: false });
    expect(toggleSaved(blocked, "lease-check", { city: "nyc", placeId: "nyc:hpd-building:1", address: "1 MAIN ST" })).toEqual({ ok: false });
    expect(isSaved(blocked, "lease-check", { city: "nyc", placeId: "nyc:hpd-building:1" })).toEqual({ ok: false });
  });
  it("keeps one list per app under cdk-saved:{app}", () => {
    const storage = new MemoryStorage();
    toggleSaved(storage, "lease-check", { city: "nyc", placeId: "nyc:hpd-building:1", address: "1 MAIN ST" }, timeOf(0));
    expect([...storage.items.keys()]).toEqual([savedKey("lease-check")]);
    expect(savedKey("inspection-finder")).toBe("cdk-saved:inspection-finder");
    expect(readSaved(storage, "inspection-finder")).toEqual({ ok: true, places: [] });
    expect(JSON.parse(storage.getItem("cdk-saved:lease-check") ?? "")).toEqual({
      version: 1,
      places: [{ city: "nyc", placeId: "nyc:hpd-building:1", address: "1 MAIN ST", savedAt: "2026-12-04T12:00:00.000Z" }],
    });
  });
  it("refuses a match on a place that is not an addr: place, and a place stored twice", () => {
    const storage = new MemoryStorage();
    const one = { city: "nyc", placeId: "nyc:hpd-building:1", address: "1 MAIN ST", savedAt: "2026-12-04T12:00:00.000Z" };
    storage.setItem(savedKey("lease-check"), JSON.stringify({ version: 1, places: [one, one] }));
    expect(readSaved(storage, "lease-check")).toEqual({ ok: false });
    storage.setItem(savedKey("lease-check"), JSON.stringify({ version: 1, places: [{ ...one, match: { "housing-violations": [{ column: "a", value: "1" }] } }] }));
    expect(readSaved(storage, "lease-check")).toEqual({ ok: false });
  });
});

describe("KU8: saved places", () => {
  it("reading after any list of toggles gives the places toggled an odd number of times, newest first", () => {
    fc.assert(
      fc.property(app, scenario, (a, { pool, toggles }) => {
        const storage = new MemoryStorage();
        const model = new Map<string, SavedPlace>();
        toggles.forEach((index, i) => {
          const p = pool[index] as PlaceToSave;
          const result = toggleSaved(storage, a, p, timeOf(i));
          const was = model.has(id(p));
          expect(result).toEqual({ ok: true, saved: !was });
          if (was) model.delete(id(p));
          else model.set(id(p), { ...p, savedAt: timeOf(i).toISOString() });
          expect(isSaved(storage, a, p)).toEqual({ ok: true, saved: !was });
        });
        const read = readSaved(storage, a);
        expect(read).toEqual({ ok: true, places: [...model.values()].sort(newestSavedFirst) });
        // newest first
        if (read.ok) for (let i = 1; i < read.places.length; i++) expect(Date.parse((read.places[i - 1] as SavedPlace).savedAt)).toBeGreaterThan(Date.parse((read.places[i] as SavedPlace).savedAt));
      }),
      RUNS,
    );
  });

  it("toggling a place twice restores the list", () => {
    fc.assert(
      fc.property(app, scenario, fc.nat(), (a, { pool, toggles }, pick) => {
        const storage = new MemoryStorage();
        toggles.forEach((index, i) => toggleSaved(storage, a, pool[index] as PlaceToSave, timeOf(i)));
        const before = readSaved(storage, a);
        const p = pool[pick % pool.length] as PlaceToSave;
        toggleSaved(storage, a, p, timeOf(100));
        toggleSaved(storage, a, p, timeOf(101));
        const after = readSaved(storage, a);
        const wasSaved = before.ok && before.places.some((q) => id(q) === id(p));
        if (wasSaved) {
          // removed, then saved again with the new time: the same places, the toggled one now newest
          expect(after.ok && after.places.map(id).sort()).toEqual(before.ok && before.places.map(id).sort());
          expect(after.ok && after.places[0] !== undefined && id(after.places[0])).toBe(id(p));
        } else {
          expect(after).toEqual(before);
        }
      }),
      RUNS,
    );
  });

  it("a stored value that fails the schema is reported, and no toggle overwrites it", () => {
    const valid = { city: "nyc", placeId: "nyc:hpd-building:1", address: "1 MAIN ST", savedAt: "2026-12-04T12:00:00.000Z" };
    const invalid = fc.oneof(
      fc.string().filter((s) => {
        try {
          JSON.parse(s);
          return false;
        } catch {
          return true;
        }
      }),
      fc.jsonValue().map((v) => JSON.stringify(v)),
      fc.constantFrom(
        JSON.stringify({ version: 2, places: [] }),
        JSON.stringify({ version: 1 }),
        JSON.stringify({ version: 1, places: [{ ...valid, ownerName: "x" }] }),
        JSON.stringify({ version: 1, places: [{ ...valid, savedAt: "yesterday" }] }),
        JSON.stringify({ version: 1, places: [{ ...valid, city: "New York" }] }),
        JSON.stringify({ version: 1, places: [{ ...valid, address: "" }] }),
        JSON.stringify({ version: 1, places: [valid], extra: true }),
      ),
    );
    fc.assert(
      fc.property(app, invalid, place, (a, stored, p) => {
        const storage = new MemoryStorage();
        storage.items.set(savedKey(a), stored);
        expect(readSaved(storage, a)).toEqual({ ok: false });
        expect(toggleSaved(storage, a, p, timeOf(0))).toEqual({ ok: false });
        expect(storage.writes).toBe(0);
        expect(storage.getItem(savedKey(a))).toBe(stored);
      }),
      RUNS,
    );
  });

  it("stores no field other than those of SavedPlace, whatever the place object carries", () => {
    const extra = fc.dictionary(fc.string({ minLength: 1, maxLength: 12 }).filter((k) => !FIELDS.includes(k) && k !== "__proto__"), fc.jsonValue(), { minKeys: 1, maxKeys: 4 });
    fc.assert(
      fc.property(app, place, extra, (a, p, more) => {
        const storage = new MemoryStorage();
        const carrying = { ...more, ...p } as PlaceToSave;
        expect(toggleSaved(storage, a, carrying, timeOf(0))).toEqual({ ok: true, saved: true });
        const stored = JSON.parse(storage.getItem(savedKey(a)) ?? "") as { version: number; places: Array<Record<string, unknown>> };
        expect(Object.keys(stored).sort()).toEqual(["places", "version"]);
        for (const entry of stored.places) for (const k of Object.keys(entry)) expect(FIELDS).toContain(k);
        expect(stored.places).toEqual([{ ...p, savedAt: timeOf(0).toISOString() }]);
      }),
      RUNS,
    );
  });

  it("a write that throws reports saving as not available", () => {
    fc.assert(
      fc.property(app, place, (a, p) => {
        const storage = new MemoryStorage();
        const full: SavedStorage = { getItem: (k) => storage.getItem(k), setItem: () => { throw new Error("quota"); } };
        expect(toggleSaved(full, a, p, timeOf(0))).toEqual({ ok: false });
        expect(readSaved(full, a)).toEqual({ ok: true, places: [] });
      }),
      RUNS,
    );
  });
});
