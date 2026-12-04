import type { Meta, StoryObj } from "@storybook/react-vite";
import { atWidth, textOf } from "../../stories/helpers";
import { Card } from "./card";

const meta = {
  title: "Foundations/Card",
  component: Card,
  args: { padding: 16, elevated: false, children: null },
  render: (args, { globals }) => {
    const text = textOf(globals);
    return (
      <div className="max-w-column">
        <Card padding={args.padding} elevated={args.elevated} as="section" aria-labelledby="card-heading" className="flex flex-col gap-2.5">
          <h2 id="card-heading" className="font-heading text-card-lg">
            {text.questionsHeading}
          </h2>
          <p className="text-body-tight">{text.questionOne}</p>
        </Card>
      </div>
    );
  },
} satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Padding16: Story = {};
export const Padding18: Story = { args: { padding: 18 } };
export const Padding20: Story = { args: { padding: 20 } };
/** The search card's shadow in the light theme; none in the dark theme. */
export const Elevated: Story = { args: { elevated: true } };
export const At320: Story = { args: { padding: 18 }, decorators: [atWidth(320)] };
