import type { GlossaryEntry } from "@civic-data-kit/core";
import { t } from "../messages/format";
import type { Locale, MessageKey } from "../messages/keys";
import type { RecordView } from "../types";

/** The official text a record row shows under "The city wrote:" (build-spec 12.6, requirement 14.2). */
export type OfficialWording =
  | { kind: "description"; text: string } // record.description, unchanged
  | { kind: "standard"; text: string } // reviewed glossaryEntry.sourceText, unchanged
  | { kind: "none" };

/**
 * The view's glossary entry when it may be shown: reviewed, and written for this record's dataset and category.
 * Any other entry is treated as absent, so it changes nothing (property DS14).
 */
export function reviewedEntryOf(view: RecordView): GlossaryEntry | undefined {
  const entry = view.glossaryEntry;
  if (entry === undefined || entry.reviewed !== true) return undefined;
  if (entry.datasetKey !== view.record.datasetKey || entry.category !== view.record.category) return undefined;
  return entry;
}

/** The record's description when it has one; otherwise the reviewed entry's source text; otherwise none. Never changed. */
export function officialWording(view: RecordView): OfficialWording {
  const description = view.record.description;
  if (description !== undefined && description !== "") return { kind: "description", text: description };
  const entry = reviewedEntryOf(view);
  if (entry !== undefined) return { kind: "standard", text: entry.sourceText };
  return { kind: "none" };
}

const KIND_NAME: Record<RecordView["record"]["kind"], MessageKey> = {
  violation: "record.kind.violation",
  complaint: "record.kind.complaint",
  inspection: "record.kind.inspection",
  "service-request": "record.kind.service-request",
  permit: "record.kind.permit",
};

/**
 * A row's title: the reviewed entry's plain-language title in the active language, otherwise the name of the record's
 * kind from the catalogue ("Violation") (requirement 14.4).
 */
export function recordTitle(view: RecordView, locale: Locale): { text: string; reviewed: boolean } {
  const entry = reviewedEntryOf(view);
  if (entry !== undefined) return { text: entry.plain[locale], reviewed: true };
  return { text: t(locale, KIND_NAME[view.record.kind]), reviewed: false };
}
