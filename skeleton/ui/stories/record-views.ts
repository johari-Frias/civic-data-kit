/** Record views for the record stories: each invented record with its dataset's name and its glossary entry. */
import type { RecordView } from "../src/types";
import { buildingRecords, glossary } from "./data";
import { textOf } from "./helpers";

/**
 * The rows an app would build: each record with the app's name for its dataset, in the story's language, and the
 * glossary entry for its dataset and category, reviewed or not, so the stories show that unreviewed entries change nothing.
 */
export function viewsOf(globals: Record<string, unknown>, records = buildingRecords): RecordView[] {
  const text = textOf(globals);
  return records.map((record) => {
    const entry = glossary.find((g) => g.datasetKey === record.datasetKey && g.category === record.category);
    return {
      record,
      datasetName: record.datasetKey === "complaints" ? text.datasetComplaints : text.datasetViolations,
      ...(entry !== undefined ? { glossaryEntry: entry } : {}),
    };
  });
}