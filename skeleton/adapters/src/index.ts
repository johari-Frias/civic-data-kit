/**
 * @civic-data-kit/adapters: reads city open-data portals (Socrata, CKAN and ArcGIS)
 * behind one interface.
 *
 * Browser-safe: this entry point uses only `fetch`, `URL`, `URLSearchParams`,
 * `AbortController`, timers, `@civic-data-kit/core` and zod. Node-only code is
 * exported from `@civic-data-kit/adapters/node`.
 */
export * from "./types";
export * from "./errors";
export * from "./rows";
export * from "./queries";
export * from "./column-types";
export * from "./http";
export * from "./search";
export * from "./paging";
export * from "./adapters";
export * from "./snapshot";
export * from "./driver";
export * from "./live-driver";
