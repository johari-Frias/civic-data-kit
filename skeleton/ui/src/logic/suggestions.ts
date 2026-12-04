import type { Place } from "@civic-data-kit/core";
import type { MessageKey } from "../messages/keys";
/** What the app knows about the suggestions for the text typed so far (design.md "Search card"). */
export type SuggestionState =
  | { status: "idle" }
  | { status: "loading" }
  /** An empty list is "no match". */
  | { status: "ready"; places: Place[] }
  | { status: "unavailable" };
export type PlaceKind = "building" | "business";
/** The catalogue message for a suggestion state: the status row in the list, and the text of the polite live region. */
export type SuggestionMessage = { key: MessageKey; count?: number } | undefined;
/**
 * The wording of each state of N11 and requirement 9.4. Idle says nothing. A ready list with places says how many
 * there are ("3 suggestions"); an empty ready list is "no match"; loading and unavailable have their own wording, by
 * place kind where N11 gives one.
 */
export function suggestionMessage(state: SuggestionState, kind: PlaceKind): SuggestionMessage {
  switch (state.status) {
    case "idle":
      return undefined;
    case "loading":
      return { key: kind === "business" ? "search.loading.business" : "search.loading.building" };
    case "unavailable":
      return { key: "search.unavailable" };
    case "ready":
      if (state.places.length === 0) return { key: kind === "business" ? "search.noMatch.business" : "search.noMatch.building" };
      return { key: "search.count", count: state.places.length };
  }
}
/** The text a suggestion puts in the input when it is chosen: the trade name of a business, otherwise the address. */
export function suggestionText(place: Place): string {
  return place.kind === "business" && place.tradeName !== undefined ? place.tradeName : place.address;
}
