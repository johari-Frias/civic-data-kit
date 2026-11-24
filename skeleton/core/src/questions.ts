import { daysBetween, todayIn, yearOf } from "./dates";
import type { CivicRecord, Place } from "./model";

export const QUESTION_RULES = ["open-serious", "open-other", "open-over-a-year", "repeated-category", "recent-complaints"] as const;
export type QuestionRule = (typeof QUESTION_RULES)[number];

/** A question to ask the landlord. The wording lives in the message catalogues, keyed by rule ID. */
export interface Question {
  ruleId: QuestionRule;
  params: Record<string, number | string>;
  recordIds: string[];
}

const OPEN_OVER_DAYS = 365;
const REPEAT_WINDOW_DAYS = 1095;
const REPEAT_MIN_COUNT = 3;
const REPEAT_MAX_CATEGORIES = 3;
const RECENT_COMPLAINT_DAYS = 365;

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function ids(records: readonly CivicRecord[]): string[] {
  return records.map((r) => r.id).sort(compare);
}

/** Derives questions from a building's records with fixed rules, in a fixed order. Businesses get none. */
export function questionsFor(
  place: Place,
  records: readonly CivicRecord[],
  context: { timezone: string; now: Date },
): Question[] {
  if (place.kind !== "building") return [];
  const own = records.filter((r) => r.placeId === place.placeId);
  const today = todayIn(context.timezone, context.now);
  const age = (r: CivicRecord): number => daysBetween(r.eventDate, today);
  const questions: Question[] = [];

  const openSerious = own.filter((r) => r.status === "open" && r.severity === "high");
  if (openSerious.length > 0) questions.push({ ruleId: "open-serious", params: { count: openSerious.length }, recordIds: ids(openSerious) });

  const openOther = own.filter((r) => r.status === "open" && r.severity !== "high");
  if (openOther.length > 0) questions.push({ ruleId: "open-other", params: { count: openOther.length }, recordIds: ids(openOther) });

  const openOld = own.filter((r) => r.status === "open" && age(r) > OPEN_OVER_DAYS);
  if (openOld.length > 0) {
    const oldestYear = Math.min(...openOld.map((r) => yearOf(r.eventDate)));
    questions.push({ ruleId: "open-over-a-year", params: { count: openOld.length, oldestYear }, recordIds: ids(openOld) });
  }

  const byCategory = new Map<string, CivicRecord[]>();
  for (const r of own) {
    const a = age(r);
    if (r.category === undefined || a < 0 || a > REPEAT_WINDOW_DAYS) continue;
    const list = byCategory.get(r.category) ?? [];
    list.push(r);
    byCategory.set(r.category, list);
  }
  [...byCategory.entries()]
    .filter(([, list]) => list.length >= REPEAT_MIN_COUNT)
    .sort(([ca, la], [cb, lb]) => lb.length - la.length || compare(ca, cb))
    .slice(0, REPEAT_MAX_CATEGORIES)
    .forEach(([category, list]) => {
      questions.push({ ruleId: "repeated-category", params: { category, count: list.length }, recordIds: ids(list) });
    });

  const recentComplaints = own.filter((r) => r.kind === "complaint" && age(r) >= 0 && age(r) <= RECENT_COMPLAINT_DAYS);
  if (recentComplaints.length > 0) {
    questions.push({ ruleId: "recent-complaints", params: { count: recentComplaints.length }, recordIds: ids(recentComplaints) });
  }

  return questions;
}
