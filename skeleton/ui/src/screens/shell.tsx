"use client";
/**
 * The shell of every screen (kit-ui design.md "Shell"): the design-system page, a skip link to the main content (S9),
 * the top bar, the notices, `<main id="main">` and the footer. Home's top bar holds the app mark; every other screen's
 * holds a back button to Home, the screen title and, on reports, the share button (design.md 6.3).
 */
import { useEffect, useState, type ReactNode } from "react";
import { AppMark } from "../components/app-mark";
import { Footer, type FooterLink } from "../components/footer";
import { IconButton } from "../components/icon-button";
import { LanguageSwitch } from "../components/language-switch";
import { Notice } from "../components/notice";
import { Page } from "../components/page";
import type { Locale } from "../messages/keys";
import { useUi } from "../provider";
import type { AppMessages } from "./app-messages";
import { isOn, type AppConfig } from "./config";
import { useOnline } from "./data";

/** The Method and sources page of the static export. */
export const METHOD_PATH = "/method/";
/** The Saved page of the static export (kit-ui requirement 12.3). */
export const SAVED_PATH = "/saved/";

/** The chosen city's own disclaimer and terms, shown unchanged in the footer (requirement 28.2). */
export interface ShellCity {
  key: string;
  name: string;
  terms: { url: string; disclaimer: string };
}

export interface AppShellProps {
  /** `home`: the app mark and Home spacing. `screen`: back, title and report spacing, for every other screen. */
  variant: "home" | "screen";
  config: AppConfig;
  messages: AppMessages;
  /** The path of this page in the static export, such as "/" or "/report/", for the language switch. */
  path: string;
  /** The screen title in the top bar, as the page's one top-level heading. Every screen but Home has one. */
  title?: string;
  /**
   * False when another heading on the page is its one top-level heading, as the address card is on a report with a
   * place (design-system design.md 6.5): the title is then shown as text in the top bar. True by default.
   */
  titleIsHeading?: boolean;
  /** The city of the page: the back button returns to Home with it, and the footer shows its disclaimer and terms. */
  city?: ShellCity;
  /** Shows the city's disclaimer and terms in the footer: Home, reports and Glossary (requirement 28.2). */
  showCityTerms?: boolean;
  /** Reports only: the share button. */
  onShare?: () => void;
  /** Notices of the screen, above its first card. The offline notice is added here on every screen. */
  notices?: ReactNode;
  /** False on a printed report, whose print layout prints the disclaimer and the city's terms itself (N19). True by default. */
  printFooter?: boolean;
  children: ReactNode;
}

/** The same page in the other language (kit-ui open question 2, decided: Spanish pages under /es/). */
function otherLanguage(locale: Locale, path: string): { href: string; target: Locale } {
  return locale === "en" ? { href: `/es${path}`, target: "es" } : { href: path.replace(/^\/es(?=\/)/, ""), target: "en" };
}

/** The other-language link with the page's query string, read after hydration, so the same report opens. */
function useLanguageHref(locale: Locale, path: string): { href: string; target: Locale } {
  const base = otherLanguage(locale, path);
  const [search, setSearch] = useState("");
  useEffect(() => setSearch(window.location.search), []);
  return { href: `${base.href}${search}`, target: base.target };
}

const SKIP_LINK =
  "sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-10 focus:inline-flex focus:min-h-chip focus:items-center focus:rounded-pill focus:bg-card focus:px-4 focus:type-link focus:text-text";

export function AppShell({ variant, config, messages, path, title, titleIsHeading = true, city, showCityTerms = false, onShare, notices, printFooter = true, children }: AppShellProps): ReactNode {
  const ui = useUi();
  const online = useOnline();
  const language = useLanguageHref(ui.locale, path);
  const languageOn = isOn(config, "lang.es");
  const link: FooterLink =
    variant === "home" ? { lead: messages.otherApp.prompt, label: messages.otherApp.name, href: config.otherAppUrl } : { label: ui.t("screen.methodLink"), href: METHOD_PATH, current: path === METHOD_PATH };
  const cityTerms = showCityTerms && city !== undefined ? { city: city.name, disclaimer: city.terms.disclaimer, termsHref: city.terms.url } : undefined;

  return (
    <Page variant={variant === "home" ? "home" : "report"}>
      <a href="#main" className={SKIP_LINK}>
        {ui.t("screen.skip")}
      </a>
      {/* The top bar holds controls only (back, share, language), so it never prints (N19). */}
      <header className="flex min-h-chip items-center justify-between gap-3 print:hidden">
        {variant === "home" ? (
          <>
            <AppMark appName={messages.appName} />
            {languageOn && <LanguageSwitch href={language.href} target={language.target} />}
          </>
        ) : (
          <>
            <IconButton icon="arrow-left" label={ui.t("screen.back")} href={city === undefined ? "/" : `/?city=${encodeURIComponent(city.key)}`} />
            {title !== undefined &&
              (titleIsHeading ? (
                <h1 className="min-w-0 flex-1 text-center font-heading text-screen-title text-text">{title}</h1>
              ) : (
                <p className="min-w-0 flex-1 text-center font-heading text-screen-title text-text">{title}</p>
              ))}
            {onShare !== undefined ? <IconButton icon="share" label={ui.t("screen.share")} onPress={onShare} /> : <span className="size-chip shrink-0" aria-hidden="true" />}
          </>
        )}
      </header>
      {/* The notices sit in a polite live region that is always on the page, so a notice that appears later (offline,
          saved copy, out of date, "Link copied.") is announced (design-system requirement 10.5, WCAG 4.1.3). A region
          added with its text already inside is often not read. While empty it takes no space. */}
      <div aria-live="polite" className={!online || notices !== undefined ? "flex flex-col gap-3" : "sr-only"}>
        {!online && <Notice kind="offline" />}
        {notices}
      </div>
      {/* tabIndex -1 lets the skip link move focus here in every browser; main is never in the Tab order. */}
      <main id="main" tabIndex={-1} className="flex flex-col gap-[inherit]">
        {children}
      </main>
      <div className={printFooter ? "contents" : "contents print:hidden"}>
        <Footer link={link} {...(cityTerms === undefined ? {} : { cityTerms })} {...(variant !== "home" && languageOn ? { languageSwitch: language } : {})} />
      </div>
    </Page>
  );
}
