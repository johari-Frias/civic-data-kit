import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { atWidth } from "../../stories/helpers";
import { MAX_MARKERS } from "../logic/outline-layout";
import { BuildingOutline } from "./building-outline";
import { Card } from "./card";

// The props are a union of variants, so each story renders its own variant instead of using args.
const meta = {
  title: "Foundations/BuildingOutline",
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Home: decoration between two neighbours on a ground line, hidden from screen readers. */
export const Home: Story = {
  render: () => <BuildingOutline variant="home" />,
  play: async ({ canvasElement }) => {
    const svg = canvasElement.querySelector("svg");
    await expect(svg).toHaveAttribute("aria-hidden", "true");
    await expect(svg?.querySelectorAll("[data-marker]")).toHaveLength(3);
  },
};

/** At 320 px the home drawing scales down with the column, so nothing scrolls sideways. */
export const HomeAt320: Story = {
  ...Home,
  decorators: [atWidth(320)],
  play: async ({ canvasElement }) => {
    const svg = canvasElement.querySelector("svg") as SVGSVGElement;
    const column = canvasElement.querySelector("[data-width]") as HTMLElement;
    await expect(svg.getBoundingClientRect().width).toBeLessThanOrEqual(column.getBoundingClientRect().width);
  },
};

function reportStory(openCount: number, surface: "page" | "card"): Story {
  return {
    render: () =>
      surface === "card" ? (
        <Card padding={18} className="inline-block">
          <BuildingOutline variant="report" openCount={openCount} surface="card" />
        </Card>
      ) : (
        <BuildingOutline variant="report" openCount={openCount} surface="page" />
      ),
    play: async ({ canvas }) => {
      const img = canvas.getByRole("img");
      await expect(img.querySelectorAll("[data-marker]")).toHaveLength(Math.min(openCount, MAX_MARKERS));
      await expect(img.getAttribute("aria-label") ?? "").not.toBe("");
    },
  };
}

export const ReportNoneOpenOnPage = reportStory(0, "page");
export const ReportOneOpenOnPage = reportStory(1, "page");
export const ReportThreeOpenOnPage = reportStory(3, "page");
export const ReportEightOpenOnPage = reportStory(8, "page");
export const ReportNineOpenOnPage = reportStory(9, "page");
export const Report250OpenOnPage = reportStory(250, "page");
export const ReportNoneOpenOnCard = reportStory(0, "card");
export const ReportOneOpenOnCard = reportStory(1, "card");
export const ReportThreeOpenOnCard = reportStory(3, "card");
export const ReportEightOpenOnCard = reportStory(8, "card");
export const ReportNineOpenOnCard = reportStory(9, "card");
export const Report250OpenOnCard = reportStory(250, "card");
