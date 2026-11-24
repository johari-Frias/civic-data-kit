import type { Status } from "./model";

export interface StatusRules {
  open: string[];
  closed: string[];
  other?: string[] | undefined;
  default: Status;
}

/** Trims a value and upper-cases it for comparison. */
export function fold(value: string): string {
  return value.trim().toLocaleUpperCase("en-US");
}

function inList(list: string[] | undefined, folded: string): boolean {
  return list !== undefined && list.some((v) => fold(v) === folded);
}

/** Maps a status value to exactly one of open, closed and other. */
export function mapStatus(value: string | undefined, rules: StatusRules): Status {
  if (value === undefined) return rules.default;
  const folded = fold(value);
  if (folded === "") return rules.default;
  if (inList(rules.open, folded)) return "open";
  if (inList(rules.closed, folded)) return "closed";
  if (inList(rules.other, folded)) return "other";
  return rules.default;
}

/** True when the folded value appears in one of the three lists. */
export function isClassified(value: string, rules: StatusRules): boolean {
  const folded = fold(value);
  return inList(rules.open, folded) || inList(rules.closed, folded) || inList(rules.other, folded);
}
