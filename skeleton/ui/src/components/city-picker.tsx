"use client";
import type { ReactNode } from "react";
import { Button, Label, ListBox, ListBoxItem, Popover, Select, SelectValue } from "react-aria-components";
import { Icon } from "../icons";
import { useUi } from "../provider";
import { cx } from "./class-names";
import { LISTBOX_CLASS, OPTION_CLASS, POPOVER_CLASS } from "./list-popover";
export interface CityPickerProps {
  /** The cities the app offers, with their names in the active language. */
  cities: Array<{ key: string; name: string }>;
  /** The chosen city. */
  cityKey: string;
  onCityChange(key: string): void;
  /** The form field name, so the chosen city is part of the search form. */
  name?: string;
}
/**
 * The city picker of design.md 6.4, on React Aria `Select` (requirement 9.7): a 48 px pill on `inset` with the 20 px
 * map pin in `link`, the city name at 16 px weight 500 and the 18 px chevron in `text`. Its name, "City", is visually
 * hidden, as the design shows no label; the button reads "City" with the chosen city. The list of cities has the
 * suggestion list's look (N11), and the chosen city carries the check icon, so it is not told by colour alone.
 */
export function CityPicker({ cities, cityKey, onCityChange, name }: CityPickerProps): ReactNode {
  const ui = useUi();
  return (
    <Select
      value={cityKey}
      onChange={(key) => {
        if (key !== null && String(key) !== cityKey) onCityChange(String(key));
      }}
      name={name}
      className="flex flex-col"
    >
      <Label className="sr-only">{ui.t("search.city")}</Label>
      <Button className="flex min-h-row w-full cursor-pointer items-center gap-2.5 rounded-pill bg-inset px-4 py-1.5 text-left font-body text-intro font-medium text-text data-hovered:underline">
        <Icon name="map-pin" size={20} className="text-link" />
        <SelectValue className="min-w-0 flex-1" />
        <Icon name="chevron-down" size={18} />
      </Button>
      <Popover offset={4} className={POPOVER_CLASS}>
        <ListBox items={cities} className={cx(LISTBOX_CLASS, "max-h-66")}>
          {(city) => (
            <ListBoxItem id={city.key} textValue={city.name} className={cx(OPTION_CLASS, "items-center gap-2 text-intro font-medium")}>
              {({ isSelected }) => (
                <>
                  <span className="min-w-0 flex-1">{city.name}</span>
                  {isSelected && <Icon name="check" size={16} />}
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </Select>
  );
}
