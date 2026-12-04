import { placeAddressKey } from "./address";
import { checkRecordDates, isKnownTimezone, todayIn, type DateReason } from "./dates";
import { columnReferences, MappingSchema, type Mapping } from "./mapping";
import { IsoDateTimeSchema, type CivicRecord, type Place } from "./model";
import { mapSeverity } from "./severity";
import { fold, mapStatus } from "./status";
import { cell, describeRef, parseCoordinates, parseNumber, readField, type FieldRef, type RawRow } from "./values";

export interface NormaliseInput {
  mapping: Mapping;
  /** The city's IANA time zone, from city.json. */
  timezone: string;
  rows: RawRow[];
  /** ISO date-time with offset. Copied to every record. */
  loadedAt: string;
  now: Date;
}

export type RejectReason =
  | "no-place"
  | "no-source-id"
  | DateReason
  | "no-description"
  | "invalid-number"
  | "duplicate";

export interface Reject {
  /** Position of the row in the batch. */
  position: number;
  reason: RejectReason;
  /** A short English sentence for maintainers. */
  detail: string;
  /** The row after stripping: only the requested columns, never a blocked field. */
  row: RawRow;
  /** For `duplicate`: the position of the earlier row that produced the same record ID. */
  duplicateOf?: number;
}

export interface NormaliseResult {
  records: CivicRecord[];
  places: Place[];
  rejects: Reject[];
}

interface PlaceDraft {
  placeId: string;
  scheme: string;
  idValue: string;
  street?: string;
  locality?: string;
  postcode?: string;
  coords?: { lat: number; lon: number };
  officialIds: Record<string, string>;
  tradeName?: string;
  unitCount?: number;
}

/** Copies only the requested columns. Requested columns never include a blocked field. */
function strip(raw: RawRow, requested: readonly string[], blocked: ReadonlySet<string>): RawRow {
  const row: RawRow = {};
  for (const column of requested) {
    if (!blocked.has(column) && Object.hasOwn(raw, column)) row[column] = raw[column];
  }
  return row;
}

/** The place identifier of a row, or undefined when it is missing or one of the mapping's empty identifier values (C49). */
function placeIdValue(row: RawRow, idField: string, emptyIds: ReadonlySet<string>): string | undefined {
  const value = cell(row, idField);
  return value === undefined || emptyIds.has(fold(value)) ? undefined : value;
}

function read(row: RawRow, ref: FieldRef | undefined): string | undefined {
  return ref === undefined ? undefined : readField(row, ref);
}

function parseUnitCount(text: string | undefined): number | undefined {
  if (text === undefined) return undefined;
  const n = parseNumber(text);
  return n.ok && Number.isInteger(n.value) && n.value >= 0 ? n.value : undefined;
}

function fillTemplate(template: string | undefined, row: RawRow, landingUrl: string): string {
  if (template === undefined) return landingUrl;
  let missing = false;
  const filled = template.replace(/\{([^{}]*)\}/g, (_, column: string) => {
    const value = cell(row, column);
    if (value === undefined) {
      missing = true;
      return "";
    }
    return encodeURIComponent(value);
  });
  return missing ? landingUrl : filled;
}

function quote(value: string | undefined): string {
  return value === undefined ? "is missing" : `"${value}"`;
}

/**
 * Turns a batch of raw rows into records, places and rejects using one mapping.
 * Every row gives exactly one record or one reject. Pure: the same input gives the same output.
 * Throws only for programmer errors: an invalid mapping, an unknown timezone or an invalid load time.
 */
export function normaliseBatch(input: NormaliseInput): NormaliseResult {
  const { mapping: m, timezone, rows, loadedAt, now } = input;
  if (!MappingSchema.safeParse(m).success) throw new Error("normaliseBatch: the mapping is invalid. Validate it with parseMapping first.");
  if (!isKnownTimezone(timezone)) throw new Error(`normaliseBatch: unknown timezone "${timezone}".`);
  if (!IsoDateTimeSchema.safeParse(loadedAt).success) throw new Error(`normaliseBatch: loadedAt "${loadedAt}" is not an ISO date-time with a time zone.`);

  const blocked = new Set(m.blockedFields);
  const requested = [...new Set(columnReferences(m).map((r) => r.column))].filter((c) => !blocked.has(c));
  const emptyIds = new Set((m.place.emptyIdValues ?? []).map(fold));
  const today = todayIn(timezone, now);
  const f = m.fields;

  const places = new Map<string, PlaceDraft>();
  const records: CivicRecord[] = [];
  const rejects: Reject[] = [];
  const producedAt = new Map<string, number>();

  rows.forEach((raw, position) => {
    const row = strip(raw, requested, blocked);
    const reject = (reason: RejectReason, detail: string, duplicateOf?: number): void => {
      const entry: Reject = { position, reason, detail, row };
      if (duplicateOf !== undefined) entry.duplicateOf = duplicateOf;
      rejects.push(entry);
    };

    // Place identity.
    const idValue = placeIdValue(row, m.place.idField, emptyIds);
    const street = read(row, f.address);
    const locality = read(row, f.locality);
    const postcode = read(row, f.postcode);
    let placeId: string;
    let scheme: string;
    let value: string;
    if (idValue !== undefined) {
      scheme = m.place.idScheme;
      value = idValue;
      placeId = `${m.city}:${scheme}:${value}`;
    } else {
      const key = street === undefined ? "" : placeAddressKey(street, locality, postcode);
      if (key === "") {
        const published = cell(row, m.place.idField);
        const id = published === undefined ? "is missing" : `"${published}" is an empty identifier value`;
        reject("no-place", `${m.place.idField} ${id} and the address ${f.address === undefined ? "is not mapped" : "is missing"}`);
        return;
      }
      scheme = "addr";
      value = key;
      placeId = `${m.city}:addr:${key}`;
    }

    // Merge the place before any other rejection, so places are built from every row with a valid identity.
    let draft = places.get(placeId);
    if (draft === undefined) {
      draft = { placeId, scheme, idValue: value, officialIds: {} };
      if (scheme !== "addr") draft.officialIds[scheme] = value;
      places.set(placeId, draft);
    }
    if (draft.street === undefined && street !== undefined) draft.street = street;
    if (draft.locality === undefined && locality !== undefined) draft.locality = locality;
    if (draft.postcode === undefined && postcode !== undefined) draft.postcode = postcode;
    if (draft.coords === undefined) {
      const coords = parseCoordinates(read(row, f.lat), read(row, f.lon));
      if (coords !== undefined) draft.coords = coords;
    }
    for (const [name, column] of Object.entries(m.place.officialIds ?? {})) {
      const id = cell(row, column);
      if (draft.officialIds[name] === undefined && id !== undefined) draft.officialIds[name] = id;
    }
    if (m.placeKind === "business" && draft.tradeName === undefined) {
      const tradeName = read(row, f.tradeName);
      if (tradeName !== undefined) draft.tradeName = tradeName;
    }
    if (m.placeKind === "building" && draft.unitCount === undefined) {
      const units = parseUnitCount(read(row, f.unitCount));
      if (units !== undefined) draft.unitCount = units;
    }

    // Record.
    const sourceId = readField(row, f.sourceId, { keepEmptyParts: true });
    if (sourceId === undefined) {
      reject("no-source-id", `${describeRef(f.sourceId)} is missing`);
      return;
    }
    const statusValue = read(row, f.status);
    const status = mapStatus(statusValue, m.status);
    const eventText = read(row, f.eventDate);
    const closedText = read(row, f.closedDate);
    const dates = checkRecordDates({ eventText, closedText, isClosed: status === "closed", firstYear: m.firstYear, timeZone: timezone, today });
    if (!dates.ok) {
      const ref = dates.field === "eventDate" ? f.eventDate : (f.closedDate as FieldRef);
      const name = describeRef(ref);
      const detail =
        dates.reason === "invalid-date"
          ? `${name} ${quote(dates.value)} is not a real date`
          : dates.reason === "future-date"
            ? `${name} ${quote(dates.value)} is later than today (${today})`
            : dates.reason === "before-first-year"
              ? `${name} ${quote(dates.value)} is before the first year ${m.firstYear}`
              : `${name} ${quote(dates.value)} is not a real date on or before today (${today}) and in or after ${m.firstYear}`;
      reject(dates.reason, detail);
      return;
    }
    // A record needs wording: its own description, or a category whose glossary entry gives the city's standard wording.
    const description = read(row, f.description);
    const category = read(row, f.category);
    if (f.description !== undefined && description === undefined) {
      reject("no-description", `${describeRef(f.description)} is missing`);
      return;
    }
    if (f.description === undefined && category === undefined) {
      reject("no-description", `${describeRef(f.category as FieldRef)} is missing, and this dataset takes its wording from the glossary entry for the category`);
      return;
    }
    let score: number | undefined;
    const scoreText = read(row, f.score);
    if (scoreText !== undefined) {
      const parsed = parseNumber(scoreText);
      if (!parsed.ok) {
        reject("invalid-number", `${describeRef(f.score as FieldRef)} "${scoreText}" is not a number`);
        return;
      }
      score = parsed.value;
    }

    const id = `${m.city}:${m.datasetKey}:${sourceId}`;
    const earlier = producedAt.get(id);
    if (earlier !== undefined) {
      reject("duplicate", `record ID "${id}" was already produced by the row at position ${earlier}`, earlier);
      return;
    }

    const severity = mapSeverity(row, m.severity);
    const record: CivicRecord = {
      id,
      city: m.city,
      datasetKey: m.datasetKey,
      kind: m.kind,
      placeId,
      eventDate: dates.eventDate,
      status,
      severity: severity.severity,
      sourceUrl: fillTemplate(m.recordUrlTemplate, row, m.source.landingUrl),
      loadedAt,
    };
    if (description !== undefined) record.description = description;
    if (dates.closedDate !== undefined) record.closedDate = dates.closedDate;
    if (severity.sourceSeverityLabel !== undefined) record.sourceSeverityLabel = severity.sourceSeverityLabel;
    if (category !== undefined) record.category = category;
    const result = read(row, f.result);
    if (result !== undefined) record.result = result;
    const grade = read(row, f.grade);
    if (grade !== undefined) record.grade = grade;
    if (score !== undefined) record.score = score;

    producedAt.set(id, position);
    records.push(record);
  });

  return { records, places: [...places.values()].map((d) => finishPlace(d, m)), rejects };
}

function finishPlace(d: PlaceDraft, m: Mapping): Place {
  const place: Place = {
    placeId: d.placeId,
    city: m.city,
    kind: m.placeKind,
    address: d.street ?? d.tradeName ?? d.idValue,
    normalisedAddress: d.scheme === "addr" ? d.idValue : placeAddressKey(d.street, d.locality, d.postcode),
  };
  if (d.locality !== undefined) place.locality = d.locality;
  if (d.postcode !== undefined) place.postcode = d.postcode;
  if (d.coords !== undefined) {
    place.lat = d.coords.lat;
    place.lon = d.coords.lon;
  }
  if (Object.keys(d.officialIds).length > 0) place.officialIds = d.officialIds;
  if (d.tradeName !== undefined) place.tradeName = d.tradeName;
  if (d.unitCount !== undefined) place.unitCount = d.unitCount;
  return place;
}
