/**
 * kit-ui task 5.1: the document and the shell as static markup (requirements 23.2, 24.3, 28.1, 28.2, 28.3).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import type { AppMessages } from "../../src/screens/app-messages";
import { FEATURE_SWITCHES, type AppConfig } from "../../src/screens/config";
import { KitDocument } from "../../src/screens/document";
import { AppShell, type AppShellProps, type ShellCity } from "../../src/screens/shell";
import { THEME_SCRIPT } from "../../src/theme/script";

const nycJson = JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "..", "..", "cities", "nyc", "city.json"), "utf8")) as ShellCity & { terms: { url: string; disclaimer: string } };
const nyc: ShellCity = { key: nycJson.key, name: nycJson.name, terms: nycJson.terms };

const switchesOff = Object.fromEntries(FEATURE_SWITCHES.map((s) => [s, false])) as AppConfig["switches"];
const config: AppConfig = {
  app: "lease-check",
  siteUrl: "https://main.d1fslx9m5womam.amplifyapp.com",
  otherAppUrl: "https://main.d2hc4syzeeboag.amplifyapp.com",
  switches: switchesOff,
  services: {},
  report: { parts: ["address", "summary", "records", "sources"] },
  search: { placeKind: "building" },
};
const messages: AppMessages = {
  appName: "Lease Check",
  description: "Look up a building's city records in plain words before you sign a lease.",
  otherApp: { prompt: "Checking a restaurant instead?", name: "Open Inspection Finder" },
  home: { headline: "See a building's bones before you sign.", intro: "Intro.", searchLabel: "Address", searchPlaceholder: "Start typing an address", searchSubmit: "Check building", resultsHeading: "Buildings that match" },
  report: { title: "Building check", sentence: { one: "{count} thing", other: "{count} things" }, supporting: "{month}", allHeading: "All records" },
  datasets: {},
};

function render(props: Partial<AppShellProps> = {}): string {
  return renderToStaticMarkup(
    <UiProvider locale="en">
      <AppShell variant="home" config={config} messages={messages} path="/" {...props}>
        <p>Content</p>
      </AppShell>
    </UiProvider>,
  );
}

/** HTML-escapes text the way React does in text content. */
const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");

describe("KitDocument", () => {
  it("writes the language, and the theme script in the head before anything else", () => {
    const html = renderToStaticMarkup(
      <KitDocument locale="en">
        <p>Page</p>
      </KitDocument>,
    );
    expect(html).toMatch(/^<html lang="en"><head><script>/);
    expect(html).toContain(`<head><script>${THEME_SCRIPT}</script></head><body>`);
    expect(html).toContain("<body><p>Page</p></body>");
  });
});

describe("AppShell", () => {
  it("has one main, with the skip link first", () => {
    for (const variant of ["home", "screen"] as const) {
      const html = render({ variant, title: "Building check", city: nyc });
      expect(html.match(/<main\b/g)?.length, variant).toBe(1);
      expect(html).toContain('<main id="main" tabindex="-1"');
      const firstLink = /<a\b[^>]*>/.exec(html)?.[0] ?? "";
      expect(firstLink, variant).toContain('href="#main"');
      expect(html.indexOf(en["screen.skip"])).toBeLessThan(html.indexOf("<header"));
      expect(html).toContain("<header");
      expect(html).toContain("<footer");
    }
  });

  it("ends every page with the fixed disclaimer", () => {
    for (const variant of ["home", "screen"] as const) {
      expect(render({ variant, title: "T" })).toContain(escaped(en["footer.disclaimer"]));
    }
  });

  it("links Home to the other app and every other screen to Method and sources", () => {
    const home = render();
    expect(home).toContain('href="https://main.d2hc4syzeeboag.amplifyapp.com"');
    expect(home).toContain(escaped(messages.otherApp.prompt));
    const screen = render({ variant: "screen", title: "Building check", city: nyc });
    expect(screen).toContain('href="/method/"');
    expect(screen).toContain(escaped(en["screen.methodLink"]));
    expect(screen).not.toContain("amplifyapp.com");
  });

  it("shows the city's disclaimer unchanged after \"The city wrote:\", and its terms link, where asked", () => {
    const html = render({ city: nyc, showCityTerms: true });
    expect(html).toContain(escaped(`The city wrote: ${nyc.terms.disclaimer}`));
    expect(html).toContain(`href="${nyc.terms.url}"`);
    expect(html).toContain(escaped(`${nyc.name}'s terms of use`));
    expect(render({ city: nyc })).not.toContain(escaped(nyc.terms.disclaimer));
  });

  it("renders no language switch while lang.es is off, and one while it is on", () => {
    for (const variant of ["home", "screen"] as const) {
      expect(render({ variant, title: "T" })).not.toMatch(/hreflang/i);
      const on = render({ variant, title: "T", path: "/report/", config: { ...config, switches: { ...switchesOff, "lang.es": true } } });
      expect(on).toContain('href="/es/report/"');
      expect(on).toMatch(/hreflang="es"/i);
    }
  });

  it("shows the theme switch in the footer of every page", () => {
    for (const variant of ["home", "screen"] as const) expect(render({ variant, title: "T" })).toContain(en["theme.label"]);
  });

  it("gives other screens a back link to Home with the city, the title as the one top-level heading, and share on reports", () => {
    const html = render({ variant: "screen", title: "Building check", city: nyc, onShare: () => undefined });
    expect(html).toContain('href="/?city=nyc"');
    expect(html).toContain(`aria-label="${en["screen.back"]}"`);
    expect(html.match(/<h1\b/g)?.length).toBe(1);
    expect(html).toContain(">Building check</h1>");
    expect(html).toContain(`aria-label="${en["screen.share"]}"`);
    expect(render({ variant: "screen", title: "T" })).not.toContain(en["screen.share"]);
  });

  it("shows the app name on Home and no back button", () => {
    const html = render();
    expect(html).toContain(">Lease Check</span>");
    expect(html).not.toContain(en["screen.back"]);
  });
});
