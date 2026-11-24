/**
 * One type vocabulary for every portal (C21): Socrata's type names. Each portal's adapter
 * translates its own names with its own function, so nothing here chooses by portal type.
 * The CKAN names are those of the DataStore documentation (V20) plus PostgreSQL's names,
 * of which `int4` was seen on Boston (V31). The ArcGIS names are those of the query documentation (V34).
 */

/** The kit's names for the types every portal shares. */
export const KIT_TYPES = ["text", "number", "calendar_date", "checkbox"] as const;

/** Socrata types pass through unchanged. */
export function socrataType(type: string): string {
  return type;
}

const CKAN_TYPES: ReadonlyMap<string, string> = new Map([
  ["text", "text"],
  ["int", "number"],
  ["int4", "number"],
  ["int8", "number"],
  ["float", "number"],
  ["float8", "number"],
  ["numeric", "number"],
  ["date", "calendar_date"],
  ["timestamp", "calendar_date"],
  ["bool", "checkbox"],
]);

/** A CKAN DataStore type in the kit's vocabulary. An unknown type keeps its name with the prefix `ckan:`. */
export function ckanType(type: string): string {
  return CKAN_TYPES.get(type) ?? `ckan:${type}`;
}

const ARCGIS_TYPES: ReadonlyMap<string, string> = new Map([
  ["esriFieldTypeString", "text"],
  ["esriFieldTypeInteger", "number"],
  ["esriFieldTypeBigInteger", "number"],
  ["esriFieldTypeDouble", "number"],
  ["esriFieldTypeOID", "number"],
  ["esriFieldTypeDate", "calendar_date"],
  ["esriFieldTypeDateOnly", "calendar_date"],
  ["esriFieldTypeTimestampOffset", "calendar_date"],
]);

/** An ArcGIS field type in the kit's vocabulary. An unknown type keeps its name with the prefix `arcgis:`. */
export function arcgisType(type: string): string {
  return ARCGIS_TYPES.get(type) ?? `arcgis:${type}`;
}
