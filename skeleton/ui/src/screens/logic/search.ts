/**
 * Search on Home (kit-ui design.md "Home screen"): the timing constants, the notices of a search, `latestOnly`, and
 * the search of the Home screen, which the screen renders and the tests drive without a browser.
 *
 * - Suggestions: once the trimmed text has at least 3 characters and 300 ms pass without a change, the driver is
 *   asked for at most 8 places. Only the answer for the latest text is shown (requirement 6.4, property KU10).
 * - Results: submitting asks for at most 20 places and shows them with the notices of the datasets that were searched
 *   (requirements 6.6, 6.7, 6.8, 16.1, 17.2).
 * - A refused or failed call shows the unavailable state; the text input and the button keep working (requirement 6.9).
 *
 * Nothing here writes a log, and the search text never enters an address (requirement 29.4).
 */
import type { DataDriver, DatasetState, PlaceHit } from "@civic-data-kit/adapters";
import type { App, Place } from "@civic-data-kit/core";
import type { NoticeProps } from "../../components/notice";
import type { SuggestionState } from "../../logic/suggestions";
import { reportHref } from "../address";

/** Suggestions start at this many characters of trimmed text. */
export const SUGGEST_MIN_CHARS = 3;
/** Suggestions are asked for once the text has not changed for this long. */
export const SUGGEST_DELAY_MS = 300;
/** The most suggestions shown: the five and a half visible rows of N11, and a little more to scroll. */
export const SUGGEST_LIMIT = 8;
/** The most places in the results list (S1). */
export const RESULTS_LIMIT = 20;

/**
 * A notice of a search: the stale and snapshot notices of N16, and "searched in part" with the datasets that were
 * not searched in full (read from a snapshot of listed places only, or not read at all).
 */
export type SearchNotice = Extract<NoticeProps, { kind: "stale" | "snapshot" }> | { kind: "partial"; datasetKeys: string[] };

export type SearchView =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; hits: PlaceHit[]; notices: SearchNotice[]; searchedInFull: boolean }
  | { status: "unavailable" };

const time = (iso: string): number => Date.parse(iso);
const oldest = <T>(items: readonly T[], at: (item: T) => string): T | undefined =>
  items.reduce<T | undefined>((best, item) => (best === undefined || time(at(item)) < time(at(best)) ? item : best), undefined);

/**
 * The notices of a search, from its dataset states (one per dataset of the app, as the driver gives them):
 * - `snapshot` when any dataset was read from a snapshot, with the earliest snapshot date;
 * - `stale` when any dataset is stale, with the times of the oldest stale dataset (the city's last update when known);
 * - `partial` naming every dataset with `covered: false`.
 *
 * `searchedInFull` is true exactly when there was at least one dataset and every one was covered. Only then may an
 * empty result say that no records were found (requirements 6.7, 6.8). The driver gives no dataset states when the
 * text cleans to nothing, so nothing was searched and nothing is claimed.
 */
export function searchNotices(datasets: readonly DatasetState[]): { notices: SearchNotice[]; searchedInFull: boolean } {
  const notices: SearchNotice[] = [];
  const snapshot = oldest(
    datasets.filter((d): d is DatasetState & { snapshotTakenAt: string } => d.read === "snapshot" && d.snapshotTakenAt !== undefined),
    (d) => d.snapshotTakenAt,
  );
  if (snapshot !== undefined) notices.push({ kind: "snapshot", snapshotTakenAt: snapshot.snapshotTakenAt });
  // The driver sets loadedAt on every dataset it read; a dataset it did not read is never stale.
  const stale = oldest(
    datasets.filter((d): d is DatasetState & { loadedAt: string } => d.stale && d.loadedAt !== undefined),
    (d) => d.sourceUpdatedAt ?? d.loadedAt,
  );
  if (stale !== undefined) notices.push(stale.sourceUpdatedAt === undefined ? { kind: "stale", loadedAt: stale.loadedAt } : { kind: "stale", sourceUpdatedAt: stale.sourceUpdatedAt, loadedAt: stale.loadedAt });
  const partial = datasets.filter((d) => !d.covered).map((d) => d.datasetKey);
  if (partial.length > 0) notices.push({ kind: "partial", datasetKeys: partial });
  return { notices, searchedInFull: datasets.length > 0 && partial.length === 0 };
}

/**
 * Hands each call a ticket and accepts only the answer to the newest one, so a slow answer never replaces a newer one
 * (property KU10). `accept` gives the value for the newest ticket and undefined for any older one.
 */
export function latestOnly<T>(): { begin(): number; accept(ticket: number, value: T): T | undefined } {
  let latest = 0;
  return {
    begin: () => {
      latest += 1;
      return latest;
    },
    accept: (ticket, value) => (ticket === latest ? value : undefined),
  };
}

/** What Home shows of the search: the suggestions of the search box and the results list. */
export interface HomeSearchState {
  cityKey: string;
  suggestions: SuggestionState;
  results: SearchView;
}

export interface HomeSearchOptions {
  driver: DataDriver;
  app: App;
  cityKey: string;
}

/** The search of the Home screen. Its state is replaced, never changed, so a screen can subscribe to it. */
export interface HomeSearch {
  getState(): HomeSearchState;
  subscribe(listener: () => void): () => void;
  /** Chooses another city: the suggestions and results of the previous one are dropped. */
  setCity(cityKey: string): void;
  /** The text in the search box changed. */
  type(text: string): void;
  /** The search was submitted with this text. */
  submit(text: string): void;
  /** The report address of a place shown in the suggestions or the results, with its hit's match (requirement 6.5). */
  hrefFor(place: Place): string | undefined;
  /** Stops a pending suggestion request and ignores every answer still on its way. The search can be used again. */
  stop(): void;
}

const length = (text: string): number => [...text].length;

export function createHomeSearch({ driver, app, cityKey }: HomeSearchOptions): HomeSearch {
  let state: HomeSearchState = { cityKey, suggestions: { status: "idle" }, results: { status: "idle" } };
  /** The hits behind the suggestions and the results, for their match. */
  let suggestionHits: PlaceHit[] = [];
  let resultHits: PlaceHit[] = [];
  const listeners = new Set<() => void>();
  const suggestTickets = latestOnly<HomeSearchState["suggestions"]>();
  const resultTickets = latestOnly<SearchView>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const set = (next: Partial<HomeSearchState>): void => {
    state = { ...state, ...next };
    for (const listener of [...listeners]) listener();
  };
  const cancelTimer = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  const suggest = async (ticket: number, city: string, text: string): Promise<void> => {
    let next: SuggestionState;
    let hits: PlaceHit[] = [];
    try {
      const result = await driver.search({ city, app, text, limit: SUGGEST_LIMIT });
      if (!result.ok) next = { status: "unavailable" };
      else {
        hits = result.value.hits.slice(0, SUGGEST_LIMIT);
        // "No match" when every dataset was searched in full, or when the text cleans to nothing, so that no place can
        // match it (the driver then searches no dataset). Otherwise suggestions are unavailable, and the submitted
        // search names the sources that could not be searched.
        const nothingToSearch = result.value.datasets.length === 0;
        next = hits.length === 0 && !nothingToSearch && !searchNotices(result.value.datasets).searchedInFull ? { status: "unavailable" } : { status: "ready", places: hits.map((h) => h.place) };
      }
    } catch {
      next = { status: "unavailable" };
    }
    const accepted = suggestTickets.accept(ticket, next);
    if (accepted === undefined) return;
    suggestionHits = hits;
    set({ suggestions: accepted });
  };

  const search = async (ticket: number, city: string, text: string): Promise<void> => {
    let next: SearchView;
    try {
      const result = await driver.search({ city, app, text, limit: RESULTS_LIMIT });
      next = result.ok ? { status: "ready", hits: result.value.hits.slice(0, RESULTS_LIMIT), ...searchNotices(result.value.datasets) } : { status: "unavailable" };
    } catch {
      next = { status: "unavailable" };
    }
    const accepted = resultTickets.accept(ticket, next);
    if (accepted === undefined) return;
    resultHits = accepted.status === "ready" ? accepted.hits : [];
    set({ results: accepted });
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setCity(next) {
      if (next === state.cityKey) return;
      cancelTimer();
      suggestTickets.begin();
      resultTickets.begin();
      suggestionHits = [];
      resultHits = [];
      set({ cityKey: next, suggestions: { status: "idle" }, results: { status: "idle" } });
    },
    type(text) {
      cancelTimer();
      // A new ticket for every change, so an answer for an earlier text is ignored even while this one waits.
      const ticket = suggestTickets.begin();
      const trimmed = text.trim();
      if (length(trimmed) < SUGGEST_MIN_CHARS) {
        suggestionHits = [];
        if (state.suggestions.status !== "idle") set({ suggestions: { status: "idle" } });
        return;
      }
      if (state.suggestions.status !== "loading") set({ suggestions: { status: "loading" } });
      const city = state.cityKey;
      timer = setTimeout(() => {
        timer = undefined;
        void suggest(ticket, city, trimmed);
      }, SUGGEST_DELAY_MS);
    },
    submit(text) {
      const trimmed = text.trim();
      const ticket = resultTickets.begin();
      if (trimmed === "") {
        resultHits = [];
        set({ results: { status: "idle" } });
        return;
      }
      set({ results: { status: "loading" } });
      void search(ticket, state.cityKey, trimmed);
    },
    hrefFor(place) {
      const hit = [...suggestionHits, ...resultHits].find((h) => h.place.placeId === place.placeId);
      if (hit === undefined) return undefined;
      return reportHref(hit.match === undefined ? { city: state.cityKey, placeId: hit.place.placeId } : { city: state.cityKey, placeId: hit.place.placeId, match: hit.match });
    },
    stop() {
      cancelTimer();
      suggestTickets.begin();
      resultTickets.begin();
      if (state.suggestions.status === "loading") set({ suggestions: { status: "idle" } });
      if (state.results.status === "loading") set({ results: { status: "idle" } });
    },
  };
}
