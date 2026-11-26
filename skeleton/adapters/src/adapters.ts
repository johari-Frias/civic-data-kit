import { arcgisAdapter } from "./arcgis";
import { ckanAdapter } from "./ckan";
import { PortalError } from "./errors";
import { resolveContext, type ResolvedContext } from "./http";
import { socrataAdapter } from "./socrata";
import type { AdapterContext, PortalAdapter, PortalType, Source } from "./types";

/** Makes the adapter for one portal type. */
export type AdapterFactory = (context: ResolvedContext) => PortalAdapter;

/** The registered adapter of each portal type. */
const FACTORIES: Partial<Record<PortalType, AdapterFactory>> = { socrata: socrataAdapter, ckan: ckanAdapter, arcgis: arcgisAdapter };

export interface Adapters {
  /** The adapter for a source block, chosen by `source.portal`. */
  for(source: Source): PortalAdapter;
}

/** The base of a source block's requests, for messages. */
function sourceEndpoint(source: Source): string {
  switch (source.portal) {
    case "socrata":
      return `https://${source.domain}/resource/${source.id}.json`;
    case "ckan":
      return `${source.baseUrl}/api/3/action`;
    case "arcgis":
      return `${source.serviceUrl}/${source.layerId}`;
  }
}

/**
 * The adapters for one context. `for` chooses the adapter from `source.portal`: this file is the only place
 * in the kit that chooses behaviour by portal type (requirement 1.2). Each adapter is made once per returned
 * object and kept, so its metadata cache lasts as long as that object. A portal type with no registered
 * adapter is refused with `unsupported`.
 */
export function createAdapters(context: AdapterContext = {}): Adapters {
  const resolved = resolveContext(context);
  const made = new Map<PortalType, PortalAdapter>();
  return {
    for(source: Source): PortalAdapter {
      const kept = made.get(source.portal);
      if (kept !== undefined) return kept;
      const factory = FACTORIES[source.portal];
      if (factory === undefined) {
        throw new PortalError({
          code: "unsupported",
          portal: source.portal,
          endpoint: sourceEndpoint(source),
          attempts: 0,
          detail: `no adapter is registered for the portal type ${source.portal}`,
        });
      }
      const adapter = factory(resolved);
      made.set(source.portal, adapter);
      return adapter;
    },
  };
}
