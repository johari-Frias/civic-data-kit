import type { Meta, StoryObj } from "@storybook/react-vite";
import { atWidth, otherLocale, textOf } from "../../stories/helpers";
import { AppMark } from "./app-mark";
import { LanguageSwitch } from "./language-switch";

const meta = {
  title: "Foundations/AppMark",
  component: AppMark,
  args: { appName: "" },
  parameters: {
    docs: { description: { component: "Placeholder logo: a house on an accent tile. The final logo waits for the maintainer (PLAN.md, Needs you)." } },
  },
  render: (_args, { globals }) => (
    <div className="flex flex-col gap-2">
      <AppMark appName={textOf(globals).appName} />
      <p lang="en" className="text-small text-text-muted">
        Placeholder logo. The final logo waits for the maintainer.
      </p>
    </div>
  ),
} satisfies Meta<typeof AppMark>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The placeholder logo tile and the app name. */
export const PlaceholderLogo: Story = {};

/** The home top bar: the app mark at the left and the language pill at the right (design.md 6.3, N20). */
export const InTheHomeTopBar: Story = {
  render: (_args, { globals }) => (
    <div className="flex h-11 max-w-column items-center justify-between gap-3">
      <AppMark appName={textOf(globals).appName} />
      <LanguageSwitch href="#other-language" target={otherLocale(globals)} />
    </div>
  ),
};

export const TopBarAt320: Story = { ...InTheHomeTopBar, decorators: [atWidth(320)] };
