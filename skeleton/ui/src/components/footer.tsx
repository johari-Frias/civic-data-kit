"use client";
import type { ReactNode } from "react";
import { Link as AriaLink } from "react-aria-components";
import { useUi } from "../provider";
import { cx } from "./class-names";
import { LanguageSwitch, type LanguageSwitchProps } from "./language-switch";
import { TextLink } from "./text-link";
import { ThemeSwitch } from "./theme-switch";

export interface FooterLink {
  href: string;
  /** The link text, from the app's catalogue ("Open Inspection Finder", "How this works and where the data comes from"). */
  label: string;
  /**
   * The sentence the link ends, on the home page ("Checking a restaurant instead?"). With it, the link sits in running
   * text and is an underlined inline link (C36). Without it, the link stands alone at the 44 px target size.
   */
  lead?: string;
  /** True when the link points to the page it is on, such as the Method and sources link on that page: `aria-current="page"`. */
  current?: boolean;
}

export interface FooterProps {
  /** The one link of design.md 6.11: on home, to the other app; on a report, to the method and sources page. */
  link: FooterLink;
  /** The city's own disclaimer, shown unchanged, and its terms of use (requirement 24.2, N22). */
  cityTerms?: { city: string; disclaimer?: string; termsHref?: string };
  /** The language pill, off the home page only (N20); on home it sits in the top bar. */
  languageSwitch?: LanguageSwitchProps;
}

/** A footer link that stands alone on its line: underlined as designed, and 44 px high, because it is not in a sentence (C36). */
const STANDALONE_LINK =
  "inline-flex min-h-chip cursor-pointer items-center type-link leading-normal text-link underline data-hovered:text-link-hover";

/**
 * The footer text at the end of every page (design.md 6.11, N22): the disclaimer and one link, then the city's
 * disclaimer introduced by "The city wrote:" and its terms of use, then the theme switch and, off the home page, the
 * language switch. No footer bar.
 */
export function Footer({ link, cityTerms, languageSwitch }: FooterProps): ReactNode {
  const ui = useUi();
  return (
    // As the reference HTML: on Home (the link ends a sentence) the footer lines up with the page; elsewhere it sits 4 px in.
    <footer className={cx("mt-auto flex flex-col gap-1.5 font-body text-text", link.lead === undefined && "px-1")}>
      <p className="text-small text-text-muted">{ui.t("footer.disclaimer")}</p>
      {link.lead !== undefined ? (
        <p className="type-link font-normal leading-normal text-text-muted">
          {link.lead}{" "}
          <TextLink kind="inline" href={link.href}>
            {link.label}
          </TextLink>
        </p>
      ) : (
        <p>
          <AriaLink href={link.href} className={STANDALONE_LINK} {...(link.current === true ? { "aria-current": "page" as const } : {})}>
            {link.label}
          </AriaLink>
        </p>
      )}
      {cityTerms?.disclaimer !== undefined && cityTerms.disclaimer !== "" && (
        <p className="text-small text-text-muted">{ui.t("footer.cityDisclaimer", { disclaimer: cityTerms.disclaimer })}</p>
      )}
      {cityTerms?.termsHref !== undefined && (
        <p>
          <AriaLink href={cityTerms.termsHref} className={STANDALONE_LINK}>
            {ui.t("footer.cityTerms", { city: cityTerms.city })}
          </AriaLink>
        </p>
      )}
      {/* Controls never print (N19). */}
      <div className="mt-2.5 flex flex-wrap items-end justify-between gap-4 print:hidden">
        <ThemeSwitch />
        {languageSwitch !== undefined && <LanguageSwitch {...languageSwitch} />}
      </div>
    </footer>
  );
}
