/**
 * The column names a portal request names, for the property tests: column lists, the identifiers of a
 * condition or statement outside its string literals, and the keys of CKAN `filters`.
 */

/** A string literal as the builders write it: single quotes, with every `'` inside doubled. */
const LITERAL_RE = /'(?:[^']|'')*'/g;

const COLUMN_LISTS = ["$select", "$group", "$order", "fields", "outFields", "orderByFields"];
const CONDITIONS = ["$where", "where", "sql"];

export function namedColumns(url: URL): string[] {
  const out: string[] = [];
  for (const [name, value] of url.searchParams) {
    if (COLUMN_LISTS.includes(name)) out.push(...value.split(",").map((c) => c.trim().replace(/ ASC$/, "")));
    else if (CONDITIONS.includes(name)) out.push(...(value.replace(LITERAL_RE, "''").match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []));
    else if (name === "filters") out.push(...Object.keys(JSON.parse(value) as Record<string, unknown>));
  }
  return out;
}

/** The names in `forbidden` (compared without case) that a request names, in its path or in any parameter. */
export function forbiddenColumnsNamed(url: URL, forbidden: Iterable<string>): string[] {
  const lower = new Set([...forbidden].map((c) => c.toLowerCase()));
  const found = namedColumns(url).filter((c) => lower.has(c.toLowerCase()));
  for (const name of lower) if (url.pathname.toLowerCase().includes(name)) found.push(name);
  return found;
}
