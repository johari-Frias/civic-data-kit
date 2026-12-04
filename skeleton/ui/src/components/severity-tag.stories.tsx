import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { atWidth, localeOf } from "../../stories/helpers";
import { t } from "../messages/format";
import { SeverityTag } from "./severity-tag";

const meta = {
  title: "Records/SeverityTag",
  component: SeverityTag,
  args: { severity: "high" },
  // on a card, where record rows and the record detail place it
  decorators: [(Story) => <div className="flex max-w-column flex-col items-start gap-3 rounded-card bg-card p-4">{Story()}</div>],
} satisfies Meta<typeof SeverityTag>;
export default meta;
type Story = StoryObj<typeof meta>;

// Invented city labels: no real city's wording.
export const HighWithCityLabel: Story = { args: { severity: "high", cityLabel: "Class X" } };
export const HighOnly: Story = { args: { severity: "high" } };
export const MediumWithCityLabel: Story = { args: { severity: "medium", cityLabel: "Class Y" } };
export const MediumOnly: Story = { args: { severity: "medium" } };
export const LowWithCityLabel: Story = { args: { severity: "low", cityLabel: "Class Z" } };
export const LowOnly: Story = { args: { severity: "low" } };
export const InformationWithCityLabel: Story = { args: { severity: "info", cityLabel: "Class W" } };
export const InformationOnly: Story = { args: { severity: "info" } };

/** `unknown` with a city label: the city's label alone (N1). */
export const NotRatedWithCityLabel: Story = {
  args: { severity: "unknown", cityLabel: "Type Alpha" },
  play: async ({ canvasElement, globals }) => {
    const locale = localeOf(globals);
    await expect(canvasElement).toHaveTextContent(t(locale, "severity.cityLabel", { label: "Type Alpha" }));
    await expect(canvasElement).not.toHaveTextContent(t(locale, "severity.unknown"));
  },
};

/** `unknown` without a city label renders nothing (requirement 11.4). */
export const NotRatedWithoutLabel: Story = {
  args: { severity: "unknown" },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-severity-tag]")).toBeNull();
  },
};

/** Every level looks the same: the word tells them apart, never colour (requirement 11.1). */
export const EveryLevel: Story = {
  render: () => (
    <>
      <SeverityTag severity="high" cityLabel="Class X" />
      <SeverityTag severity="medium" cityLabel="Class Y" />
      <SeverityTag severity="low" cityLabel="Class Z" />
      <SeverityTag severity="info" cityLabel="Class W" />
      <SeverityTag severity="unknown" cityLabel="Type Alpha" />
    </>
  ),
};

/** A long label, as published, wraps after the tag. */
const LongLabel: Story = {
  args: { severity: "info", cityLabel: "Class W, notice only, no correction needed within the period the code sets" },
};
export const LongLabelAt390: Story = { ...LongLabel, decorators: [atWidth(390)] };
export const LongLabelAt320: Story = { ...LongLabel, decorators: [atWidth(320)] };
