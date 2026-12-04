"use client";
import type { ReactNode } from "react";
import type { Locale } from "../messages/keys";
import { useUi } from "../provider";

export interface LanguageSwitchProps {
  /** The same page in the other language. */
  href: string;
  /** The other language: the one the link opens. */
  target: Locale;
}

/**
 * The language pill (design.md 6.3, N20): a 44 px pill on `card`, padding 0 by 16, `--text-link`. It shows the other
 * language's name in that language, marked with its `lang`, and links with `hreflang` (requirement 23.1).
 *
 * The accessible name starts with the visible name and goes on in the page's language: "Español Switch language to
 * Spanish". An `aria-label` with the page-language words alone would leave the visible text out of the name, which
 * WCAG 2.5.3 (label in name) does not allow (design.md "Decisions on the open questions").
 *
 * A plain link, because React Aria's `Link` does not pass `hreflang` on, and a language change loads the whole page.
 */
export function LanguageSwitch({ href, target }: LanguageSwitchProps): ReactNode {
  const ui = useUi();
  return (
    <a
      href={href}
      hrefLang={target}
      className="inline-flex min-h-chip shrink-0 items-center rounded-pill bg-card px-4 font-body type-link text-text no-underline hover:underline"
    >
      <span lang={target}>{ui.t(target === "es" ? "language.es" : "language.en")}</span>{" "}
      <span className="sr-only">{ui.t(target === "es" ? "language.switchToEs" : "language.switchToEn")}</span>
    </a>
  );
}
