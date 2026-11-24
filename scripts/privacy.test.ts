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
