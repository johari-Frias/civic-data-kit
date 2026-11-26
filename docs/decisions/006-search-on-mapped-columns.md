# 006. Search on mapped columns only

## Status

Accepted with the `portal-adapters` spec (changes C18, C19 and C20, and decisions 9, 10 and 14).

## Context

- The live driver must search addresses and, in Inspection Finder, business names, straight from the portal.
- Socrata's `$q` uses a full-text index that spans every column of the dataset (V8). CKAN's `q` given as text searches all fields, and so does `full_text` (V20). Blocked columns are among them. A match on a person's name in a blocked column would reveal which building it belongs to.
- Speed on New York violations (V19): a contains search on two columns timed out after 120 seconds; a prefix on the joined address timed out after 60 seconds; a prefix on both the house number and the street took 10.4 seconds; an exact house number plus a street prefix took 362 ms.
- In every join address in the New York mappings, the first column holds the house number and the second the street name.
- CKAN's `datastore_search` cannot match a prefix of one column. `datastore_search_sql` can, and it is enabled on data.boston.gov (V28). CKAN's SQL check reads a backslash before a quote as an escape (V31).
- Every column checked on the three portals is a plain identifier, except four columns Socrata adds to the restaurant dataset (`:@computed_region_…`).

## Decision

- Search matches only the mapping's address columns and, for business datasets, its trade-name columns. It never uses a full-text search across all columns: no Socrata `$q`, no CKAN `q` given as text and no CKAN `full_text`.
- The search text is cleaned first: at most 100 characters, accents removed, capitals, only `A` to `Z`, `0` to `9`, space, `'`, `-`, `/` and `&`, and runs of spaces collapsed. The alphabet holds no `%`, `_` or `\`, so a pattern never holds a wildcard other than the final `%`, and the text never brings a backslash into a query.
- Text goes into a query only inside string literals, with each `'` doubled. Every comparison upper-cases the column, because Socrata and most ArcGIS data sources compare text with case.
- For an address that joins columns: when the first word holds a digit, the first column must equal it and the second must start with the rest. Otherwise the second column must start with the whole text. A single address column, each column of a first-of list and each trade-name column must start with the text.
- CKAN search uses `datastore_search_sql`. Row reads use `datastore_search` with `filters`, and row values never go into SQL.
- Business-name search goes through `searchAddresses`, through the trade-name reference (decision 10).
- Adapters accept plain column names only: letters, digits and underscores, not starting with a digit. Mappings never use `:@computed_region_*` columns (decision 14).
- Tests parse every built query back with a parser for each portal's dialect and compare it with the plan it came from (property PA1).

## Options considered

- **Full-text search (`$q`, CKAN `q` as text, `full_text`).** Rejected. It searches blocked columns.
- **A contains search on the address columns.** Rejected. It timed out after 120 seconds.
- **A prefix on the joined address, or on both columns.** Rejected. They took 60 seconds and more, and 10.4 seconds.
- **Separate house-number and street references in each mapping (decision 9).** Not adopted. The live driver is the free path, and spec 11 (`search-and-geocode`) matches normalised addresses, which removes the need.
- **CKAN `datastore_search` with `q` as an object.** Rejected. It cannot match a prefix of one column.
- **A quoting rule for column names that are not plain identifiers (decision 14).** Rejected. No mapped column needs one, and a smaller grammar is safer.

## Consequences

- Live search matches raw text, so `W 86 ST` does not find `WEST 86 STREET`. It also assumes that a joined address lists the house number first, which holds for all three New York mappings. Spec 11 removes both limits.
- A CKAN portal must have SQL search enabled for live search. It is enabled on data.boston.gov.
- A search on Detroit's blight layer runs into the layer's time limit, because its address column has no index (decision record 005, decision 21). Detroit's search comes from the warehouse.
- A query that names a blocked field, or a column that is not a plain identifier, is refused before any request and names the column.
