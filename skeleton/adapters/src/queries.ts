import { refColumns, requestedColumns, type Mapping } from "@civic-data-kit/core";
import type { Equals, RowQuery, SearchQuery } from "./types";

/**
 * The place columns of a mapping, sorted and unique: `place.idField`, the columns of `fields.address`,
 * `fields.locality` and `fields.postcode`, the `place.officialIds` columns and, for business mappings,
 * the columns of `fields.tradeName`. Coordinates are left out, so that one place gives one distinct combination.
 */
export function placeColumns(m: Mapping): string[] {
  const columns = [m.place.idField, ...Object.values(m.place.officialIds ?? {})];
  for (const ref of [m.fields.address, m.fields.locality, m.fields.postcode]) if (ref !== undefined) columns.push(...refColumns(ref));
  if (m.placeKind === "business" && m.fields.tradeName !== undefined) columns.push(...refColumns(m.fields.tradeName));
  return [...new Set(columns)].sort();
}

/** The row query for a mapping: its requested columns and blocked fields, with these conditions. */
export function rowQueryFor(m: Mapping, where: Equals[], pageSize?: number): RowQuery {
  const query: RowQuery = { columns: requestedColumns(m), blockedFields: [...m.blockedFields], where: where.map((e) => ({ ...e })) };
  if (pageSize !== undefined) query.pageSize = pageSize;
  return query;
}

/** The search query for a mapping. The trade-name reference is set only for business mappings. */
export function searchQueryFor(m: Mapping, text: string, limit: number): SearchQuery {
  const query: SearchQuery = { text, limit, columns: placeColumns(m), blockedFields: [...m.blockedFields] };
  if (m.fields.address !== undefined) query.address = m.fields.address;
  if (m.placeKind === "business" && m.fields.tradeName !== undefined) query.tradeName = m.fields.tradeName;
  return query;
}
