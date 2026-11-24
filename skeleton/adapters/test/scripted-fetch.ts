/**
 * A `fetch` that answers each call with the next scripted outcome, for tests of `http.ts`.
 * It records every call. It never uses the network.
 */

export type Scripted =
  | { status: number; headers?: Record<string, string>; json?: unknown; text?: string }
  | { network: true }
  /** Never answers; rejects when the request is aborted. */
  | { hang: true }
  /** Sends the status line and headers, then never finishes the body; errors when the request is aborted. */
  | { hangBody: true; status: number };

export interface ScriptedCall {
  url: string;
  method: string | undefined;
  headers: Record<string, string>;
  hasSignal: boolean;
}

function abortError(): Error {
  const error = new Error("The operation was aborted.");
  error.name = "AbortError";
  return error;
}

function headersOf(init: RequestInit | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  new Headers(init?.headers).forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

export function scriptedFetch(script: readonly Scripted[], fallback: Scripted = { status: 200, json: {} }) {
  const calls: ScriptedCall[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, method: init?.method, headers: headersOf(init), hasSignal: init?.signal instanceof AbortSignal });
    const step = script[calls.length - 1] ?? fallback;
    const signal = init?.signal ?? undefined;
    if ("network" in step) throw new TypeError("fetch failed");
    if ("hang" in step) {
      return new Promise<Response>((_, reject) => {
        if (signal?.aborted === true) reject(abortError());
        signal?.addEventListener("abort", () => reject(abortError()));
      });
    }
    if ("hangBody" in step) {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          signal?.addEventListener("abort", () => controller.error(abortError()));
        },
      });
      return new Response(body, { status: step.status, headers: { "content-type": "application/json" } });
    }
    const text = step.text ?? (step.json === undefined ? "" : JSON.stringify(step.json));
    return new Response(text, { status: step.status, headers: { "content-type": "application/json", ...(step.headers ?? {}) } });
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}
