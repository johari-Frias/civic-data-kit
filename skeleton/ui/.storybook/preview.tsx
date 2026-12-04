import type { Decorator, Preview } from "@storybook/react-vite";
import "../src/fonts";
import { UiProvider } from "../src/provider";
import "./preview.css";

/** A fixed clock, so every relative time in every story reads the same on every run. */
const FIXED_NOW = new Date("2026-11-23T12:00:00Z");
const fixedClock = (): Date => FIXED_NOW;

/**
 * Sets the theme and language on the document, wraps the story in UiProvider, and gives the page the one heading and
 * the main landmark that a real screen has, so that axe checks a component the way it sits on a page.
 */
const withUi: Decorator = (Story, context) => {
  const theme = context.globals.theme === "dark" ? "dark" : "light";
  const locale = context.globals.locale === "es" ? "es" : "en";
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = locale;
  }
  return (
    <UiProvider locale={locale} now={fixedClock}>
      <main className="page-ground min-h-screen p-screen font-body text-text">
        <h1 className="sr-only">{context.title}</h1>
        <Story />
      </main>
    </UiProvider>
  );
};

const preview: Preview = {
  decorators: [withUi],
  initialGlobals: { theme: "light", locale: "en" },
  globalTypes: {
    theme: {
      description: "Colour theme",
      toolbar: { title: "Theme", icon: "circlehollow", items: ["light", "dark"], dynamicTitle: true },
    },
    locale: {
      description: "Language",
      toolbar: { title: "Language", icon: "globe", items: ["en", "es"], dynamicTitle: true },
    },
  },
  parameters: {
    layout: "fullscreen",
    a11y: {
      // Any violation fails the story test (V9). No rule is switched off.
      test: "error",
      options: { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] } },
    },
  },
};

export default preview;
