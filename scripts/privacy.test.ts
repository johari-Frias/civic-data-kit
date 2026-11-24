import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkPrivacy, findEmails, findKeys, looksFreeText, looksPersonal } from "./privacy";

const mapping = {
  schemaVersion: 1,
  city: "testcity",
  datasetKey: "things",
  kind: "violation",
  app: "lease-check",
  placeKind: "building",
  source: { portal: "socrata", domain: "data.example.org", id: "abcd-1234", landingUrl: "https://data.example.org/d/abcd-1234" },
  place: { idScheme: "pid", idField: "pid" },
  fields: { sourceId: "id", eventDate: "date", description: "desc" },
  status: { open: [], closed: [], default: "other" },
  severity: { rule: "none" },
  blockedFields: ["owner_name"],
  privacyReview: [{ column: "inspection_type", reason: "names a type of inspection" }],
  firstYear: 2000,
  freshness: { expectedUpdate: "daily", staleAfterDays: 7 },
};

let root: string | undefined;
afterEach(() => {
  if (root !== undefined) rmSync(root, { recursive: true, force: true });
  root = undefined;
});

function makeCity(files: Record<string, unknown>): string {
  root = mkdtempSync(join(tmpdir(), "cdk-privacy-"));
  for (const [path, content] of Object.entries(files)) {
    const full = join(root, "cities", "testcity", path);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, JSON.stringify(content));
  }
  return root;
}

const columns = (names: string[]) => names.map((fieldName) => ({ fieldName, name: fieldName, dataTypeName: "text" }));

describe("looksPersonal", () => {
  it("flags person and contact columns but not ordinary ones", () => {
    for (const name of ["owner_name", "Respondent", "phone", "ContactEmail", "first_name", "name", "Inspector Name"]) expect(looksPersonal(name), name).toBe(true);
    for (const name of ["street_name", "dba", "inspection_type", "violationid", "Business Name", "cuisine_description"]) expect(looksPersonal(name), name).toBe(false);
    expect(looksPersonal("apartment")).toBe(true);
  });

  it("flags free-text columns by name, only when they hold text", () => {
    expect(looksFreeText("novdescription", "NOVDescription", "text")).toBe(true);
    expect(looksFreeText("inspector_comments", "Inspector Comments", "text")).toBe(true);
    expect(looksFreeText("violation_code", "VIOLATION CODE", "text")).toBe(false);
    expect(looksFreeText("description_id", "Description ID", "number")).toBe(false);
  });

  it("finds blocked keys without regard to case, and email addresses in values", () => {
    expect(findKeys([{ Apartment: "3B", nested: { PHONE: "x" } }], new Set(["apartment", "phone"]))).toEqual(["[0].Apartment", "[0].nested.PHONE"]);
    expect(findEmails([{ note: "write to someone@example.org" }, { note: "www.nyc.gov/hpd" }])).toEqual(["[0].note"]);
  });
});

describe("checkPrivacy on the adapter fixtures", () => {
  const MAPPING = "cities/testcity/things.mapping.json";
  const URL_OK = "https://data.example.org/resource/abcd-1234.json?%24select=id%2Cpid%2C%3Aid&%24order=%3Aid";
  const recording = (over: Record<string, unknown> = {}, body: unknown = [{ id: "1", pid: "P" }]) => ({
    recordedAt: "2026-11-24T06:00:00.000Z",
    mapping: MAPPING,
    request: { method: "GET", url: URL_OK },
    response: { status: 200, headers: { "content-type": "application/json" }, body },
    ...over,
  });
  const testMapping = { ...mapping, city: "boston", datasetKey: "violations", blockedFields: ["contact_addr1"], privacyReview: [] };

  function makeFixtures(files: Record<string, unknown>): string {
    const dir = makeCity({ "things.mapping.json": mapping, "fixtures/things.columns.json": columns(["id", "pid", "date", "desc", "owner_name", "inspection_type"]) });
    for (const [path, content] of Object.entries(files)) {
      const full = join(dir, "skeleton", "adapters", "test", "fixtures", path);
      mkdirSync(join(full, ".."), { recursive: true });
      writeFileSync(full, JSON.stringify(content));
    }
    return dir;
  }

  const messages = (dir: string): string[] => checkPrivacy(dir).map((f) => `${f.file}: ${f.message}`);

  it("passes clean fixtures, test mappings, column lists and plan", () => {
    const dir = makeFixtures({
      "plan.json": { entries: [{ name: "rows", mapping: MAPPING, operation: "fetchRows", where: [{ column: "pid", value: "P" }] }] },
      "socrata/rows.1.json": recording(),
      "mappings/violations.mapping.json": testMapping,
      "mappings/violations.columns.json": columns(["id", "pid", "date", "desc", "contact_addr1", "status"]),
    });
    expect(messages(dir)).toEqual([]);
  });

  it("reports a fixture with a blocked key, compared without regard to case", () => {
    const dir = makeFixtures({ "socrata/rows.1.json": recording({}, [{ id: "1", Owner_Name: "someone" }]) });
    expect(messages(dir)).toEqual(["skeleton/adapters/test/fixtures/socrata/rows.1.json: contains blocked field at response.body[0].Owner_Name"]);
  });

  it("reports a fixture with an email address", () => {
    const dir = makeFixtures({ "ckan/rows.1.json": recording({}, { success: true, result: { records: [{ desc: "mail someone@example.org" }] } }) });
    expect(messages(dir)).toEqual(["skeleton/adapters/test/fixtures/ckan/rows.1.json: contains an email address at response.body.result.records[0].desc"]);
  });

  it("reports a fixture whose URL names a blocked field", () => {
    const url = "https://data.example.org/resource/abcd-1234.json?%24select=id%2COWNER_NAME";
    const dir = makeFixtures({ "socrata/rows.1.json": recording({ request: { method: "GET", url } }) });
    expect(messages(dir)).toEqual(['skeleton/adapters/test/fixtures/socrata/rows.1.json: its URL names blocked field "owner_name"']);
  });

  it("reports a fixture whose URL carries a token parameter", () => {
    const dir = makeFixtures({ "socrata/rows.1.json": recording({ request: { method: "GET", url: `${URL_OK}&%24%24app_token=abc` } }) });
    expect(messages(dir)).toEqual(["skeleton/adapters/test/fixtures/socrata/rows.1.json: its URL carries the token parameter $$app_token"]);
  });

  it("reports a fixture with no mapping, or with a mapping that is missing or fails the schema", () => {
    const { mapping: _m, ...noMapping } = recording();
    const dir = makeFixtures({
      "socrata/a.1.json": noMapping,
      "socrata/b.1.json": recording({ mapping: "cities/testcity/none.mapping.json" }),
      "socrata/c.1.json": recording({ mapping: "../elsewhere.mapping.json" }),
      "arcgis/d.1.json": recording({ mapping: "skeleton/adapters/test/fixtures/mappings/broken.mapping.json" }),
      "mappings/broken.mapping.json": { ...testMapping, fields: { ...testMapping.fields, description: "contact_addr1" } },
    });
    expect(messages(dir)).toEqual([
      expect.stringContaining("mappings/broken.mapping.json: does not match the mapping schema"),
      expect.stringContaining("arcgis/d.1.json: names the mapping skeleton/adapters/test/fixtures/mappings/broken.mapping.json, which does not match the mapping schema"),
      "skeleton/adapters/test/fixtures/socrata/a.1.json: names no mapping, so its blocked fields are unknown",
      expect.stringContaining("socrata/b.1.json: names the mapping cities/testcity/none.mapping.json, which cannot be read"),
      expect.stringContaining('socrata/c.1.json: names the mapping "../elsewhere.mapping.json", which is not a path to a .mapping.json file in the repository'),
    ]);
  });

  it("reports a column list with an unblocked personal-looking column, and one with no mapping beside it", () => {
    const dir = makeFixtures({
      "mappings/violations.mapping.json": testMapping,
      "mappings/violations.columns.json": columns(["id", "pid", "date", "desc", "contact_addr1", "inspector_name"]),
      "mappings/orphan.columns.json": columns(["id"]),
    });
    expect(messages(dir)).toEqual([
      expect.stringContaining("mappings/orphan.columns.json: belongs to no valid mapping file beside it"),
      expect.stringContaining('mappings/violations.columns.json: column "inspector_name" (inspector_name) looks personal'),
    ]);
  });

  it("reports a plan entry with no valid mapping, one that names a blocked field, and an email address", () => {
    const dir = makeFixtures({
      "plan.json": {
        entries: [
          { name: "a", operation: "listColumns" },
          { name: "b", mapping: MAPPING, operation: "fetchRows", columns: ["id", "owner_name"] },
          { name: "c", mapping: MAPPING, operation: "searchAddresses", text: "someone@example.org", limit: 5 },
        ],
      },
    });
    expect(messages(dir)).toEqual([
      "skeleton/adapters/test/fixtures/plan.json: entries[0] names no mapping, so its blocked fields are unknown",
      'skeleton/adapters/test/fixtures/plan.json: entries[1] names blocked field "owner_name"',
      "skeleton/adapters/test/fixtures/plan.json: contains an email address at entries[2].text",
    ]);
  });
});

describe("checkPrivacy", () => {
  it("passes a clean city", () => {
    const dir = makeCity({
      "things.mapping.json": mapping,
      "fixtures/things.columns.json": columns(["id", "pid", "date", "desc", "owner_name", "inspection_type"]),
      "fixtures/things.sample.json": [{ id: "1", pid: "P", date: "2020-01-01", desc: "x" }],
    });
    expect(checkPrivacy(dir)).toEqual([]);
  });

  it("reports a blocked key planted in a sample or snapshot", () => {
    const dir = makeCity({
      "things.mapping.json": mapping,
      "fixtures/things.columns.json": columns(["id", "pid", "date", "desc", "owner_name"]),
      "fixtures/things.sample.json": [{ id: "1", owner_name: "someone" }],
      "snapshots/things.2026-11-23.json": { rows: [{ id: "1", nested: { owner_name: "someone" } }] },
    });
    expect(checkPrivacy(dir).map((f) => f.message)).toEqual(["contains blocked field at [0].owner_name", "contains blocked field at rows[0].nested.owner_name"]);
  });

  it("reports personal-looking and free-text columns that are neither blocked nor reviewed", () => {
    const dir = makeCity({
      "things.mapping.json": mapping,
      "fixtures/things.columns.json": columns(["id", "pid", "date", "desc", "owner_name", "complainant_phone", "case_notes"]),
      "fixtures/things.sample.json": [],
    });
    expect(checkPrivacy(dir).map((f) => f.message)).toEqual([
      expect.stringContaining('"complainant_phone" (complainant_phone) looks personal'),
      expect.stringContaining('"case_notes" (case_notes) is free text'),
    ]);
  });

  it("reports an email address in a sample", () => {
    const dir = makeCity({
      "things.mapping.json": mapping,
      "fixtures/things.columns.json": columns(["id", "pid", "date", "desc", "owner_name"]),
      "fixtures/things.sample.json": [{ id: "1", desc: "call someone@example.org" }],
    });
    expect(checkPrivacy(dir).map((f) => f.message)).toEqual(["contains an email address at [0].desc"]);
  });

  it("reports a mapping that refers to a blocked field, an orphan fixture and a stray snapshot", () => {
    const dir = makeCity({
      "things.mapping.json": { ...mapping, fields: { ...mapping.fields, category: "owner_name" } },
      "fixtures/other.sample.json": [],
      "snapshots/unknown.json": [],
    });
    const messages = checkPrivacy(dir).map((f) => f.message);
    expect(messages).toEqual([
      expect.stringContaining('fields.category: uses blocked field "owner_name"'),
      "belongs to no mapping file, so its blocked fields are unknown",
      "matches no dataset. Name snapshots <datasetKey>.<anything>.json.",
    ]);
  });
});
