/**
 * kit-ui task 9.1: the strict static server of the end-to-end tests (design.md "End-to-end tests", Serving).
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contentType, createOutServer, parseArguments, resolveRequest } from "../../e2e/serve-out";

let root: string;
let noNotFoundPage: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "cdk-serve-out-"));
  const files: Record<string, string> = {
    "index.html": "<p>home</p>",
    "404.html": "<p>not found</p>",
    "method/index.html": "<p>method</p>",
    "report/index.html": "<p>report</p>",
    "_next/static/app.js": "console.log(1)",
    "styles/site.css": "body{}",
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  noNotFoundPage = mkdtempSync(join(tmpdir(), "cdk-serve-out-"));
  writeFileSync(join(noNotFoundPage, "index.html"), "<p>home</p>");
});
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(noNotFoundPage, { recursive: true, force: true });
});

describe("resolveRequest", () => {
  it("serves a file that exists", () => {
    expect(resolveRequest(root, "GET", "/_next/static/app.js")).toEqual({ status: 200, file: join(root, "_next", "static", "app.js") });
    expect(resolveRequest(root, "HEAD", "/styles/site.css")).toEqual({ status: 200, file: join(root, "styles", "site.css") });
  });

  it("serves index.html for a path that ends in /, whatever the query", () => {
    expect(resolveRequest(root, "GET", "/")).toEqual({ status: 200, file: join(root, "index.html") });
    expect(resolveRequest(root, "GET", "/method/")).toEqual({ status: 200, file: join(root, "method", "index.html") });
    expect(resolveRequest(root, "GET", "/report/?city=nyc&place=nyc%3Ahpd-building%3A1")).toEqual({ status: 200, file: join(root, "report", "index.html") });
  });

  it("answers 404 with the 404 page for anything else, with no fallback to another page", () => {
    const notFound = { status: 404, file: join(root, "404.html") };
    for (const target of ["/method", "/report", "/missing/", "/missing.js", "/index", "/method/index", "/_next/", "/styles/"]) expect(resolveRequest(root, "GET", target), target).toEqual(notFound);
  });

  it("answers 404 for paths that leave the folder or cannot be read", () => {
    const notFound = { status: 404, file: join(root, "404.html") };
    for (const target of ["/../index.html", "/method/../../x", "/%2e%2e/index.html", "/a%5c..%5cindex.html", "/%00", "/%E0%A4%A", "method/"]) expect(resolveRequest(root, "GET", target), target).toEqual(notFound);
  });

  it("answers 404 without a body file when the folder has no 404 page, and 405 for other methods", () => {
    expect(resolveRequest(noNotFoundPage, "GET", "/missing/")).toEqual({ status: 404, file: undefined });
    expect(resolveRequest(root, "POST", "/")).toEqual({ status: 405 });
  });
});

describe("contentType", () => {
  it("names the type by extension", () => {
    expect(contentType("a/index.html")).toBe("text/html; charset=utf-8");
    expect(contentType("a/app.JS")).toBe("text/javascript; charset=utf-8");
    expect(contentType("font.woff2")).toBe("font/woff2");
    expect(contentType("file.unknown")).toBe("application/octet-stream");
  });
});

describe("parseArguments", () => {
  it("reads the folder and the port, and refuses anything else", () => {
    expect(parseArguments([root, "--port", "4310"])).toEqual({ ok: true, root, port: 4310 });
    expect(parseArguments([root])).toMatchObject({ ok: false });
    expect(parseArguments([root, "--port", "0"])).toMatchObject({ ok: false });
    expect(parseArguments([root, "--port", "4310", "extra"])).toMatchObject({ ok: false });
    expect(parseArguments([join(root, "method", "missing"), "--port", "4310"])).toMatchObject({ ok: false });
  });
});

describe("createOutServer", () => {
  it("answers over HTTP with the statuses and bodies of resolveRequest", async () => {
    const server = createOutServer(root);
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as AddressInfo;
    try {
      const home = await fetch(`http://127.0.0.1:${port}/`);
      expect(home.status).toBe(200);
      expect(home.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(await home.text()).toBe("<p>home</p>");
      const method = await fetch(`http://127.0.0.1:${port}/method`, { redirect: "manual" });
      expect(method.status).toBe(404);
      expect(await method.text()).toBe("<p>not found</p>");
      const post = await fetch(`http://127.0.0.1:${port}/`, { method: "POST" });
      expect(post.status).toBe(405);
    } finally {
      await new Promise<void>((done) => server.close(() => done()));
    }
  });
});
