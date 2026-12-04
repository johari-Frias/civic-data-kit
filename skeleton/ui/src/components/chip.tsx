"use client";
import type { ReactNode } from "react";
import { Link as AriaLink } from "react-aria-components";
import { cx } from "./class-names";

/**
 * The chip shape (design.md 5 and N7): at least 44 px high, fully rounded, padding 0 by 14, `--text-chip`. Labels may
 * wrap, and the chip then grows. Shared with the theme switch's choices and, later, the record filters.
 */
export const CHIP_SHAPE =
  "inline-flex min-h-chip max-w-full cursor-pointer items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-left font-body text-chip no-underline data-hovered:underline";

export interface ChipProps {
  href: string;
  /** `ai`: inside the AI panel, in `ai-chip` and `on-ai-chip` (design.md 6.7). `inset`: anywhere else, `inset` with `text` (N7). */
  tone?: "inset" | "ai";
  children: ReactNode;
}

/** A chip that links to the records it names, such as an AI theme ("Heat and hot water (2)"). */
export function Chip({ href, tone = "inset", children }: ChipProps): ReactNode {
  return (
    <AriaLink href={href} className={cx(CHIP_SHAPE, tone === "ai" ? "bg-ai-chip text-on-ai-chip" : "bg-inset text-text")}>
      {children}
    </AriaLink>
  );
}
