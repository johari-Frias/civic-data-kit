/**
 * Access to the recorded fixtures in `test/fixtures/` for the adapter unit tests: the recordings of one plan
 * entry in request order, and the mappings the recordings name. It never uses the network.
 */
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseMapping, type Mapping } from "@civic-data-kit/core";
import { loadFixtures, type Fixture } from "./fake-fetch";

/** The repository root. */
export const REPO_ROOT = join(import.meta.dirname, "..", "..", "..");

/** The fixtures folder. */
export const FIXTURES_DIR = join(import.meta.dirname, "fixtures");

/** Every recording of one portal folder, with its entry name and request number. */
export function recordings(portal: "socrata" | "ckan" | "arcgis"): Array<{ entry: string; n: number; fixture: Fixture }> {
  return loadFixtures(join(FIXTURES_DIR, portal)).map(({ file, fixture }) => {
    const m = /^(.+)\.(\d+)\.json$/.exec(basename(file));
    if (m === null) throw new Error(`${file} is not named <entry>.<n>.json`);
    return { entry: m[1] as string, n: Number(m[2]), fixture };
  });
}

/** The recordings of one plan entry, in request order. Fails when the entry has none. */
export function entry(portal: "socrata" | "ckan" | "arcgis", name: string): Fixture[] {
  const found = recordings(portal)
    .filter((r) => r.entry === name)
    .sort((a, b) => a.n - b.n)
    .map((r) => r.fixture);
  if (found.length === 0) throw new Error(`no recording of the entry ${name} in ${portal}/`);
  return found;
}

/** A mapping by its path from the repository root, checked with the mapping schema. */
export function mappingAt(path: string): Mapping {
  const parsed = parseMapping(JSON.parse(readFileSync(join(REPO_ROOT, ...path.split("/")), "utf8")), path);
  if (!parsed.ok) throw new Error(`${path} fails the mapping schema: ${JSON.stringify(parsed.problems)}`);
  return parsed.value;
}

/** A JSON file by its path from the repository root. */
export function jsonAt(path: string): unknown {
  return JSON.parse(readFileSync(join(REPO_ROOT, ...path.split("/")), "utf8"));
}

/** A copy of a recording with its response changed. */
export function withResponse(fixture: Fixture, change: Partial<Fixture["response"]>): Fixture {
  return { ...fixture, response: { ...fixture.response, ...change } };
}

/** Collects every page of an async iterable. */
export async function collect<T>(pages: AsyncIterable<T[]>): Promise<T[][]> {
  const out: T[][] = [];
  for await (const page of pages) out.push(page);
  return out;
}

/** The error a promise rejects with. Fails when it resolves. */
export async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected the promise to reject");
}
