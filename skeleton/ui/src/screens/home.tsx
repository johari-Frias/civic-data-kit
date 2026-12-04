"use client";
/**
 * The Home screen (kit-ui design.md "Home screen", docs/design.md 7.1): the top bar, the home drawing, the app's
 * headline and one-line explanation, the search card, the results list (S1), the link to Method and sources, and the
 * footer with the chosen city's disclaimer and terms. The chosen city is the one `?city=` names when it is a city of
 * the app, and otherwise the first by name (requirement 6.2). Choosing another city writes it to `?city=`.
 *
 * Search runs on the page's driver through `createHomeSearch` (`logic/search.ts`): suggestions after 3 characters and
 * 300 ms, only the latest answer shown, and the results with their notices on submit.
 */
import type { Place } from "@civic-data-kit/core";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { BuildingOutline } from "../components/building-outline";
import { cx } from "../components/class-names";
import { ErrorState } from "../components/error-state";
import { Notice } from "../components/notice";
import { SearchCard } from "../components/search-card";
import { TextLink } from "../components/text-link";
import type { PlaceKind } from "../logic/suggestions";
import { FORMAT_LOCALE } from "../messages/keys";
import { useUi } from "../provider";
import { reportHref } from "./address";
import { checkAppWording, type AppMessages } from "./app-messages";
import { checkAppConfig, type AppConfig } from "./config";
import { useCities, useDriver, type CityBundleJson } from "./data";
import { datasetName } from "./logic/datasets";
import { createHomeSearch, type SearchView } from "./logic/search";
import { AppShell, METHOD_PATH, SAVED_PATH, type ShellCity } from "./shell";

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
  const driver = useDriver(bundles, config);
  const cities = useMemo<ShellCity[]>(
    () => live.map(({ city }) => ({ key: city.key, name: city.name, terms: city.terms })).sort((a, b) => a.name.localeCompare(b.name, "en")),
    [live],
  );
  // The server renders the first city; the address's ?city= is read in the browser (kit-ui K3).
  const [city, setCity] = useState<ShellCity | undefined>(cities[0]);
  useEffect(() => setCity(chooseCity(cities, window.location.search)), [cities]);

  const search = useMemo(() => createHomeSearch({ driver, app: config.app, cityKey: cities[0]?.key ?? "" }), [driver, config.app, cities]);
  const state = useSyncExternalStore(search.subscribe, search.getState, search.getState);
  useEffect(() => () => search.stop(), [search]);
  useEffect(() => {
    if (city !== undefined) search.setCity(city.key);
  }, [city, search]);
  const submitted = useRef("");

  const changeCity = (key: string): void => {
    const next = cities.find((c) => c.key === key);
    if (next === undefined) return;
    setCity(next);
    // Only the city key enters the address, never the search text (requirement 29.4).
    window.history.replaceState(window.history.state, "", `?city=${encodeURIComponent(next.key)}`);
  };
  const choose = (place: Place): void => {
    const href = search.hrefFor(place);
    if (href !== undefined) window.location.assign(href);
  };
  const submit = (text: string): void => {
    submitted.current = text;
    search.submit(text);
  };
  const nameOf = (datasetKey: string): string => {
    const found = live.find((c) => c.city.key === state.cityKey);
    const mapping = found?.mappings.find((m) => m.datasetKey === datasetKey);
    return found === undefined || mapping === undefined ? datasetKey : datasetName(messages, found.city, mapping, ui.locale);
  };

  return (
    <AppShell variant="home" config={config} messages={messages} path="/" {...(city === undefined ? {} : { city })} showCityTerms>
      <BuildingOutline variant="home" />
      <div className="flex flex-col gap-2.5">
        <h1 className="font-heading text-headline text-text">{messages.home.headline}</h1>
        <p className="font-body text-intro text-text-muted">{messages.home.intro}</p>
      </div>
      {city !== undefined && (
        <SearchCard
          cities={cities.map((c) => ({ key: c.key, name: c.name }))}
          cityKey={city.key}
          onCityChange={changeCity}
          label={messages.home.searchLabel}
          placeholder={messages.home.searchPlaceholder}
          submitLabel={messages.home.searchSubmit}
          placeKind={config.search.placeKind}
          suggestions={state.suggestions}
          onTextChange={search.type}
          onChoose={choose}
          onSubmit={submit}
        />
      )}
      <HomeResults
        view={state.results}
        cityKey={state.cityKey}
        heading={messages.home.resultsHeading}
        placeKind={config.search.placeKind}
        datasetName={nameOf}
        onRetry={() => {
          // "Try again" leaves the page with the error card: focus moves to the main content so it is not lost (WCAG 2.4.3).
          document.getElementById("main")?.focus();
          search.submit(submitted.current);
        }}
      />
      <div className="flex flex-col">
        <TextLink kind="action" href={METHOD_PATH}>
          {ui.t("screen.methodLink")}
        </TextLink>
        {/* The places saved in this browser (kit-ui requirement 12.3). */}
        <TextLink kind="action" href={SAVED_PATH}>
          {ui.t("screen.saved.link")}
        </TextLink>
      </div>
    </AppShell>
  );
}

export interface HomeResultsProps {
  view: SearchView;
  /** The city the results were searched in, for the report addresses. */
  cityKey: string;
  /** The app's heading, for example "Buildings that match". */
  heading: string;
  placeKind: PlaceKind;
  /** The name of a dataset of the city, for the sentence about sources searched in part. */
  datasetName(datasetKey: string): string;
  onRetry(): void;
}

/** The name and the second line of a result: a business's trade name and address, or an address and its locality. */
function resultLines(place: Place): { name: string; detail?: string } {
  if (place.kind === "business" && place.tradeName !== undefined) return { name: place.tradeName, detail: place.address };
  return place.locality === undefined ? { name: place.address } : { name: place.address, detail: place.locality };
}

/**
 * The results list of a submitted search (S1): the app's heading, the stale and snapshot notices, then one card with a
 * row per place, each linking to its report address. With no place found, the card says that no place matches and
 * gives the fixed empty-state sentence only when every dataset was searched in full; otherwise it names the sources
 * that could not be searched in full and never says that nothing was found (requirements 6.6, 6.7, 6.8). The heading
 * takes focus when the results arrive, so a screen reader hears them.
 */
export function HomeResults(props: HomeResultsProps): ReactNode {
  const ui = useUi();
  const loading = ui.t(props.placeKind === "business" ? "search.loading.business" : "search.loading.building");
  // A live region that is always on the page, so a screen reader hears the loading message when a search starts
  // (WCAG 4.1.3, kit-ui requirement 21.1). A region added with its text already inside is often not read.
  return (
    <>
      <p role="status" className="sr-only">
        {props.view.status === "loading" ? loading : ""}
      </p>
      <HomeResultsBody {...props} />
    </>
  );
}

function HomeResultsBody({ view, cityKey, heading, placeKind, datasetName: nameOf, onRetry }: HomeResultsProps): ReactNode {
  const ui = useUi();
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (view.status === "ready") headingRef.current?.focus();
  }, [view]);
  switch (view.status) {
    case "idle":
      return null;
    case "loading":
      return <p className="pl-1 font-body text-body text-text-muted">{ui.t(placeKind === "business" ? "search.loading.business" : "search.loading.building")}</p>;
    case "unavailable":
      return <ErrorState onRetry={onRetry} />;
    case "ready":
      break;
  }
  const partial = view.notices.flatMap((n) => (n.kind === "partial" ? n.datasetKeys : []));
  const partialText = partial.length === 0 ? undefined : ui.t("screen.results.partial", { datasets: new Intl.ListFormat(FORMAT_LOCALE[ui.locale], { type: "conjunction" }).format(partial.map(nameOf)) });
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <h2 id={headingId} ref={headingRef} tabIndex={-1} className="pl-1 font-heading text-section text-text">
        {heading}
      </h2>
      {view.notices.map((notice) =>
        notice.kind === "snapshot" ? (
          <Notice key="snapshot" kind="snapshot" snapshotTakenAt={notice.snapshotTakenAt} />
        ) : notice.kind === "stale" ? (
          <Notice key="stale" kind="stale" sourceUpdatedAt={notice.sourceUpdatedAt} loadedAt={notice.loadedAt} />
        ) : null,
      )}
      <div className="flex flex-col rounded-card bg-card px-4 py-1.5 text-text">
        {partialText !== undefined && (
          <p className={cx("py-3 font-body text-body", view.hits.length > 0 && "border-b border-line")} data-partial="">
            {partialText}
          </p>
        )}
        {view.hits.length > 0 ? (
          <ul className="flex flex-col">
            {view.hits.map((hit) => {
              const lines = resultLines(hit.place);
              const href = reportHref(hit.match === undefined ? { city: cityKey, placeId: hit.place.placeId } : { city: cityKey, placeId: hit.place.placeId, match: hit.match });
              return (
                <li key={hit.place.placeId} className="flex flex-col gap-0.5 border-line pt-3 pb-1 not-first:border-t" data-place={hit.place.placeId}>
                  <p className="font-heading text-record [overflow-wrap:anywhere]">{lines.name}</p>
                  {lines.detail !== undefined && <p className="font-body text-meta text-text-muted [overflow-wrap:anywhere]">{lines.detail}</p>}
                  <TextLink kind="action" href={href}>
                    {ui.t("screen.results.seeReport")}
                    {/* The place's name, so each link can be told apart in a screen reader's list of links (WCAG 2.4.4). */}
                    <span className="sr-only"> {lines.name}</span>
                  </TextLink>
                </li>
              );
            })}
          </ul>
        ) : (
          partialText === undefined && (
            <div className="flex flex-col gap-1 py-3" data-no-match="">
              <p className="font-body text-body">{ui.t("screen.results.noMatch")}</p>
              {view.searchedInFull && <p className="font-body text-body">{ui.t("empty.none")}</p>}
            </div>
          )
        )}
      </div>
    </section>
  );
}
