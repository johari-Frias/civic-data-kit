import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { cities } from "../../stories/data";
import { atWidth, localeOf, otherLocale, textOf } from "../../stories/helpers";
import { t } from "../messages/format";
import { THEME_STORAGE_KEY } from "../theme/resolve";
import { Footer } from "./footer";

const city = cities[0]?.name ?? "";

const meta = {
  title: "Foundations/Footer",
  component: Footer,
  args: { link: { href: "#", label: "" } },
  beforeEach: () => {
    localStorage.removeItem(THEME_STORAGE_KEY);
  },
  decorators: [(Story) => <div className="flex max-w-column flex-col">{Story()}</div>],
} satisfies Meta<typeof Footer>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Home: the link ends a sentence, so it is an underlined inline link; the language pill is in the top bar, not here. */
export const Home: Story = {
  render: (_args, { globals }) => {
    const text = textOf(globals);
    return <Footer link={{ href: "#other-app", label: text.homeFooterLink, lead: text.homeFooterLead }} />;
  },
  play: async ({ canvas, globals }) => {
    await expect(canvas.getByText(t(localeOf(globals), "footer.disclaimer"))).toBeVisible();
    await expect(canvas.queryByRole("link", { name: /Spanish|inglés/ })).toBeNull();
  },
};

/** Report: the link to the method and sources page, the theme switch and the language pill. */
export const Report: Story = {
  render: (_args, { globals }) => (
    <Footer
      link={{ href: "#method", label: textOf(globals).reportFooterLink }}
      languageSwitch={{ href: "#other-language", target: otherLocale(globals) }}
    />
  ),
};

/** On the method and sources page itself: the link to it is marked as the current page. */
export const OnMethodPage: Story = {
  render: (_args, { globals }) => <Footer link={{ href: "#method", label: textOf(globals).reportFooterLink, current: true }} />,
  play: async ({ canvas, globals }) => {
    await expect(canvas.getByRole("link", { name: textOf(globals).reportFooterLink })).toHaveAttribute("aria-current", "page");
  },
};
/** Report with the city's disclaimer, unchanged and introduced by "The city wrote:", and its terms of use. */
export const ReportWithCityTerms: Story = {
  render: (_args, { globals }) => {
    const text = textOf(globals);
    return (
      <Footer
        link={{ href: "#method", label: text.reportFooterLink }}
        cityTerms={{ city, disclaimer: text.cityDisclaimer, termsHref: "https://data.example.org/terms" }}
        languageSwitch={{ href: "#other-language", target: otherLocale(globals) }}
      />
    );
  },
  play: async ({ canvas, globals }) => {
    const locale = localeOf(globals);
    await expect(canvas.getByText(t(locale, "footer.cityDisclaimer", { disclaimer: textOf(globals).cityDisclaimer }))).toBeVisible();
    await expect(canvas.getByRole("link", { name: t(locale, "footer.cityTerms", { city }) })).toHaveAttribute("href", "https://data.example.org/terms");
  },
};

/** Keyboard order: the footer link, the terms link, the three theme choices as one stop, then the language pill. */
export const KeyboardOrder: Story = {
  ...ReportWithCityTerms,
  play: async ({ canvas, userEvent, globals }) => {
    const locale = localeOf(globals);
    await userEvent.tab();
    await expect(canvas.getByRole("link", { name: textOf(globals).reportFooterLink })).toHaveFocus();
    await userEvent.tab();
    await expect(canvas.getByRole("link", { name: t(locale, "footer.cityTerms", { city }) })).toHaveFocus();
    await userEvent.tab();
    await expect(canvas.getByRole("radio", { name: t(locale, "theme.device") })).toHaveFocus();
    await userEvent.tab();
    const target = otherLocale(globals);
    await expect(canvas.getByRole("link", { name: new RegExp(t(locale, target === "es" ? "language.switchToEs" : "language.switchToEn")) })).toHaveFocus();
  },
};

export const ReportAt390: Story = { ...ReportWithCityTerms, decorators: [atWidth(390)] };
export const ReportAt320: Story = { ...ReportWithCityTerms, decorators: [atWidth(320)] };
export const HomeAt320: Story = { ...Home, decorators: [atWidth(320)] };
