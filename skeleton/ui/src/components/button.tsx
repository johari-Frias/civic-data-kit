"use client";
import type { ReactNode } from "react";
import { Button as AriaButton, Link as AriaLink } from "react-aria-components";
import { Icon } from "../icons";

interface ButtonBase {
  /** The label, from the app's catalogue ("Check building"). It may wrap to two lines; the button then grows from 56 px. */
  children: ReactNode;
  /** Shows the arrow-right icon after the label, as the designed "Check building" button does. */
  arrow?: boolean;
}

export type ButtonProps = ButtonBase &
  (
    | { /** When set, the button navigates, so it is a link styled the same. */ href: string; type?: never; onPress?: never }
    | { href?: undefined; type?: "button" | "submit"; onPress?: () => void }
  );

/** Hover underlines the label and a press moves the button down by one pixel. The colours never change (there is no hover token). */
const BUTTON_CLASS =
  "inline-flex min-h-button w-full cursor-pointer items-center justify-center gap-2 rounded-pill bg-action px-6 py-2 text-center font-body text-button text-on-action no-underline data-hovered:underline data-pressed:translate-y-px";

/** The main button: a 56 px pill in `action` with `on-action` text (design.md 6.4). A real button, or a real link when it navigates. */
export function Button(props: ButtonProps): ReactNode {
  const content = (
    <>
      <span>{props.children}</span>
      {props.arrow === true && <Icon name="arrow-right" size={20} />}
    </>
  );
  if (props.href !== undefined) {
    return (
      <AriaLink href={props.href} className={BUTTON_CLASS}>
        {content}
      </AriaLink>
    );
  }
  return (
    <AriaButton type={props.type ?? "button"} onPress={props.onPress} className={BUTTON_CLASS}>
      {content}
    </AriaButton>
  );
}
