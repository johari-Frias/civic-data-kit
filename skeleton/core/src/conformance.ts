import type { City } from "./city";
import { isCalendarDate, todayIn, yearOf } from "./dates";
import { findEntry, type Glossary } from "./glossary";
import { checkColumns, parseMapping, requestedColumns, type Column, type Mapping } from "./mapping";
import { isHttpsUrl, type CivicRecord } from "./model";
import { normaliseBatch, type NormaliseResult } from "./normalise";
import type { Problem } from "./result";
import { isClassified } from "./status";
import { readField, type RawRow } from "./values";

export interface ConformanceInput {
  city: City;
  /** The mapping file's content, not yet validated. */
  mappingJson: unknown;
  mappingFile: string;
  /** The dataset key taken from the file name `<datasetKey>.mapping.json`. */
  fileDatasetKey: string;
  columns: Column[];
  sample: RawRow[];
  glossary: Glossary;
  now: Date;
}

export type CheckNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface CheckResult {
  check: CheckNumber;
  name: string;
  passed: boolean;
  problems: Problem[];
}

export const CHECK_NAMES: Record<CheckNumber, string> = {
  1: "the file matches the mapping schema",
  2: "every column it names exists in the saved column list",
  3: "no blocked field is used or saved",
  4: "every sample row becomes one record or one reject",
  5: "every status value in the sample is classified once",
  6: "every date is real, not in the future and not before the first year",
  7: "every record has a working source link",
  8: "every category in the sample has a glossary entry",
};

/** A fixed load time for conformance runs, so results do not depend on the clock. */
const LOADED_AT = "2000-01-01T00:00:00Z";

/** Runs the eight conformance checks on one mapping. Pure. Each check runs on its own. */
export function checkMapping(input: ConformanceInput): CheckResult[] {
  const { city, mappingFile, columns, sample, glossary, now } = input;
  const at = (problems: Problem[]): Problem[] => problems.map((p) => ({ file: mappingFile, ...p }));
  const result = (check: CheckNumber, problems: Problem[]): CheckResult => ({
    check,
    name: CHECK_NAMES[check],
    passed: problems.length === 0,
    problems: at(problems),
  });

  const parsed = parseMapping(input.mappingJson);
  const schemaProblems: Problem[] = parsed.ok ? [] : [...parsed.problems];
  if (parsed.ok) {
    const m = parsed.value;
    if (m.city !== city.key) schemaProblems.push({ path: "city", message: `is "${m.city}" but the city folder is "${city.key}"` });
    if (m.datasetKey !== input.fileDatasetKey) {
      schemaProblems.push({ path: "datasetKey", message: `is "${m.datasetKey}" but the file name says "${input.fileDatasetKey}"` });
    }
    const thisYear = yearOf(todayIn(city.timezone, now));
    if (m.firstYear > thisYear) schemaProblems.push({ path: "firstYear", message: `${m.firstYear} is after the current year ${thisYear}` });
  }
  if (!parsed.ok) {
    const skipped = (check: CheckNumber): CheckResult =>
      result(check, [{ path: "", message: "not checked, because the mapping does not match the schema (see check 1)" }]);
    return [result(1, schemaProblems), skipped(2), skipped(3), skipped(4), skipped(5), skipped(6), skipped(7), skipped(8)];
  }

  const m = parsed.value;
  let normalised: NormaliseResult | undefined;
  let normaliseError: string | undefined;
  try {
    normalised = normaliseBatch({ mapping: m, timezone: city.timezone, rows: sample, loadedAt: LOADED_AT, now });
  } catch (error) {
    normaliseError = error instanceof Error ? error.message : String(error);
  }
  const needsRecords = (check: CheckNumber, run: (n: NormaliseResult) => Problem[]): CheckResult =>
    normalised === undefined
      ? result(check, [{ path: "", message: `not checked, because the sample could not be normalised: ${normaliseError}` }])
      : result(check, run(normalised));

  return [
    result(1, schemaProblems),
    result(2, checkColumns(m, columns)),
    result(3, checkBlocked(m, sample)),
    needsRecords(4, (n) => checkConservation(sample, n)),
    result(5, checkStatuses(m, sample)),
    needsRecords(6, (n) => checkDates(m, n.records, city.timezone, now)),
    needsRecords(7, (n) => checkLinks(m, n.records)),
    needsRecords(8, (n) => checkGlossary(m, n.records, glossary)),
  ];
}

function checkBlocked(m: Mapping, sample: RawRow[]): Problem[] {
  const problems: Problem[] = [];
  const blocked = new Set(m.blockedFields);
  for (const column of requestedColumns(m)) {
    if (blocked.has(column)) problems.push({ path: "", message: `requests blocked field "${column}"` });
  }
  sample.forEach((row, i) => {
    for (const key of Object.keys(row)) {
      if (blocked.has(key)) problems.push({ path: `sample[${i}]`, message: `the saved sample contains blocked field "${key}"` });
    }
  });
  return problems;
}

function checkConservation(sample: RawRow[], n: NormaliseResult): Problem[] {
  const problems: Problem[] = [];
  const total = n.records.length + n.rejects.length;
  if (total !== sample.length) {
    problems.push({ path: "", message: `${sample.length} sample rows gave ${n.records.length} records and ${n.rejects.length} rejects` });
  }
  const rejectPositions = n.rejects.map((r) => r.position);
  if (new Set(rejectPositions).size !== rejectPositions.length) problems.push({ path: "", message: "a sample row was rejected more than once" });
  if (n.records.length === 0) {
    const reasons = new Map<string, number>();
    for (const r of n.rejects) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
    const list = [...reasons.entries()].map(([reason, count]) => `${reason} ${count}`).join(", ");
    problems.push({ path: "", message: `the sample produced no records. Rejects by reason: ${list || "none"}. First reject: ${n.rejects[0]?.detail ?? "none"}` });
  }
  return problems;
}

function checkStatuses(m: Mapping, sample: RawRow[]): Problem[] {
  if (m.fields.status === undefined) return [];
  const ref = m.fields.status;
  const values = new Set<string>();
  for (const row of sample) {
    const value = readField(row, ref);
    if (value !== undefined) values.add(value);
  }
  return [...values]
    .filter((v) => !isClassified(v, m.status))
    .sort()
    .map((v) => ({ path: "status", message: `status value "${v}" is in none of the open, closed and other lists` }));
}

function checkDates(m: Mapping, records: CivicRecord[], timezone: string, now: Date): Problem[] {
  const today = todayIn(timezone, now);
  const problems: Problem[] = [];
  const check = (id: string, field: string, date: string): void => {
    if (!isCalendarDate(date)) problems.push({ path: "", message: `record ${id} ${field} "${date}" is not a real calendar day` });
    else if (date > today) problems.push({ path: "", message: `record ${id} ${field} ${date} is after today (${today})` });
    else if (yearOf(date) < m.firstYear) problems.push({ path: "", message: `record ${id} ${field} ${date} is before the first year ${m.firstYear}` });
  };
  for (const r of records) {
    check(r.id, "eventDate", r.eventDate);
    if (r.closedDate !== undefined) check(r.id, "closedDate", r.closedDate);
  }
  return problems;
}

function checkLinks(m: Mapping, records: CivicRecord[]): Problem[] {
  const problems: Problem[] = [];
  for (const r of records) {
    if (!isHttpsUrl(r.sourceUrl)) problems.push({ path: "", message: `record ${r.id} source link "${r.sourceUrl}" is not an absolute https URL` });
    else if (m.recordUrlTemplate !== undefined && r.sourceUrl === m.source.landingUrl) {
      problems.push({ path: "recordUrlTemplate", message: `record ${r.id} fell back to the dataset page because a placeholder column was empty` });
    }
  }
  return problems;
}

/** Check 8 on its own, for `pnpm test:glossary`. */
export function checkGlossary(m: Mapping, records: CivicRecord[], glossary: Glossary): Problem[] {
  const categories = [...new Set(records.map((r) => r.category).filter((c): c is string => c !== undefined))].sort();
  return categories
    .filter((c) => findEntry(glossary, m.datasetKey, c, { includeUnreviewed: true }) === undefined)
    .map((c) => ({ path: "", message: `category "${c}" of dataset "${m.datasetKey}" has no glossary entry` }));
}
