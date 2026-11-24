import { describe, expect, it } from "vitest";
import { ArcgisSourceSchema, CkanSourceSchema, parseMapping, SocrataSourceSchema, SourceSchema } from "../src/mapping";

const base = {
  schemaVersion: 1,
  city: "testcity",
  datasetKey: "things",
  kind: "violation",
  app: "lease-check",
  placeKind: "building",
  source: { portal: "socrata", domain: "data.example.org", id: "abcd-1234", landingUrl: "https://data.example.org/d/abcd-1234" },
  place: { idScheme: "pid", idField: "c_pid" },
  fields: { sourceId: "c_id", eventDate: "c_date", description: "c_desc" },
  status: { open: [], closed: [], default: "other" },
  severity: { rule: "none" },
  blockedFields: [],
  firstYear: 2000,
  freshness: { expectedUpdate: "daily", staleAfterDays: 7 },
};

/** Boston's building violations resource (V24 in the portal-adapters design). */
const ckan = {
  portal: "ckan",
  baseUrl: "https://data.boston.gov",
  resourceId: "800a2663-1d6a-46e7-9356-bedb70f5332c",
  landingUrl: "https://data.example.org/dataset/things",
};

/** Detroit's Blight Tickets service (V36 and V44 in the portal-adapters design). */
const arcgis = {
  portal: "arcgis",
  serviceUrl: "https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/blight_tickets/FeatureServer",
  layerId: 0,
  landingUrl: "https://data.detroitmi.gov/datasets/9ce72b42872844bdbe272c607224e3b3",
};

const problems = (source: unknown): Array<{ path: string; message: string }> => {
  const result = parseMapping({ ...base, source });
  return result.ok ? [] : result.problems.map(({ path, message }) => ({ path, message }));
};

describe("source blocks (C16, C17)", () => {
  it("accepts the Socrata, CKAN and ArcGIS forms", () => {
    expect(problems(base.source)).toEqual([]);
    expect(problems(ckan)).toEqual([]);
    expect(problems(arcgis)).toEqual([]);
    expect(problems({ ...ckan, baseUrl: "https://ckan.example.org/data" })).toEqual([]);
    expect(problems({ ...arcgis, layerId: 12 })).toEqual([]);
  });

  it("exports the union and the three member schemas", () => {
    expect(SourceSchema.safeParse(ckan).success).toBe(true);
    expect(SocrataSourceSchema.safeParse(base.source).success).toBe(true);
    expect(CkanSourceSchema.safeParse(ckan).success).toBe(true);
    expect(ArcgisSourceSchema.safeParse(arcgis).success).toBe(true);
    expect(CkanSourceSchema.safeParse(arcgis).success).toBe(false);
  });

  it("rejects an unknown portal and names the field", () => {
    expect(problems({ ...ckan, portal: "opendatasoft" }).map((p) => p.path)).toEqual(["source.portal"]);
  });

  it("rejects an unknown key in each form and names the block", () => {
    for (const source of [base.source, ckan, arcgis]) {
      const found = problems({ ...source, token: "x" });
      expect(found).toHaveLength(1);
      expect(found[0]?.path).toBe("source");
      expect(found[0]?.message).toContain("token");
    }
  });

  it("rejects a missing field and names it", () => {
    const { resourceId: _r, ...noResource } = ckan;
    expect(problems(noResource).map((p) => p.path)).toEqual(["source.resourceId"]);
    const { layerId: _l, ...noLayer } = arcgis;
    expect(problems(noLayer).map((p) => p.path)).toEqual(["source.layerId"]);
  });

  describe("CKAN baseUrl", () => {
    const at = (baseUrl: string) => problems({ ...ckan, baseUrl });
    it("rejects a trailing slash", () => {
      expect(at("https://data.boston.gov/")).toEqual([{ path: "source.baseUrl", message: "must not end in /" }]);
    });
    it("rejects a query, even an empty one", () => {
      expect(at("https://data.boston.gov?x=1")).toEqual([{ path: "source.baseUrl", message: "must not have a query" }]);
      expect(at("https://data.boston.gov/ckan?")).toEqual([{ path: "source.baseUrl", message: "must not have a query" }]);
    });
    it("rejects a fragment, even an empty one", () => {
      expect(at("https://data.boston.gov#top")).toEqual([{ path: "source.baseUrl", message: "must not have a fragment" }]);
      expect(at("https://data.boston.gov/ckan#")).toEqual([{ path: "source.baseUrl", message: "must not have a fragment" }]);
    });
    it("rejects http", () => {
      expect(at("http://data.boston.gov")).toEqual([{ path: "source.baseUrl", message: "must be an absolute https URL" }]);
    });
    it("rejects a user name or password", () => {
      expect(at("https://user:secret@data.boston.gov")).toEqual([{ path: "source.baseUrl", message: "must not hold a user name or password" }]);
    });
    it("rejects text that is not an absolute URL", () => {
      expect(at("data.boston.gov")).toEqual([{ path: "source.baseUrl", message: "must be an absolute https URL" }]);
    });
  });

  describe("CKAN resourceId", () => {
    const message = "must be a CKAN resource ID written as a lower-case UUID";
    it("rejects an upper-case UUID", () => {
      expect(problems({ ...ckan, resourceId: "800A2663-1D6A-46E7-9356-BEDB70F5332C" })).toEqual([{ path: "source.resourceId", message }]);
    });
    it("rejects a value that is not a UUID", () => {
      expect(problems({ ...ckan, resourceId: "building-and-property-violations1" })).toEqual([{ path: "source.resourceId", message }]);
      expect(problems({ ...ckan, resourceId: '800a2663-1d6a-46e7-9356-bedb70f5332c"' })).toEqual([{ path: "source.resourceId", message }]);
    });
  });

  describe("ArcGIS serviceUrl", () => {
    const at = (serviceUrl: string) => problems({ ...arcgis, serviceUrl });
    const featureServer = "must be a FeatureServer URL: its path must end in /FeatureServer";
    it("rejects a URL not ending in /FeatureServer", () => {
      expect(at("https://services2.arcgis.com/x/arcgis/rest/services/blight_tickets/MapServer")).toEqual([{ path: "source.serviceUrl", message: featureServer }]);
      expect(at(`${arcgis.serviceUrl}/0`)).toEqual([{ path: "source.serviceUrl", message: featureServer }]);
      expect(at(`${arcgis.serviceUrl}/`)).toEqual([{ path: "source.serviceUrl", message: featureServer }]);
    });
    it("rejects a query and a fragment", () => {
      expect(at(`${arcgis.serviceUrl}?f=json`)).toEqual([{ path: "source.serviceUrl", message: "must not have a query" }]);
      expect(at(`${arcgis.serviceUrl}#layers`)).toEqual([{ path: "source.serviceUrl", message: "must not have a fragment" }]);
    });
    it("rejects http and a user name", () => {
      expect(at(arcgis.serviceUrl.replace("https:", "http:"))).toEqual([{ path: "source.serviceUrl", message: "must be an absolute https URL" }]);
      expect(at(arcgis.serviceUrl.replace("https://", "https://user@"))).toEqual([{ path: "source.serviceUrl", message: "must not hold a user name or password" }]);
    });
  });

  describe("ArcGIS layerId", () => {
    const message = "must be a whole number of 0 or more";
    it("rejects a negative layer", () => {
      expect(problems({ ...arcgis, layerId: -1 })).toEqual([{ path: "source.layerId", message }]);
    });
    it("rejects a fractional layer", () => {
      expect(problems({ ...arcgis, layerId: 1.5 })).toEqual([{ path: "source.layerId", message }]);
    });
    it("rejects a layer given as text", () => {
      expect(problems({ ...arcgis, layerId: "0" })).toEqual([{ path: "source.layerId", message }]);
    });
  });

  it("rejects a landing URL that is not https in every form", () => {
    for (const source of [base.source, ckan, arcgis]) {
      expect(problems({ ...source, landingUrl: "http://data.example.org/d/x" })).toEqual([{ path: "source.landingUrl", message: "must be an absolute https URL" }]);
    }
  });
});
