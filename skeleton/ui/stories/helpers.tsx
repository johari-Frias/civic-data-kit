import type { Decorator } from "@storybook/react-vite";
import type { Locale } from "../src/messages/keys";
import { appText } from "./data";

/** The story's language, from the toolbar or the story project (`context.globals.locale`). */
export function localeOf(globals: Record<string, unknown>): Locale {
  return globals.locale === "es" ? "es" : "en";
}

/** The app text a story passes in props, in the story's language, so Spanish stories show no English. */
export function textOf(globals: Record<string, unknown>): (typeof appText)[Locale] {
  return appText[localeOf(globals)];
}

/** The other language: the one a language switch on this page opens. */
export function otherLocale(globals: Record<string, unknown>): Locale {
  return localeOf(globals) === "es" ? "en" : "es";
}

/**
 * Draws the story in a column of a fixed width, padding included, like a phone of that width (requirement 25.4:
 * the longest strings at 390 and at 320 CSS pixels).
 */
export function atWidth(px: 390 | 320): Decorator {
  return (Story) => (
    <div className={px === 390 ? "w-[390px] max-w-full" : "w-[320px] max-w-full"} data-width={px}>
      <Story />
    </div>
  );
}
