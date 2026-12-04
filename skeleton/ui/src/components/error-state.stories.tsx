import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { atWidth, localeOf } from "../../stories/helpers";
import { t } from "../messages/format";
import { ErrorState } from "./error-state";
/** N14 and requirement 21.3, on the report column. */
const meta = {
  title: "Report/ErrorState",
  component: ErrorState,
  args: { onRetry: fn() },
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
} satisfies Meta<typeof ErrorState>;
export default meta;
type Story = StoryObj<typeof meta>;
/** A plain message with no code, and "Try again". */
export const CouldNotLoad: Story = {
  play: async ({ canvas, canvasElement, globals, userEvent, args }) => {
    const locale = localeOf(globals);
    await expect(canvas.getByRole("status")).toHaveTextContent(t(locale, "error.title"));
    await expect(canvasElement).not.toHaveTextContent(/\d/);
    await userEvent.click(canvas.getByRole("button", { name: t(locale, "error.retry") }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};
export const At390: Story = { ...CouldNotLoad, decorators: [atWidth(390)] };
export const At320: Story = { ...CouldNotLoad, decorators: [atWidth(320)] };
