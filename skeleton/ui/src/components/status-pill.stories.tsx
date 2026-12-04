import type { Meta, StoryObj } from "@storybook/react-vite";
import { atWidth } from "../../stories/helpers";
import { StatusPill } from "./status-pill";

const meta = {
  title: "Foundations/StatusPill",
  component: StatusPill,
  args: { status: "open", size: "large" },
  decorators: [(Story) => <div className="flex max-w-column flex-wrap gap-2 rounded-card bg-card p-4">{Story()}</div>],
} satisfies Meta<typeof StatusPill>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OpenLargeWithCount: Story = { args: { status: "open", size: "large", count: 3 } };
export const ClosedLargeWithCount: Story = { args: { status: "closed", size: "large", count: 9 } };
/** N2: the "other" status, in `inset` with `text`. */
export const OtherLargeWithCount: Story = { args: { status: "other", size: "large", count: 2 } };
export const OneOpen: Story = { args: { status: "open", size: "large", count: 1 } };
export const OpenLarge: Story = { args: { status: "open", size: "large" } };
export const ClosedLarge: Story = { args: { status: "closed", size: "large" } };
export const OtherLarge: Story = { args: { status: "other", size: "large" } };
export const OpenSmall: Story = { args: { status: "open", size: "small" } };
export const ClosedSmall: Story = { args: { status: "closed", size: "small" } };
export const OtherSmall: Story = { args: { status: "other", size: "small" } };
export const OpenSmallWithCount: Story = { args: { status: "open", size: "small", count: 4 } };

/** The plain-sentence card's row: pills never wrap their text; the row wraps instead. */
export const RowOfPills: Story = {
  render: () => (
    <>
      <StatusPill status="open" count={1234} size="large" />
      <StatusPill status="closed" count={5678} size="large" />
      <StatusPill status="other" count={12} size="large" />
    </>
  ),
};
export const RowAt390: Story = { ...RowOfPills, decorators: [atWidth(390)] };
export const RowAt320: Story = { ...RowOfPills, decorators: [atWidth(320)] };
