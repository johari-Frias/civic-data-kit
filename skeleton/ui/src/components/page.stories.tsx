import type { Meta, StoryObj } from "@storybook/react-vite";
import { atWidth, textOf } from "../../stories/helpers";
import { Card } from "./card";
import { Page } from "./page";

const meta = {
  title: "Foundations/Page",
  component: Page,
  args: { variant: "home", children: null },
  parameters: { layout: "fullscreen" },
  render: (args, { globals }) => {
    const text = textOf(globals);
    return (
      <Page variant={args.variant}>
        <Card padding={20}>
          <h2 className="font-heading text-card-lg">{text.recordsHeading}</h2>
        </Card>
        <Card padding={18}>
          <h2 className="font-heading text-card-lg">{text.questionsHeading}</h2>
          <p className="mt-2 text-body">{text.questionOne}</p>
        </Card>
      </Page>
    );
  },
} satisfies Meta<typeof Page>;
export default meta;
type Story = StoryObj<typeof meta>;

/** 20 px padding and 16 px between blocks. */
export const Home: Story = {};

/** 12 px top, 20 px sides, 32 px bottom, 14 px between blocks. */
export const Report: Story = { args: { variant: "report" } };

export const At390: Story = { args: { variant: "report" }, decorators: [atWidth(390)] };

export const At320: Story = { args: { variant: "report" }, decorators: [atWidth(320)] };
