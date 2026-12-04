import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { atWidth, textOf } from "../../stories/helpers";
import { Card } from "./card";
import { Chip } from "./chip";

const meta = {
  title: "Foundations/Chip",
  component: Chip,
  args: { href: "#records", tone: "inset", children: null },
  render: (args, { globals }) => {
    const text = textOf(globals);
    return (
      <Card className="flex max-w-column flex-wrap gap-2">
        <Chip href={args.href} tone="inset">
          {text.chipTheme}
        </Chip>
        <Chip href="#records-long" tone="inset">
          {text.chipThemeLong}
        </Chip>
      </Card>
    );
  },
} satisfies Meta<typeof Chip>;
export default meta;
type Story = StoryObj<typeof meta>;

/** On a card: `inset` with `text`. */
export const Inset: Story = {};

/**
 * Inside the AI panel: `ai-chip` with `on-ai-chip`. The panel's fill is drawn here only to show the chip where it
 * belongs; the AI panel itself is built in task 15.
 */
export const InAiPanel: Story = {
  render: (_args, { globals }) => {
    const text = textOf(globals);
    return (
      <div className="flex max-w-column flex-wrap gap-2 rounded-card bg-ai-panel p-4.5 text-on-ai-panel">
        <Chip href="#records" tone="ai">
          {text.chipTheme}
        </Chip>
        <Chip href="#records-long" tone="ai">
          {text.chipThemeLong}
        </Chip>
      </div>
    );
  },
};

export const Hover: Story = {
  play: async ({ canvas, userEvent }) => {
    const chip = canvas.getAllByRole("link")[0] as HTMLElement;
    await userEvent.hover(chip);
    await expect(chip).toHaveAttribute("data-hovered", "true");
  },
};

export const Focus: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(canvas.getAllByRole("link")[0]).toHaveFocus();
  },
};

/** Long labels wrap and the chip grows from 44 px. */
export const LongTextAt390: Story = { decorators: [atWidth(390)] };
export const LongTextAt320: Story = { decorators: [atWidth(320)] };
