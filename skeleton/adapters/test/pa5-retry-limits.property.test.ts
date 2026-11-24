import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { PortalError, type PortalProblem } from "../src/errors";
import { getJson, resolveContext, type RetryPolicy } from "../src/http";
import { RUNS } from "./arbitraries";
import { scriptedFetch, type Scripted } from "./scripted-fetch";

const NOW = new Date("2026-11-24T06:00:00.000Z");

type RetryAfter = { seconds: number } | { dateOffsetSeconds: number } | { invalid: true };
type Outcome =
  | { kind: "ok" }
  | { kind: "retried-status"; status: 202 | 429 | 500 | 502 | 503 | 504; retryAfter?: RetryAfter }
  | { kind: "final-status"; status: 400 | 401 | 403 | 404 | 409 | 501 }
  | { kind: "network" }
  | { kind: "hang" }
  | { kind: "arcgis-error"; code: 400 | 429 | 500 | 503; retryAfter?: RetryAfter }
  | { kind: "not-json" }
  | { kind: "wrong-shape" };

const retryAfterArb: fc.Arbitrary<RetryAfter | undefined> = fc.option(
  fc.oneof(
    fc.integer({ min: 0, max: 200 }).map((seconds) => ({ seconds })),
    fc.integer({ min: -100, max: 200 }).map((dateOffsetSeconds) => ({ dateOffsetSeconds })),
    fc.constant({ invalid: true as const }),
  ),
  { nil: undefined },
);

const outcomeArb: fc.Arbitrary<Outcome> = fc.oneof(
  { weight: 3, arbitrary: fc.constant({ kind: "ok" as const }) },
  { weight: 4, arbitrary: fc.record({ kind: fc.constant("retried-status" as const), status: fc.constantFrom(202 as const, 429 as const, 500 as const, 502 as const, 503 as const, 504 as const), retryAfter: retryAfterArb }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("final-status" as const), status: fc.constantFrom(400 as const, 401 as const, 403 as const, 404 as const, 409 as const, 501 as const) }) },
  { weight: 2, arbitrary: fc.constant({ kind: "network" as const }) },
  { weight: 1, arbitrary: fc.constant({ kind: "hang" as const }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("arcgis-error" as const), code: fc.constantFrom(400 as const, 429 as const, 500 as const, 503 as const), retryAfter: retryAfterArb }) },
  { weight: 1, arbitrary: fc.constant({ kind: "not-json" as const }) },
  { weight: 1, arbitrary: fc.constant({ kind: "wrong-shape" as const }) },
);

const policyArb: fc.Arbitrary<RetryPolicy> = fc.record({
  maxAttempts: fc.integer({ min: 1, max: 6 }),
  baseDelayMs: fc.integer({ min: 0, max: 10_000 }),
  maxDelayMs: fc.integer({ min: 0, max: 60_000 }),
  maxRetryAfterMs: fc.integer({ min: 0, max: 120_000 }),
  timeoutMs: fc.constant(5),
});

function header(ra: RetryAfter | undefined): Record<string, string> {
  if (ra === undefined) return {};
  if ("seconds" in ra) return { "retry-after": String(ra.seconds) };
  if ("dateOffsetSeconds" in ra) return { "retry-after": new Date(NOW.getTime() + ra.dateOffsetSeconds * 1_000).toUTCString() };
  return { "retry-after": "later" };
}

function waitAsked(ra: RetryAfter | undefined): number | undefined {
  if (ra === undefined || "invalid" in ra) return undefined;
  return "seconds" in ra ? ra.seconds * 1_000 : Math.max(0, ra.dateOffsetSeconds * 1_000);
}

function script(o: Outcome): Scripted {
  switch (o.kind) {
    case "ok":
      return { status: 200, json: { rows: [] } };
    case "retried-status":
      return { status: o.status, headers: header(o.retryAfter) };
    case "final-status":
      return { status: o.status, text: "not json" };
    case "network":
      return { network: true };
    case "hang":
      return { hang: true };
    case "arcgis-error":
      return { status: 200, json: { error: { code: o.code, message: "x", details: [] } }, headers: header(o.retryAfter) };
    case "not-json":
      return { status: 200, text: "<html></html>" };
    case "wrong-shape":
      return { status: 200, json: [1, 2] };
  }
}

/** Whether the outcome is retried, and the problem it gives when it is the last. */
function classify(o: Outcome): { retried: boolean; problem?: PortalProblem; ra?: RetryAfter } {
  switch (o.kind) {
    case "ok":
      return { retried: false };
    case "retried-status":
      return o.retryAfter === undefined ? { retried: true, problem: o.status === 429 ? "throttled" : "server-error" } : { retried: true, problem: o.status === 429 ? "throttled" : "server-error", ra: o.retryAfter };
    case "final-status":
      return { retried: false, problem: o.status >= 500 ? "server-error" : "rejected-query" };
    case "network":
      return { retried: true, problem: "unreachable" };
    case "hang":
      return { retried: true, problem: "timeout" };
    case "arcgis-error": {
      if (o.code === 400) return { retried: false, problem: "rejected-query" };
      const problem: PortalProblem = o.code === 429 ? "throttled" : "server-error";
      return o.retryAfter === undefined ? { retried: true, problem } : { retried: true, problem, ra: o.retryAfter };
    }
    case "not-json":
    case "wrong-shape":
      return { retried: false, problem: "malformed" };
  }
}

const errorCode = (body: unknown): number | undefined => {
  if (typeof body !== "object" || body === null || !("error" in body)) return undefined;
  const code = (body as { error: { code?: unknown } }).error.code;
  return typeof code === "number" ? code : undefined;
};

describe("Property PA5: retries stay within their limits", () => {
  it("never exceeds maxAttempts, waits only as the policy allows, stops at once when asked to wait too long, and ends with the last outcome's problem", async () => {
    await fc.assert(
      fc.asyncProperty(policyArb, fc.array(outcomeArb, { minLength: 6, maxLength: 6 }), fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), async (policy, outcomes, r) => {
        const scripted = scriptedFetch(outcomes.map(script));
        const waits: number[] = [];
        const context = resolveContext({
          fetch: scripted.fetch,
          retry: policy,
          now: () => NOW,
          sleep: async (ms) => {
            waits.push(ms);
          },
          random: () => r,
        });
        let result: { ok: true } | { ok: false; error: PortalError };
        try {
          await getJson({ portal: "arcgis", url: "https://services.example.org/arcgis/rest/services/x/FeatureServer/0/query?where=1%3D1&f=json", schema: z.strictObject({ rows: z.array(z.unknown()) }), errorCode }, context);
          result = { ok: true };
        } catch (error) {
          if (!(error instanceof PortalError)) throw error;
          result = { ok: false, error };
        }

        // The model: walk the outcomes as the policy says.
        const expectedWaits: number[] = [];
        let expected: { attempts: number; problem?: PortalProblem } | undefined;
        for (let n = 1; n <= policy.maxAttempts && expected === undefined; n += 1) {
          const outcome = outcomes[n - 1] as Outcome;
          const c = classify(outcome);
          if (!c.retried) {
            expected = c.problem === undefined ? { attempts: n } : { attempts: n, problem: c.problem };
            break;
          }
          if (n === policy.maxAttempts) {
            expected = { attempts: n, problem: c.problem as PortalProblem };
            break;
          }
          const asked = waitAsked(c.ra);
          if (asked !== undefined) {
            if (asked > policy.maxRetryAfterMs) {
              expected = { attempts: n, problem: "throttled" };
              break;
            }
            expectedWaits.push(asked);
          } else {
            expectedWaits.push(r * Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** (n - 1)));
          }
        }
        if (expected === undefined) throw new Error("the model must end within maxAttempts");

        // Attempts never exceed maxAttempts, and match the model.
        expect(scripted.calls.length).toBeLessThanOrEqual(policy.maxAttempts);
        expect(scripted.calls.length).toBe(expected.attempts);
        // One wait between consecutive attempts, each within its limit.
        expect(waits).toEqual(expectedWaits);
        waits.forEach((wait, i) => {
          const c = classify(outcomes[i] as Outcome);
          const asked = waitAsked(c.ra);
          if (asked !== undefined) expect(wait).toBeLessThanOrEqual(policy.maxRetryAfterMs);
          else expect(wait).toBeLessThanOrEqual(Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** i));
          expect(wait).toBeGreaterThanOrEqual(0);
        });
        // The final problem matches the last outcome.
        if (expected.problem === undefined) expect(result.ok).toBe(true);
        else {
          expect(result.ok).toBe(false);
          if (!result.ok) {
            expect(result.error.code).toBe(expected.problem);
            expect(result.error.attempts).toBe(expected.attempts);
          }
        }
      }),
      RUNS,
    );
  });
});
