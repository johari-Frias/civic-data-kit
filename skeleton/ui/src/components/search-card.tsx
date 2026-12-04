"use client";
import type { Place } from "@civic-data-kit/core";
import type { FormEvent, ReactNode } from "react";
import type { PlaceKind, SuggestionState } from "../logic/suggestions";
import { Button } from "./button";
import { Card } from "./card";
import { CityPicker } from "./city-picker";
import { SearchBox } from "./search-box";
/** design.md "Search card". */
export interface SearchCardProps {
  cities: Array<{ key: string; name: string }>;
  cityKey: string;
  onCityChange(key: string): void;
  /** App text, for example "Address", "Start typing an address", "Check building". */
  label: string;
  placeholder: string;
  submitLabel: string;
  placeKind: PlaceKind;
  suggestions: SuggestionState;
  /** Called each time the user changes the text. Kit-ui debounces and searches. */
  onTextChange(text: string): void;
  onChoose(place: Place): void;
  onSubmit(text: string): void;
}
const TEXT_FIELD = "text";
/**
 * The search card of design.md 6.4 and the reference HTML (requirement 9.1): an elevated card with padding 16 and
 * gaps of 12 holding the city picker, the search field with its suggestions, and the main button with the arrow.
 * The button submits the typed text, so the card works with no suggestions at all (requirement 9.5).
 */
export function SearchCard(props: SearchCardProps): ReactNode {
  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const text = new FormData(e.currentTarget).get(TEXT_FIELD);
    props.onSubmit(typeof text === "string" ? text : "");
  };
  return (
    <Card padding={16} elevated>
      {/*
        While the suggestion list is open, React Aria's combo box hides everything outside the input and the list from
        screen readers with aria-hidden. Inside this card that would hide the city picker, the main button and the live
        region that counts the suggestions, while they stay focusable. React Aria keeps elements marked
        data-react-aria-top-layer visible, so the card marks its own form: the list is not modal (V21).
      */}
      <form role="search" onSubmit={submit} className="flex flex-col gap-3" data-react-aria-top-layer="">
        <CityPicker cities={props.cities} cityKey={props.cityKey} onCityChange={props.onCityChange} />
        <SearchBox
          label={props.label}
          placeholder={props.placeholder}
          placeKind={props.placeKind}
          suggestions={props.suggestions}
          onTextChange={props.onTextChange}
          onChoose={props.onChoose}
          name={TEXT_FIELD}
        />
        <Button type="submit" arrow>
          {props.submitLabel}
        </Button>
      </form>
    </Card>
  );
}
