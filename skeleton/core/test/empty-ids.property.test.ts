import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseMapping, type Mapping } from "../src/mapping";
import { normaliseBatch, type NormaliseResult } from "../src/normalise";
import { fold } from "../src/status";
import { refColumns, type RawRow } from "../src/values";
import { LOADED_AT, NOW, RUNS, TIMEZONES, mappingArb, rawRow } from "./arbitraries";

/** Identifier cells: real values, listed values in other cases and spacing, a number, and no cell. */
const ID_CELLS: unknown[] = ["P1", "P2", "P3", " p3 ", "0", " 0", 0, "N/A", "n/a ", undefined];

const rowArb: fc.Arbitrary<RawRow> = fc.tuple(rawRow, fc.constantFrom(...ID_CELLS)).map(([row, id]) => {
  const out: RawRow = { ...row };
  if (id === undefined) delete out.c_pid;
  else out.c_pid = id;
  return out;
});
const batchArb = fc.array(rowArb, { maxLength: 25 });

/** A mapping with the given empty identifier values, or without the key. */
function withEmptyIds(m: Mapping, values: string[] | undefined): Mapping {
  const { emptyIdValues: _, ...place } = m.place;
  const parsed = parseMapping({ ...m, place: values === undefined ? place : { ...place, emptyIdValues: values } });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
  return parsed.value;
}

const listArb = fc.subarray(["P3", "0", "N/A", "ZZ"], { minLength: 1 });
const casesArb = fc.record({ mapping: mappingArb, values: listArb, timezone: fc.constantFrom(...TIMEZONES), batch: batchArb });

const run = (mapping: Mapping, timezone: string, rows: RawRow[]): NormaliseResult => normaliseBatch({ mapping, timezone, rows, loadedAt: LOADED_AT, now: NOW });

function isListed(cellValue: unknown, folded: ReadonlySet<string>): boolean {
  const text = typeof cellValue === "string" ? cellValue : typeof cellValue === "number" ? String(cellValue) : undefined;
  return text !== undefined && folded.has(fold(text));
}

/** True when the mapping names the identifier column only in `place`, as requirement 3.3 assumes for ME2. */
function idOnlyInPlace(m: Mapping): boolean {
  const column = m.place.idField;
  return !refColumns(m.fields.sourceId).includes(column) && !(m.recordUrlTemplate ?? "").includes(`{${column}}`);
}

describe("mapping-empty-ids properties", () => {
  it("Property ME1: no place ID or scheme identifier is built from an empty identifier value", () => {
    fc.assert(
      fc.property(casesArb, ({ mapping, values, timezone, batch }) => {
        const m = withEmptyIds(mapping, values);
        const folded = new Set(values.map(fold));
        const prefix = `${m.city}:${m.place.idScheme}:`;
        for (const place of run(m, timezone, batch).places) {
          if (place.placeId.startsWith(prefix)) expect(folded.has(fold(place.placeId.slice(prefix.length)))).toBe(false);
          const own = place.officialIds?.[m.place.idScheme];
          if (own !== undefined) expect(folded.has(fold(own))).toBe(false);
        }
      }),
      RUNS,
    );
  });

  it("Property ME2: a listed identifier gives the same result as no identifier", () => {
    fc.assert(
      fc.property(casesArb.filter(({ mapping }) => idOnlyInPlace(mapping)), ({ mapping, values, timezone, batch }) => {
        const m = withEmptyIds(mapping, values);
        const folded = new Set(values.map(fold));
        const cleared = batch.map((row) => {
          if (!isListed(row[m.place.idField], folded)) return row;
          const { [m.place.idField]: _, ...rest } = row;
          return rest;
        });
        const listed = run(m, timezone, batch);
        const plain = run(withEmptyIds(m, undefined), timezone, cleared);
        expect(listed.records).toEqual(plain.records);
        expect(listed.places).toEqual(plain.places);
        expect(listed.rejects.length).toBe(plain.rejects.length);
        listed.rejects.forEach((reject, i) => {
          const other = plain.rejects[i];
          expect(reject.position).toBe(other?.position);
          expect(reject.reason).toBe(other?.reason);
          expect(reject.duplicateOf).toBe(other?.duplicateOf);
          // A no-place detail names the empty value; every other detail is the same.
          if (reject.reason !== "no-place") expect(reject.detail).toBe(other?.detail);
          const { [m.place.idField]: _, ...rest } = reject.row;
          expect(isListed(reject.row[m.place.idField], folded) ? rest : reject.row).toEqual(other?.row);
        });
      }),
      RUNS,
    );
  });

  it("Property ME3: a batch with no listed identifier gives the same result with or without the key", () => {
    fc.assert(
      fc.property(casesArb, ({ mapping, values, timezone, batch }) => {
        const m = withEmptyIds(mapping, values);
        const folded = new Set(values.map(fold));
        const unlisted = batch.filter((row) => !isListed(row[m.place.idField], folded));
        expect(run(m, timezone, unlisted)).toEqual(run(withEmptyIds(m, undefined), timezone, unlisted));
      }),
      RUNS,
    );
  });

  it("Property P1 with the key: every row gives exactly one record or one reject", () => {
    fc.assert(
      fc.property(casesArb, ({ mapping, values, timezone, batch }) => {
        const result = run(withEmptyIds(mapping, values), timezone, batch);
        expect(result.records.length + result.rejects.length).toBe(batch.length);
      }),
      RUNS,
    );
  });
});
