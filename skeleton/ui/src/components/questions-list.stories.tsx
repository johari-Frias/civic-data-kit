import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { atWidth, textOf } from "../../stories/helpers";
import { QuestionsList } from "./questions-list";

/** The app gives the heading and the worded questions; the links open the records behind each question (S11). */
const meta = {
  title: "Report/QuestionsList",
  component: QuestionsList,
  args: { heading: "", questions: [] },
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
} satisfies Meta<typeof QuestionsList>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One question, without a link. */
export const OneQuestion: Story = {
  render: (args, { globals }) => {
    const text = textOf(globals);
    return <QuestionsList {...args} heading={text.questionsHeading} questions={[{ text: text.questionOne }]} />;
  },
  play: async ({ canvas, canvasElement, globals }) => {
    const text = textOf(globals);
    await expect(canvas.getByRole("heading", { level: 2, name: text.questionsHeading })).toBeVisible();
    await expect(canvasElement.querySelectorAll("ol > li")).toHaveLength(1);
    await expect(canvasElement.querySelector("ol a")).toBeNull();
  },
};

/** Several questions, each linking to the records behind it. */
export const SeveralWithLinks: Story = {
  render: (args, { globals }) => {
    const text = textOf(globals);
    return (
      <QuestionsList
        {...args}
        heading={text.questionsHeading}
        questions={[
          { text: text.questionOne, href: "#records=WyJhIl0" },
          { text: text.questionTwo, href: "#records=WyJiIiwiYyJd" },
        ]}
      />
    );
  },
  play: async ({ canvas, canvasElement, globals }) => {
    const text = textOf(globals);
    await expect(canvasElement.querySelectorAll("ol > li")).toHaveLength(2);
    await expect(canvas.getByRole("link", { name: text.questionOne })).toHaveAttribute("href", "#records=WyJhIl0");
    await expect(canvas.getByRole("link", { name: text.questionTwo })).toHaveAttribute("href", "#records=WyJiIiwiYyJd");
    // The numbered bubbles are drawn and hidden from screen readers; the list says the numbers.
    const bubbles = [...canvasElement.querySelectorAll('ol > li > [aria-hidden="true"]')].map((b) => b.textContent);
    await expect(bubbles).toEqual(["1", "2"]);
  },
};

const Long: Story = {
  render: (args, { globals }) => {
    const text = textOf(globals);
    const long = `${text.questionOne} ${text.questionTwo} ${text.questionOne}`;
    return (
      <QuestionsList
        {...args}
        heading={text.questionsHeading}
        questions={[
          { text: long, href: "#records=WyJhIl0" },
          { text: text.questionTwo, href: "#records=WyJiIl0" },
        ]}
      />
    );
  },
};
export const LongAt390: Story = { ...Long, decorators: [atWidth(390)] };
export const LongAt320: Story = { ...Long, decorators: [atWidth(320)] };
