import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isCalendarDate, todayIn, yearOf } from "../src/dates";
import { requestedColumns } from "../src/mapping";
import { CivicRecordSchema, PlaceSchema } from "../src/model";
import { normaliseBatch } from "../src/normalise";
import { BLOCKED, LOADED_AT, MARK, NOW, RUNS, TIMEZONES, mappingArb, rows, rowsWithRepeats } from "./arbitraries";

const tz = fc.constantFrom(...TIMEZONES);
const run = (mapping: Parameters<typeof normaliseBatch>[0]["mapping"], timezone: string, batch: Record<string, unknown>[]) =>
  normaliseBatch({ mapping, timezone, rows: batch, loadedAt: LOADED_AT, now: NOW });

describe("normaliseBatch properties", () => {
  it("Property P1: conservation. Every row gives exactly one record or one reject", () => {
    fc.assert(
      fc.property(mappingArb, tz, rowsWithRepeats, (m, timezone, batch) => {
        const result = run(m, timezone, batch);
        expect(result.records.length + result.rejects.length).toBe(batch.length);
        const positions = result.rejects.map((r) => r.position);
        expect(new Set(positions).size).toBe(positions.length);
        for (const p of positions) expect(p >= 0 && p < batch.length).toBe(true);
      }),
      RUNS,
    );
  });

  it("Property P2: idempotence. The same input gives the same output, and a repeated batch adds nothing", () => {
    fc.assert(
      fc.property(mappingArb, tz, rows, (m, timezone, batch) => {
        const once = run(m, timezone, batch);
        expect(run(m, timezone, batch)).toEqual(once);
        const twice = run(m, timezone, [...batch, ...batch]);
        expect(twice.records).toEqual(once.records);
        expect(twice.places).toEqual(once.places);
        const firstReason = new Map(once.rejects.map((r) => [r.position, r.reason]));
        const secondCopy = twice.rejects.filter((r) => r.position >= batch.length);
        expect(secondCopy.length).toBe(batch.length);
        for (const r of secondCopy) {
          const original = firstReason.get(r.position - batch.length);
          expect(r.reason).toBe(original ?? "duplicate");
        }
      }),
      RUNS,
    );
  });

  it("Property P4: date validity. Every record date is real, not in the future and not before the first year", () => {
    fc.assert(
      fc.property(mappingArb, tz, rows, (m, timezone, batch) => {
        const today = todayIn(timezone, NOW);
        for (const r of run(m, timezone, batch).records) {
          for (const date of [r.eventDate, r.closedDate].filter((d): d is string => d !== undefined)) {
            expect(isCalendarDate(date)).toBe(true);
            expect(date <= today).toBe(true);
            expect(yearOf(date) >= m.firstYear).toBe(true);
          }
          if (r.status !== "closed") expect(r.closedDate).toBeUndefined();
        }
      }),
      RUNS,
    );
  });

  it("Property P7: duplicate removal. Record IDs are unique and every duplicate points at an earlier row with the same ID", () => {
    fc.assert(
      fc.property(mappingArb, tz, rowsWithRepeats, (m, timezone, batch) => {
        const result = run(m, timezone, batch);
        const ids = result.records.map((r) => r.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const reject of result.rejects.filter((r) => r.reason === "duplicate")) {
          expect(reject.duplicateOf).toBeDefined();
          const earlier = reject.duplicateOf as number;
          expect(earlier).toBeLessThan(reject.position);
          const a = run(m, timezone, [batch[earlier] as Record<string, unknown>]).records[0];
          const b = run(m, timezone, [batch[reject.position] as Record<string, unknown>]).records[0];
          expect(a?.id).toBeDefined();
          expect(a?.id).toBe(b?.id);
        }
      }),
      RUNS,
    );
  });

  it("Property P9: blocked fields never pass through to records, places or rejects", () => {
    fc.assert(
      fc.property(mappingArb, tz, rowsWithRepeats, (m, timezone, batch) => {
        const result = run(m, timezone, batch);
        const json = JSON.stringify(result);
        expect(json.includes(MARK)).toBe(false);
        for (const reject of result.rejects) for (const key of BLOCKED) expect(Object.hasOwn(reject.row, key)).toBe(false);
      }),
      RUNS,
    );
  });

  it("produces records and places that match the model schemas", () => {
    fc.assert(
      fc.property(mappingArb, tz, rows, (m, timezone, batch) => {
        const result = run(m, timezone, batch);
        for (const r of result.records) expect(CivicRecordSchema.safeParse(r).success).toBe(true);
        for (const p of result.places) expect(PlaceSchema.safeParse(p).success).toBe(true);
        const placeIds = new Set(result.places.map((p) => p.placeId));
        for (const r of result.records) expect(placeIds.has(r.placeId)).toBe(true);
      }),
      RUNS,
    );
  });
});

describe("Property P10: requested columns are safe", () => {
  it("never requests a blocked field, and the normaliser reads only requested columns", () => {
    fc.assert(
      fc.property(mappingArb, tz, rows, (m, timezone, batch) => {
        const requested = new Set(requestedColumns(m));
        for (const b of BLOCKED) expect(requested.has(b)).toBe(false);
        const reads = new Set<PropertyKey>();
        const watched = batch.map(
          (row) =>
            new Proxy(row, {
              get(target, key, receiver) {
                reads.add(key);
                return Reflect.get(target, key, receiver);
              },
              has(target, key) {
                reads.add(key);
                return Reflect.has(target, key);
              },
              getOwnPropertyDescriptor(target, key) {
                reads.add(key);
                return Reflect.getOwnPropertyDescriptor(target, key);
              },
            }),
        );
        run(m, timezone, watched);
        for (const key of reads) expect(typeof key === "string" && requested.has(key)).toBe(true);
      }),
      RUNS,
    );
  });
});
