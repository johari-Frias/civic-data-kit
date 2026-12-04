"use client";
import type { ReactNode } from "react";
import { Button as AriaButton, Link as AriaLink } from "react-aria-components";
import { Icon, type IconName } from "../icons";

export type IconButtonProps = {
  icon: IconName;
  /** The accessible name, from the app's catalogue ("Back to search", "Share this report"). The icon itself is hidden. */
  label: string;
} & ({ href: string; onPress?: never } | { href?: undefined; onPress?: () => void });

/** Hover and press show the `inset` fill, which differs from `card` in both themes. */
const ICON_BUTTON_CLASS =
  "inline-flex size-chip shrink-0 cursor-pointer items-center justify-center rounded-pill bg-card text-text data-hovered:bg-inset data-pressed:bg-inset";

/** The round icon button of the report top bar (design.md 6.3): a 44 px circle on `card` with a 20 px icon in `text`. */
export function IconButton(props: IconButtonProps): ReactNode {
  const icon = <Icon name={props.icon} size={20} />;
  if (props.href !== undefined) {
    return (
      <AriaLink href={props.href} aria-label={props.label} className={ICON_BUTTON_CLASS}>
        {icon}
      </AriaLink>
    );
  }
  return (
    <AriaButton aria-label={props.label} onPress={props.onPress} className={ICON_BUTTON_CLASS}>
      {icon}
    </AriaButton>
  );
}
