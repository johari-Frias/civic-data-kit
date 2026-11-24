import { describe, expect, it } from "vitest";
import { endpointOf, PortalError, PORTAL_PROBLEMS } from "../src/errors";

describe("PortalError", () => {
  it("names the portal, the endpoint, the problem, the status, the portal's code and the columns", () => {
    const error = new PortalError({
      code: "schema-drift",
      portal: "socrata",
      endpoint: "https://data.cityofnewyork.us/resource/43nn-pn8j.json",
      status: 400,
      portalCode: "query.soql.no-such-column",
      columns: ["no_such_column"],
      attempts: 1,
    });
    expect(error.message).toBe('socrata https://data.cityofnewyork.us/resource/43nn-pn8j.json: schema-drift (HTTP 400, query.soql.no-such-column), column "no_such_column"');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("PortalError");
    expect(error).toMatchObject({ code: "schema-drift", portal: "socrata", status: 400, attempts: 1, columns: ["no_such_column"] });
  });

  it("adds a detail clause", () => {
    const error = new PortalError({
      code: "unsupported",
      portal: "arcgis",
      endpoint: "https://services.example.org/arcgis/rest/services/x/FeatureServer/0",
      attempts: 1,
      detail: "the layer does not state UTC as its date time reference",
    });
    expect(error.message).toBe("arcgis https://services.example.org/arcgis/rest/services/x/FeatureServer/0: unsupported, the layer does not state UTC as its date time reference");
  });

  it("cuts a query string and a fragment from the endpoint", () => {
    const error = new PortalError({ code: "not-found", portal: "ckan", endpoint: "https://ckan.example.org/api/3/action/datastore_search?resource_id=x&q=secret#f", attempts: 1 });
    expect(error.endpoint).toBe("https://ckan.example.org/api/3/action/datastore_search");
    expect(error.message).not.toContain("secret");
    expect(endpointOf("https://data.example.org/resource/abcd-1234.json?$where=x%3D'secret'")).toBe("https://data.example.org/resource/abcd-1234.json");
  });

  it("keeps only short portal codes made of safe characters", () => {
    expect(new PortalError({ code: "rejected-query", portal: "ckan", endpoint: "https://x.org/a", portalCode: "Validation Error", attempts: 1 }).portalCode).toBe("Validation Error");
    const odd = new PortalError({ code: "rejected-query", portal: "ckan", endpoint: "https://x.org/a", portalCode: 'value "Jane Doe" <x>', attempts: 1 });
    expect(odd.portalCode).toBeUndefined();
    expect(odd.message).not.toContain("Jane");
  });

  it("lists twelve problem codes", () => {
    expect(PORTAL_PROBLEMS).toHaveLength(12);
  });
});
