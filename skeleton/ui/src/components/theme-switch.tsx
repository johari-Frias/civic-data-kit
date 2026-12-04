"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Label, RadioButton, RadioField, RadioGroup } from "react-aria-components";
import { Icon, type IconName } from "../icons";
import type { MessageKey } from "../messages/keys";
import { useUi } from "../provider";
import type { ThemeChoice } from "../theme/resolve";
import { applyThemeChoice, readThemeChoice } from "../theme/store";
import { CHIP_SHAPE } from "./chip";
import { cx } from "./class-names";

const CHOICES: ReadonlyArray<{ value: ThemeChoice; word: MessageKey; icon: IconName }> = [
  { value: "device", word: "theme.device", icon: "phone" },
  { value: "light", word: "theme.light", icon: "sun" },
  { value: "dark", word: "theme.dark", icon: "moon" },
];

function isChoice(value: string): value is ThemeChoice {
  return value === "device" || value === "light" || value === "dark";
}

/**
 * The theme switch (requirement 3.2, N21): the label "Theme", then a radio group of three chips. The chosen chip is in
 * `action` with `on-action` text and the check icon before its word; the others show their own icon (phone, sun, moon)
 * on `card`. Choosing applies the theme at once and saves it through theme/store.ts; "Device" removes the saved
 * choice, so the page follows the device setting again.
 *
 * The server renders "Device" chosen, because it cannot read the browser's storage; the saved choice is read after
 * hydration. The page's colours are already right before that, from the head script (THEME_SCRIPT).
 */
export function ThemeSwitch(): ReactNode {
  const ui = useUi();
  const [choice, setChoice] = useState<ThemeChoice>("device");
  useEffect(() => setChoice(readThemeChoice()), []);
  return (
    <RadioGroup
      value={choice}
      orientation="horizontal"
      onChange={(value) => {
        if (!isChoice(value)) return;
        setChoice(value);
        applyThemeChoice(value);
      }}
      className="flex flex-col gap-1.5"
    >
      <Label className="text-small font-bold text-text-muted">{ui.t("theme.label")}</Label>
      <div className="flex flex-wrap gap-2">
        {CHOICES.map(({ value, word, icon }) => (
          <RadioField key={value} value={value}>
            <RadioButton
              // On the page ground, `inset` equals `ground` in the light theme, so the other chips use `card`, like the language pill.
              className={({ isSelected }) => cx(CHIP_SHAPE, isSelected ? "bg-action text-on-action" : "bg-card text-text")}
            >
              {({ isSelected }) => (
                <>
                  <Icon name={isSelected ? "check" : icon} size={16} />
                  <span>{ui.t(word)}</span>
                </>
              )}
            </RadioButton>
          </RadioField>
        ))}
      </div>
    </RadioGroup>
  );
}
