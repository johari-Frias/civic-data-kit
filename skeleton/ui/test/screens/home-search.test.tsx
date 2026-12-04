/**
 * kit-ui task 6.3: the search of the Home screen, on a live driver built on the adapters' fake portals (requirements
 * 6.3 to 6.9, 16.1, 17.2, 29.4). The test city has two Lease Check datasets: `things` on the fake Socrata portal and
 * `others` on the fake CKAN portal, both serving the same table. A portal is "down" when its requests fail. The Home
 * screen renders the state of `createHomeSearch`, so the tests drive it and render the search card and the results
 * list to static markup. Timers are faked, so the 300 ms pause is exact. Every value is test data; nothing uses the
 * network.
 */
import { createLiveDriver, memorySnapshotStore, parseLiveCity, type AdapterContext, type DatasetState, type LiveCity } from "@civic-data-kit/adapters";
import type { Place } from "@civic-data-kit/core";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { fakeCkan, fakeSocrata, FAKE_SOURCES, type FakePortal, type LogicalTable } from "../../../adapters/test/fake-portals";
import { TEST_CITY_JSON, TEST_CITY_KEY, TEST_TABLE_COLUMNS, testMappingJson } from "../../../adapters/test/test-city";
import { SearchCard } from "../../src/components/search-card";
import type { SuggestionState } from "../../src/logic/suggestions";
import { t } from "../../src/messages/format";
import { UiProvider } from "../../src/provider";
import { parseReportQuery, reportHref } from "../../src/screens/address";
import { appDriver } from "../../src/screens/data";
import { HomeResults } from "../../src/screens/home";
import { datasetName } from "../../src/screens/logic/datasets";
import {
  createHomeSearch,
  RESULTS_LIMIT,
  searchNotices,
  SUGGEST_DELAY_MS,
  SUGGEST_LIMIT,
  type HomeSearch,
  type HomeSearchState,
  type SearchView,
} from "../../src/screens/logic/search";

const APP = "lease-check" as const;
const quiet: AdapterContext = { sleep: async () => undefined, random: () => 0 };

/** Test data: a row of the test table. */
const row = (n: number, house: string, street: string, placeId: string | null) => ({
  rec_id: `R${n}`,
  place_id: placeId,
  house,
  street,
  boro: "BROOKLYN",
  zip: "11201",
  event_date: "2026-03-02T10:00:00",
  status: "OPEN",
  cat: "LEAK",
  descr: "fake: generated record text.",
});

/** `12 MAIN ST` and `14 MAIN ST` have place IDs; `20 OAK AVE` has none, so it is an `addr:` place. */
const TABLE: LogicalTable = {
  timezone: TEST_CITY_JSON.timezone,
  columns: TEST_TABLE_COLUMNS.filter((c) => c.name !== "owner_name"),
  rows: [row(1, "12", "MAIN ST", "P1"), row(2, "14", "MAIN ST", "P2"), row(3, "20", "OAK AVE", null)],
};

const othersMapping = { ...testMappingJson({ datasetKey: "others", source: FAKE_SOURCES.ckan }), kind: "complaint" };
const parsed = parseLiveCity(TEST_CITY_JSON, [testMappingJson(), othersMapping]);
if (!parsed.ok) throw new Error(`the test city does not parse: ${JSON.stringify(parsed.problems)}`);
const CITY: LiveCity = parsed.value;

interface Portals {
  socrata: FakePortal;
  ckan: FakePortal;
  search: HomeSearch;
  driver: ReturnType<typeof appDriver>;
}

/** The two fake portals, each up or down, a live driver over them as the Home screen builds it, and the search. */
function setUp(up: { socrata: boolean; ckan: boolean } = { socrata: true, ckan: true }): Portals {
  const socrata = fakeSocrata({ table: TABLE });
  const ckan = fakeCkan({ table: TABLE });
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.hostname === FAKE_SOURCES.socrata.domain) {
      if (up.socrata) return socrata.fetch(input, init);
    } else if (url.hostname === new URL(FAKE_SOURCES.ckan.baseUrl).hostname) {
      if (up.ckan) return ckan.fetch(input, init);
    } else throw new Error(`a request to an unexpected host: ${url.hostname}`);
    throw new TypeError("fake: the portal does not respond");
  }) as typeof globalThis.fetch;
  const driver = appDriver(createLiveDriver({ cities: [CITY], snapshots: memorySnapshotStore([]), adapters: { ...quiet, fetch } }), { app: APP });
  const search = createHomeSearch({ driver, app: APP, cityKey: TEST_CITY_KEY });
  return { socrata, ckan, search, driver };
}

/** Resolves with the state once `done` holds for it. */
function until(search: HomeSearch, done: (state: HomeSearchState) => boolean): Promise<HomeSearchState> {
  return new Promise((resolve) => {
    if (done(search.getState())) {
      resolve(search.getState());
      return;
    }
    const off = search.subscribe(() => {
      const state = search.getState();
      if (!done(state)) return;
      off();
      resolve(state);
    });
  });
}

/** Types the text, waits the pause and the answer, and gives the suggestions shown. */
async function suggest(search: HomeSearch, text: string): Promise<SuggestionState> {
  search.type(text);
  await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS);
  return (await until(search, (s) => s.suggestions.status !== "loading")).suggestions;
}

/** Submits the text and gives the results. */
async function submit(search: HomeSearch, text: string): Promise<SearchView> {
  search.submit(text);
  return (await until(search, (s) => s.results.status !== "loading")).results;
}

const addressesOf = (suggestions: SuggestionState): string[] => (suggestions.status === "ready" ? suggestions.places.map((p) => p.address) : []);
const placesOf = (suggestions: SuggestionState): Place[] => (suggestions.status === "ready" ? suggestions.places : []);
const searchRequests = (portal: FakePortal): number => portal.requests.filter((r) => r.kind === "socrata:search" || r.kind === "ckan:search").length;

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
const en = (key: Parameters<typeof t>[1], values: Parameters<typeof t>[2] = {}): string => t("en", key, values);
const nameOf = (datasetKey: string): string => {
  const mapping = CITY.mappings.find((m) => m.datasetKey === datasetKey);
  return mapping === undefined ? datasetKey : datasetName(leaseEn, CITY.city, mapping, "en");
};

function resultsMarkup(view: SearchView): string {
  return renderToStaticMarkup(
    <UiProvider locale="en">
      <HomeResults view={view} cityKey={TEST_CITY_KEY} heading={leaseEn.home.resultsHeading} placeKind="building" datasetName={nameOf} onRetry={() => undefined} />
    </UiProvider>,
  );
}

function cardMarkup(suggestions: SuggestionState): string {
  return renderToStaticMarkup(
    <UiProvider locale="en">
      <SearchCard
        cities={[{ key: TEST_CITY_KEY, name: CITY.city.name }]}
        cityKey={TEST_CITY_KEY}
        onCityChange={() => undefined}
        label={leaseEn.home.searchLabel}
        placeholder={leaseEn.home.searchPlaceholder}
        submitLabel={leaseEn.home.searchSubmit}
        placeKind={leaseConfig.search.placeKind}
        suggestions={suggestions}
        onTextChange={() => undefined}
        onChoose={() => undefined}
        onSubmit={() => undefined}
      />
    </UiProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("suggestions (requirements 6.3 and 6.4)", () => {
  it("asks nothing for fewer than 3 characters, and asks once the text has 3 and 300 ms pass", async () => {
    const { socrata, ckan, search } = setUp();
    for (const text of ["", "M", "MA", "  MA  "]) {
      search.type(text);
      expect(search.getState().suggestions).toEqual({ status: "idle" });
    }
    await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS * 3);
    expect(socrata.requests).toEqual([]);
    expect(ckan.requests).toEqual([]);

    search.type("MAI");
    expect(search.getState().suggestions).toEqual({ status: "loading" });
    await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS - 1);
    expect(socrata.requests).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    const shown = (await until(search, (s) => s.suggestions.status !== "loading")).suggestions;
    expect(addressesOf(shown)).toEqual(["12 MAIN ST", "14 MAIN ST"]);
    expect(searchRequests(socrata)).toBe(1);
    expect(searchRequests(ckan)).toBe(1);
  });

  it("asks only for the text typed last when the user keeps typing within 300 ms", async () => {
    const { socrata, search } = setUp();
    search.type("MAI");
    await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS - 50);
    search.type("12 MAIN");
    await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS - 50);
    expect(socrata.requests).toEqual([]);
    const shown = await suggest(search, "12 MAIN S");
    expect(addressesOf(shown)).toEqual(["12 MAIN ST"]);
    expect(searchRequests(socrata)).toBe(1);
  });

  it("asks the portals for at most 8 places, and says when nothing matches a search made in full", async () => {
    const { socrata, search } = setUp();
    expect(addressesOf(await suggest(search, "MAIN"))).toEqual(["12 MAIN ST", "14 MAIN ST"]);
    const request = socrata.requests.find((r) => r.kind === "socrata:search");
    expect(request?.url.searchParams.get("$limit")).toBe(String(SUGGEST_LIMIT));
    expect(await suggest(search, "99 ELM")).toEqual({ status: "ready", places: [] });
  });
});

describe("a chosen suggestion's report address (requirement 6.5)", () => {
  it("is the place's report address, and the report reads that place", async () => {
    const { search, driver } = setUp();
    const [place] = placesOf(await suggest(search, "12 MAIN"));
    expect(place?.placeId).toBe(`${TEST_CITY_KEY}:pid:P1`);
    const href = search.hrefFor(place as Place);
    expect(href).toBe(reportHref({ city: TEST_CITY_KEY, placeId: `${TEST_CITY_KEY}:pid:P1` }));
    const target = parseReportQuery((href as string).slice((href as string).indexOf("?")), APP);
    expect(target).toEqual({ city: TEST_CITY_KEY, placeId: `${TEST_CITY_KEY}:pid:P1` });
    const report = await driver.readPlace({ ...(target as NonNullable<typeof target>), app: APP });
    expect(report.ok && report.value.place?.address).toBe("12 MAIN ST");
  });

  it("carries the match of an addr: place, so the report reads its rows in each dataset", async () => {
    const { search, driver } = setUp();
    const [place] = placesOf(await suggest(search, "20 OAK"));
    expect(place?.placeId.startsWith(`${TEST_CITY_KEY}:addr:`)).toBe(true);
    const href = search.hrefFor(place as Place) as string;
    expect(href).toContain("&m=");
    const target = parseReportQuery(href.slice(href.indexOf("?")), APP);
    expect(Object.keys(target?.match ?? {}).sort()).toEqual(["others", "things"]);
    const report = await driver.readPlace({ ...(target as NonNullable<typeof target>), app: APP });
    if (!report.ok) throw new Error(JSON.stringify(report.problems));
    expect(report.value.place?.address).toBe("20 OAK AVE");
    expect(report.value.records.map((r) => r.datasetKey).sort()).toEqual(["others", "things"]);
  });

  it("never puts the search text in the address (requirement 29.4)", async () => {
    const { search } = setUp();
    const [place] = placesOf(await suggest(search, "14 MAIN"));
    const href = search.hrefFor(place as Place) as string;
    expect([...new URLSearchParams(href.slice(href.indexOf("?") + 1)).keys()]).toEqual(["city", "place"]);
    expect(href).not.toMatch(/MAIN/i);
  });

  it("is unknown for a place the search did not show", () => {
    const { search } = setUp();
    expect(search.hrefFor({ placeId: `${TEST_CITY_KEY}:pid:P9`, city: TEST_CITY_KEY, kind: "building", address: "9 ELM ST", normalisedAddress: "9 ELM ST" })).toBeUndefined();
  });
});

describe("results (requirements 6.6, 6.7 and 6.8)", () => {
  it("lists the places of a submitted search, at most 20, each linking to its report address", async () => {
    const { socrata, search } = setUp();
    const view = await submit(search, "MAIN");
    if (view.status !== "ready") throw new Error(`results are ${view.status}`);
    expect(view.searchedInFull).toBe(true);
    expect(view.hits.map((h) => h.place.address)).toEqual(["12 MAIN ST", "14 MAIN ST"]);
    expect(socrata.requests.find((r) => r.kind === "socrata:search")?.url.searchParams.get("$limit")).toBe(String(RESULTS_LIMIT));
    const html = resultsMarkup(view);
    expect(html).toContain(`>${escaped(leaseEn.home.resultsHeading)}</h2>`);
    for (const hit of view.hits) {
      expect(html).toContain(escaped(hit.place.address));
      expect(html).toContain(`href="${escaped(search.hrefFor(hit.place) as string)}"`);
    }
    expect(html.match(new RegExp(escaped(en("screen.results.seeReport")), "g"))?.length).toBe(2);
    expect(html).not.toContain(escaped(en("empty.none")));
  });

  it("says no place matches, with the fixed sentence, when every dataset was searched in full", async () => {
    const { search } = setUp();
    const view = await submit(search, "99 ELM");
    expect(view).toMatchObject({ status: "ready", hits: [], searchedInFull: true, notices: [] });
    const html = resultsMarkup(view);
    expect(html).toContain(escaped(en("screen.results.noMatch")));
    expect(html).toContain(escaped(en("empty.none")));
    expect(html).not.toContain("data-partial");
  });

  it("names the sources searched in part, and never says that nothing was found, when a portal does not answer", async () => {
    const { search } = setUp({ socrata: true, ckan: false });
    const view = await submit(search, "99 ELM");
    expect(view).toMatchObject({ status: "ready", hits: [], searchedInFull: false, notices: [{ kind: "partial", datasetKeys: ["others"] }] });
    const html = resultsMarkup(view);
    expect(html).toContain(escaped(en("screen.results.partial", { datasets: nameOf("others") })));
    expect(html).not.toContain(escaped(en("empty.none")));
    expect(html).not.toContain(escaped(en("screen.results.noMatch")));
  });

  it("shows the places found and names the sources searched in part", async () => {
    const { search } = setUp({ socrata: true, ckan: false });
    const view = await submit(search, "MAIN");
    if (view.status !== "ready") throw new Error(`results are ${view.status}`);
    expect(view.hits.map((h) => h.place.address)).toEqual(["12 MAIN ST", "14 MAIN ST"]);
    const html = resultsMarkup(view);
    expect(html).toContain(escaped(en("screen.results.partial", { datasets: nameOf("others") })));
    expect(html).not.toContain(escaped(en("empty.none")));
  });
});

describe("while suggestions are unavailable (requirement 6.9)", () => {
  it("keeps the text input and the button working when no portal answers", async () => {
    const { search } = setUp({ socrata: false, ckan: false });
    const shown = await suggest(search, "MAIN");
    expect(shown).toEqual({ status: "unavailable" });

    const card = cardMarkup(shown);
    expect(card).toContain(escaped(en("search.unavailable")));
    const input = card.match(/<input\b[^>]*>/)?.[0] ?? "";
    expect(input).toContain('name="text"');
    expect(input).not.toMatch(/\bdisabled\b|aria-disabled="true"|readonly/i);
    const button = card.match(/<button\b[^>]*type="submit"[^>]*>/)?.[0] ?? "";
    expect(button).not.toBe("");
    expect(button).not.toMatch(/\bdisabled\b|aria-disabled="true"/);

    // The button still searches: the results name both sources, and never say that nothing was found.
    const view = await submit(search, "MAIN");
    expect(view).toMatchObject({ status: "ready", hits: [], searchedInFull: false, notices: [{ kind: "partial", datasetKeys: ["others", "things"] }] });
    expect(resultsMarkup(view)).not.toContain(escaped(en("empty.none")));
  });

  it("shows unavailable for text the driver refuses, then suggests again for the next text", async () => {
    const { search } = setUp();
    expect(await suggest(search, "MAIN".repeat(300))).toEqual({ status: "unavailable" });
    expect(await submit(search, "MAIN".repeat(300))).toEqual({ status: "unavailable" });
    expect(addressesOf(await suggest(search, "MAIN"))).toEqual(["12 MAIN ST", "14 MAIN ST"]);
    expect((await submit(search, "MAIN")).status).toBe("ready");
  });

  it("offers Try again when the submitted search fails", () => {
    const html = resultsMarkup({ status: "unavailable" });
    expect(html).toContain(escaped(en("error.retry")));
    expect(html).not.toContain(escaped(en("empty.none")));
  });
});

describe("choosing another city", () => {
  it("drops the previous city's suggestions and results", async () => {
    const { search } = setUp();
    await suggest(search, "MAIN");
    await submit(search, "MAIN");
    search.setCity("elsewhere");
    expect(search.getState()).toEqual({ cityKey: "elsewhere", suggestions: { status: "idle" }, results: { status: "idle" } });
  });
});

describe("searchNotices (requirements 6.7, 6.8, 16.1 and 17.2)", () => {
  const live = (key: string, extra: Partial<DatasetState> = {}): DatasetState => ({ datasetKey: key, read: "live", covered: true, loadedAt: "2026-12-04T10:00:00.000Z", stale: false, problems: [], ...extra });

  it("is searched in full with no notice when every dataset was read live and is fresh", () => {
    expect(searchNotices([live("things"), live("others")])).toEqual({ notices: [], searchedInFull: true });
  });

  it("is not searched in full when no dataset was searched", () => {
    expect(searchNotices([])).toEqual({ notices: [], searchedInFull: false });
  });

  it("gives the earliest snapshot date, the oldest stale dataset and every dataset searched in part", () => {
    const result = searchNotices([
      live("a", { read: "snapshot", covered: false, snapshotTakenAt: "2026-11-20T06:00:00.000Z", loadedAt: "2026-11-20T06:00:00.000Z", stale: true, sourceUpdatedAt: "2026-11-19T06:00:00.000Z" }),
      live("b", { read: "snapshot", covered: true, snapshotTakenAt: "2026-11-10T06:00:00.000Z", loadedAt: "2026-11-10T06:00:00.000Z", stale: true }),
      { datasetKey: "c", read: "none", covered: false, stale: false, problems: [] },
      live("d"),
    ]);
    expect(result.searchedInFull).toBe(false);
    expect(result.notices).toEqual([
      { kind: "snapshot", snapshotTakenAt: "2026-11-10T06:00:00.000Z" },
      { kind: "stale", loadedAt: "2026-11-10T06:00:00.000Z" },
      { kind: "partial", datasetKeys: ["a", "c"] },
    ]);
  });

  it("shows the snapshot and stale notices above the results (S1)", () => {
    const html = resultsMarkup({
      status: "ready",
      hits: [],
      searchedInFull: true,
      notices: [
        { kind: "snapshot", snapshotTakenAt: "2026-11-10T06:00:00.000Z" },
        { kind: "stale", loadedAt: "2026-11-10T06:00:00.000Z" },
      ],
    });
    const at = (text: string): number => html.indexOf(escaped(text));
    expect(at(en("notice.snapshot.title"))).toBeGreaterThan(-1);
    expect(at(en("notice.stale.title"))).toBeGreaterThan(-1);
    expect(at(en("notice.snapshot.title"))).toBeLessThan(at(en("screen.results.noMatch")));
    expect(at(en("notice.stale.title"))).toBeLessThan(at(en("screen.results.noMatch")));
  });
});
