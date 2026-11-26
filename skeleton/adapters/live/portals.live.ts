/**
 * The live smoke test behind `pnpm test:live` (design.md, "Testing strategy", and decision 21). It checks the adapters
 * against the live portals: New York (Socrata), Boston (CKAN) and Detroit (ArcGIS).
 *
 * - `listColumns` answers and lists every column the checks ask for: the matching mapping's requested columns, or, for a
 *   dataset with no mapping yet, the verified columns its read names (V32, V37, V55).
 * - `getDatasetMeta` gives `updatedAt` and `rowCount`. For a Detroit layer this also shows that it still states UTC as
 *   its date time reference, because the adapter refuses the call otherwise (decision 15).
 * - A two-page read returns distinct row identifiers and only the requested keys.
 * - `searchAddresses` answers without error for `O'HARA`, for `100% \ _ ' OR 1=1 --` and for a 300-character string,
 *   on every dataset whose mapping has an address or trade-name reference. Detroit is never searched live (decision 21):
 *   its search is covered by the recorded time-limit error and by the fake ArcGIS portal.
 * - Each plan entry in `test/fixtures/plan.json`, run live, ends as its recordings end (no error, or the same problem
 *   code), so every live response still passes the adapter's response schema. Detroit's search entry is left out
 *   (decision 21).
 *
 * It is not part of `pnpm verify` or CI. It has no skipped tests: if a portal is down, the command fails, and that is
 * what it is for. Requests go out one at a time, with the batch retry policy and pages of 2 rows. It prints no row
 * values: assertions compare column names, counts, problem codes and dates of the dataset metadata only.
 */
import { IsoDateTimeSchema, type Mapping, type RawRow } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { isColumnListEntry, PlanSchema, type PlanEntry } from "../scripts/record-fixtures";
import { createAdapters, type Adapters } from "../src/adapters";
import { PortalError, type PortalProblem } from "../src/errors";
import { BATCH_RETRY } from "../src/http";
import { placeColumns, rowQueryFor, searchQueryFor } from "../src/queries";
import { allowedColumns } from "../src/rows";
import type { Equals, RowQuery, Source } from "../src/types";
import { fakeFetch } from "../test/fake-fetch";
import { entry as recordingsOf, jsonAt, mappingAt } from "../test/recorded";

/** Rows per page in every live read. */
const PAGE_SIZE = 2;

/** How many times a read is made when it stops with `data-changed`, as the live driver does (requirement 9.8). */
const DATA_CHANGED_READS = 3;

/** The search texts of the design: an apostrophe, query syntax, and a text longer than the 100 characters kept. */
const LONG_TEXT = `1 ${"O'HARA 100% \\ _ ' OR 1=1 -- ; /* ".repeat(10)}`.slice(0, 300);
const SEARCH_TEXTS: ReadonlyArray<[string, string]> = [
  ["O'HARA", "O'HARA"],
  ["100% \\ _ ' OR 1=1 --", "100% \\ _ ' OR 1=1 --"],
  ["a 300-character string", LONG_TEXT],
];

/** The plan entry left out of the live run: Detroit's address search ends at the layer's time limit (decision 21). */
const NOT_RUN_LIVE = new Set(["detroit-blight-search"]);

const plan = PlanSchema.parse(jsonAt("skeleton/adapters/test/fixtures/plan.json"));

/** The conditions of a `fetchRows` entry of the plan. */
function plannedWhere(name: string): Equals[] {
  const found = plan.entries.find((e) => e.name === name);
  if (found === undefined || isColumnListEntry(found) || found.operation !== "fetchRows") throw new Error(`plan.json has no fetchRows entry named ${name}`);
  return found.where ?? [];
}

const DETROIT_RESTAURANTS = "https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/food_service_establishment_inspections/FeatureServer";

interface LiveDataset {
  name: string;
  source: Source;
  /** The matching mapping, where one exists. */
  mapping?: Mapping;
  /** The two-page read. */
  read: RowQuery;
  /** True when the dataset is searched live: it has a mapping with an address or trade-name reference, and is not in Detroit. */
  searched: boolean;
}

function mapped(name: string, path: string, options: { where?: Equals[]; searched: boolean }): LiveDataset {
  const mapping = mappingAt(path);
  return { name, source: mapping.source, mapping, read: rowQueryFor(mapping, options.where ?? [], PAGE_SIZE), searched: options.searched };
}

const DATASETS: LiveDataset[] = [
  mapped("nyc housing-violations", "cities/nyc/housing-violations.mapping.json", { searched: true }),
  mapped("nyc housing-complaints", "cities/nyc/housing-complaints.mapping.json", { searched: true }),
  mapped("nyc restaurant-inspections", "cities/nyc/restaurant-inspections.mapping.json", { searched: true }),
  mapped("boston building-violations", "skeleton/adapters/test/fixtures/mappings/boston-building-violations.mapping.json", { searched: true }),
  {
    // No mapping yet: Boston is added with add-a-city. `result` and `resultdttm` were read live (V32, V55). The columns
    // that can hold a person's name, and the free text, are blocked (V27).
    name: "boston food-inspections",
    source: { portal: "ckan", baseUrl: "https://data.boston.gov", resourceId: "4582bec6-2b4f-4f9e-bc55-cbaa73117f4c", landingUrl: "https://data.boston.gov/dataset/food-establishment-inspections" },
    read: { columns: ["result", "resultdttm"], blockedFields: ["legalowner", "namelast", "namefirst", "comments"], where: [], pageSize: PAGE_SIZE },
    searched: false,
  },
  // Decision 21: the blight layer answers a read narrowed by the indexed `neighborhood`, as the recorded row entry is.
  mapped("detroit blight-tickets", "skeleton/adapters/test/fixtures/mappings/detroit-blight-tickets.mapping.json", { where: plannedWhere("detroit-blight-rows"), searched: false }),
  // No mapping yet (decision 5). Each layer and table holds `establishment_id` (V37, V55). V43's person columns are blocked.
  ...[0, 1, 2].map(
    (layerId): LiveDataset => ({
      name: `detroit restaurants layer ${layerId}`,
      source: { portal: "arcgis", serviceUrl: DETROIT_RESTAURANTS, layerId, landingUrl: "https://data.detroitmi.gov/datasets/ffd4ed9aa12a4df5ad13d81175da4e49" },
      read: { columns: ["establishment_id"], blockedFields: ["establishment_owner", "inspector_id"], where: [], pageSize: PAGE_SIZE },
      searched: false,
    }),
  ),
];

interface Exchange {
  url: URL;
  status: number;
  /** The parsed body, or undefined when it is not JSON. Kept in memory only, never printed. */
  body: unknown;
}

/**
 * The platform `fetch`, one request at a time: a request starts only when the one before it has been answered and its
 * body read. Every exchange is kept in memory, so a test can read the row identifiers the adapter removes.
 */
function liveFetch(): { fetch: typeof fetch; exchanges: Exchange[] } {
  const exchanges: Exchange[] = [];
  let queue: Promise<unknown> = Promise.resolve();
  const one = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const response = await globalThis.fetch(input, init);
    const text = await response.text();
    let body: unknown;
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      body = undefined;
    }
    exchanges.push({ url, status: response.status, body });
    const noBody = response.status === 204 || response.status === 205 || response.status === 304;
    return new Response(noBody ? null : text, { status: response.status, statusText: response.statusText, headers: response.headers });
  };
  const serial = ((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const run = queue.then(() => one(input, init));
    queue = run.catch(() => undefined);
    return run;
  }) as typeof fetch;
  return { fetch: serial, exchanges };
}

function liveAdapters(fetch: typeof globalThis.fetch): Adapters {
  return createAdapters({ fetch, retry: BATCH_RETRY });
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * The page offset and row identifiers of a row request, read from the exchange by its URL: Socrata `:id` ordered by
 * `$order=:id`, CKAN `_id` sorted by `sort=_id`, ArcGIS the `orderByFields` field of a paged `query`. Undefined for any
 * other request.
 */
function rowPage(exchange: Exchange): { offset: number; ids: unknown[] } | undefined {
  const { url, body } = exchange;
  const p = url.searchParams;
  if (/\/resource\/[a-z0-9]{4}-[a-z0-9]{4}\.json$/.test(url.pathname) && p.get("$order") === ":id" && Array.isArray(body)) {
    return { offset: Number(p.get("$offset")), ids: body.map((r) => (isObject(r) ? r[":id"] : undefined)) };
  }
  if (/\/api\/3\/action\/datastore_search$/.test(url.pathname) && p.get("sort") === "_id" && isObject(body) && isObject(body.result) && Array.isArray(body.result.records)) {
    return { offset: Number(p.get("offset")), ids: body.result.records.map((r) => (isObject(r) ? r._id : undefined)) };
  }
  const order = p.get("orderByFields");
  if (/\/FeatureServer\/\d+\/query$/.test(url.pathname) && p.has("resultOffset") && order !== null && / ASC$/.test(order) && isObject(body) && Array.isArray(body.features)) {
    const oid = order.slice(0, -" ASC".length);
    return { offset: Number(p.get("resultOffset")), ids: body.features.map((f) => (isObject(f) && isObject(f.attributes) ? f.attributes[oid] : undefined)) };
  }
  return undefined;
}

/**
 * Reads the first two pages of a dataset and stops. A read that stops with `data-changed` is made again, up to
 * `DATA_CHANGED_READS` times in all. Returns the pages and the row identifiers of the responses those pages came from:
 * for each offset, the last response, because CKAN and ArcGIS reads request the first page twice (design.md, "Paging").
 */
async function readTwoPages(dataset: LiveDataset): Promise<{ pages: RawRow[][]; ids: unknown[] }> {
  for (let read = 1; ; read += 1) {
    const live = liveFetch();
    const adapter = liveAdapters(live.fetch).for(dataset.source);
    const pages: RawRow[][] = [];
    try {
      for await (const page of adapter.fetchRows(dataset.source, dataset.read)) {
        pages.push(page);
        if (pages.length === 2) break;
      }
    } catch (error) {
      if (error instanceof PortalError && error.code === "data-changed" && read < DATA_CHANGED_READS) continue;
      throw error;
    }
    const byOffset = new Map<number, unknown[]>();
    for (const exchange of live.exchanges) {
      const page = rowPage(exchange);
      if (page !== undefined) byOffset.set(page.offset, page.ids);
    }
    const ids = [...byOffset.entries()].sort(([a], [b]) => a - b).flatMap(([, list]) => list);
    return { pages, ids };
  }
}

type Outcome = { ended: "without error" } | { ended: "with a problem"; code: PortalProblem };

/** Runs one plan entry through the adapters, as `pnpm fixtures:record` does, and says how it ended. */
async function runEntry(planned: PlanEntry, adapters: Adapters): Promise<Outcome> {
  try {
    if (isColumnListEntry(planned)) {
      await adapters.for(planned.source).listColumns(planned.source);
      return { ended: "without error" };
    }
    const mapping = mappingAt(planned.mapping);
    const source = planned.source ?? mapping.source;
    const adapter = adapters.for(source);
    switch (planned.operation) {
      case "listColumns":
        await adapter.listColumns(source);
        break;
      case "getDatasetMeta":
        await adapter.getDatasetMeta(source);
        break;
      case "fetchRows": {
        const query = rowQueryFor(mapping, planned.where ?? [], planned.pageSize);
        if (planned.columns !== undefined) query.columns = [...planned.columns];
        for await (const page of adapter.fetchRows(source, query)) void page;
        break;
      }
      case "searchAddresses":
        await adapter.searchAddresses(source, searchQueryFor(mapping, planned.text, planned.limit));
        break;
    }
    return { ended: "without error" };
  } catch (error) {
    if (error instanceof PortalError) return { ended: "with a problem", code: error.code };
    throw error;
  }
}

/** The folder of an entry's recordings: the portal of the source block it reads. */
function portalOf(planned: PlanEntry): "socrata" | "ckan" | "arcgis" {
  return (isColumnListEntry(planned) ? planned.source : (planned.source ?? mappingAt(planned.mapping).source)).portal;
}

describe.each(DATASETS)("$name", (dataset) => {
  const wanted = allowedColumns(dataset.read.columns, dataset.read.blockedFields);

  it("listColumns answers and lists every requested column", async () => {
    const columns = await liveAdapters(liveFetch().fetch).for(dataset.source).listColumns(dataset.source);
    const listed = new Set(columns.map((c) => c.fieldName));
    expect(columns.length).toBeGreaterThan(0);
    expect(wanted.filter((c) => !listed.has(c))).toEqual([]);
  });

  it("getDatasetMeta gives updatedAt and rowCount", async () => {
    const meta = await liveAdapters(liveFetch().fetch).for(dataset.source).getDatasetMeta(dataset.source);
    expect(IsoDateTimeSchema.safeParse(meta.updatedAt).success, `updatedAt ${String(meta.updatedAt)}`).toBe(true);
    expect(Number.isInteger(meta.rowCount) && (meta.rowCount as number) >= 0, `rowCount ${String(meta.rowCount)}`).toBe(true);
  });

  it("a two-page read returns distinct row identifiers and only requested keys", async () => {
    const { pages, ids } = await readTwoPages(dataset);
    expect(pages.map((p) => p.length)).toEqual([PAGE_SIZE, PAGE_SIZE]);
    const rows = pages.flat();
    expect(ids.length).toBe(rows.length);
    expect(ids.every((id) => typeof id === "string" || typeof id === "number")).toBe(true);
    expect(new Set(ids.map((id) => `${typeof id}:${String(id)}`)).size).toBe(ids.length);
    const allowed = new Set(wanted);
    expect([...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => !allowed.has(k))).toEqual([]);
  });

  if (dataset.searched) {
    const mapping = dataset.mapping as Mapping;
    it.each(SEARCH_TEXTS)("searchAddresses answers without error for %s", async (_label, text) => {
      expect([...text].length).toBeLessThanOrEqual(300);
      const hits = await liveAdapters(liveFetch().fetch).for(dataset.source).searchAddresses(dataset.source, searchQueryFor(mapping, text, 10));
      expect(hits.length).toBeLessThanOrEqual(10);
      const allowed = new Set(allowedColumns(placeColumns(mapping), mapping.blockedFields));
      expect([...new Set(hits.flatMap((h) => Object.keys(h)))].filter((k) => !allowed.has(k))).toEqual([]);
    });
  }
});

describe("the search texts", () => {
  it("include a string of exactly 300 characters", () => {
    expect([...LONG_TEXT].length).toBe(300);
  });
});

describe("recorded fixtures against the live portals", () => {
  const live = plan.entries.filter((e) => !NOT_RUN_LIVE.has(e.name));

  it("run every plan entry except Detroit's search (decision 21)", () => {
    expect(plan.entries.filter((e) => !live.includes(e)).map((e) => e.name)).toEqual([...NOT_RUN_LIVE]);
  });

  it.each(live.map((e) => [e.name, e] as const))("%s ends live as its recordings end", async (_name, planned) => {
    const recorded = fakeFetch(recordingsOf(portalOf(planned), planned.name));
    const expected = await runEntry(planned, liveAdapters(recorded.fetch));
    const actual = await runEntry(planned, liveAdapters(liveFetch().fetch));
    expect(actual).toEqual(expected);
  });
});
