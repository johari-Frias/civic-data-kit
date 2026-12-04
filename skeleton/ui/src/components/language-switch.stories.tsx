import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { localeOf, otherLocale } from "../../stories/helpers";
import { t } from "../messages/format";
import { LanguageSwitch } from "./language-switch";

const meta = {
  title: "Foundations/LanguageSwitch",
  component: LanguageSwitch,
  args: { href: "#other-language", target: "es" },
  render: (args, { globals }) => <LanguageSwitch href={args.href} target={otherLocale(globals)} />,
} satisfies Meta<typeof LanguageSwitch>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The page's language comes from the story project: an English page shows "Español", a Spanish page "English". The
 * link has `hreflang`, the language name its own `lang`, and the accessible name is in the page's language.
 */
export const OtherLanguage: Story = {
  play: async ({ canvas, globals }) => {
    const page = localeOf(globals);
    const target = otherLocale(globals);
    const visible = t(page, target === "es" ? "language.es" : "language.en");
    const link = canvas.getByRole("link", { name: `${visible} ${t(page, target === "es" ? "language.switchToEs" : "language.switchToEn")}` });
    await expect(link).toHaveAttribute("hreflang", target);
    await expect(link.querySelector(`[lang="${target}"]`)?.textContent).toBe(t(page, target === "es" ? "language.es" : "language.en"));
    await expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  },
};


export const Focus: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(canvas.getByRole("link")).toHaveFocus();
  },
};
