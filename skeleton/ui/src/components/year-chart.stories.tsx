import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { buildingSummary } from "../../stories/data";
import { atWidth, localeOf, textOf } from "../../stories/helpers";
import { t } from "../messages/format";
import { YearChart } from "./year-chart";

const years = (first: number, counts: readonly number[]): Array<{ year: number; count: number }> =>
  counts.map((count, i) => ({ year: first + i, count }));

const meta = {
  title: "Timeline/YearChart",
  component: YearChart,
  args: { title: "Reports by year", byYear: buildingSummary.byYear },
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
  // the title is app text, so Spanish stories pass the Spanish title
  render: (args, { globals }) => <YearChart {...args} title={textOf(globals).reportsByYear} />,
} satisfies Meta<typeof YearChart>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OneYear: Story = { args: { byYear: [{ year: 2026, count: 4 }] } };

/** Five years, the designed chart. The chart does not scroll, so it is not a tab stop. */
export const FiveYears: Story = {
  args: { byYear: years(2022, [2, 1, 4, 2, 3]) },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelectorAll("[data-column]")).toHaveLength(5);
    await expect(canvasElement.querySelector("[data-chart-scroll]")).not.toHaveAttribute("tabindex");
    // the same numbers as a table for screen readers
    await expect(canvas.getAllByRole("row")).toHaveLength(6);
  },
};

/** Years with no records between the first and the last show "0" over a baseline (N5). */
export const Gaps: Story = {
  args: { byYear: [{ year: 2019, count: 3 }, { year: 2022, count: 1 }, { year: 2024, count: 6 }] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll("[data-column]")).toHaveLength(6);
    await expect(canvasElement.querySelectorAll("[data-baseline]")).toHaveLength(3);
  },
};

export const TwelveYears: Story = { args: { byYear: years(2015, [1, 0, 2, 3, 1, 4, 2, 0, 5, 3, 2, 6]) } };

/** 25 years: the columns would be narrower than 28 px, so the chart scrolls in a labelled area the keyboard reaches (N5). */
export const ManyYearsScroll: Story = {
  args: { byYear: years(2002, [1, 2, 0, 3, 1, 4, 2, 0, 5, 3, 2, 6, 1, 0, 2, 3, 4, 1, 2, 5, 3, 0, 1, 2, 4]) },
  play: async ({ canvas, userEvent, globals }) => {
    const area = await canvas.findByRole("region", { name: t(localeOf(globals), "chart.scroll") });
    await expect(area.scrollWidth).toBeGreaterThan(area.clientWidth);
    await userEvent.tab();
    await expect(area).toHaveFocus();
    await expect(getComputedStyle(area).outlineStyle).toBe("solid");
    await expect(getComputedStyle(area).outlineWidth).toBe("2px");
  },
};

/** Every count 0: no bar is drawn, and the counts read 0. */
export const AllZero: Story = {
  args: { byYear: years(2023, [0, 0, 0, 0]) },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll("[data-bar]")).toHaveLength(0);
    await expect(canvasElement.querySelectorAll("[data-baseline]")).toHaveLength(4);
  },
};

export const ManyYearsAt390: Story = { ...ManyYearsScroll, decorators: [atWidth(390)] };
export const FiveYearsAt320: Story = { ...FiveYears, decorators: [atWidth(320)] };
export const TwelveYearsAt320: Story = { args: TwelveYears.args, decorators: [atWidth(320)] };
