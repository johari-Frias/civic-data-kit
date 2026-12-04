"use client";
/**
 * The Glossary screen (kit-ui design.md "Glossary screen", S3; requirement 10): the report top bar with the title
 * "What the records mean"; the city picker on a card; then, per dataset of the chosen city with reviewed entries, the
 * dataset's name and a card with one row per entry: the plain explanation in the active language, then "The city's
 * standard wording for this type of record:" and the source text unchanged. When the city has no reviewed entry, one
 * card says so. The footer shows the chosen city's disclaimer and terms (requirement 28.2).
 */
import type { GlossaryEntry } from "@civic-data-kit/core";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Card } from "../components/card";
import { CityPicker } from "../components/city-picker";
import { useUi } from "../provider";
import { checkAppWording, type AppMessages } from "./app-messages";
import { checkAppConfig, type AppConfig } from "./config";
import { useCities, type CityBundleJson } from "./data";
import { chooseCity } from "./home";
import { glossaryView, type GlossaryDataset } from "./logic/glossary-view";
import { glossaryOf } from "./logic/report-view";
import { AppShell } from "./shell";

/** The Glossary page of the static export. */
export const GLOSSARY_PATH = "/glossary/";

export interface GlossaryScreenProps {
  config: AppConfig;
  messages: AppMessages;
  bundles: readonly CityBundleJson[];
}

const ROW = "flex flex-col gap-1.5 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0";

function GlossarySection({ dataset }: { dataset: GlossaryDataset }): ReactNode {
  const ui = useUi();
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3" data-dataset={dataset.datasetKey}>
      <h2 id={id} className="font-heading text-section text-text">
        {dataset.name}
      </h2>
      <Card padding={20}>
        <ul className="flex flex-col">
          {dataset.entries.map((entry) => (
            <li key={entry.category} className={ROW} data-category={entry.category}>
              <p className="font-body text-body text-text">{entry.plain}</p>
              <p className="font-body text-small font-bold text-text-muted">{ui.t("record.standardWording")}</p>
              <p className="font-body text-official text-text [overflow-wrap:anywhere]">{entry.sourceText}</p>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

export function GlossaryScreen({ config: rawConfig, messages: rawMessages, bundles }: GlossaryScreenProps): ReactNode {
  const ui = useUi();
  // Checked while `next build` prerenders the page, so an invalid configuration or wording fails the build.
  const config = useMemo(() => checkAppConfig(rawConfig), [rawConfig]);
  const messages = useMemo(() => checkAppWording(config, rawMessages), [config, rawMessages]);
  const live = useCities(bundles);
  const glossaries = useMemo(() => new Map<string, GlossaryEntry[]>(bundles.map((b) => [b.key, glossaryOf(b.glossary)])), [bundles]);
  const cities = useMemo(() => glossaryView(live, glossaries, { messages, locale: ui.locale }), [live, glossaries, messages, ui.locale]);
  // The server renders the first city by name; the address's ?city= is read in the browser (kit-ui K3).
  const [cityKey, setCityKey] = useState<string | undefined>(cities[0]?.key);
  useEffect(() => setCityKey(chooseCity(cities, window.location.search)?.key), [cities]);
  const city = cities.find((c) => c.key === cityKey) ?? cities[0];
  const changeCity = (key: string): void => {
    const next = cities.find((c) => c.key === key);
    if (next === undefined) return;
    setCityKey(next.key);
    // Only the city key enters the address (requirement 29.4).
    window.history.replaceState(window.history.state, "", `?city=${encodeURIComponent(next.key)}`);
  };

  return (
    <AppShell
      variant="screen"
      config={config}
      messages={messages}
      path={GLOSSARY_PATH}
      title={ui.t("screen.glossary.title")}
      {...(city === undefined ? {} : { city: { key: city.key, name: city.name, terms: city.terms } })}
      showCityTerms
    >
      {city !== undefined && (
        <>
          <Card padding={16}>
            <CityPicker cities={cities.map((c) => ({ key: c.key, name: c.name }))} cityKey={city.key} onCityChange={changeCity} />
          </Card>
          {city.datasets.length === 0 ? (
            <Card padding={20} data-glossary-empty="">
              <p className="font-body text-body text-text">{ui.t("screen.glossary.none", { city: city.name })}</p>
            </Card>
          ) : (
            city.datasets.map((dataset) => <GlossarySection key={dataset.datasetKey} dataset={dataset} />)
          )}
        </>
      )}
    </AppShell>
  );
}
