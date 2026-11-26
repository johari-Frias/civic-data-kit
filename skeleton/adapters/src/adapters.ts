import { arcgisAdapter } from "./arcgis";
import { ckanAdapter } from "./ckan";
import { resolveContext, type ResolvedContext } from "./http";
import { socrataAdapter } from "./socrata";
import type { AdapterContext, PortalAdapter, PortalType, Source } from "./types";

/** Makes the adapter for one portal type. */
export type AdapterFactory = (context: ResolvedContext) => PortalAdapter;

/**
 * The adapter factory of a portal type. This switch is the only place in the kit that chooses behaviour by
 * portal type (requirement 1.2). It names every member of `PortalType`, so a new source form in core's
 * `SourceSchema` does not type-check until its adapter is added here.
 */
function factoryFor(portal: PortalType): AdapterFactory {
  switch (portal) {
    case "socrata":
      return socrataAdapter;
    case "ckan":
      return ckanAdapter;
    case "arcgis":
      return arcgisAdapter;
  }
}

export interface Adapters {
  /** The adapter for a source block, chosen by `source.portal`. */
  for(source: Source): PortalAdapter;
}

/**
 * The adapters for one context. `for` chooses the adapter from `source.portal`. Each adapter is made once per
 * returned object and kept, so its metadata cache lasts as long as that object and is shared by every source
 * block of its portal type. Each adapter checks the source block against core's schema for its own form
 * before any request, and refuses any other block with `invalid-query`.
 */
export function createAdapters(context: AdapterContext = {}): Adapters {
  const resolved = resolveContext(context);
  const made = new Map<PortalType, PortalAdapter>();
  return {
    for(source: Source): PortalAdapter {
      const kept = made.get(source.portal);
      if (kept !== undefined) return kept;
      const adapter = factoryFor(source.portal)(resolved);
      made.set(source.portal, adapter);
      return adapter;
    },
  };
}
