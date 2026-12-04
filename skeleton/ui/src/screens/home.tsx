"use client";
/**
 * The Home screen (kit-ui design.md "Home screen", docs/design.md 7.1): the top bar, the home drawing, the app's
 * headline and one-line explanation, the link to Method and sources, and the footer with the chosen city's
 * disclaimer and terms. The chosen city is the one `?city=` names when it is a city of the app, and otherwise the
 * first by name (requirement 6.2).
 *
 * The search card (city picker, search box with suggestions, results list) joins this screen with the rest of kit-ui
 * task 6.3, once the design-system search card (design-system task 10) is in place.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BuildingOutline } from "../components/building-outline";
import { TextLink } from "../components/text-link";
import { useUi } from "../provider";
import { checkAppWording, type AppMessages } from "./app-messages";
import { checkAppConfig, type AppConfig } from "./config";
import { useCities, type CityBundleJson } from "./data";
import { AppShell, METHOD_PATH, type ShellCity } from "./shell";

export interface HomeScreenProps {
  config: AppConfig;
  messages: AppMessages;
  bundles: readonly CityBundleJson[];
}

/** The app's cities by name, and the one `?city=` chooses, or the first. */
export function chooseCity(cities: readonly ShellCity[], search: string): ShellCity | undefined {
  const wanted = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("city");
  return cities.find((c) => c.key === wanted) ?? cities[0];
}

export function HomeScreen({ config: rawConfig, messages: rawMessages, bundles }: HomeScreenProps): ReactNode {
  const ui = useUi();
  // Checked while `next build` prerenders the page, so an invalid configuration or wording fails the build.
  const config = useMemo(() => checkAppConfig(rawConfig), [rawConfig]);
  const messages = useMemo(() => checkAppWording(config, rawMessages), [config, rawMessages]);
  const live = useCities(bundles);
  const cities = useMemo<ShellCity[]>(
    () => live.map(({ city }) => ({ key: city.key, name: city.name, terms: city.terms })).sort((a, b) => a.name.localeCompare(b.name, "en")),
    [live],
  );
  // The server renders the first city; the address's ?city= is read in the browser (kit-ui K3).
  const [city, setCity] = useState<ShellCity | undefined>(cities[0]);
  useEffect(() => setCity(chooseCity(cities, window.location.search)), [cities]);

  return (
    <AppShell variant="home" config={config} messages={messages} path="/" {...(city === undefined ? {} : { city })} showCityTerms>
      <BuildingOutline variant="home" />
      <div className="flex flex-col gap-2.5">
        <h1 className="font-heading text-headline text-text">{messages.home.headline}</h1>
        <p className="font-body text-intro text-text-muted">{messages.home.intro}</p>
      </div>
      <TextLink kind="action" href={METHOD_PATH}>
        {ui.t("screen.methodLink")}
      </TextLink>
    </AppShell>
  );
}
