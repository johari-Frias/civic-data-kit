"use client";
import type { Place } from "@civic-data-kit/core";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { ComboBox, ComboBoxStateContext, Input, Label, ListBox, ListBoxItem, Popover } from "react-aria-components";
import { suggestionMessage, suggestionText, type PlaceKind, type SuggestionState } from "../logic/suggestions";
import { useUi } from "../provider";
import { cx } from "./class-names";
import { LISTBOX_CLASS, OPTION_CLASS, POPOVER_CLASS, STATUS_ROW_CLASS } from "./list-popover";
import { PAGE_COLUMN_ATTRIBUTE } from "./page";
/** The most characters the input accepts: the length the adapters search on (requirement 9.6). */
export const SEARCH_MAX_LENGTH = 100;
export interface SearchBoxProps {
  /** App text: the field's label ("Address") and placeholder ("Start typing an address"). */
  label: string;
  placeholder: string;
  placeKind: PlaceKind;
  suggestions: SuggestionState;
  /** Called with the text each time the user changes it. Kit-ui debounces and searches. */
  onTextChange(text: string): void;
  onChoose(place: Place): void;
  /** The form field name. The typed text is always the field's value, so a form can submit it. */
  name?: string;
}
/**
 * The address or business field of the search card (requirements 9.2 to 9.6), on React Aria `ComboBox`. The app gives
 * the suggestions, so the combo box does not filter them. Focus stays in the input while the list is open; Down Arrow
 * and Up Arrow move through the suggestions, Enter chooses one and Escape closes the list (V21). Enter with no
 * suggestion under the keyboard submits the surrounding form, so the field works when suggestions are unavailable.
 */
export function SearchBox({ label, placeholder, placeKind, suggestions, onTextChange, onChoose, name }: SearchBoxProps): ReactNode {
  const ui = useUi();
  const places = suggestions.status === "ready" ? suggestions.places : [];
  const message = suggestionMessage(suggestions, placeKind);
  const messageText = message === undefined ? "" : ui.t(message.key, message.count === undefined ? {} : { count: message.count });
  /** The text the combo box writes into the input after a choice: it is not typing, so it is not reported. */
  const chosenText = useRef<string | undefined>(undefined);
  /** True after the user closed the list or chose a suggestion, until they type again. */
  const dismissed = useRef(false);
  /**
   * The list is rendered here, inside the field, instead of at the end of the body, so it stays inside the page's
   * landmarks (axe `region`). Positioned out of the flow, so it adds no gap to the field.
   */
  const [listHost, setListHost] = useState<HTMLDivElement | null>(null);
  return (
    <ComboBox
      items={places}
      allowsCustomValue
      // the list opens for the states that have a status row; when idle and empty, the combo box closes it
      allowsEmptyCollection={suggestions.status !== "idle"}
      name={name}
      onInputChange={(text) => {
        if (chosenText.current !== undefined && text === chosenText.current) {
          chosenText.current = undefined;
          return;
        }
        chosenText.current = undefined;
        dismissed.current = false;
        onTextChange(text);
      }}
      onChange={(key) => {
        if (key === null) return;
        const place = places.find((p) => p.placeId === String(key));
        if (place === undefined) return;
        chosenText.current = suggestionText(place);
        dismissed.current = true;
        onChoose(place);
      }}
      className="relative flex flex-col gap-1.5"
    >
      <Label className="pl-1 font-body text-small font-bold text-text">{label}</Label>
      <SearchInput placeholder={placeholder} suggestions={suggestions} dismissed={dismissed} />
      <div ref={setListHost} className="absolute top-0 left-0" data-suggestion-host="" />
      {/* containerPadding 0: in its host, React Aria otherwise shifts the list 12 px right of the field */}
      <Popover offset={4} containerPadding={0} className={POPOVER_CLASS} {...(listHost === null ? {} : { UNSTABLE_portalContainer: listHost })}>
        <ListBox
          // five and a half two-line options (about 64 px each for an address and its locality, or a name and its address)
          className={cx(LISTBOX_CLASS, "max-h-88")}
          renderEmptyState={() => (messageText === "" ? null : <p className={STATUS_ROW_CLASS}>{messageText}</p>)}
        >
          {(place: Place) => (
            <ListBoxItem id={place.placeId} textValue={suggestionText(place)} className={cx(OPTION_CLASS, "flex-col justify-center")}>
              {place.kind === "business" && place.tradeName !== undefined ? (
                <>
                  <span className="font-heading type-card text-text">{place.tradeName}</span>
                  <span className="text-small text-text-muted">{place.address}</span>
                </>
              ) : (
                <>
                  <span className="text-intro font-medium text-text">{place.address}</span>
                  {place.locality !== undefined && <span className="text-small text-text-muted">{place.locality}</span>}
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
      {/* the polite live region of requirement 9.4: "3 suggestions", or the state's wording */}
      <p role="status" className="sr-only">
        {messageText}
      </p>
    </ComboBox>
  );
}
interface SearchInputProps {
  placeholder: string;
  suggestions: SuggestionState;
  dismissed: RefObject<boolean>;
}
/** The input, inside the combo box so it can read the combo box's state. */
function SearchInput({ placeholder, suggestions, dismissed }: SearchInputProps): ReactNode {
  const state = useContext(ComboBoxStateContext);
  const inputRef = useRef<HTMLInputElement>(null);
  const isOpen = state?.isOpen ?? false;
  // While the list is open, React Aria's combo box hides everything outside the input and the list with aria-hidden,
  // which hid the page's heading, skip link and footer links while they stayed focusable (axe aria-hidden-focus and
  // page-has-heading-one). The list is not modal (V21), so the page column stays readable: it is marked as a top
  // layer, which React Aria keeps visible, for as long as the list is open. This runs before the combo box's own
  // effect, which hides the page when the list opens.
  useLayoutEffect(() => {
    const column = isOpen ? inputRef.current?.closest<HTMLElement>(`[${PAGE_COLUMN_ATTRIBUTE}]`) : null;
    if (column == null) return;
    column.setAttribute("data-react-aria-top-layer", "");
    return () => column.removeAttribute("data-react-aria-top-layer");
  }, [isOpen]);
  // Suggestions arrive after the text that asked for them. Open the list when they do, while the user is in the
  // field and has not closed the list since typing.
  useEffect(() => {
    if (state === null || suggestions.status === "idle" || dismissed.current) return;
    if (state.isFocused && !state.isOpen && state.inputValue.trim() !== "") state.open(null, "input");
    // only a change of suggestions opens the list; the state object changes on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestions]);
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === "Escape") dismissed.current = true;
    if (e.key !== "Enter" || state === null) return;
    if (state.isOpen && state.selectionManager.focusedKey != null) return; // the combo box chooses the suggestion
    if (state.isOpen) {
      // the combo box keeps an open list's Enter from submitting the form, so submit it here
      dismissed.current = true;
      e.currentTarget.form?.requestSubmit();
    }
  };
  return (
    <Input
      ref={inputRef}
      placeholder={placeholder}
      maxLength={SEARCH_MAX_LENGTH}
      onKeyDown={onKeyDown}
      className="h-input w-full rounded-input border-2 border-input-border bg-input-bg px-4 font-body text-intro text-text"
    />
  );
}
