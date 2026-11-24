import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { fakeFetch, FixtureSchema, loadFixtures, type Fixture } from "./fake-fetch";

const fixture = (url: string, body: unknown, status = 200, headers: Fixture["response"]["headers"] = { "content-type": "application/json" }): Fixture => ({
  recordedAt: "2026-11-24T06:00:00.000Z",
  mapping: "cities/nyc/restaurant-inspections.mapping.json",
  request: { method: "GET", url },
  response: { status, headers, body },
});

const ROWS = "https://data.example.org/resource/abcd-1234.json?%24select=camis%2C%3Aid&%24where=camis+%3D+%2741%27&%24order=%3Aid&%24limit=2&%24offset=0";

let dir: string | undefined;
afterEach(() => {
  if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

describe("fakeFetch", () => {
  it("serves a recording whose query parameters match as a multiset, in any order and encoding", async () => {
    const f = fakeFetch([fixture(ROWS, [{ camis: "41", ":id": "row-1" }], 200, { "content-type": "application/json", "last-modified": "Mon, 23 Nov 2026 23:09:46 GMT" })]);
    const response = await f.fetch("https://data.example.org/resource/abcd-1234.json?$offset=0&$limit=2&$order=:id&$where=camis%20%3D%20'41'&$select=camis,:id");
    expect(response.status).toBe(200);
    expect(response.headers.get("last-modified")).toBe("Mon, 23 Nov 2026 23:09:46 GMT");
    expect(await response.json()).toEqual([{ camis: "41", ":id": "row-1" }]);
    expect(f.uses).toEqual([1]);
    expect(f.failures).toEqual([]);
  });

  it("serves repeated recordings of one request in order, then repeats the last", async () => {
    const f = fakeFetch([fixture(ROWS, [1], 503), fixture(ROWS, [2])]);
    expect((await f.fetch(ROWS)).status).toBe(503);
    expect(await (await f.fetch(ROWS)).json()).toEqual([2]);
    expect(await (await f.fetch(ROWS)).json()).toEqual([2]);
    expect(f.uses).toEqual([1, 2]);
  });

  it("refuses a request that matches no recording, naming only its endpoint", async () => {
    const f = fakeFetch([fixture(ROWS, [])], { failTest: false });
    await expect(f.fetch(ROWS.replace("%2741%27", "%27SECRET%27"))).rejects.toThrow(/no recording/);
    await expect(f.fetch("https://data.example.org/resource/abcd-1234.json?$select=camis")).rejects.toThrow();
    await expect(f.fetch(ROWS, { method: "POST" })).rejects.toThrow();
    expect(f.failures).toHaveLength(3);
    expect(f.failures[0]).toBe("GET https://data.example.org/resource/abcd-1234.json: no recording matches this request");
    expect(f.failures.join("\n")).not.toContain("SECRET");
  });

  it("refuses a token the test did not set, a different token, and a token parameter", async () => {
    const none = fakeFetch([fixture(ROWS, [])], { failTest: false });
    await expect(none.fetch(ROWS, { headers: { "X-App-Token": "abc" } })).rejects.toThrow(/test set none/);
    const set = fakeFetch([fixture(ROWS, [])], { token: "abc", failTest: false });
    expect((await set.fetch(ROWS, { headers: { "X-App-Token": "abc" } })).status).toBe(200);
    await expect(set.fetch(ROWS, { headers: { "X-App-Token": "xyz" } })).rejects.toThrow(/other than/);
    await expect(set.fetch(`${ROWS}&%24%24app_token=abc`)).rejects.toThrow(/token parameter/);
    expect(set.requests.map((r) => r.token)).toEqual(["abc", "xyz", undefined]);
  });

  it("fails at once on a recording that carries a token", () => {
    expect(() => fakeFetch([fixture(`${ROWS}&%24%24app_token=abc`, [])])).toThrow(/carries a token parameter/);
  });

  it("loads recordings from a folder, skipping plan.json and the test mappings, and checks their shape", () => {
    dir = mkdtempSync(join(tmpdir(), "cdk-fixtures-"));
    mkdirSync(join(dir, "socrata"));
    mkdirSync(join(dir, "mappings"));
    writeFileSync(join(dir, "plan.json"), JSON.stringify({ entries: [] }));
    writeFileSync(join(dir, "mappings", "x.mapping.json"), "{}");
    writeFileSync(join(dir, "socrata", "rows.1.json"), JSON.stringify(fixture(ROWS, [])));
    expect(loadFixtures(dir).map((f) => f.fixture.request.url)).toEqual([ROWS]);
    writeFileSync(join(dir, "socrata", "rows.2.json"), JSON.stringify({ ...fixture(ROWS, []), extra: 1 }));
    expect(() => loadFixtures(dir as string)).toThrow(/is not a fixture/);
  });

  it("keeps only the content-type, last-modified and retry-after headers, and https URLs", () => {
    expect(FixtureSchema.safeParse(fixture(ROWS, [], 200, { "content-type": "x" })).success).toBe(true);
    expect(FixtureSchema.safeParse({ ...fixture(ROWS, []), response: { status: 200, headers: { "set-cookie": "x" }, body: [] } }).success).toBe(false);
    expect(FixtureSchema.safeParse(fixture(ROWS.replace("https:", "http:"), [])).success).toBe(false);
    expect(FixtureSchema.safeParse({ ...fixture(ROWS, []), mapping: "../outside.mapping.json" }).success).toBe(false);
  });
});
