import type { Place } from "@civic-data-kit/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, waitFor, within } from "storybook/test";
import { buildingPlace, businessPlace, cities } from "../../stories/data";
import { atWidth, localeOf, textOf } from "../../stories/helpers";
import type { PlaceKind, SuggestionState } from "../logic/suggestions";
import { t } from "../messages/format";
import { CityPicker } from "./city-picker";
import { Page, PAGE_COLUMN_ATTRIBUTE } from "./page";
import { SearchCard } from "./search-card";
/** Invented places on invented streets: no real building or business (requirement 25.3). */
const buildingSuggestions: Place[] = [
  buildingPlace,
  ...[42, 44, 46, 48, 50, 52, 54].map((n) => ({
    ...buildingPlace,
    placeId: `${buildingPlace.placeId}-${n}`,
    address: `${n} Fern Example Road`,
    normalisedAddress: `${n} FERN EXAMPLE RD EXAMPLETON 00000`,
  })),
];
const businessSuggestions: Place[] = [
  businessPlace,
  { ...businessPlace, placeId: `${businessPlace.placeId}-2`, tradeName: "Sample Noodle Counter", address: "14 Sample Row" },
  { ...businessPlace, placeId: `${businessPlace.placeId}-3`, tradeName: "Example Bakery Two", address: "3 Fern Example Road" },
];
/** Inspection Finder's app text for the same card, in each language, as its catalogue would give it. */
const businessText = {
  en: { label: "Business name or address", placeholder: "Start typing a name or an address", submit: "Find inspections" },
  es: { label: "Nombre del negocio o dirección", placeholder: "Empiece a escribir un nombre o una dirección", submit: "Buscar inspecciones" },
} as const;
type Scenario = "idle" | "loading" | "buildings" | "businesses" | "none" | "unavailable";
interface DemoProps {
  scenario: Scenario;
  placeKind: PlaceKind;
  onTextChange: (text: string) => void;
  onChoose: (place: Place) => void;
  onSubmit: (text: string) => void;
  onCityChange: (key: string) => void;
}
/** What the app would give for any text that is not empty, in each scenario. */
function stateFor(scenario: Scenario, text: string): SuggestionState {
  if (text.trim() === "" || scenario === "idle") return { status: "idle" };
  switch (scenario) {
    case "loading":
      return { status: "loading" };
    case "buildings":
      return { status: "ready", places: buildingSuggestions };
    case "businesses":
      return { status: "ready", places: businessSuggestions };
    case "none":
      return { status: "ready", places: [] };
    case "unavailable":
      return { status: "unavailable" };
  }
}
/** The search card with the state an app keeps around it: the city and the suggestions for the typed text. */
function SearchCardDemo({ scenario, placeKind, onTextChange, onChoose, onSubmit, onCityChange, locale }: DemoProps & { locale: "en" | "es" }) {
  const [cityKey, setCityKey] = useState(cities[0]?.key ?? "");
  const [suggestions, setSuggestions] = useState<SuggestionState>({ status: "idle" });
  const text = textOf({ locale });
  const business = businessText[locale];
  return (
    <div className="max-w-column">
      <SearchCard
        cities={cities}
        cityKey={cityKey}
        onCityChange={(key) => {
          setCityKey(key);
          onCityChange(key);
        }}
        label={placeKind === "business" ? business.label : text.searchLabel}
        placeholder={placeKind === "business" ? business.placeholder : text.searchPlaceholder}
        submitLabel={placeKind === "business" ? business.submit : text.searchSubmit}
        placeKind={placeKind}
        suggestions={suggestions}
        onTextChange={(value) => {
          setSuggestions(stateFor(scenario, value));
          onTextChange(value);
        }}
        onChoose={onChoose}
        onSubmit={onSubmit}
      />
    </div>
  );
}
const meta = {
  title: "Search/SearchCard",
  args: { scenario: "buildings", placeKind: "building", onTextChange: fn(), onChoose: fn(), onSubmit: fn(), onCityChange: fn() },
  render: (args, { globals }) => <SearchCardDemo {...args} locale={localeOf(globals)} />,
} satisfies Meta<DemoProps>;
export default meta;
type Story = StoryObj<typeof meta>;
const field = (canvasElement: HTMLElement): HTMLInputElement => within(canvasElement).getByRole("combobox") as HTMLInputElement;
/** The list box React Aria draws in a popover: inside the field for suggestions, on the page's body for the city list. */
const listbox = (): HTMLElement | null => document.body.querySelector<HTMLElement>('[role="listbox"]');
const liveText = (canvasElement: HTMLElement): string => within(canvasElement).getByRole("status").textContent ?? "";
/** Nothing typed: the picker, the empty field and the button. No list and nothing announced. */
export const Idle: Story = {
  args: { scenario: "idle" },
  play: async ({ canvasElement, globals }) => {
    const input = field(canvasElement);
    await expect(input).toHaveAttribute("maxlength", "100");
    await expect(input).toHaveAccessibleName(textOf(globals).searchLabel);
    await expect(listbox()).toBeNull();
    await expect(liveText(canvasElement)).toBe("");
  },
};
/** Typing while the app has no suggestions yet: the text is reported to the app at each change. */
export const Typing: Story = {
  args: { scenario: "idle" },
  play: async ({ canvasElement, userEvent, args }) => {
    await userEvent.type(field(canvasElement), "40 Fern");
    await expect(field(canvasElement)).toHaveValue("40 Fern");
    await expect(args.onTextChange).toHaveBeenLastCalledWith("40 Fern");
    await expect(args.onTextChange).toHaveBeenCalledTimes(7);
  },
};
export const Loading: Story = {
  args: { scenario: "loading" },
  play: async ({ canvasElement, userEvent, globals }) => {
    await userEvent.type(field(canvasElement), "40");
    const message = t(localeOf(globals), "search.loading.building");
    await waitFor(() => expect(listbox()).toHaveTextContent(message));
    await expect(liveText(canvasElement)).toBe(message);
  },
};
/** Suggestions for buildings: address and locality; more than five and a half rows, so the list scrolls. */
export const SuggestionsForBuildings: Story = {
  args: { scenario: "buildings" },
  play: async ({ canvasElement, userEvent, globals }) => {
    await userEvent.type(field(canvasElement), "4");
    await waitFor(() => expect(listbox()).not.toBeNull());
    const list = listbox() as HTMLElement;
    await expect(within(list).getAllByRole("option")).toHaveLength(buildingSuggestions.length);
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    await expect(liveText(canvasElement)).toBe(t(localeOf(globals), "search.count", { count: buildingSuggestions.length }));
    await expect(field(canvasElement)).toHaveFocus();
  },
};
/** Suggestions for businesses: the trade name above the address. */
export const SuggestionsForBusinesses: Story = {
  args: { scenario: "businesses", placeKind: "business" },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.type(field(canvasElement), "Ex");
    await waitFor(() => expect(listbox()).not.toBeNull());
    const first = within(listbox() as HTMLElement).getAllByRole("option")[0] as HTMLElement;
    await expect(first).toHaveTextContent(`${businessPlace.tradeName}${businessPlace.address}`);
  },
};
export const NoMatch: Story = {
  args: { scenario: "none" },
  play: async ({ canvasElement, userEvent, globals }) => {
    await userEvent.type(field(canvasElement), "999 Nowhere");
    const message = t(localeOf(globals), "search.noMatch.building");
    await waitFor(() => expect(listbox()).toHaveTextContent(message));
    await expect(liveText(canvasElement)).toBe(message);
  },
};
export const NoMatchForBusinesses: Story = {
  args: { scenario: "none", placeKind: "business" },
  play: async ({ canvasElement, userEvent, globals }) => {
    await userEvent.type(field(canvasElement), "Zz");
    await waitFor(() => expect(listbox()).toHaveTextContent(t(localeOf(globals), "search.noMatch.business")));
  },
};
/** Suggestions are unavailable: the field and the button still work, with the mouse and with Enter (requirement 9.5). */
export const Unavailable: Story = {
  args: { scenario: "unavailable" },
  play: async ({ canvasElement, userEvent, args, globals }) => {
    const canvas = within(canvasElement);
    await userEvent.type(field(canvasElement), "40 Fern Example Road");
    await waitFor(() => expect(listbox()).toHaveTextContent(t(localeOf(globals), "search.unavailable")));
    await userEvent.keyboard("{Enter}");
    await expect(args.onSubmit).toHaveBeenCalledTimes(1);
    await expect(args.onSubmit).toHaveBeenLastCalledWith("40 Fern Example Road");
    await userEvent.click(canvas.getByRole("button", { name: textOf(globals).searchSubmit }));
    await expect(args.onSubmit).toHaveBeenCalledTimes(2);
    await expect(args.onSubmit).toHaveBeenLastCalledWith("40 Fern Example Road");
    await expect(args.onChoose).not.toHaveBeenCalled();
  },
};
/** The keyboard pattern of the combo box (requirement 9.3): arrows move, Enter chooses, Escape closes, focus stays. */
export const Keyboard: Story = {
  args: { scenario: "buildings" },
  play: async ({ canvasElement, userEvent, args }) => {
    const input = field(canvasElement);
    await userEvent.click(input);
    await userEvent.keyboard("4");
    await waitFor(() => expect(listbox()).not.toBeNull());
    const options = (): HTMLElement[] => within(listbox() as HTMLElement).getAllByRole("option");
    await userEvent.keyboard("{ArrowDown}");
    await expect(input).toHaveFocus();
    await expect(input).toHaveAttribute("aria-activedescendant", options()[0]?.id);
    await userEvent.keyboard("{ArrowDown}");
    await expect(input).toHaveAttribute("aria-activedescendant", options()[1]?.id);
    await userEvent.keyboard("{ArrowUp}");
    await expect(input).toHaveAttribute("aria-activedescendant", options()[0]?.id);
    await expect(options()[0]).toHaveAttribute("data-focused", "true");
    // the option under the keyboard is marked by the 3 px focus bar (N11), not by a clipped focus ring
    const marked = getComputedStyle(options()[0] as HTMLElement);
    await expect(marked.borderLeftWidth).toBe("3px");
    await expect(marked.borderLeftColor).toBe(getComputedStyle(input).outlineColor);
    await expect(marked.outlineStyle).toBe("none");
    // Escape closes the list and keeps the text and the focus
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(listbox()).toBeNull());
    await expect(input).toHaveFocus();
    await expect(input).toHaveValue("4");
    // typing opens it again; Enter chooses the suggestion under the keyboard
    await userEvent.keyboard("0");
    await waitFor(() => expect(listbox()).not.toBeNull());
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    await expect(args.onChoose).toHaveBeenCalledTimes(1);
    await expect(args.onChoose).toHaveBeenLastCalledWith(buildingSuggestions[1]);
    await waitFor(() => expect(listbox()).toBeNull());
    await expect(input).toHaveValue(buildingSuggestions[1]?.address);
    await expect(input).toHaveFocus();
    await expect(args.onSubmit).not.toHaveBeenCalled();
    // the text the choice wrote is not reported as typing
    await expect(args.onTextChange).toHaveBeenLastCalledWith("40");
  },
};
/** Enter with the list open and no suggestion under the keyboard submits the typed text once. */
export const SubmitWithListOpen: Story = {
  args: { scenario: "buildings" },
  play: async ({ canvasElement, userEvent, args }) => {
    await userEvent.type(field(canvasElement), "40 Fern");
    await waitFor(() => expect(listbox()).not.toBeNull());
    await userEvent.keyboard("{Enter}");
    await expect(args.onSubmit).toHaveBeenCalledTimes(1);
    await expect(args.onSubmit).toHaveBeenLastCalledWith("40 Fern");
    await expect(args.onChoose).not.toHaveBeenCalled();
  },
};
/** The input takes at most 100 characters (requirement 9.6). */
export const MaxLength: Story = {
  args: { scenario: "idle" },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.type(field(canvasElement), "x".repeat(120));
    await expect(field(canvasElement).value).toHaveLength(100);
  },
};
/** The city list open (requirement 9.7): chosen by keyboard, then by pointer. */
export const CityListOpen: Story = {
  args: { scenario: "idle" },
  play: async ({ canvasElement, userEvent, args, globals }) => {
    const canvas = within(canvasElement);
    const picker = canvas.getByRole("button", { name: new RegExp(t(localeOf(globals), "search.city")) });
    await expect(picker).toHaveTextContent(cities[0]?.name ?? "");
    picker.focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(listbox()).not.toBeNull());
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => expect(listbox()).toBeNull());
    await expect(args.onCityChange).toHaveBeenLastCalledWith(cities[1]?.key);
    await expect(picker).toHaveTextContent(cities[1]?.name ?? "");
    await userEvent.click(picker);
    await waitFor(() => expect(listbox()).not.toBeNull());
    const chosen = within(listbox() as HTMLElement).getByRole("option", { selected: true });
    await expect(chosen).toHaveTextContent(cities[1]?.name ?? "");
  },
};
/** The city picker on its own, with one city. */
export const CityPickerOneCity: StoryObj = {
  render: () => (
    <div className="max-w-column rounded-card bg-card p-4">
      <CityPicker cities={cities.slice(0, 1)} cityKey={cities[0]?.key ?? ""} onCityChange={() => undefined} />
    </div>
  ),
};
/** The longest strings: Spanish app text in the Spanish projects, the long-label button and the open list (requirement 25.4). */
const LongSuggestions: Story = {
  args: { scenario: "buildings" },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.type(field(canvasElement), "4");
    await waitFor(() => expect(listbox()).not.toBeNull());
  },
};
/**
 * The card on a page, with a heading before it and a link after it. While the list is open, the rest of the page stays
 * readable (no aria-hidden on focusable content, axe `aria-hidden-focus` and `page-has-heading-one`), and the list is
 * drawn inside the page, so it stays inside its landmarks (axe `region`). Closing the list removes the mark.
 */
export const OnAPage: Story = {
  args: { scenario: "buildings" },
  render: (args, { globals }) => {
    const text = textOf(globals);
    return (
      <Page variant="home">
        {/* the story canvas is already the main landmark, so the page's parts are plain blocks here */}
        <h1 className="font-heading text-headline">{text.screenTitle}</h1>
        <SearchCardDemo {...args} locale={localeOf(globals)} />
        <p>
          <a href="#method">{text.reportFooterLink}</a>
        </p>
      </Page>
    );
  },
  play: async ({ canvasElement, userEvent, globals }) => {
    const canvas = within(canvasElement);
    const column = canvasElement.querySelector<HTMLElement>(`[${PAGE_COLUMN_ATTRIBUTE}]`) as HTMLElement;
    const heading = canvas.getByRole("heading", { level: 1, name: textOf(globals).screenTitle });
    const link = canvas.getByRole("link", { name: textOf(globals).reportFooterLink });
    await userEvent.type(field(canvasElement), "4");
    await waitFor(() => expect(listbox()).not.toBeNull());
    await expect(column.contains(listbox())).toBe(true);
    await expect(heading.closest('[aria-hidden="true"]')).toBeNull();
    await expect(link.closest('[aria-hidden="true"]')).toBeNull();
    // the list sits under the field, at the field's left edge and width
    const input = field(canvasElement).getBoundingClientRect();
    const list = (listbox() as HTMLElement).closest("[data-trigger]")?.getBoundingClientRect();
    await expect(list?.left).toBeCloseTo(input.left, 0);
    await expect(list?.width).toBeCloseTo(input.width, 0);
    await expect(list?.top).toBeGreaterThanOrEqual(input.bottom);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(listbox()).toBeNull());
    await expect(column).not.toHaveAttribute("data-react-aria-top-layer");
    // open again, so the accessibility check runs with the list open
    await userEvent.keyboard("0");
    await waitFor(() => expect(listbox()).not.toBeNull());
    await expect(heading.closest('[aria-hidden="true"]')).toBeNull();
  },
};
export const LongTextAt390: Story = { ...LongSuggestions, decorators: [atWidth(390)] };
export const LongTextAt320: Story = { ...LongSuggestions, decorators: [atWidth(320)] };
export const NoMatchAt320: Story = { ...NoMatch, decorators: [atWidth(320)] };
export const BusinessesAt320: Story = { ...SuggestionsForBusinesses, decorators: [atWidth(320)] };
