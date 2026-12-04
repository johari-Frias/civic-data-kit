"use client";
/**
 * The data driver in the browser (kit-ui design.md "The driver in the browser"). One live driver per page load, built
 * from the city bundles the route read at build time, with the bundled snapshots as its fallback. Every call reads only
 * the app's datasets, and every result is checked with core's schemas before a screen renders it (requirement 4.5).
 */
import {
  createLiveDriver,
  memorySnapshotStore,
  parseLiveCity,
  type DataDriver,
  type LiveCity,
  type PlaceReport,
  type SearchResult,
} from "@civic-data-kit/adapters";
import { CivicRecordSchema, PlaceSchema, SummarySchema, type Result } from "@civic-data-kit/core";
import { useMemo, useSyncExternalStore } from "react";
import type { AppConfig } from "./config";

/** The JSON a route passes for one city: the shape `@civic-data-kit/ui/server` writes. */
export interface CityBundleJson {
  key: string;
  city: unknown;
  mappings: unknown[];
  glossary: unknown[];
  snapshots: Array<{ name: string; json?: unknown }>;
}

/** A driver result that fails core's schemas. Screens show their error state for it. */
export class DriverResultError extends Error {
  constructor(what: string) {
    super(`The data driver returned ${what} that does not pass the schema.`);
    this.name = "DriverResultError";
  }
}

/** Each bundle's city and mappings, validated with `parseLiveCity`. A bundle that fails is a build defect and throws. */
export function liveCitiesOf(bundles: readonly CityBundleJson[]): LiveCity[] {
  return bundles.map((bundle) => {
    const parsed = parseLiveCity(bundle.city, bundle.mappings);
    if (!parsed.ok) throw new Error(`The city bundle "${bundle.key}" is invalid: ${parsed.problems.map((p) => `${p.file ?? ""} ${p.path} ${p.message}`.trim()).join("; ")}`);
    return parsed.value;
  });
}

/** Checks a search result: every place passes `PlaceSchema`. Throws `DriverResultError` otherwise. */
export function checkSearchResult(result: SearchResult): SearchResult {
  for (const hit of result.hits) if (!PlaceSchema.safeParse(hit.place).success) throw new DriverResultError("a place");
  return result;
}

/** Checks a report: its place, every record and its summary pass core's schemas. Throws `DriverResultError` otherwise. */
export function checkPlaceReport(report: PlaceReport): PlaceReport {
  if (report.place !== undefined && !PlaceSchema.safeParse(report.place).success) throw new DriverResultError("a place");
  for (const record of report.records) if (!CivicRecordSchema.safeParse(record).success) throw new DriverResultError("a record");
  if (report.summary !== undefined && !SummarySchema.safeParse(report.summary).success) throw new DriverResultError("a summary");
  return report;
}

function checked<T>(result: Result<T>, check: (value: T) => T): Result<T> {
  return result.ok ? { ok: true, value: check(result.value) } : result;
}

/**
 * A driver over another one that always reads the app's datasets (`app` is set from the configuration, requirement
 * 4.2) and checks every result before it is returned.
 */
export function appDriver(inner: DataDriver, config: Pick<AppConfig, "app">): DataDriver {
  return {
    search: async (input) => checked(await inner.search({ ...input, app: config.app }), checkSearchResult),
    readPlace: async (input) => checked(await inner.readPlace({ ...input, app: config.app }), checkPlaceReport),
  };
}

/** The live driver for the bundles, with the bundled snapshots and the driver's default retry policy and caches. */
export function liveDriverOf(bundles: readonly CityBundleJson[], config: Pick<AppConfig, "app">): DataDriver {
  const files = bundles.flatMap((b) => b.snapshots.map((s) => ({ city: b.key, name: s.name, json: s.json })));
  return appDriver(createLiveDriver({ cities: liveCitiesOf(bundles), snapshots: memorySnapshotStore(files) }), config);
}

/** The bundles' cities, validated once per page load. */
export function useCities(bundles: readonly CityBundleJson[]): LiveCity[] {
  return useMemo(() => liveCitiesOf(bundles), [bundles]);
}

/**
 * One driver per page load. With the `warehouse` switch off (every deadline build), it is the live driver; the
 * warehouse driver with its fallback joins with kit-ui task 19.1.
 */
export function useDriver(bundles: readonly CityBundleJson[], config: AppConfig): DataDriver {
  return useMemo(() => liveDriverOf(bundles, config), [bundles, config]);
}

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Whether the browser says it is online, following its events. The server and the first render count as online. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}
