/** A row as a portal returns it: column name to value. */
export type RawRow = Record<string, unknown>;

/** One column, several columns joined, or the first non-empty of several columns. */
export type FieldRef = string | { join: string[]; separator: string } | { first: string[] };

/** The columns a field reference reads, in order. */
export function refColumns(ref: FieldRef): string[] {
  if (typeof ref === "string") return [ref];
  return "join" in ref ? [...ref.join] : [...ref.first];
}

/** Describes a field reference for messages, for example `housenumber + streetname`. */
export function describeRef(ref: FieldRef): string {
  if (typeof ref === "string") return ref;
  return "join" in ref ? ref.join.join(" + ") : `first of ${ref.first.join(", ")}`;
}

/**
 * One cell as text. Strings are trimmed; finite numbers and booleans become text;
 * anything else, and an empty result, is missing.
 */
export function cell(row: RawRow, column: string): string | undefined {
  if (!Object.hasOwn(row, column)) return undefined;
  const value = row[column];
  let text: string;
  if (typeof value === "string") text = value.trim();
  else if (typeof value === "number" && Number.isFinite(value)) text = String(value);
  else if (typeof value === "boolean") text = String(value);
  else return undefined;
  return text === "" ? undefined : text;
}

/**
 * Reads a field reference.
 * With `keepEmptyParts`, a join keeps missing parts as empty strings so each part keeps its position.
 */
export function readField(row: RawRow, ref: FieldRef, options: { keepEmptyParts?: boolean } = {}): string | undefined {
  if (typeof ref === "string") return cell(row, ref);
  if ("first" in ref) {
    for (const column of ref.first) {
      const value = cell(row, column);
      if (value !== undefined) return value;
    }
    return undefined;
  }
  const parts = ref.join.map((column) => cell(row, column));
  if (parts.every((p) => p === undefined)) return undefined;
  if (options.keepEmptyParts === true) return parts.map((p) => p ?? "").join(ref.separator);
  return parts.filter((p): p is string => p !== undefined).join(ref.separator);
}

const NUMBER_RE = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

export type ParsedNumber = { ok: true; value: number } | { ok: false };

export function parseNumber(text: string): ParsedNumber {
  if (!NUMBER_RE.test(text)) return { ok: false };
  const value = Number(text);
  return Number.isFinite(value) ? { ok: true, value } : { ok: false };
}

/** Both coordinates, or neither. Out-of-range pairs and the pair (0, 0) give neither. */
export function parseCoordinates(
  latText: string | undefined,
  lonText: string | undefined,
): { lat: number; lon: number } | undefined {
  if (latText === undefined || lonText === undefined) return undefined;
  const lat = parseNumber(latText);
  const lon = parseNumber(lonText);
  if (!lat.ok || !lon.ok) return undefined;
  if (lat.value < -90 || lat.value > 90 || lon.value < -180 || lon.value > 180) return undefined;
  if (lat.value === 0 && lon.value === 0) return undefined;
  return { lat: lat.value, lon: lon.value };
}
