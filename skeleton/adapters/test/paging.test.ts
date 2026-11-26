import type { RawRow } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { PortalError } from "../src/errors";
import { pageSizeFor, readPages, type Page, type PagedRead } from "../src/paging";

const at = { portal: "ckan" as const, endpoint: "https://ckan.example.org/api/3/action/datastore_search" };

interface Table {
  ids: number[];
  version: string;
}

/**
 * A page source over a list of row identifiers. `last` follows the "fewer rows than asked" rule.
 * `hooks` can change the table before a request, and alter a page after it is cut.
 */
function source(table: Table, options: { versionInPages?: boolean; pageVersion?: (n: number) => string | undefined; before?: (n: number, t: Table) => void; alter?: (n: number, p: Page) => Page } = {}) {
  const log: string[] = [];
  let requests = 0;
  const read: PagedRead = {
    at,
    pageSize: 2,
    versionInPages: options.versionInPages ?? false,
    async fetchPage(offset, size) {
      requests += 1;
      options.before?.(requests, table);
      log.push(`page@${offset}`);
      const ids = table.ids.slice(offset, offset + size);
      let page: Page = { rows: ids.map((id): RawRow => ({ id: String(id) })), ids, last: ids.length < size, attempts: 1 };
      const version = options.pageVersion === undefined ? undefined : options.pageVersion(requests);
      if (version !== undefined) page.version = version;
      if (options.alter !== undefined) page = options.alter(requests, page);
      return page;
    },
    async readVersion() {
      requests += 1;
      options.before?.(requests, table);
      log.push("version");
      return table.version;
    },
  };
  return { read, log };
}

async function collect(read: PagedRead): Promise<RawRow[][]> {
  const pages: RawRow[][] = [];
  for await (const page of readPages(read)) pages.push(page);
  return pages;
}

async function failure(read: PagedRead): Promise<PortalError> {
  try {
    await collect(read);
  } catch (error) {
    if (error instanceof PortalError) return error;
    throw error;
  }
  throw new Error("expected a PortalError");
}

describe("pageSizeFor", () => {
  it("uses 1 000 by default and never exceeds the portal's maximum", () => {
    expect(pageSizeFor(undefined, 50_000)).toBe(1_000);
    expect(pageSizeFor(50_000, 32_000)).toBe(32_000);
    expect(pageSizeFor(2, 1_000)).toBe(2);
    expect(pageSizeFor(undefined, 500)).toBe(500);
  });
});

describe("readPages", () => {
  it("reads one page as one version, with no version request", async () => {
    const { read, log } = source({ ids: [1], version: "v1" });
    expect(await collect(read)).toEqual([[{ id: "1" }]]);
    expect(log).toEqual(["page@0"]);
  });

  it("checks a version carried by every page", async () => {
    const { read, log } = source({ ids: [1, 2, 3, 4, 5], version: "v1" }, { versionInPages: true, pageVersion: () => "Mon, 23 Nov 2026 23:09:46 GMT" });
    expect((await collect(read)).flat().map((r) => r.id)).toEqual(["1", "2", "3", "4", "5"]);
    expect(log).toEqual(["page@0", "page@2", "page@4"]);
  });

  it("stops with data-changed when a later page carries another version, or none", async () => {
    for (const later of ["Tue, 24 Nov 2026 00:00:00 GMT", undefined]) {
      const { read } = source({ ids: [1, 2, 3, 4, 5], version: "v1" }, { versionInPages: true, pageVersion: (n) => (n === 1 ? "Mon, 23 Nov 2026 23:09:46 GMT" : later) });
      const error = await failure(read);
      expect(error.code).toBe("data-changed");
      expect(error.message).toContain("discard the pages already read");
    }
  });

  it("reads the version, re-reads the first page, then the rest, then the version again", async () => {
    const { read, log } = source({ ids: [1, 2, 3, 4, 5], version: "v1" });
    expect((await collect(read)).flat().map((r) => r.id)).toEqual(["1", "2", "3", "4", "5"]);
    expect(log).toEqual(["page@0", "version", "page@0", "page@2", "page@4", "version"]);
  });

  it("uses the version requests when pages should carry a version but the first does not", async () => {
    const { read, log } = source({ ids: [1, 2, 3], version: "v1" }, { versionInPages: true, pageVersion: () => undefined });
    await collect(read);
    expect(log).toEqual(["page@0", "version", "page@0", "page@2", "version"]);
  });

  it("stops with data-changed when the version changes during the read", async () => {
    const { read } = source({ ids: [1, 2, 3, 4, 5], version: "v1" }, { before: (n, t) => (n === 4 ? (t.version = "v2") : undefined) });
    expect((await failure(read)).code).toBe("data-changed");
  });

  it("stops with paging-inconsistent when a row identifier repeats across pages or within a page", async () => {
    const shifted = source({ ids: [1, 2, 3, 4, 5], version: "v1" }, { alter: (n, p) => (n === 4 ? { ...p, rows: [{ id: "2" }, ...p.rows.slice(1)], ids: [2, ...p.ids.slice(1)] } : p) });
    expect((await failure(shifted.read)).code).toBe("paging-inconsistent");
    const repeated = source({ ids: [1, 2, 3], version: "v1" }, { alter: (_n, p) => ({ ...p, rows: [p.rows[0] as RawRow, p.rows[0] as RawRow], ids: [p.ids[0] as number, p.ids[0] as number] }) });
    expect((await failure(repeated.read)).message).toContain("repeats a row identifier");
  });

  it("reads the version again when a page fails the identifier checks, and stops with data-changed when it has changed (found by PA2)", async () => {
    // PA2's counterexample: a row inserted among the rows already read shifts the next page by one row.
    const table: Table = { ids: [1, 3, 4, 5, 6], version: "v1" };
    const inserted = source(table, {
      before: (n, t) => {
        if (n === 4) {
          t.ids = [1, 2, 3, 4, 5, 6];
          t.version = "v2";
        }
      },
    });
    const error = await failure(inserted.read);
    expect(error.code).toBe("data-changed");
    expect(error.message).toContain("discard the pages already read");
    expect(inserted.log).toEqual(["page@0", "version", "page@0", "page@2", "version"]);
  });

  it("keeps paging-inconsistent when the version read again is unchanged, or cannot be read", async () => {
    // The page at offset 2 starts with row 2 again.
    const repeat = (_n: number, p: Page): Page => (p.ids[0] === 3 ? { ...p, rows: [{ id: "2" }, ...p.rows.slice(1)], ids: [2, ...p.ids.slice(1)] } : p);
    const unchanged = source({ ids: [1, 2, 3, 4, 5], version: "v1" }, { alter: repeat });
    expect((await failure(unchanged.read)).code).toBe("paging-inconsistent");
    expect(unchanged.log).toEqual(["page@0", "version", "page@0", "page@2", "version"]);
    const unreadable = source({ ids: [1, 2, 3, 4, 5], version: "v1" }, { alter: repeat });
    let versions = 0;
    const read: PagedRead = {
      ...unreadable.read,
      async readVersion() {
        versions += 1;
        if (versions === 2) throw new PortalError({ code: "unreachable", portal: "ckan", endpoint: at.endpoint, attempts: 2 });
        return "v1";
      },
    };
    expect((await failure(read)).code).toBe("paging-inconsistent");
  });

  it("stops with paging-inconsistent on an empty page that is not marked as the last", async () => {
    const { read } = source({ ids: [1, 2, 3], version: "v1" }, { alter: (n, p) => (n === 4 ? { ...p, rows: [], ids: [], last: false } : p) });
    const error = await failure(read);
    expect(error.code).toBe("paging-inconsistent");
    expect(error.message).toContain("holds no rows but is not marked as the last page");
  });

  it("advances by the rows received when the portal returns fewer than asked", async () => {
    const { read, log } = source({ ids: [1, 2, 3, 4], version: "v1" }, { alter: (_n, p) => (p.ids.length === 2 && p.ids[0] === 1 ? p : p.ids.length === 2 ? { ...p, rows: p.rows.slice(0, 1), ids: p.ids.slice(0, 1), last: false } : p) });
    expect((await collect(read)).flat().map((r) => r.id)).toEqual(["1", "2", "3", "4"]);
    expect(log).toEqual(["page@0", "version", "page@0", "page@2", "page@3", "version"]);
  });
});
