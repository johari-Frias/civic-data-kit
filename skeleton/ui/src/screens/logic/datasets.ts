/**
 * Dataset names (kit-ui design.md "App wording"): the app's name for a dataset when it gives one, and otherwise
 * "{city} {kind} records" from the catalogue, so a new city needs no app wording (requirement 9.4).
 */
import type { City, Mapping, RecordKind } from "@civic-data-kit/core";
import { t } from "../../messages/format";
import type { Locale, MessageKey } from "../../messages/keys";
import type { AppMessages } from "../app-messages";

const FALLBACK: Record<RecordKind, MessageKey> = {
  violation: "screen.dataset.violation",
  complaint: "screen.dataset.complaint",
  inspection: "screen.dataset.inspection",
  "service-request": "screen.dataset.service-request",
  permit: "screen.dataset.permit",
};

export function datasetName(messages: AppMessages, city: Pick<City, "name">, mapping: Pick<Mapping, "datasetKey" | "kind">, locale: Locale): string {
  const named = Object.hasOwn(messages.datasets, mapping.datasetKey) ? messages.datasets[mapping.datasetKey] : undefined;
  return named !== undefined && named.trim() !== "" ? named : t(locale, FALLBACK[mapping.kind], { city: city.name });
}
