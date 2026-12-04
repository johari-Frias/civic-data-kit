/**
 * Property KU10: the latest text wins (kit-ui design.md "Correctness properties", requirement 6.4).
 *
 * For any sequence of typed texts, pauses and answers, with the answers arriving in any order, the Home search shows
 * the suggestions of the latest text, the loading state while that text's answer is pending, and nothing while the
 * latest text is shorter than 3 characters. The driver is scripted: each search call waits until the test answers it,
 * and its answer (places, a search in part, a refused input, a thrown error, or nothing to search) is drawn by
 * fast-check. Timers are faked, so the 300 ms pause is exact.
 */
import type { DataDriver, DatasetState, PlaceHit, SearchInput, SearchResult } from "@civic-data-kit/adapters";
import { fail, ok, type Place, type Result } from "@civic-data-kit/core";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SuggestionState } from "../../src/logic/suggestions";
import { createHomeSearch, latestOnly, SUGGEST_DELAY_MS, SUGGEST_LIMIT, SUGGEST_MIN_CHARS } from "../../src/screens/logic/search";
import { RUNS } from "./report-arbitraries";

const CITY = "testcity";
const APP = "lease-check";

type Answer =
  | { kind: "hits"; count: number; covered: boolean }
  | { kind: "refused" }
  | { kind: "throws" }
  | { kind: "nothing-to-search" };

const answerArb: fc.Arbitrary<Answer> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ kind: fc.constant("hits" as const), count: fc.integer({ min: 0, max: 12 }), covered: fc.boolean() }) },
  { weight: 1, arbitrary: fc.constant({ kind: "refused" as const }) },
  { weight: 1, arbitrary: fc.constant({ kind: "throws" as const }) },
  { weight: 1, arbitrary: fc.constant({ kind: "nothing-to-search" as const }) },
);

/** Short and long texts, with spaces around them and characters outside ASCII, so the 3-character rule is exercised. */
const textArb = fc.oneof(
  fc.constantFrom("", "1", "12", "12 ", " 12 ", "MAI", "12 M", "  ab  ", "abc", "MAIN ST"),
  fc.string({ maxLength: 6 }),
  fc.string({ unit: "grapheme", maxLength: 5 }),
);

type Action = { op: "type"; text: string; pause: boolean } | { op: "answer"; pick: number };
const actionArb: fc.Arbitrary<Action> = fc.oneof(
  { weight: 3, arbitrary: fc.record({ op: fc.constant("type" as const), text: textArb, pause: fc.boolean() }) },
  { weight: 2, arbitrary: fc.record({ op: fc.constant("answer" as const), pick: fc.nat() }) },
);

interface Call {
  n: number;
  input: SearchInput;
  answer: Answer;
  settled: boolean;
  settle(): void;
}

function placeOf(call: number, i: number): Place {
  return { placeId: `${CITY}:addr:call-${call}-place-${i}`, city: CITY, kind: "building", address: `Call ${call} place ${i}`, normalisedAddress: `CALL ${call} PLACE ${i}` };
}

function datasetsOf(answer: Answer): DatasetState[] {
  if (answer.kind === "nothing-to-search") return [];
  const covered: DatasetState = { datasetKey: "things", read: "live", covered: true, loadedAt: "2026-12-04T10:00:00.000Z", stale: false, problems: [] };
  const missed: DatasetState = { datasetKey: "others", read: "none", covered: false, stale: false, problems: [] };
  return answer.kind === "hits" && !answer.covered ? [covered, missed] : [covered];
}

function resultOf(n: number, answer: Answer): Result<SearchResult> {
  if (answer.kind === "refused") return fail([{ path: "text", message: "refused" }]);
  const count = answer.kind === "hits" ? answer.count : 0;
  const hits: PlaceHit[] = Array.from({ length: count }, (_, i) => ({ place: placeOf(n, i) }));
  return ok({ hits, datasets: datasetsOf(answer) });
}

/** What the search box should show for an answered call. */
function shownFor(call: Call): SuggestionState {
  const { answer } = call;
  if (answer.kind === "refused" || answer.kind === "throws") return { status: "unavailable" };
  if (answer.kind === "nothing-to-search") return { status: "ready", places: [] };
  const places = Array.from({ length: Math.min(answer.count, SUGGEST_LIMIT) }, (_, i) => placeOf(call.n, i));
  if (places.length === 0 && !answer.covered) return { status: "unavailable" };
  return { status: "ready", places };
}

const longEnough = (text: string): boolean => [...text.trim()].length >= SUGGEST_MIN_CHARS;

/** Lets every answered call's continuation run. `setImmediate` is not faked. */
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

afterEach(() => {
  vi.useRealTimers();
});

describe("Property KU10: the latest text wins", () => {
  it("shows the suggestions of the latest text, or loading while it is pending, whatever order the answers arrive in", async () => {
    const seen = { outOfOrder: 0, readyShown: 0, staleAnswersIgnored: 0 };
    await fc.assert(
      fc.asyncProperty(fc.array(actionArb, { minLength: 1, maxLength: 24 }), fc.array(answerArb, { minLength: 1, maxLength: 24 }), fc.array(fc.nat(), { maxLength: 24 }), async (actions, answers, finalOrder) => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const calls: Call[] = [];
        const driver: DataDriver = {
          search(input) {
            const n = calls.length;
            const answer = answers[n % answers.length] as Answer;
            return new Promise<Result<SearchResult>>((resolve, reject) => {
              calls.push({
                n,
                input,
                answer,
                settled: false,
                settle() {
                  this.settled = true;
                  if (answer.kind === "throws") reject(new TypeError("scripted: the driver failed"));
                  else resolve(resultOf(n, answer));
                },
              });
            });
          },
          readPlace: () => Promise.reject(new Error("KU10 reads no place")),
        };
        const search = createHomeSearch({ driver, app: APP, cityKey: CITY });
        /** The latest typed text and the call its pause started, if any. */
        let latest: { text: string; call?: Call } | undefined;
        const expected = (): SuggestionState => {
          if (latest === undefined || !longEnough(latest.text)) return { status: "idle" };
          if (latest.call === undefined || !latest.call.settled) return { status: "loading" };
          return shownFor(latest.call);
        };
        const pause = (): void => {
          const before = calls.length;
          vi.advanceTimersByTime(SUGGEST_DELAY_MS - 1);
          expect(calls.length).toBe(before);
          vi.advanceTimersByTime(1);
          if (latest === undefined) return;
          if (!longEnough(latest.text) || latest.call !== undefined) {
            expect(calls.length).toBe(before);
            return;
          }
          // The pause after the latest text asks the driver for that text, trimmed, with at most 8 places.
          expect(calls.length).toBe(before + 1);
          const call = calls[before] as Call;
          expect(call.input).toEqual({ city: CITY, app: APP, text: latest.text.trim(), limit: SUGGEST_LIMIT });
          latest.call = call;
        };
        const answer = async (pick: number): Promise<void> => {
          const pending = calls.filter((c) => !c.settled);
          if (pending.length === 0) return;
          const call = pending[pick % pending.length] as Call;
          if (pending.some((c) => c.n < call.n)) seen.outOfOrder += 1;
          if (call !== latest?.call) seen.staleAnswersIgnored += 1;
          call.settle();
          await flush();
        };
        try {
          for (const action of actions) {
            if (action.op === "type") {
              search.type(action.text);
              latest = { text: action.text };
              if (action.pause) pause();
            } else await answer(action.pick);
            expect(search.getState().suggestions).toEqual(expected());
          }
          // The last pause, then every answer still on its way, in the drawn order.
          pause();
          expect(search.getState().suggestions).toEqual(expected());
          for (let i = 0; calls.some((c) => !c.settled); i += 1) {
            await answer(finalOrder[i] ?? 0);
            expect(search.getState().suggestions).toEqual(expected());
          }
          if (search.getState().suggestions.status === "ready") seen.readyShown += 1;
        } finally {
          search.stop();
          vi.useRealTimers();
        }
      }),
      RUNS,
    );
    // Each branch was taken: answers out of order, answers to an older text that were ignored, and shown suggestions.
    // The counts are random. Over 20 runs of 200 cases each the lowest counts seen were 13, 74 and 52, so each guard
    // sits well below its lowest count and fails only when a generator stops reaching its branch.
    expect(seen.outOfOrder).toBeGreaterThanOrEqual(5);
    expect(seen.staleAnswersIgnored).toBeGreaterThanOrEqual(30);
    expect(seen.readyShown).toBeGreaterThanOrEqual(20);
  }, 60_000);
});

describe("latestOnly", () => {
  it("accepts a value only for the newest ticket, for any order of tickets and answers", () => {
    fc.assert(
      fc.property(fc.array(fc.oneof(fc.constant({ op: "begin" as const }), fc.record({ op: fc.constant("accept" as const), pick: fc.nat(), value: fc.integer() })), { maxLength: 40 }), (steps) => {
        const tickets = latestOnly<number>();
        const issued: number[] = [];
        for (const step of steps) {
          if (step.op === "begin") {
            const ticket = tickets.begin();
            // Every ticket is new.
            expect(issued).not.toContain(ticket);
            issued.push(ticket);
            continue;
          }
          if (issued.length === 0) continue;
          const ticket = issued[step.pick % issued.length] as number;
          const newest = issued[issued.length - 1];
          expect(tickets.accept(ticket, step.value)).toBe(ticket === newest ? step.value : undefined);
        }
      }),
      RUNS,
    );
  });
});
