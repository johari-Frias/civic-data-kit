import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { textOf } from "../../stories/helpers";
import { IconButton } from "./icon-button";

const meta = {
  title: "Foundations/IconButton",
  component: IconButton,
  args: { icon: "share", label: "" },
  render: (_args, { globals }) => {
    const text = textOf(globals);
    return (
      <div className="flex h-11 max-w-column items-center justify-between">
        <IconButton icon="arrow-left" label={text.back} href="#home" />
        <span className="font-heading text-screen-title">{text.screenTitle}</span>
        <IconButton icon="share" label={text.share} onPress={() => undefined} />
      </div>
    );
  },
} satisfies Meta<typeof IconButton>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The report top bar: back is a link, share is a button. */
export const BackAndShare: Story = {
  play: async ({ canvas, globals }) => {
    const text = textOf(globals);
    await expect(canvas.getByRole("link", { name: text.back })).toHaveAttribute("href", "#home");
    await expect(canvas.getByRole("button", { name: text.share })).toBeVisible();
  },
};

export const Hover: Story = {
  play: async ({ canvas, userEvent, globals }) => {
    const share = canvas.getByRole("button", { name: textOf(globals).share });
    await userEvent.hover(share);
    await expect(share).toHaveAttribute("data-hovered", "true");
  },
};

export const Focus: Story = {
  play: async ({ canvas, userEvent, globals }) => {
    await userEvent.tab();
    await expect(canvas.getByRole("link", { name: textOf(globals).back })).toHaveFocus();
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: textOf(globals).share })).toHaveFocus();
  },
};

export const Pressed: Story = {
  play: async ({ canvas, userEvent, globals }) => {
    const share = canvas.getByRole("button", { name: textOf(globals).share });
    await userEvent.pointer({ keys: "[MouseLeft>]", target: share });
    await expect(share).toHaveAttribute("data-pressed", "true");
  },
};
