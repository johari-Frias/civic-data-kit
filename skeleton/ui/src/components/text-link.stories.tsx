import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { atWidth, textOf } from "../../stories/helpers";
import { Card } from "./card";
import { TextLink } from "./text-link";

const meta = {
  title: "Foundations/TextLink",
  component: TextLink,
  args: { href: "#", kind: "action" },
} satisfies Meta<typeof TextLink>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A link inside a sentence: underlined, the size of the sentence. */
export const Inline: Story = {
  render: (_args, { globals }) => {
    const text = textOf(globals);
    return (
      <p className="max-w-column type-link font-normal text-text-muted">
        {text.homeFooterLead}{" "}
        <TextLink kind="inline" href="#other-app">
          {text.homeFooterLink}
        </TextLink>
      </p>
    );
  },
};

/** A 44 px action link, not underlined. */
export const Action: Story = {
  render: (_args, { globals }) => (
    <Card className="flex max-w-column flex-col">
      <TextLink kind="action" href="#method">
        {textOf(globals).methodLink}
      </TextLink>
    </Card>
  ),
};

/** "See the official record", with the up-right arrow and a hidden ", on the city's website". */
export const Official: Story = {
  render: () => (
    <Card className="flex max-w-column flex-col">
      <TextLink kind="official" href="https://data.example.org/records/violations/1" />
    </Card>
  ),
  play: async ({ canvas }) => {
    const link = canvas.getByRole("link");
    await expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  },
};

/** The last row of a record card: a centred 48 px link with a divider above. */
export const RowEnd: Story = {
  render: (_args, { globals }) => (
    <Card className="flex max-w-column flex-col py-1.5">
      <TextLink kind="row-end" href="#all-records">
        {textOf(globals).seeAll}
      </TextLink>
    </Card>
  ),
};

export const Hover: Story = {
  ...Official,
  play: async ({ canvas, userEvent }) => {
    const link = canvas.getByRole("link");
    await userEvent.hover(link);
    await expect(link).toHaveAttribute("data-hovered", "true");
  },
};

export const Focus: Story = {
  ...Official,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(canvas.getByRole("link")).toHaveFocus();
  },
};

export const LongTextAt320: Story = { ...Inline, decorators: [atWidth(320)] };
