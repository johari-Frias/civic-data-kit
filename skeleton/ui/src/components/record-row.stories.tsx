import type { CivicRecord } from "@civic-data-kit/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { buildingRecords, glossary } from "../../stories/data";
import { atWidth, localeOf, textOf } from "../../stories/helpers";
import { t } from "../messages/format";
import type { RecordView } from "../types";
import { RecordRow } from "./record-row";

function at(i: number): CivicRecord {
  const r = buildingRecords[i];
  if (r === undefined) throw new Error(`stories/data.ts has no building record ${i}`);
  return r;
}
function withoutDescription(r: CivicRecord): CivicRecord {
  const { description: _, ...rest } = r;
  return rest;
}
const reviewed = glossary[0];
const unreviewed = glossary[1];
if (reviewed === undefined || unreviewed === undefined) throw new Error("stories/data.ts needs its two glossary entries");

const meta = {
  title: "Records/RecordRow",
  component: RecordRow,
  args: { record: at(0), glossaryEntry: reviewed, datasetName: "Housing violations" },
  // on the record card, as the record list places it
  decorators: [(Story) => <div className="max-w-column rounded-card bg-card px-4 py-1.5">{Story()}</div>],
  render: (args, { globals }) => <RecordRow {...args} datasetName={textOf(globals).datasetViolations} />,
} satisfies Meta<typeof RecordRow>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Build-spec 12.6, case 1: the record has a description, shown unchanged after "The city wrote:". The title is the reviewed entry's. */
export const Description: Story = {
  play: async ({ canvasElement, globals }) => {
    const locale = localeOf(globals);
    await expect(canvasElement.querySelector("[data-wording]")).toHaveTextContent(`${t(locale, "record.cityWrote")} ${at(0).description}`);
    await expect(canvasElement.querySelector("[data-title]")).toHaveTextContent(reviewed.plain[locale]);
    await expect(canvasElement.querySelector("a")).toHaveAttribute("href", at(0).sourceUrl);
  },
};

/** Case 2: no description, and a reviewed entry: the city's standard wording for this type of record. */
export const StandardWording: Story = {
  args: { record: withoutDescription(at(0)) },
  play: async ({ canvasElement, globals }) => {
    await expect(canvasElement.querySelector("[data-wording]")).toHaveTextContent(
      `${t(localeOf(globals), "record.standardWording")} ${reviewed.sourceText}`,
    );
  },
};

/** Case 3: neither: no "The city wrote:" line, and the kind's name as the title. */
export const NoWording: Story = {
  args: { record: at(2), glossaryEntry: undefined },
  play: async ({ canvasElement, globals }) => {
    await expect(canvasElement.querySelector("[data-wording]")).toBeNull();
    await expect(canvasElement.querySelector("[data-title]")).toHaveTextContent(t(localeOf(globals), "record.kind.violation"));
  },
};

/** An unreviewed entry is passed in: it changes nothing, so the row is the same as with no entry (DS14). */
export const UnreviewedEntryIgnored: Story = {
  args: { record: at(2), glossaryEntry: unreviewed },
  play: async ({ canvasElement, globals }) => {
    await expect(canvasElement).not.toHaveTextContent(unreviewed.sourceText);
    await expect(canvasElement).not.toHaveTextContent(unreviewed.plain[localeOf(globals)]);
    await expect(canvasElement.querySelector("[data-wording]")).toBeNull();
  },
};

/** A closed complaint with a city label but no shared severity: the city's label alone (N1). */
export const ClosedComplaint: Story = {
  args: { record: at(6), glossaryEntry: undefined },
  render: (args, { globals }) => <RecordRow {...args} datasetName={textOf(globals).datasetComplaints} />,
};

/** No shared severity and no city label: no severity tag. */
export const NoSeverityTag: Story = {
  args: { record: at(7), glossaryEntry: undefined },
  render: (args, { globals }) => <RecordRow {...args} datasetName={textOf(globals).datasetComplaints} />,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-severity-tag]")).toBeNull();
  },
};

const longView: Partial<RecordView> = {
  record: {
    ...at(1),
    description:
      "Entrance door lock not working. The lock on the main entrance door does not hold when the door is closed, and the yard side door does not close fully in cold weather.",
  },
};
/** Long official text, unchanged, wrapping inside the card. (Invented text avoids " to ", which the Spanish check reads as "{min} to {max}".) */
export const LongOfficialText: Story = { args: longView };
export const LongAt390: Story = { args: longView, decorators: [atWidth(390)] };
export const LongAt320: Story = { args: longView, decorators: [atWidth(320)] };
