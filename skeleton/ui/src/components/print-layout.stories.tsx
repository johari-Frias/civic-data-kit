import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { buildingPlace, businessPlace, LOADED_AT } from "../../stories/data";
import { atWidth, textOf } from "../../stories/helpers";
import { viewsOf } from "../../stories/record-views";
import { Card } from "./card";
import { PrintLayout } from "./print-layout";

/** Invented terms and sources, in the style of the stories' invented city. */
const TERMS = { city: "Exampleton", disclaimer: "Exampleton publishes these records as they are, with no promise that they are complete.", url: "https://data.example.org/terms" };
/** The sources, named in the story's language. */
const sourcesOf = (globals: Record<string, unknown>) => [
  { name: textOf(globals).datasetViolations, url: "https://data.example.org/d/violations" },
  { name: textOf(globals).datasetComplaints, url: "https://data.example.org/d/complaints" },
];

const meta = {
  title: "Report/PrintLayout",
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** On screen: only the report itself. */
export const OnScreen: Story = {
  render: (_, { globals }) => (
    <PrintLayout appName={textOf(globals).appName} place={buildingPlace} freshness={{ loadedAt: LOADED_AT, stale: false }} cityTerms={TERMS} records={viewsOf(globals)} recordsHeading={textOf(globals).recordsHeading} sources={sourcesOf(globals)} printing={false}>
      <Card padding={20}>{buildingPlace.address}</Card>
    </PrintLayout>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-print]")).toBeNull();
  },
};

/**
 * While printing (N19): the header with "Printed {date}" and "Data loaded {time}", every record with its official
 * address written out, and the footer with the disclaimer, the city's terms and the sources. The printed parts show in
 * print media only, so this story shows them as Storybook's print preview or a print emulation does.
 */
export const Printing: Story = {
  render: (_, { globals }) => (
    <PrintLayout appName={textOf(globals).appName} place={buildingPlace} freshness={{ loadedAt: LOADED_AT, stale: false }} cityTerms={TERMS} records={viewsOf(globals)} recordsHeading={textOf(globals).recordsHeading} sources={sourcesOf(globals)} printing>
      <Card padding={20}>{buildingPlace.address}</Card>
    </PrintLayout>
  ),
  play: async ({ canvasElement, globals }) => {
    const records = viewsOf(globals);
    await expect(canvasElement.querySelectorAll("[data-print-record]")).toHaveLength(records.length);
    for (const row of records) await expect(canvasElement.querySelector(`[data-print-record="${row.record.id}"]`)?.textContent).toContain(row.record.sourceUrl);
    await expect(canvasElement.querySelectorAll("[data-print-source]")).toHaveLength(sourcesOf(globals).length);
    await expect(canvasElement.querySelector('[data-print="footer"]')?.textContent).toContain(TERMS.url);
    await expect(canvasElement.querySelector("[data-print] button, [data-print] input")).toBeNull();
  },
};

/** A business: the trade name heads the printed header, with the address after it. */
export const PrintingBusiness: Story = {
  render: (_, { globals }) => (
    <PrintLayout appName={textOf(globals).appName} place={businessPlace} freshness={{ loadedAt: LOADED_AT, stale: false }} records={[]} recordsHeading={textOf(globals).recordsHeading} sources={sourcesOf(globals)} printing>
      <Card padding={20}>{businessPlace.address}</Card>
    </PrintLayout>
  ),
};

export const PrintingAt320: Story = { ...Printing, decorators: [atWidth(320)] };
