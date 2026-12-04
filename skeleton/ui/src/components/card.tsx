"use client";
import type { ReactNode } from "react";
import { cx } from "./class-names";

export interface CardProps {
  /** Card padding of design.md section 5: 16, 18 or 20 px. */
  padding?: 16 | 18 | 20;
  /** Adds the search card's shadow (`search-shadow`, none in the dark theme). Only the search card uses it (requirement 2.7). */
  elevated?: boolean;
  /** The element: a plain block, or a section or article when the card holds its own heading. */
  as?: "div" | "section" | "article";
  "aria-labelledby"?: string;
  /** Layout classes for the content, such as `flex flex-col gap-3`. */
  className?: string;
  id?: string;
  children: ReactNode;
}

const PADDING = { 16: "p-4", 18: "p-4.5", 20: "p-5" } as const;

/** A card: `card` fill and the 24 px card radius. No shadow unless `elevated`. */
export function Card({ padding = 16, elevated = false, as: Element = "div", className, children, ...rest }: CardProps): ReactNode {
  return (
    <Element {...rest} className={cx("rounded-card bg-card text-text", PADDING[padding], elevated && "shadow-search", className)}>
      {children}
    </Element>
  );
}
