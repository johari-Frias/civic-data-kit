/**
 * Prop shapes for components. Domain types are imported from @civic-data-kit/core only.
 * No type is redefined here.
 */
import type { CivicRecord, GlossaryEntry } from "@civic-data-kit/core";

/** When the data behind a figure was loaded. */
export interface Freshness {
  /** ISO date-time with an offset. */
  loadedAt: string;
  stale: boolean;
  /** Set when the data comes from a snapshot. */
  snapshotTakenAt?: string;
}

/** One record with what a row or detail view needs to show it. */
export interface RecordView {
  record: CivicRecord;
  /** The entry for record.datasetKey and record.category; ignored unless reviewed. */
  glossaryEntry?: GlossaryEntry;
  /** The app's name for the dataset, in the active language. */
  datasetName: string;
}

/** Which datasets were read for a report: drives the empty state (requirement 21). */
export type Coverage =
  | { complete: true; datasets: Array<{ name: string; freshness: Freshness }> }
  | { complete: false; datasets: Array<{ name: string; covered: boolean; freshness?: Freshness }> };
