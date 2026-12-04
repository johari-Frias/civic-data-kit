"use client";
import type { ReactNode } from "react";
import { cx } from "./class-names";

export interface PageProps {
  /** Home: 20 px padding and 16 px between blocks. Report and other screens: 12 px top, 20 px sides, 32 px bottom, 14 px between blocks. */
  variant: "home" | "report";
  children: ReactNode;
}

/**
 * The page surface (design.md sections 3.3 and 5): `ground` with the dot grid, and one centred column at most 390 CSS
 * pixels wide, padding included, at every screen width (requirement 5.4). The screen decides its own landmarks inside.
 */
/** Marks the page column, which holds every part of the page, so an open suggestion list can keep it readable. */
export const PAGE_COLUMN_ATTRIBUTE = "data-page-column";

export function Page({ variant, children }: PageProps): ReactNode {
  return (
    <div className="page-ground min-h-dvh font-body text-text">
      <div
        data-page-column=""
        className={cx(
          "mx-auto flex min-h-dvh w-full max-w-column flex-col",
          variant === "home" ? "gap-4 p-5" : "gap-3.5 px-5 pt-3 pb-8",
        )}
      >
        {children}
      </div>
    </div>
  );
}
