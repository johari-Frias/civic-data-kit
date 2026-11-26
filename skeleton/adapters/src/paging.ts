import type { RawRow } from "@civic-data-kit/core";
import { PortalError } from "./errors";
import type { ErrorPlace } from "./rows";
import { DEFAULT_PAGE_SIZE } from "./types";

/** One page as an adapter read it. */
export interface Page {
  /** The rows after the column filter: only the query's columns, never the row identifier. */
  rows: RawRow[];
  /** The portal's row identifier of each row, in the same order, read before the column filter. */
  ids: Array<string | number>;
  /** The portal's own last-page signal (C25). */
  last: boolean;
  /** A dataset version carried by the response itself: Socrata's `Last-Modified` header. */
  version?: string;
  /** Attempts made for the request. */
  attempts: number;
}

export interface PagedRead {
  at: ErrorPlace;
  /** Rows per request, already capped with `pageSizeFor`. */
  pageSize: number;
  /** Requests the page at `offset`, ordered by the row identifier. */
  fetchPage(offset: number, size: number): Promise<Page>;
  /** Reads the dataset version with a separate request. Undefined when the portal publishes none. */
  readVersion(): Promise<string | undefined>;
  /**
   * True when each page carries the version (Socrata). The first page then decides: when it carries one,
   * every page must carry the same; when it does not, the read checks versions as for the other portals.
   */
  versionInPages: boolean;
}

/** `min(requested ?? 1 000, the portal's maximum)`. */
export function pageSizeFor(requested: number | undefined, portalMaximum: number): number {
  return Math.max(1, Math.min(requested ?? DEFAULT_PAGE_SIZE, portalMaximum));
}

function idKey(id: string | number): string {
  return `${typeof id}:${String(id)}`;
}

/**
 * The shared paging loop (design.md, "Paging and dataset versions"). Yields one array of rows per page.
 *
 * - Pages are requested at an offset that advances by the rows received, not by the page size.
 * - A row identifier seen earlier in the read, or repeated in a page, stops the read with `paging-inconsistent`.
 *   So does a page with no rows that the portal does not mark as the last.
 * - A read of one page is one response, so it is one version. Otherwise, when pages carry the version,
 *   every page must carry the first page's. When they do not, the version is read, the first page is read
 *   again, then the rest, and the version is read once more; the two must be equal. A page that fails the
 *   row-identifier checks in such a read makes the version be read once more: when it has changed, the change
 *   explains the failure and the read stops with `data-changed`.
 * - A change stops the read with `data-changed`. Pages may already have been yielded: the caller must
 *   collect every page before using any, and discard them all on any error.
 */
export async function* readPages(read: PagedRead): AsyncGenerator<RawRow[], void, undefined> {
  const { at, pageSize } = read;
  const fail = (code: "paging-inconsistent" | "data-changed", detail: string, attempts: number): PortalError =>
    new PortalError({ code, portal: at.portal, endpoint: at.endpoint, attempts, detail });

  const seen = new Set<string>();
  let offset = 0;
  let pageNumber = 0;
  const take = (page: Page): void => {
    pageNumber += 1;
    if (page.ids.length !== page.rows.length) throw fail("paging-inconsistent", `page ${pageNumber} has ${page.rows.length} rows but ${page.ids.length} row identifiers`, page.attempts);
    for (const id of page.ids) {
      const key = idKey(id);
      if (seen.has(key)) throw fail("paging-inconsistent", `page ${pageNumber} repeats a row identifier already read`, page.attempts);
      seen.add(key);
    }
    if (page.rows.length === 0 && !page.last) throw fail("paging-inconsistent", `page ${pageNumber} holds no rows but is not marked as the last page`, page.attempts);
    offset += page.rows.length;
  };

  const first = await read.fetchPage(0, pageSize);
  if (first.last) {
    take(first);
    yield first.rows;
    return;
  }

  if (read.versionInPages && first.version !== undefined) {
    const version = first.version;
    take(first);
    yield first.rows;
    for (;;) {
      const page = await read.fetchPage(offset, pageSize);
      if (page.version !== version) throw fail("data-changed", `page ${pageNumber + 1} does not carry the first page's version; discard the pages already read`, page.attempts);
      take(page);
      yield page.rows;
      if (page.last) return;
    }
  }

  const before = await read.readVersion();
  /**
   * A page that fails the row-identifier checks, when the version has moved since `before`, is explained by the
   * change: a row added or removed among the rows already read shifts the later pages. The read then stops with
   * `data-changed`, which a caller may repeat. With the version unchanged, or unreadable, the problem stands.
   */
  const checked = async (page: Page): Promise<void> => {
    try {
      take(page);
    } catch (problem) {
      if (!(problem instanceof PortalError)) throw problem;
      let now: string | undefined;
      try {
        now = await read.readVersion();
      } catch (error) {
        if (error instanceof PortalError) throw problem;
        throw error;
      }
      if (now !== before) throw fail("data-changed", "the dataset version changed during the read; discard the pages already read", page.attempts);
      throw problem;
    }
  };
  for (;;) {
    const page = await read.fetchPage(offset, pageSize);
    await checked(page);
    yield page.rows;
    if (page.last) {
      const after = await read.readVersion();
      if (after !== before) throw fail("data-changed", "the dataset version changed during the read; discard the pages already read", page.attempts);
      return;
    }
  }
}
