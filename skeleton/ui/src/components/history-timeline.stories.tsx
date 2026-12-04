import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { atWidth, textOf } from "../../stories/helpers";
import { HistoryTimeline, type HistoryItem } from "./history-timeline";

// Invented inspection results and grades. The wording avoids " to ", which the Spanish check reads as "{min} to {max}".
const RESULTS = ["Corrections were listed.", "No corrections were listed.", "A follow-up visit was set."] as const;
const GRADES = ["A", "B", "C"] as const;

function item(n: number, eventDate: string, withGrade = true): HistoryItem {
  return {
    id: `inspection-${n}`,
    eventDate,
    texts: [RESULTS[n % RESULTS.length] as string],
    ...(withGrade ? { grades: [GRADES[n % GRADES.length] as string] } : {}),
    recordCount: (n % 4) + 1,
    sourceUrl: `https://data.example.org/records/inspections/${n}`,
  };
}

// given oldest first, so the stories show the timeline puts the newest first
const twelve: HistoryItem[] = Array.from({ length: 12 }, (_, i) => item(i, `${2015 + i}-0${(i % 9) + 1}-1${i % 9}`));

const meta = {
  title: "Timeline/HistoryTimeline",
  component: HistoryTimeline,
  args: { title: "Inspection history", items: [item(0, "2026-10-05")] },
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
  render: (args, { globals }) => <HistoryTimeline {...args} title={textOf(globals).historyHeading} />,
} satisfies Meta<typeof HistoryTimeline>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OneEvent: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(1);
    await expect(canvas.getByRole("link")).toHaveAttribute("href", "https://data.example.org/records/inspections/0");
  },
};

/** Twelve events, newest first. */
export const TwelveEvents: Story = {
  args: { items: twelve },
  play: async ({ canvasElement }) => {
    const dates = [...canvasElement.querySelectorAll("[data-history-item]")].map((el) => el.getAttribute("data-history-item") ?? "");
    await expect(dates).toHaveLength(12);
    await expect(dates).toEqual([...dates].sort().reverse());
  },
};

export const WithoutGrades: Story = { args: { items: [item(1, "2026-10-05", false), item(2, "2025-09-12", false)] } };

/** Several results published for one date, each shown as published. */
export const SeveralResults: Story = {
  args: { items: [{ ...item(0, "2026-10-05"), texts: [...RESULTS], grades: ["B", "Grade pending"] }] },
};

const Long: Story = {
  args: {
    items: [
      { ...item(0, "2026-10-05"), texts: ["Corrections were listed, and the place must make them before the next visit the city sets."] },
      item(1, "2025-09-12"),
    ],
  },
};
export const LongAt390: Story = { ...Long, decorators: [atWidth(390)] };
export const LongAt320: Story = { ...Long, decorators: [atWidth(320)] };
