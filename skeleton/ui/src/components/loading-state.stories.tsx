import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { atWidth, localeOf } from "../../stories/helpers";
import { t } from "../messages/format";
import { LoadingState } from "./loading-state";
/** N15 and requirement 21.4, on the report column. */
const meta = {
  title: "Report/LoadingState",
  component: LoadingState,
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
} satisfies Meta<typeof LoadingState>;
export default meta;
type Story = StoryObj<typeof meta>;
/** Blocks without animation, and a polite "Loading the records." for screen readers. */
export const Loading: Story = {
  play: async ({ canvas, canvasElement, globals }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(t(localeOf(globals), "loading.message"));
    for (const el of canvasElement.querySelectorAll("*")) {
      const style = getComputedStyle(el);
      await expect(style.animationName).toBe("none");
      await expect(style.transitionDuration).toBe("0s");
    }
  },
};
export const At320: Story = { ...Loading, decorators: [atWidth(320)] };
