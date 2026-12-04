/**
 * kit-ui task 6.3 (the part built so far): the Home screen without its search card, rendered to static markup for both
 * apps with their real configuration, wording and city bundles (requirements 6.1, 6.2, 28.1, 28.2).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { loadAppBundles } from "../../server";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import { chooseCity, HomeScreen } from "../../src/screens/home";
import type { ShellCity } from "../../src/screens/shell";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");

const apps = [
  { name: "lease-check", config: leaseConfig, messages: leaseEn },
  { name: "inspection-finder", config: inspectionConfig, messages: inspectionEn },
] as const;

describe.each(apps)("HomeScreen for $name", ({ config, messages }) => {
  const bundles = loadAppBundles(config.app);
  const html = renderToStaticMarkup(
    <UiProvider locale="en">
      <HomeScreen config={config} messages={messages} bundles={bundles} />
    </UiProvider>,
  );
  type CityJson = { name: string; terms: { url: string; disclaimer: string } };
  const first = bundles.map((b) => b.city as CityJson).sort((a, b) => a.name.localeCompare(b.name, "en"))[0] as CityJson;

  it("shows the app name, the headline as the one top-level heading, and the intro", () => {
    expect(html).toContain(`>${escaped(messages.appName)}</span>`);
    expect(html.match(/<h1\b/g)?.length).toBe(1);
    expect(html).toContain(`${escaped(messages.home.headline)}</h1>`);
    expect(html).toContain(escaped(messages.home.intro));
  });

  it("draws the home building outline as decoration", () => {
    expect(html).toMatch(/<svg[^>]*viewBox="0 0 350 150"[^>]*aria-hidden="true"/);
  });

  it("links to Method and sources, and in the footer to the other app", () => {
    expect(html).toContain(`href="/method/"`);
    expect(html).toContain(escaped(en["screen.methodLink"]));
    expect(html).toContain(`href="${config.otherAppUrl}"`);
    expect(html).toContain(escaped(messages.otherApp.name));
  });

  it("ends with the fixed disclaimer, and the disclaimer and terms of the first city by name", () => {
    expect(html).toContain(escaped(en["footer.disclaimer"]));
    expect(html).toContain(escaped(`The city wrote: ${first.terms.disclaimer}`));
    expect(html).toContain(`href="${first.terms.url}"`);
  });

  it("has a skip link, a main and no language switch while lang.es is off", () => {
    expect(html).toContain('href="#main"');
    expect(html.match(/<main\b/g)?.length).toBe(1);
    expect(html).not.toMatch(/hreflang/i);
  });

  it("fails clearly for an invalid configuration, so the build fails", () => {
    expect(() =>
      renderToStaticMarkup(
        <UiProvider locale="en">
          <HomeScreen config={{ ...config, siteUrl: "http://insecure.example" }} messages={messages} bundles={bundles} />
        </UiProvider>,
      ),
    ).toThrow("siteUrl: must be an absolute https URL");
  });
});

describe("chooseCity", () => {
  const cities: ShellCity[] = [
    { key: "chicago", name: "Chicago", terms: { url: "https://a.example", disclaimer: "A" } },
    { key: "nyc", name: "New York City", terms: { url: "https://b.example", disclaimer: "B" } },
  ];
  it("takes the city ?city= names when it is one of the app's", () => {
    expect(chooseCity(cities, "?city=nyc")?.key).toBe("nyc");
    expect(chooseCity(cities, "city=nyc&x=1")?.key).toBe("nyc");
  });
  it("takes the first city otherwise", () => {
    for (const search of ["", "?city=boston", "?city=", "?other=nyc"]) expect(chooseCity(cities, search)?.key).toBe("chicago");
    expect(chooseCity([], "?city=nyc")).toBeUndefined();
  });
});
