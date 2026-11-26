import { z } from "zod";
import { describe, expect, it, vi } from "vitest";
import { PortalError } from "../src/errors";
import { BATCH_RETRY, getJson, INTERACTIVE_RETRY, parseHttpDate, parseRetryAfter, resolveContext, type JsonRequest, type RetryPolicy } from "../src/http";
import { scriptedFetch, type Scripted } from "./scripted-fetch";

const NOW = new Date("2026-11-24T06:00:00.000Z");
const URL_WITH_QUERY = "https://data.example.org/resource/abcd-1234.json?%24where=upper(dba)%20%3D%20'SECRET%20TEXT'&%24limit=5";
const ENDPOINT = "https://data.example.org/resource/abcd-1234.json";
const TOKEN = "app-token-ABC123";
const POLICY: RetryPolicy = { maxAttempts: 3, baseDelayMs: 1_000, maxDelayMs: 1_500, maxRetryAfterMs: 5_000, timeoutMs: 1_000 };

const arcgisErrorCode = (body: unknown): number | undefined => {
  if (typeof body !== "object" || body === null || !("error" in body)) return undefined;
  const code = (body as { error: { code?: unknown } }).error.code;
  return typeof code === "number" ? code : undefined;
};

function setup(script: Scripted[], options: { policy?: RetryPolicy; random?: number; token?: string } = {}) {
  const scripted = scriptedFetch(script);
  const waits: number[] = [];
  const context = resolveContext({
    fetch: scripted.fetch,
    retry: options.policy ?? POLICY,
    now: () => NOW,
    sleep: async (ms) => {
      waits.push(ms);
    },
    random: () => options.random ?? 0.5,
  });
  const request: JsonRequest<unknown> = { portal: "socrata", url: URL_WITH_QUERY, schema: z.array(z.record(z.string(), z.unknown())) };
  if (options.token !== undefined) request.token = options.token;
  return { ...scripted, waits, context, request };
}

async function failure(promise: Promise<unknown>): Promise<PortalError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof PortalError) return error;
    throw error;
  }
  throw new Error("expected a PortalError");
}

const ok: Scripted = { status: 200, json: [{ camis: "41" }], headers: { "last-modified": "Mon, 23 Nov 2026 23:09:46 GMT" } };

describe("policies", () => {
  it("has the limits stated in the design", () => {
    expect(INTERACTIVE_RETRY).toEqual({ maxAttempts: 2, baseDelayMs: 1_000, maxDelayMs: 1_000, maxRetryAfterMs: 5_000, timeoutMs: 15_000 });
    expect(BATCH_RETRY).toEqual({ maxAttempts: 6, baseDelayMs: 2_000, maxDelayMs: 60_000, maxRetryAfterMs: 120_000, timeoutMs: 120_000 });
    expect(resolveContext().retry).toBe(INTERACTIVE_RETRY);
    expect(resolveContext().metadataTtlMs).toBe(900_000);
  });
});

describe("getJson", () => {
  it("makes a GET with an abort signal and no headers, and returns the body, the Last-Modified header and the attempts", async () => {
    const s = setup([ok]);
    const response = await getJson(s.request, s.context);
    expect(response).toEqual({ status: 200, body: [{ camis: "41" }], lastModified: "Mon, 23 Nov 2026 23:09:46 GMT", attempts: 1 });
    expect(s.calls).toEqual([{ url: URL_WITH_QUERY, method: "GET", headers: {}, hasSignal: true }]);
  });

  it("uses the platform's fetch when the caller supplies none, and only the caller's when it supplies one (requirement 1.4)", async () => {
    const platform = scriptedFetch([ok, ok]);
    vi.stubGlobal("fetch", platform.fetch);
    try {
      const request: JsonRequest<unknown> = { portal: "socrata", url: URL_WITH_QUERY, schema: z.array(z.record(z.string(), z.unknown())) };
      const response = await getJson(request, resolveContext({ now: () => NOW }));
      expect(response.body).toEqual([{ camis: "41" }]);
      expect(platform.calls).toEqual([{ url: URL_WITH_QUERY, method: "GET", headers: {}, hasSignal: true }]);
      const own = setup([ok]);
      await getJson(own.request, own.context);
      expect(own.calls).toHaveLength(1);
      expect(platform.calls).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([202, 429, 500, 502, 503, 504])("retries HTTP %i and then succeeds", async (status) => {
    const s = setup([{ status, json: { error: true } }, ok]);
    const response = await getJson(s.request, s.context);
    expect(response.attempts).toBe(2);
    expect(s.waits).toEqual([500]);
  });

  it.each([
    [202, "server-error"],
    [429, "throttled"],
    [500, "server-error"],
    [502, "server-error"],
    [503, "server-error"],
    [504, "server-error"],
  ] as const)("stops after the last attempt at HTTP %i with %s", async (status, code) => {
    const s = setup([{ status }, { status }, { status }]);
    const error = await failure(getJson(s.request, s.context));
    expect(error).toMatchObject({ code, status, attempts: 3 });
    expect(s.calls).toHaveLength(3);
    expect(error.message).toBe(`socrata ${ENDPOINT}: ${code} (HTTP ${status}), after 3 attempts`);
  });

  it("retries Socrata's 202, which means retry your request (V4)", async () => {
    const s = setup([{ status: 202, json: [] }, ok]);
    expect((await getJson(s.request, s.context)).attempts).toBe(2);
  });

  it("retries a network error and reports unreachable", async () => {
    const s = setup([{ network: true }, { network: true }, { network: true }]);
    const error = await failure(getJson(s.request, s.context));
    expect(error).toMatchObject({ code: "unreachable", attempts: 3 });
    expect(error.status).toBeUndefined();
  });

  it("aborts an attempt after the timeout and reports timeout", async () => {
    const s = setup([{ hang: true }, { hang: true }], { policy: { ...POLICY, maxAttempts: 2, timeoutMs: 20 } });
    const error = await failure(getJson(s.request, s.context));
    expect(error).toMatchObject({ code: "timeout", attempts: 2 });
  });

  it("counts the time to read the body in the timeout", async () => {
    const s = setup([{ hangBody: true, status: 200 }, ok], { policy: { ...POLICY, timeoutMs: 20 } });
    const response = await getJson(s.request, s.context);
    expect(response.attempts).toBe(2);
  });

  it("waits random() times min(maxDelayMs, baseDelayMs × 2^(n−1)) between attempts", async () => {
    const s = setup([{ status: 503 }, { status: 503 }, ok], { random: 0.75 });
    await getJson(s.request, s.context);
    expect(s.waits).toEqual([750, 1_125]);
  });

  it("waits exactly a Retry-After in seconds within the limit", async () => {
    const s = setup([{ status: 429, headers: { "retry-after": "3" } }, ok]);
    await getJson(s.request, s.context);
    expect(s.waits).toEqual([3_000]);
  });

  it("stops at once with throttled when a Retry-After is above the limit, on any retried status", async () => {
    for (const status of [429, 503]) {
      const s = setup([{ status, headers: { "retry-after": "6" } }, ok]);
      const error = await failure(getJson(s.request, s.context));
      expect(error).toMatchObject({ code: "throttled", status, attempts: 1 });
      expect(error.message).toContain("the portal asked to wait 6 s, more than the 5 s the retry policy allows");
      expect(s.calls).toHaveLength(1);
      expect(s.waits).toEqual([]);
    }
  });

  it("waits until a Retry-After given as an HTTP date", async () => {
    const s = setup([{ status: 503, headers: { "retry-after": "Tue, 24 Nov 2026 06:00:04 GMT" } }, ok]);
    await getJson(s.request, s.context);
    expect(s.waits).toEqual([4_000]);
  });

  it("stops at once when a Retry-After date is beyond the limit, and waits 0 for a date that has passed", async () => {
    const later = setup([{ status: 503, headers: { "retry-after": "Tue, 24 Nov 2026 07:00:00 GMT" } }, ok]);
    expect((await failure(getJson(later.request, later.context))).code).toBe("throttled");
    const past = setup([{ status: 503, headers: { "retry-after": "Mon, 23 Nov 2026 06:00:00 GMT" } }, ok]);
    await getJson(past.request, past.context);
    expect(past.waits).toEqual([0]);
  });

  it("uses the backoff when a Retry-After header is neither form", async () => {
    const s = setup([{ status: 503, headers: { "retry-after": "soon" } }, ok]);
    await getJson(s.request, s.context);
    expect(s.waits).toEqual([500]);
  });

  it("handles a Socrata 429 with and without Retry-After", async () => {
    const withHeader = setup([{ status: 429, headers: { "retry-after": "2" } }, ok]);
    await getJson(withHeader.request, withHeader.context);
    expect(withHeader.waits).toEqual([2_000]);
    const without = setup([{ status: 429 }, ok]);
    await getJson(without.request, without.context);
    expect(without.waits).toEqual([500]);
  });

  it("treats an ArcGIS error object with code 400 and messageCode GWM_0026 as an ordinary error with one attempt (decision 6)", async () => {
    const s = setup([{ status: 200, json: { error: { code: 400, messageCode: "GWM_0026", message: "Too many requests", details: [] } } }, ok]);
    const error = await failure(getJson({ ...s.request, portal: "arcgis", errorCode: arcgisErrorCode }, s.context));
    expect(error).toMatchObject({ code: "rejected-query", status: 200, portalCode: "400", attempts: 1 });
    expect(s.calls).toHaveLength(1);
  });

  it("passes an ArcGIS error object to the portal's rules", async () => {
    const s = setup([{ status: 200, json: { error: { code: 400, details: ["'outFields' parameter is invalid"] } } }]);
    const error = await failure(
      getJson({ ...s.request, portal: "arcgis", errorCode: arcgisErrorCode, failure: () => ({ code: "schema-drift", portalCode: "400" }) }, s.context),
    );
    expect(error).toMatchObject({ code: "schema-drift", attempts: 1 });
  });

  it("retries an ArcGIS error object with code 429 as throttled and 503 as server-error", async () => {
    const throttled = setup([{ status: 200, json: { error: { code: 429 } } }, { status: 200, json: { error: { code: 429 } } }, { status: 200, json: { error: { code: 429 } } }]);
    expect(await failure(getJson({ ...throttled.request, portal: "arcgis", errorCode: arcgisErrorCode }, throttled.context))).toMatchObject({
      code: "throttled",
      portalCode: "429",
      attempts: 3,
    });
    const busy = setup([{ status: 200, json: { error: { code: 503 } } }, ok]);
    expect((await getJson({ ...busy.request, portal: "arcgis", errorCode: arcgisErrorCode }, busy.context)).attempts).toBe(2);
  });

  it("stops with malformed, after one attempt, on a body that is not JSON or does not have the portal's shape", async () => {
    const html = setup([{ status: 200, text: "<html>busy</html>" }, ok]);
    expect(await failure(getJson(html.request, html.context))).toMatchObject({ code: "malformed", attempts: 1 });
    const shape = setup([{ status: 200, json: { rows: [] } }, ok]);
    const error = await failure(getJson(shape.request, shape.context));
    expect(error).toMatchObject({ code: "malformed", attempts: 1 });
    expect(error.message).toBe(`socrata ${ENDPOINT}: malformed (HTTP 200), the response does not have the documented shape`);
  });

  it("applies the portal's rules to other statuses from 400 up, with a default when they give none", async () => {
    const drift = setup([{ status: 400, json: { errorCode: "query.soql.no-such-column", data: { column: "no_such_column" } } }]);
    const rules: JsonRequest<unknown>["failure"] = ({ status, body }) =>
      status === 400 && typeof body === "object" && body !== null && (body as { errorCode?: string }).errorCode === "query.soql.no-such-column"
        ? { code: "schema-drift", portalCode: "query.soql.no-such-column", columns: ["no_such_column"] }
        : undefined;
    expect(await failure(getJson({ ...drift.request, failure: rules }, drift.context))).toMatchObject({ code: "schema-drift", status: 400, attempts: 1, columns: ["no_such_column"] });
    for (const [status, code] of [[401, "rejected-query"], [404, "rejected-query"], [409, "rejected-query"], [501, "server-error"], [505, "server-error"]] as const) {
      const s = setup([{ status, text: "not json" }, ok]);
      expect(await failure(getJson(s.request, s.context))).toMatchObject({ code, status, attempts: 1 });
    }
  });

  it("names the endpoint without its query string and never the search text", async () => {
    const s = setup([{ status: 400, json: { message: "SECRET TEXT" } }]);
    const error = await failure(getJson(s.request, s.context));
    expect(error.endpoint).toBe(ENDPOINT);
    expect(error.message.startsWith(`socrata ${ENDPOINT}: rejected-query (HTTP 400)`)).toBe(true);
    expect(error.message).not.toMatch(/SECRET|\$where|%24|limit/);
  });

  it("sends a token only as X-App-Token, and never places it in a message", async () => {
    const s = setup([{ status: 503 }, { status: 503 }, { status: 503 }], { token: TOKEN });
    const error = await failure(getJson(s.request, s.context));
    expect(s.calls.map((c) => c.headers)).toEqual([{ "x-app-token": TOKEN }, { "x-app-token": TOKEN }, { "x-app-token": TOKEN }]);
    expect(s.calls.every((c) => !c.url.includes(TOKEN))).toBe(true);
    expect(error.message).not.toContain(TOKEN);
    expect(JSON.stringify(error)).not.toContain(TOKEN);
  });
});

describe("Retry-After and HTTP dates", () => {
  it("reads whole seconds and the three HTTP-date formats of RFC 9110", () => {
    expect(parseRetryAfter("120", NOW)).toBe(120_000);
    expect(parseRetryAfter(" 7 ", NOW)).toBe(7_000);
    expect(parseRetryAfter(null, NOW)).toBeUndefined();
    expect(parseRetryAfter("-1", NOW)).toBeUndefined();
    expect(parseRetryAfter("1.5", NOW)).toBeUndefined();
    expect(parseHttpDate("Sun, 06 Nov 1994 08:49:37 GMT", NOW)).toBe(Date.UTC(1994, 10, 6, 8, 49, 37));
    expect(parseHttpDate("Sunday, 06-Nov-94 08:49:37 GMT", NOW)).toBe(Date.UTC(1994, 10, 6, 8, 49, 37));
    expect(parseHttpDate("Sun Nov  6 08:49:37 1994", NOW)).toBe(Date.UTC(1994, 10, 6, 8, 49, 37));
    expect(parseHttpDate("Tuesday, 24-Nov-26 06:00:00 GMT", NOW)).toBe(Date.UTC(2026, 10, 24, 6, 0, 0));
  });

  it("reads a two-digit year more than 50 years ahead as the most recent past year", () => {
    expect(parseHttpDate("Friday, 31-Dec-99 23:59:59 GMT", NOW)).toBe(Date.UTC(1999, 11, 31, 23, 59, 59));
    expect(parseHttpDate("Thursday, 01-Jan-70 00:00:00 GMT", NOW)).toBe(Date.UTC(2070, 0, 1));
  });

  it("refuses other text and impossible dates", () => {
    for (const text of ["2026-11-24T06:00:00Z", "sun, 06 Nov 1994 08:49:37 GMT", "Sun, 06 Nov 1994 08:49:37 UTC", "Sun, 31 Feb 1994 08:49:37 GMT", "Sun, 06 Nov 1994 24:00:00 GMT"]) {
      expect(parseHttpDate(text, NOW), text).toBeUndefined();
    }
  });
});
