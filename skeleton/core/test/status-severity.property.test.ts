import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { STATUSES } from "../src/model";
import { mapSeverity } from "../src/severity";
import { fold, mapStatus } from "../src/status";
import { RUNS, STATUS_VOCAB, rawRow, severityRuleArb, statusRulesArb, text } from "./arbitraries";

describe("Property P3: status totality", () => {
  const value = fc.option(fc.oneof(fc.constantFrom(...STATUS_VOCAB), text), { nil: undefined });

  it("maps every value to exactly one status, agreeing with the lists", () => {
    fc.assert(
      fc.property(statusRulesArb, value, (rules, v) => {
        const status = mapStatus(v, rules);
        expect(STATUSES).toContain(status);
        const f = v === undefined ? undefined : fold(v);
        const has = (list: string[] | undefined): boolean => f !== undefined && f !== "" && (list ?? []).some((x) => fold(x) === f);
        const expected = has(rules.open) ? "open" : has(rules.closed) ? "closed" : has(rules.other) ? "other" : rules.default;
        expect(status).toBe(expected);
      }),
      RUNS,
    );
  });
});

describe("Property P5: severity mapping", () => {
  it("follows the rule table, the default or unknown, and never reads the description", () => {
    fc.assert(
      fc.property(severityRuleArb, rawRow, text, (rule, row, otherDescription) => {
        const result = mapSeverity(row, rule);
        if (rule.rule === "none") {
          expect(result.severity).toBe("unknown");
        } else {
          const raw = row[rule.field];
          const label = typeof raw === "string" ? raw.trim() : typeof raw === "number" && Number.isFinite(raw) ? String(raw) : undefined;
          const match = label === undefined || label === "" ? undefined : Object.entries(rule.map).find(([k]) => fold(k) === fold(label));
          expect(result.severity).toBe(match?.[1] ?? rule.default ?? "unknown");
        }
        expect(mapSeverity({ ...row, c_desc: otherDescription, c_desc2: otherDescription }, rule)).toEqual(result);
      }),
      RUNS,
    );
  });
});
