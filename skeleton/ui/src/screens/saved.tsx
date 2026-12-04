"use client";
/**
 * The Saved screen (kit-ui design.md "Saved places", S5, requirement 12): the report top bar with the title "Saved
 * places", then one card with a row per place saved in this browser, newest first. Each row: the address (or a
 * business's trade name, with its address below), the city's name, "Saved {date}", "See the report" to its report
 * address, and a 44 px "Remove" button. With nothing saved, a card says so and how to save a place (12.4). When the
 * browser's storage cannot be read, or holds a value that fails the checks, a card says that saving is not available
 * and nothing is written (12.5). The list is read in the browser after hydration, so the static page holds no place.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Button as AriaButton } from "react-aria-components";
import { Card } from "../components/card";
import { TextLink } from "../components/text-link";
import { useUi } from "../provider";
import { reportHref } from "./address";
import { checkAppWording, type AppMessages } from "./app-messages";
import { checkAppConfig, type AppConfig } from "./config";
import { useCities, type CityBundleJson } from "./data";
import { chooseCity } from "./home";
import { browserStorage, readSaved, toggleSaved, type SavedPlace } from "./logic/saved-store";
import { AppShell, SAVED_PATH, type ShellCity } from "./shell";

export interface SavedScreenProps {
  config: AppConfig;
  messages: AppMessages;
  bundles: readonly CityBundleJson[];
}

/** What the screen shows: nothing until storage is read, then the places, or the unavailable state. */
export type SavedPhase = { kind: "reading" } | { kind: "ready"; places: SavedPlace[] } | { kind: "unavailable" };

const ROW_NAME = "font-heading text-record text-text [overflow-wrap:anywhere]";
const ROW_META = "font-body text-meta text-text-muted [overflow-wrap:anywhere]";
const REMOVE =
  "inline-flex min-h-chip cursor-pointer items-center self-start type-link text-link data-hovered:text-link-hover data-hovered:underline";

/** The saved places as the screen lists them, for a phase. Exported for the tests, which render it to markup. */
export function SavedList({ phase, cityNames, onRemove }: { phase: SavedPhase; cityNames: ReadonlyMap<string, string>; onRemove: (place: SavedPlace) => void }): ReactNode {
  const ui = useUi();
  const listId = useId();
  if (phase.kind === "reading") return null;
  if (phase.kind === "unavailable") {
    return (
      <Card padding={20} data-saved-state="unavailable">
        <p role="status" className="font-body text-body text-text">
          {ui.t("notice.savingUnavailable")}
        </p>
      </Card>
    );
  }
  if (phase.places.length === 0) {
    return (
      <Card padding={20} data-saved-state="empty">
        <p className="font-body text-body text-text">{ui.t("screen.saved.empty")}</p>
      </Card>
    );
  }
  return (
    <div className="flex flex-col rounded-card bg-card px-4 py-1.5 text-text" data-saved-state="list">
      <ul id={listId} className="flex flex-col">
        {phase.places.map((place) => {
          const name = place.tradeName ?? place.address;
          const target = place.match === undefined ? { city: place.city, placeId: place.placeId } : { city: place.city, placeId: place.placeId, match: place.match };
          return (
            <li key={`${place.city}:${place.placeId}`} className="flex flex-col gap-0.5 border-line pt-3 pb-1 not-first:border-t" data-saved={place.placeId}>
              <h2 className={ROW_NAME}>{name}</h2>
              {place.tradeName !== undefined && <p className={ROW_META}>{place.address}</p>}
              <p className={ROW_META}>{cityNames.get(place.city) ?? place.city}</p>
              <p className="font-mono text-mono text-text-muted">
                <time dateTime={place.savedAt}>{ui.t("screen.saved.savedAt", { date: ui.dateTime(place.savedAt) })}</time>
              </p>
              <div className="flex flex-wrap gap-x-4">
                <TextLink kind="action" href={reportHref(target)}>
                  {ui.t("screen.results.seeReport")}
                  {/* The place's name, so each link can be told apart in a screen reader's list of links (WCAG 2.4.4). */}
                  <span className="sr-only"> {name}</span>
                </TextLink>
                <AriaButton onPress={() => onRemove(place)} className={REMOVE} data-action="remove">
                  {ui.t("screen.saved.remove")}
                  <span className="sr-only"> {name}</span>
                </AriaButton>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function SavedScreen({ config: rawConfig, messages: rawMessages, bundles }: SavedScreenProps): ReactNode {
  const ui = useUi();
  // Checked while `next build` prerenders the page, so an invalid configuration or wording fails the build.
  const config = useMemo(() => checkAppConfig(rawConfig), [rawConfig]);
  const messages = useMemo(() => checkAppWording(config, rawMessages), [config, rawMessages]);
  const live = useCities(bundles);
  const cities = useMemo<ShellCity[]>(() => live.map((c) => ({ key: c.city.key, name: c.city.name, terms: c.city.terms })), [live]);
  const cityNames = useMemo(() => new Map(cities.map((c) => [c.key, c.name])), [cities]);
  // The back button returns to Home with the city of the address's ?city=, read in the browser (kit-ui K3).
  const [city, setCity] = useState<ShellCity | undefined>(undefined);
  const [phase, setPhase] = useState<SavedPhase>({ kind: "reading" });
  // The row index a removal left focus at, so the next render can move focus to a row that is still there.
  const [focusAt, setFocusAt] = useState<number | undefined>(undefined);
  const list = useRef<HTMLDivElement>(null);
  const app = config.app;

  useEffect(() => {
    setCity(chooseCity(cities, window.location.search));
    const read = readSaved(browserStorage(), app);
    setPhase(read.ok ? { kind: "ready", places: read.places } : { kind: "unavailable" });
  }, [cities, app]);

  const remove = useCallback(
    (place: SavedPlace): void => {
      const rows = [...(list.current?.querySelectorAll("[data-saved]") ?? [])];
      const index = rows.findIndex((row) => row.getAttribute("data-saved") === place.placeId);
      const result = toggleSaved(browserStorage(), app, place);
      const read = result.ok ? readSaved(browserStorage(), app) : { ok: false as const };
      setPhase(read.ok ? { kind: "ready", places: read.places } : { kind: "unavailable" });
      setFocusAt(Math.max(index, 0));
    },
    [app],
  );

  // The Remove button leaves the page with its row: focus moves to the report link of the row now in its place, or of
  // the row above it, and to the main content when none is left, so it is never lost.
  useEffect(() => {
    if (focusAt === undefined) return;
    setFocusAt(undefined);
    const links = [...(list.current?.querySelectorAll<HTMLElement>("[data-saved] a") ?? [])];
    const next = links[Math.min(focusAt, links.length - 1)];
    if (next !== undefined) next.focus();
    else document.getElementById("main")?.focus();
  }, [focusAt, phase]);

  return (
    <AppShell variant="screen" config={config} messages={messages} path={SAVED_PATH} title={ui.t("screen.saved.title")} {...(city === undefined ? {} : { city })}>
      <div ref={list} className="contents">
        <SavedList phase={phase} cityNames={cityNames} onRemove={remove} />
      </div>
      {/* A live region always on the page: when the list is empty, after the last place is removed or on arrival, a
          screen reader hears it (requirement 21.4, WCAG 4.1.3). */}
      <p role="status" className="sr-only">
        {phase.kind === "ready" && phase.places.length === 0 ? ui.t("screen.saved.empty") : ""}
      </p>
    </AppShell>
  );
}
