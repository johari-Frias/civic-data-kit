"use client";
import type { ReactNode } from "react";
import { Link as AriaLink } from "react-aria-components";
import { Icon } from "../icons";
import { useUi } from "../provider";
import { cx } from "./class-names";

export interface TextLinkProps {
  href: string;
  /**
   * - `inline`: a link inside a sentence, underlined so it differs from the text by more than colour (WCAG 1.4.1).
   *   The only target allowed below 44 px (C36).
   * - `action`: a 44 px high link that is not underlined ("How this is worked out").
   * - `official`: an action link to the city's record, with the up-right arrow and a hidden ", on the city's website".
   * - `row-end`: the centred 48 px last row of a card ("See all 12 reports"), with a `line` divider above.
   */
  kind: "inline" | "action" | "official" | "row-end";
  /** The link text. `official` links default to "See the official record". */
  children?: ReactNode;
}

const KIND_CLASS: Record<TextLinkProps["kind"], string> = {
  // inline links take the size of the sentence around them
  inline: "font-bold text-link underline data-hovered:text-link-hover",
  action: "inline-flex min-h-chip items-center gap-1.5 self-start type-link text-link no-underline data-hovered:text-link-hover",
  official: "inline-flex min-h-chip items-center gap-1.5 self-start type-link text-link no-underline data-hovered:text-link-hover",
  "row-end": "flex min-h-row items-center justify-center border-t border-line text-center text-link-lg font-bold text-link no-underline data-hovered:text-link-hover",
};

/** Links in `link`, and `link-hover` on hover (design.md 3.1). */
export function TextLink({ href, kind, children }: TextLinkProps): ReactNode {
  const ui = useUi();
  return (
    <AriaLink href={href} className={cx("cursor-pointer", KIND_CLASS[kind])}>
      {kind === "official" ? (
        <>
          <span>
            {children ?? ui.t("record.seeOfficial")}
            <span className="sr-only">{ui.t("record.officialSuffix")}</span>
          </span>
          <Icon name="arrow-up-right" size={16} />
        </>
      ) : (
        children
      )}
    </AriaLink>
  );
}
