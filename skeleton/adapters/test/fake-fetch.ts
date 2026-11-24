/**
 * A `fetch` that serves recorded fixtures (design.md, "Testing strategy"). It answers a request only when
 * its method, origin, path and query parameters (as a multiset) match a recording. Any other request,
 * a request that carries a token the test did not set, and a request with a token parameter in its URL
 * fail the test. A recording that carries a token fails at once. It never uses the network.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { onTestFinished } from "vitest";
import { FixtureSchema, isTokenParameter, type Fixture } from "../scripts/record-fixtures";

export { FixtureSchema, isTokenParameter, KEPT_HEADERS, type Fixture } from "../scripts/record-fixtures";

/** The query parameters of a URL as a sorted list of decoded name and value pairs. */
export function parameterMultiset(url: URL): Array<[string, string]> {
  return [...url.searchParams.entries()].sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : x > y ? 1 : 0) : a < b ? -1 : 1));
}

function requestKey(method: string, url: URL): string {
  return JSON.stringify([method.toUpperCase(), url.origin, url.pathname, parameterMultiset(url)]);
}

/** Reads every fixture file under `dir`, recursively, in name order. `plan.json` and `mappings/` are not recordings. */
export function loadFixtures(dir: string): Array<{ file: string; fixture: Fixture }> {
  const out: Array<{ file: string; fixture: Fixture }> = [];
  for (const entry of readdirSync(dir).sort()) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      if (entry !== "mappings") out.push(...loadFixtures(path));
    } else if (entry.endsWith(".json") && entry !== "plan.json") {
      const parsed = FixtureSchema.safeParse(JSON.parse(readFileSync(path, "utf8")));
      if (!parsed.success) throw new Error(`${path} is not a fixture: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
      out.push({ file: path, fixture: parsed.data });
    }
  }
  return out;
}

export interface FakeFetchOptions {
  /** The app token the test configured, if any. A request carrying any other token fails the test. */
  token?: string;
  /** Fail the test when it finishes if any request failed to match. Default true. Turn off only to test the fake itself. */
  failTest?: boolean;
}

export interface FakeFetch {
  fetch: typeof fetch;
  /** Every request made, in order. */
  requests: Array<{ method: string; url: string; token?: string }>;
  /** Why requests were refused. Each names the request's endpoint, never its query string. */
  failures: string[];
  /** How many times each recording was served, in the order given. */
  uses: number[];
}

/**
 * Serves `fixtures`. When several recordings match one request, they are served in the order given,
 * and the last one is served again for any further request.
 */
export function fakeFetch(fixtures: readonly Fixture[], options: FakeFetchOptions = {}): FakeFetch {
  const byKey = new Map<string, number[]>();
  fixtures.forEach((f, i) => {
    const url = new URL(f.request.url);
    const tokenParams = [...url.searchParams.keys()].filter(isTokenParameter);
    if (tokenParams.length > 0) throw new Error(`a recording of ${url.origin}${url.pathname} carries a token parameter`);
    const key = requestKey(f.request.method, url);
    byKey.set(key, [...(byKey.get(key) ?? []), i]);
  });
  const uses = fixtures.map(() => 0);
  const served = new Map<string, number>();
  const state: FakeFetch = { fetch: undefined as unknown as typeof fetch, requests: [], failures: [], uses };

  state.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = (init?.method ?? "GET").toUpperCase();
    const endpoint = `${method} ${url.origin}${url.pathname}`;
    const token = new Headers(init?.headers).get("x-app-token") ?? undefined;
    state.requests.push(token === undefined ? { method, url: url.href } : { method, url: url.href, token });
    const refuse: (why: string) => never = (why) => {
      state.failures.push(`${endpoint}: ${why}`);
      throw new TypeError(`fake fetch refused ${endpoint}: ${why}`);
    };
    if ([...url.searchParams.keys()].some(isTokenParameter)) refuse("the URL carries a token parameter");
    if (token !== undefined && options.token === undefined) refuse("the request carries an app token although the test set none");
    if (token !== undefined && token !== options.token) refuse("the request carries an app token other than the one the test set");
    const key = requestKey(method, url);
    const candidates = byKey.get(key);
    if (candidates === undefined) refuse("no recording matches this request");
    const n = served.get(key) ?? 0;
    served.set(key, n + 1);
    const index = candidates[Math.min(n, candidates.length - 1)] as number;
    uses[index] = (uses[index] ?? 0) + 1;
    const { response } = fixtures[index] as Fixture;
    const headers = new Headers();
    for (const [name, value] of Object.entries(response.headers)) if (value !== undefined) headers.set(name, value);
    const noBody = response.status === 204 || response.status === 205 || response.status === 304;
    return new Response(noBody ? null : JSON.stringify(response.body), { status: response.status, headers });
  }) as typeof fetch;

  if (options.failTest !== false) {
    onTestFinished(() => {
      if (state.failures.length > 0) throw new Error(`fake fetch refused ${state.failures.length} request(s):\n${state.failures.join("\n")}`);
    });
  }
  return state;
}
