import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { LOADED_AT, businessRecords } from "../../stories/data";
import { atWidth, localeOf } from "../../stories/helpers";
import { t } from "../messages/format";
import { LatestInspectionCard, type LatestInspection } from "./latest-inspection-card";

const latest = businessRecords[0];
if (latest === undefined) throw new Error("stories/data.ts has no business records");
/** The latest inspection of the invented business, as the city published it (C47). */
const inspection: LatestInspection = {
  eventDate: latest.eventDate,
  // Invented result wording. The stories avoid " to ", which the Spanish check reads as the English "{min} to {max}".
  results: ["Corrections were listed."],
  grades: [latest.grade ?? ""],
  sourceUrl: latest.sourceUrl,
};
const fresh = { loadedAt: LOADED_AT, stale: false };

const meta = {
  title: "Summary/LatestInspectionCard",
  component: LatestInspectionCard,
  args: { inspection, freshness: fresh },
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
} satisfies Meta<typeof LatestInspectionCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Result and grade, exactly as published. */
export const ResultAndGrade: Story = {
  play: async ({ canvas, canvasElement, globals }) => {
    const locale = localeOf(globals);
    await expect(canvas.getByRole("heading", { level: 2, name: t(locale, "latest.heading") })).toBeVisible();
    await expect(canvas.getByText(inspection.results[0] as string)).toBeVisible();
    await expect(canvasElement).toHaveTextContent(t(locale, "latest.grade", { grade: inspection.grades[0] as string }));
    await expect(canvas.getByRole("link")).toHaveAttribute("href", inspection.sourceUrl);
  },
};

export const ResultOnly: Story = {
  args: { inspection: { ...inspection, grades: [] } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-grade]")).toBeNull();
  },
};

export const GradeOnly: Story = {
  args: { inspection: { ...inspection, results: [] } },
  play: async ({ canvasElement, globals }) => {
    await expect(canvasElement).not.toHaveTextContent(t(localeOf(globals), "latest.resultLabel"));
  },
};

/** C47: the city published more than one result and grade for the same date. Every one is shown, in order. */
export const SeveralResults: Story = {
  args: {
    inspection: {
      ...inspection,
      results: ["Corrections were listed.", "A follow-up visit was set."],
      grades: ["B", "Grade pending"],
    },
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll("[data-result]")).toHaveLength(2);
    await expect(canvasElement.querySelectorAll("[data-grade]")).toHaveLength(2);
  },
};

export const Stale: Story = { args: { freshness: { loadedAt: "2026-10-01T06:00:00Z", stale: true } } };

const Long: Story = {
  args: {
    inspection: {
      ...inspection,
      results: ["Corrections were listed, and the place must make them before the next visit the city sets."],
    },
  },
};
export const LongAt390: Story = { ...Long, decorators: [atWidth(390)] };
export const LongAt320: Story = { ...Long, decorators: [atWidth(320)] };
