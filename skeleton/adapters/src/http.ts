import type { z } from "zod";
import { endpointOf, PortalError, type PortalErrorInit, type PortalProblem } from "./errors";
import type { AdapterContext, PortalType } from "./types";

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  /** The longest `Retry-After` the policy waits for. A longer one stops at once with `throttled`. */
  maxRetryAfterMs: number;
  /** Each attempt is aborted after this long, including reading the body. */
  timeoutMs: number;
}

/** The live driver: a user is waiting (design.md, "HTTP, retries and problems"). */
export const INTERACTIVE_RETRY: RetryPolicy = { maxAttempts: 2, baseDelayMs: 1_000, maxDelayMs: 1_000, maxRetryAfterMs: 5_000, timeoutMs: 15_000 };

/** `snapshot:save` and `fixtures:record`: no user is waiting. */
export const BATCH_RETRY: RetryPolicy = { maxAttempts: 6, baseDelayMs: 2_000, maxDelayMs: 60_000, maxRetryAfterMs: 120_000, timeoutMs: 120_000 };

export const DEFAULT_METADATA_TTL_MS = 900_000;

/** An adapter context with every default applied. */
export interface ResolvedContext {
  fetch: typeof fetch;
  retry: RetryPolicy;
  socrataAppToken?: string;
  metadataTtlMs: number;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  random: () => number;
}

export function resolveContext(context: AdapterContext = {}): ResolvedContext {
  const resolved: ResolvedContext = {
    fetch: context.fetch ?? ((input, init) => globalThis.fetch(input, init)),
    retry: context.retry ?? INTERACTIVE_RETRY,
    metadataTtlMs: context.metadataTtlMs ?? DEFAULT_METADATA_TTL_MS,
    now: context.now ?? (() => new Date()),
    sleep: context.sleep ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms))),
    random: context.random ?? Math.random,
  };
  if (context.socrataAppToken !== undefined && context.socrataAppToken !== "") resolved.socrataAppToken = context.socrataAppToken;
  return resolved;
}

/**
 * Keeps the metadata documents an adapter has read (the Socrata column list, the CKAN field list, the ArcGIS
 * layer document) for the context's `metadataTtlMs`, by key. Failures are not kept.
 */
export class MetadataCache<T> {
  private readonly kept = new Map<string, { at: number; value: T }>();

  constructor(private readonly context: ResolvedContext) {}

  /** The kept value for `key` while it is younger than the time to live, otherwise the value `load` reads, which is then kept. */
  async get(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.kept.get(key);
    if (hit !== undefined && this.context.now().getTime() - hit.at < this.context.metadataTtlMs) return hit.value;
    const value = await load();
    this.set(key, value);
    return value;
  }

  /** Keeps a value read fresh, so later reads within the time to live use it. */
  set(key: string, value: T): void {
    this.kept.set(key, { at: this.context.now().getTime(), value });
  }
}

/** What a portal's own rules make of a response that is not retried. */
export interface PortalFailure {
  code: PortalProblem;
  portalCode?: string;
  columns?: string[];
  detail?: string;
}

export interface JsonRequest<T> {
  portal: PortalType;
  url: string;
  /** Sent as the `X-App-Token` header, the only header the kit sets. */
  token?: string;
  /** The portal's response schema. A body that fails it is `malformed`. */
  schema: z.ZodType<T>;
  /** The code of a portal error object carried in a successful response (ArcGIS), or undefined when there is none. */
  errorCode?: (body: unknown) => number | undefined;
  /**
   * The portal's rules for a response that is not retried: an HTTP status from 400 up, or a portal error object.
   * `body` is undefined when the response is not JSON. Returning undefined applies the default:
   * `server-error` from 500 up, otherwise `rejected-query`.
   */
  failure?: (response: { status: number; body: unknown }) => PortalFailure | undefined;
}

export interface JsonResponse<T> {
  status: number;
  body: T;
  /** The `Last-Modified` header, when the response has one. */
  lastModified?: string;
  attempts: number;
}

const RETRIED_STATUSES = new Set([202, 500, 502, 503, 504]);
const RETRIED_ERROR_CODES = new Set([500, 502, 503, 504]);

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LONG_DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = `(?:${DAY_NAMES.join("|")})`;
const MONTH = `(${MONTHS.join("|")})`;
const TIME = "(\\d{2}):(\\d{2}):(\\d{2})";
const IMF_FIXDATE_RE = new RegExp(`^${DAY}, (\\d{2}) ${MONTH} (\\d{4}) ${TIME} GMT$`);
const RFC850_RE = new RegExp(`^(?:${LONG_DAY_NAMES.join("|")}), (\\d{2})-${MONTH}-(\\d{2}) ${TIME} GMT$`);
const ASCTIME_RE = new RegExp(`^${DAY} ${MONTH} (\\d{2}| \\d) ${TIME} (\\d{4})$`);

function utc(year: number, month: string, day: number, h: number, m: number, s: number): number | undefined {
  const mo = MONTHS.indexOf(month);
  if (![year, day, h, m, s].every(Number.isInteger)) return undefined;
  if (mo < 0 || day < 1 || h > 23 || m > 59 || s > 60) return undefined;
  const daysInMonth = new Date(Date.UTC(year, mo + 1, 0)).getUTCDate();
  if (day > daysInMonth) return undefined;
  return Date.UTC(year, mo, day, h, m, s);
}

/**
 * Milliseconds since 1970 for an HTTP-date in any of the three formats of RFC 9110 section 5.6.7,
 * or undefined. A two-digit RFC 850 year more than 50 years ahead of `now` is read as the most
 * recent past year with the same last two digits.
 */
export function parseHttpDate(text: string, now: Date): number | undefined {
  let m = IMF_FIXDATE_RE.exec(text);
  if (m !== null) return utc(Number(m[3]), m[2] as string, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6]));
  m = RFC850_RE.exec(text);
  if (m !== null) {
    const thisYear = now.getUTCFullYear();
    let year = Math.floor(thisYear / 100) * 100 + Number(m[3]);
    if (year > thisYear + 50) year -= 100;
    return utc(year, m[2] as string, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6]));
  }
  m = ASCTIME_RE.exec(text);
  if (m !== null) return utc(Number(m[6]), m[1] as string, Number((m[2] as string).trim()), Number(m[3]), Number(m[4]), Number(m[5]));
  return undefined;
}

/**
 * The wait a `Retry-After` header asks for, in milliseconds: whole seconds, or the time until an HTTP-date
 * (0 when that time has passed). Undefined when the header is absent or is neither form.
 */
export function parseRetryAfter(value: string | null, now: Date): number | undefined {
  if (value === null) return undefined;
  const text = value.trim();
  if (/^\d+$/.test(text)) return Number(text) * 1_000;
  const at = parseHttpDate(text, now);
  return at === undefined ? undefined : Math.max(0, at - now.getTime());
}

type Attempt<T> =
  | { kind: "ok"; status: number; body: T; lastModified?: string }
  | { kind: "retry"; problem: PortalProblem; status?: number; portalCode?: string; retryAfterMs?: number }
  | { kind: "fail"; status: number; failure: PortalFailure };

async function discardBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // The body is not needed; a failure to discard it changes nothing.
  }
}

async function attemptOnce<T>(request: JsonRequest<T>, context: ResolvedContext): Promise<Attempt<T>> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, context.retry.timeoutMs);
  const lost = (): Attempt<T> => ({ kind: "retry", problem: timedOut ? "timeout" : "unreachable" });
  try {
    const init: RequestInit = { method: "GET", signal: controller.signal };
    if (request.token !== undefined && request.token !== "") init.headers = { "X-App-Token": request.token };
    let response: Response;
    try {
      response = await context.fetch(request.url, init);
    } catch {
      return lost();
    }
    const { status } = response;
    const retryAfterMs = parseRetryAfter(response.headers.get("retry-after"), context.now());
    const retry = (problem: PortalProblem, portalCode?: string): Attempt<T> => {
      const attempt: Attempt<T> = { kind: "retry", problem, status };
      if (portalCode !== undefined) attempt.portalCode = portalCode;
      if (retryAfterMs !== undefined) attempt.retryAfterMs = retryAfterMs;
      return attempt;
    };
    if (status === 429) {
      await discardBody(response);
      return retry("throttled");
    }
    if (RETRIED_STATUSES.has(status)) {
      await discardBody(response);
      return retry("server-error");
    }
    let text: string;
    try {
      text = await response.text();
    } catch {
      return lost();
    }
    let body: unknown;
    let isJson = true;
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      isJson = false;
    }
    const rules = (b: unknown): PortalFailure | undefined => request.failure?.({ status, body: b });
    if (status >= 400) {
      return { kind: "fail", status, failure: rules(isJson ? body : undefined) ?? { code: status >= 500 ? "server-error" : "rejected-query" } };
    }
    if (!isJson) return { kind: "fail", status, failure: { code: "malformed", detail: "the response is not JSON" } };
    const errorCode = request.errorCode?.(body);
    if (errorCode !== undefined) {
      if (errorCode === 429) return retry("throttled", String(errorCode));
      if (RETRIED_ERROR_CODES.has(errorCode)) return retry("server-error", String(errorCode));
      return { kind: "fail", status, failure: rules(body) ?? { code: "rejected-query", portalCode: String(errorCode) } };
    }
    const parsed = request.schema.safeParse(body);
    if (!parsed.success) return { kind: "fail", status, failure: { code: "malformed", detail: "the response does not have the documented shape" } };
    const ok: Attempt<T> = { kind: "ok", status, body: parsed.data };
    const lastModified = response.headers.get("last-modified");
    if (lastModified !== null) ok.lastModified = lastModified;
    return ok;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GETs a JSON document with the context's retry policy (design.md, "HTTP, retries and problems").
 * Throws `PortalError` only. Its message names the portal, the endpoint without its query string,
 * the status and the portal's code, and never holds the body, the query string or the token.
 */
export async function getJson<T>(request: JsonRequest<T>, context: ResolvedContext): Promise<JsonResponse<T>> {
  const policy = context.retry;
  const endpoint = endpointOf(request.url);
  for (let attempt = 1; ; attempt += 1) {
    const outcome = await attemptOnce(request, context);
    if (outcome.kind === "ok") {
      const response: JsonResponse<T> = { status: outcome.status, body: outcome.body, attempts: attempt };
      if (outcome.lastModified !== undefined) response.lastModified = outcome.lastModified;
      return response;
    }
    if (outcome.kind === "fail") {
      throw new PortalError({ ...outcome.failure, portal: request.portal, endpoint, status: outcome.status, attempts: attempt });
    }
    const error = (code: PortalProblem, detail: string): PortalError => {
      const init: PortalErrorInit = { code, portal: request.portal, endpoint, attempts: attempt, detail };
      if (outcome.status !== undefined) init.status = outcome.status;
      if (outcome.portalCode !== undefined) init.portalCode = outcome.portalCode;
      return new PortalError(init);
    };
    if (attempt >= policy.maxAttempts) throw error(outcome.problem, `after ${attempt} ${attempt === 1 ? "attempt" : "attempts"}`);
    if (outcome.retryAfterMs !== undefined) {
      if (outcome.retryAfterMs > policy.maxRetryAfterMs) {
        throw error("throttled", `the portal asked to wait ${Math.ceil(outcome.retryAfterMs / 1_000)} s, more than the ${policy.maxRetryAfterMs / 1_000} s the retry policy allows`);
      }
      await context.sleep(outcome.retryAfterMs);
    } else {
      await context.sleep(context.random() * Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** (attempt - 1)));
    }
  }
}
