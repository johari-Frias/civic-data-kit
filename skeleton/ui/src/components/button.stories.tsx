import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { atWidth, textOf } from "../../stories/helpers";
import { Button } from "./button";

const meta = {
  title: "Foundations/Button",
  component: Button,
  args: { children: "", arrow: true },
  render: (args, { globals }) => (
    <div className="max-w-column rounded-card bg-card p-4">
      <Button arrow={args.arrow} onPress={() => undefined}>
        {textOf(globals).searchSubmit}
      </Button>
    </div>
  ),
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithoutArrow: Story = { args: { arrow: false } };

export const AsLink: Story = {
  render: (_args, { globals }) => (
    <div className="max-w-column rounded-card bg-card p-4">
      <Button href="#report" arrow>
        {textOf(globals).searchSubmit}
      </Button>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link")).toHaveAttribute("href", "#report");
  },
};

export const Hover: Story = {
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button");
    await userEvent.hover(button);
    await expect(button).toHaveAttribute("data-hovered", "true");
  },
};

export const Focus: Story = {
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button");
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await expect(getComputedStyle(button).outlineStyle).toBe("solid");
    await expect(getComputedStyle(button).outlineWidth).toBe("2px");
    await expect(getComputedStyle(button).outlineOffset).toBe("2px");
  },
};

export const Pressed: Story = {
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button");
    await userEvent.pointer({ keys: "[MouseLeft>]", target: button });
    await expect(button).toHaveAttribute("data-pressed", "true");
  },
};

export const LongTextAt390: Story = {
  decorators: [atWidth(390)],
  render: (_args, { globals }) => (
    <div className="rounded-card bg-card p-4">
      <Button arrow onPress={() => undefined}>
        {textOf(globals).longButton}
      </Button>
    </div>
  ),
};

export const LongTextAt320: Story = { ...LongTextAt390, decorators: [atWidth(320)] };
