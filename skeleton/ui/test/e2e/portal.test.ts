/**
 * kit-ui task 9.2: the matching rule of portal replay, the refusal of tokens, the mapping a request belongs to, and
 * the reading and saving of a journey's recordings (design.md "End-to-end tests": Portal replay and Recording).
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { appMappings, createReplayer, isRequestFor, journeyDir, JourneyRecorder, journeyName, mappingFor, portalOrigins, readJourney, replayResponse, requestKey, tokenProblem, type AppMapping, type Fixture } from "../../e2e/portal";

const ROOT = join(import.meta.dirname, "..", "..", "..", "..");
const lease = appMappings("lease-check", ROOT);
const violations = lease.find((m) => m.path === "cities/nyc/housing-violations.mapping.json") as AppMapping;
const VIOLATIONS_URL = "https://data.cityofnewyork.us/resource/wvxf-dwi5.json";

const fixture = (url: string, body: unknown = [], status = 200): Fixture => ({
  recordedAt: "2026-12-04T06:00:00.000Z",
  mapping: violations.path,
  request: { method: "GET", url },
  response: { status, headers: { "content-type": "application/json" }, body },
});

let temp: string | undefined;
afterEach(() => {
  if (temp !== undefined) rmSync(temp, { recursive: true, force: true });
  temp = undefined;
});

describe("the matching rule", () => {
  it("matches method, origin, path and the multiset of query parameters, in any order and encoding", () => {
    const replay = createReplayer([fixture(`${VIOLATIONS_URL}?%24select=a%2Cb&%24where=x%3D1&%24limit=5`)]);
    expect(replay.answer("GET", new URL(`${VIOLATIONS_URL}?$limit=5&$where=x%3D1&$select=a,b`))).toBeDefined();
    expect(replay.answer("get", new URL(`${VIOLATIONS_URL}?$select=a%2Cb&$limit=5&$where=x=1`))).toBeDefined();
    expect(replay.answer("POST", new URL(`${VIOLATIONS_URL}?$limit=5&$where=x%3D1&$select=a,b`))).toBeUndefined();
    expect(replay.answer("GET", new URL(`${VIOLATIONS_URL}?$limit=5&$where=x%3D1`))).toBeUndefined();
    expect(replay.answer("GET", new URL(`${VIOLATIONS_URL}?$limit=5&$limit=5&$where=x%3D1&$select=a,b`))).toBeUndefined();
    expect(replay.answer("GET", new URL(`https://data.cityofnewyork.us/resource/wvxf-dwi6.json?$limit=5&$where=x%3D1&$select=a,b`))).toBeUndefined();
    expect(replay.answer("GET", new URL(`http://data.cityofnewyork.us/resource/wvxf-dwi5.json?$limit=5&$where=x%3D1&$select=a,b`))).toBeUndefined();
  });

  it("gives the same key for any order of the same parameters, and another key when a value changes (property, 200 runs)", () => {
    const param = fc.tuple(fc.constantFrom("$select", "$where", "$order", "$limit", "q"), fc.string({ maxLength: 8 }));
    fc.assert(
      fc.property(fc.array(param, { maxLength: 6 }), fc.integer(), (params, seed) => {
        const shuffled = [...params].sort((a, b) => ((a[0] + a[1]).length * seed) % 7 - ((b[0] + b[1]).length * seed) % 7);
        const url = (list: Array<[string, string]>) => new URL(`${VIOLATIONS_URL}?${new URLSearchParams(list).toString()}`);
        expect(requestKey("GET", url(shuffled))).toBe(requestKey("GET", url(params)));
        expect(requestKey("GET", url([...params, ["$offset", "1"]]))).not.toBe(requestKey("GET", url(params)));
      }),
      { numRuns: 200 },
    );
  });

  it("serves several recordings of one request in order, then the last one again", () => {
    const url = `${VIOLATIONS_URL}?$limit=1`;
    const replay = createReplayer([fixture(url, [{ n: 1 }]), fixture(url, [{ n: 2 }])]);
    const bodies = [1, 2, 3].map(() => replay.answer("GET", new URL(url))?.response.body);
    expect(bodies).toEqual([[{ n: 1 }], [{ n: 2 }], [{ n: 2 }]]);
    expect(replay.uses).toEqual([1, 2]);
  });

  it("answers with the recorded status, the kept headers, cross-origin access and the body as JSON", () => {
    expect(replayResponse(fixture(VIOLATIONS_URL, [{ a: "1" }], 200))).toEqual({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: '[{"a":"1"}]' });
    expect(replayResponse(fixture(VIOLATIONS_URL, null, 204)).body).toBeUndefined();
  });
});

describe("tokens", () => {
  it("refuses a recording that carries a token parameter", () => {
    expect(() => createReplayer([fixture(`${VIOLATIONS_URL}?$$app_token=abc&$limit=1`)])).toThrow(/token parameter \$\$app_token/);
    expect(() => createReplayer([fixture(`${VIOLATIONS_URL}?token=abc`)])).toThrow(/token/);
  });

  it("finds a token in a request's URL or its X-App-Token header", () => {
    expect(tokenProblem(new URL(`${VIOLATIONS_URL}?$limit=1`), { accept: "application/json" })).toBeUndefined();
    expect(tokenProblem(new URL(`${VIOLATIONS_URL}?$$app_token=abc`), {})).toMatch(/token parameter/);
    expect(tokenProblem(new URL(VIOLATIONS_URL), { "X-App-Token": "abc" })).toMatch(/app token/);
  });

  it("refuses to save a recording of a request that carried a token", () => {
    const recorder = new JourneyRecorder("2026-12-04T06:00:00.000Z");
    expect(recorder.add({ method: "GET", url: `${VIOLATIONS_URL}?$select=bin`, headers: { "x-app-token": "abc" } }, { status: 200, headers: {}, text: "[]" }, violations)).toBeUndefined();
    expect(recorder.problems).toEqual([`GET ${VIOLATIONS_URL}: the request carries a token, so it is not saved`]);
    expect(() => recorder.save(ROOT, "lease-check", "never-written")).toThrow(/not saved/);
  });
});

describe("the mapping a request belongs to", () => {
  it("knows the portal origins of the app's mappings", () => {
    // The expected origins are read straight from the Socrata mapping files under cities/, so adding a city to an app
    // does not need this test changed. New York and Chicago must be among them.
    const expected = new Set<string>();
    for (const city of readdirSync(join(ROOT, "cities"), { withFileTypes: true }).filter((d) => d.isDirectory())) {
      for (const file of readdirSync(join(ROOT, "cities", city.name)).filter((f) => f.endsWith(".mapping.json"))) {
        const mapping = JSON.parse(readFileSync(join(ROOT, "cities", city.name, file), "utf8")) as { app?: string; source?: { portal?: string; domain?: string } };
        if (mapping.app === "lease-check" && mapping.source?.portal === "socrata") expected.add(`https://${mapping.source.domain}`);
      }
    }
    expect(expected).toContain("https://data.cityofnewyork.us");
    expect(expected).toContain("https://data.cityofchicago.org");
    expect([...portalOrigins(lease)].sort()).toEqual([...expected].sort());
  });

  it("finds the mapping by the source ID in the request, for every request kind of a Socrata dataset", () => {
    for (const path of ["/resource/wvxf-dwi5.json", "/api/views/wvxf-dwi5.json", "/api/views/wvxf-dwi5/columns.json"]) {
      const found = mappingFor(new URL(`https://data.cityofnewyork.us${path}?$limit=1`), lease);
      expect(found.ok && found.mapping.path).toBe(violations.path);
    }
    expect(mappingFor(new URL("https://data.cityofnewyork.us/resource/zzzz-zzzz.json"), lease)).toMatchObject({ ok: false });
    expect(mappingFor(new URL("https://example.org/resource/wvxf-dwi5.json"), lease)).toMatchObject({ ok: false });
  });

  it("finds CKAN and ArcGIS requests by resource and layer", () => {
    const ckan = { ...violations.mapping, source: { portal: "ckan" as const, baseUrl: "https://data.example.org", resourceId: "0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0", landingUrl: "https://data.example.org/d" } };
    expect(isRequestFor(new URL("https://data.example.org/api/3/action/datastore_search?resource_id=0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0"), ckan)).toBe(true);
    expect(isRequestFor(new URL("https://data.example.org/api/3/action/resource_show?id=0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0"), ckan)).toBe(true);
    expect(isRequestFor(new URL(`https://data.example.org/api/3/action/datastore_search_sql?sql=${encodeURIComponent('SELECT 1 FROM "0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0"')}`), ckan)).toBe(true);
    expect(isRequestFor(new URL("https://data.example.org/api/3/action/datastore_search?resource_id=other"), ckan)).toBe(false);
    const arcgis = { ...violations.mapping, source: { portal: "arcgis" as const, serviceUrl: "https://services.example.org/arcgis/rest/services/X/FeatureServer", layerId: 2, landingUrl: "https://example.org/d" } };
    expect(isRequestFor(new URL("https://services.example.org/arcgis/rest/services/X/FeatureServer/2?f=json"), arcgis)).toBe(true);
    expect(isRequestFor(new URL("https://services.example.org/arcgis/rest/services/X/FeatureServer/2/query?f=json"), arcgis)).toBe(true);
    expect(isRequestFor(new URL("https://services.example.org/arcgis/rest/services/X/FeatureServer/21/query"), arcgis)).toBe(false);
    const layer21 = { ...arcgis, source: { ...arcgis.source, layerId: 21 } };
    const both: AppMapping[] = [{ path: "cities/x/two.mapping.json", mapping: arcgis }, { path: "cities/x/twenty-one.mapping.json", mapping: layer21 }];
    const found = mappingFor(new URL("https://services.example.org/arcgis/rest/services/X/FeatureServer/21/query?resultRecordCount=2"), both);
    expect(found.ok && found.mapping.path).toBe("cities/x/twenty-one.mapping.json");
    expect(isRequestFor(new URL("https://services.example.org/arcgis/rest/services/Y/FeatureServer/2/query"), arcgis)).toBe(false);
  });
});

describe("recording and reading a journey", () => {
  const rowUrl = `${VIOLATIONS_URL}?$select=buildingid&$where=buildingid%3D'1'&$order=%3Aid&$limit=1000`;

  it("saves reduced recordings with meta.json, and reads them back unchanged", () => {
    temp = mkdtempSync(join(tmpdir(), "cdk-journey-"));
    const recorder = new JourneyRecorder("2026-12-04T06:00:00.000Z");
    const view = recorder.add(
      { method: "GET", url: "https://data.cityofnewyork.us/api/views/wvxf-dwi5.json", headers: {} },
      { status: 200, headers: { "Content-Type": "application/json", "Set-Cookie": "a=b" }, text: JSON.stringify({ rowsUpdatedAt: 1, owner: { displayName: "x" } }) },
      violations,
    );
    expect(view?.response).toEqual({ status: 200, headers: { "content-type": "application/json" }, body: { rowsUpdatedAt: 1 } });
    recorder.add({ method: "GET", url: rowUrl, headers: {} }, { status: 200, headers: {}, text: JSON.stringify([{ buildingid: "1", ":id": "row-1" }]) }, violations);
    expect(recorder.save(temp, "lease-check", "report-open")).toEqual(["001.json", "002.json", "meta.json"]);
    const journey = readJourney(temp, "lease-check", "report-open");
    expect(journey.recordedAt).toBe("2026-12-04T06:00:00.000Z");
    expect(journey.recordings).toEqual(recorder.fixtures);
  });

  it("refuses a row key outside the requested columns, a blocked field and an email address", () => {
    const recorder = new JourneyRecorder("2026-12-04T06:00:00.000Z");
    const blocked = violations.mapping.blockedFields[0] as string;
    expect(recorder.add({ method: "GET", url: rowUrl, headers: {} }, { status: 200, headers: {}, text: JSON.stringify([{ buildingid: "1", not_requested: "x" }]) }, violations)).toBeUndefined();
    expect(recorder.add({ method: "GET", url: rowUrl, headers: {} }, { status: 400, headers: {}, text: JSON.stringify({ [blocked.toUpperCase()]: "x" }) }, violations)).toBeUndefined();
    expect(recorder.add({ method: "GET", url: rowUrl, headers: {} }, { status: 400, headers: {}, text: JSON.stringify({ message: "write to someone@example.org" }) }, violations)).toBeUndefined();
    expect(recorder.problems).toEqual([
      `GET ${VIOLATIONS_URL}: the row key "not_requested" is outside the requested columns and the row identifier`,
      `GET ${VIOLATIONS_URL}: the body holds the blocked field at ${blocked.toUpperCase()}`,
      `GET ${VIOLATIONS_URL}: the body holds an email address at message`,
    ]);
  });

  it("reads no recordings for a journey without a folder, and refuses a folder that differs from meta.json or a recording with a token", () => {
    temp = mkdtempSync(join(tmpdir(), "cdk-journey-"));
    expect(readJourney(temp, "lease-check", "home")).toEqual({ recordings: [] });
    expect(() => readJourney(temp as string, "lease-check", "Not A Name")).toThrow(/journey name/);
    const dir = journeyDir(temp, "lease-check", "search");
    mkdirSync(dir, { recursive: true });
    const meta = { recordedAt: "2026-12-04T06:00:00.000Z", recordings: [{ file: "001.json", mapping: violations.path }] };
    writeFileSync(join(dir, "meta.json"), JSON.stringify(meta));
    expect(() => readJourney(temp as string, "lease-check", "search")).toThrow(/meta.json lists 001.json/);
    writeFileSync(join(dir, "001.json"), JSON.stringify(fixture(`${VIOLATIONS_URL}?$$app_token=abc`)));
    expect(() => readJourney(temp as string, "lease-check", "search")).toThrow(/token parameter/);
    writeFileSync(join(dir, "001.json"), JSON.stringify({ ...fixture(VIOLATIONS_URL), mapping: "cities/nyc/housing-complaints.mapping.json" }));
    expect(() => readJourney(temp as string, "lease-check", "search")).toThrow(/meta.json says/);
    expect(readdirSync(dir).sort()).toEqual(["001.json", "meta.json"]);
  });

  it("names a journey after its spec file and its title", () => {
    expect(journeyName("C:\\repo\\skeleton\\ui\\e2e\\lease-check\\report.spec.ts", "Shows the open records @replay")).toBe("report-shows-the-open-records-replay");
  });
});
