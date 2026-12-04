/**
 * A strict static server for an app's `out/` folder (kit-ui design.md "End-to-end tests", Serving):
 *
 *   tsx skeleton/ui/e2e/serve-out.ts apps/<app>/out --port <port>
 *
 * It serves a file that exists, `index.html` for a path that ends in `/`, and otherwise `404.html` with status 404.
 * It never falls back to another page, so a wrong link fails the journey that follows it. The query string is not
 * part of the file name, so `/report/?city=…` serves `report/index.html`. Only GET and HEAD are answered.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/** What the server answers for one request path. */
export type Resolved = { status: 200; file: string } | { status: 404; file: string | undefined } | { status: 405 };

const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

/**
 * The answer for `method` and the request target `target` (a path with an optional query), for the folder `root`.
 * A path that is not valid percent-encoding, holds a NUL or a backslash, or leaves `root` is answered with the 404 page.
 */
export function resolveRequest(root: string, method: string, target: string): Resolved {
  const base = resolve(root);
  const notFound: Resolved = { status: 404, file: isFile(join(base, "404.html")) ? join(base, "404.html") : undefined };
  if (method !== "GET" && method !== "HEAD") return { status: 405 };
  const pathname = target.split("?")[0]?.split("#")[0] ?? "";
  if (!pathname.startsWith("/")) return notFound;
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return notFound;
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return notFound;
  const parts = decoded.split("/").filter((p) => p !== "");
  if (parts.some((p) => p === "." || p === "..")) return notFound;
  const file = decoded.endsWith("/") ? join(base, ...parts, "index.html") : join(base, ...parts);
  if (file !== base && !file.startsWith(`${base}${sep}`)) return notFound;
  return isFile(file) ? { status: 200, file } : notFound;
}

/** The content type of a served file, by its extension. */
export function contentType(file: string): string {
  return TYPES[extname(file).toLowerCase()] ?? "application/octet-stream";
}

/** An HTTP server for `root`. It writes no logs. */
export function createOutServer(root: string): Server {
  return createServer((request, response) => {
    const answer = resolveRequest(root, request.method ?? "GET", request.url ?? "/");
    if (answer.status === 405) {
      response.writeHead(405, { allow: "GET, HEAD", "content-type": "text/plain; charset=utf-8" });
      response.end("Method not allowed");
      return;
    }
    const headers = { "content-type": answer.file === undefined ? "text/plain; charset=utf-8" : contentType(answer.file), "cache-control": "no-store" };
    const body = answer.file === undefined ? Buffer.from("Not found") : readFileSync(answer.file);
    response.writeHead(answer.status, { ...headers, "content-length": String(body.length) });
    response.end(request.method === "HEAD" ? undefined : body);
  });
}

/** Reads `<folder> --port <port>`. */
export function parseArguments(args: readonly string[]): { ok: true; root: string; port: number } | { ok: false; problem: string } {
  const usage = "Usage: tsx skeleton/ui/e2e/serve-out.ts <out folder> --port <port>";
  if (args.length !== 3 || args[1] !== "--port") return { ok: false, problem: usage };
  const port = Number(args[2]);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) return { ok: false, problem: `${usage}. The port must be a whole number from 1 to 65535.` };
  const root = resolve(args[0] as string);
  if (!existsSync(join(root, "index.html"))) return { ok: false, problem: `${root} holds no index.html. Build the app first.` };
  return { ok: true, root, port };
}

const invoked = process.argv[1];
const same = (a: string, b: string): boolean => (process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);
if (invoked !== undefined && same(resolve(invoked), fileURLToPath(import.meta.url))) {
  const parsed = parseArguments(process.argv.slice(2));
  if (!parsed.ok) {
    console.error(parsed.problem);
    process.exitCode = 1;
  } else {
    createOutServer(parsed.root).listen(parsed.port, "127.0.0.1", () => console.log(`Serving ${parsed.root} at http://127.0.0.1:${parsed.port}/`));
  }
}
