import type { PortalType } from "./types";

/** Every way a portal read can fail. */
export const PORTAL_PROBLEMS = [
  "unreachable",
  "timeout",
  "throttled",
  "server-error",
  "not-found",
  "schema-drift",
  "rejected-query",
  "invalid-query",
  "malformed",
  "paging-inconsistent",
  "data-changed",
  "unsupported",
] as const;

export type PortalProblem = (typeof PORTAL_PROBLEMS)[number];

export interface PortalErrorInit {
  code: PortalProblem;
  portal: PortalType;
  /** Origin and path. Anything from `?` or `#` on is cut off. */
  endpoint: string;
  status?: number;
  /** The portal's own error code, kept only when it is a short code of letters, digits, spaces and `_ . : -`. */
  portalCode?: string;
  /** Column names, for `schema-drift` and `invalid-query`. Column names are not data. */
  columns?: string[];
  /** Attempts made for the request that failed. 0 when the query was refused before any request. */
  attempts: number;
  /**
   * An English clause for maintainers. It must never hold a response body, a row value,
   * the search text, a query string or an app token.
   */
  detail?: string;
}

const PORTAL_CODE_RE = /^[A-Za-z0-9 _.:-]{1,100}$/;

/** Origin and path of a URL, never its query string or fragment. */
export function endpointOf(url: string): string {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname}`;
  } catch {
    return url.split(/[?#]/)[0] ?? "";
  }
}

function formatMessage(init: PortalErrorInit, endpoint: string, portalCode: string | undefined): string {
  let message = `${init.portal} ${endpoint}: ${init.code}`;
  const codes = [init.status === undefined ? undefined : `HTTP ${init.status}`, portalCode].filter((s): s is string => s !== undefined);
  if (codes.length > 0) message += ` (${codes.join(", ")})`;
  const columns = init.columns ?? [];
  if (columns.length > 0) message += `, ${columns.length === 1 ? "column" : "columns"} ${columns.map((c) => JSON.stringify(c)).join(", ")}`;
  if (init.detail !== undefined && init.detail !== "") message += `, ${init.detail}`;
  return message;
}

/**
 * The row count of a metadata read (C48): undefined when it was not asked for, or when its request failed with a
 * `PortalError`, so that a failed count never drops the update time. Any other error is a programmer error and is thrown.
 */
export async function optionalCount(asked: boolean, read: () => Promise<number | undefined>): Promise<number | undefined> {
  if (!asked) return undefined;
  try {
    return await read();
  } catch (error) {
    if (error instanceof PortalError) return undefined;
    throw error;
  }
}

/** The only error the adapters throw. Its message names the portal, the endpoint and the problem, and never holds data. */
export class PortalError extends Error {
  override readonly name = "PortalError";
  readonly code: PortalProblem;
  readonly portal: PortalType;
  readonly endpoint: string;
  readonly status?: number;
  readonly portalCode?: string;
  readonly columns?: string[];
  readonly attempts: number;

  constructor(init: PortalErrorInit) {
    const endpoint = init.endpoint.split(/[?#]/)[0] ?? "";
    const portalCode = init.portalCode !== undefined && PORTAL_CODE_RE.test(init.portalCode) ? init.portalCode : undefined;
    super(formatMessage(init, endpoint, portalCode));
    this.code = init.code;
    this.portal = init.portal;
    this.endpoint = endpoint;
    if (init.status !== undefined) this.status = init.status;
    if (portalCode !== undefined) this.portalCode = portalCode;
    if (init.columns !== undefined && init.columns.length > 0) this.columns = [...init.columns];
    this.attempts = init.attempts;
  }
}
