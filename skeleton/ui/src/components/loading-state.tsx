"use client";
import type { ReactNode } from "react";
import { useUi } from "../provider";
import { Card } from "./card";
/**
 * Content that is loading (N15, requirement 21.4): a card drawn as `inset` blocks with `radius-input` (a 24 px block at
 * 60 % width for a heading, two 15 px blocks for lines, two 36 by 80 px blocks for pills), with no animation. The
 * blocks are hidden from screen readers; a polite live region says "Loading the records." instead.
 */
export function LoadingState(): ReactNode {
  const ui = useUi();
  return (
    <Card padding={20} className="flex flex-col gap-2.5">
      <p role="status" className="sr-only">
        {ui.t("loading.message")}
      </p>
      <div aria-hidden="true" className="flex flex-col gap-2.5">
        <div className="h-6 w-3/5 rounded-input bg-inset" />
        <div className="h-3.75 w-full rounded-input bg-inset" />
        <div className="h-3.75 w-4/5 rounded-input bg-inset" />
        <div className="flex flex-wrap gap-2 pt-1">
          <div className="h-9 w-20 rounded-input bg-inset" />
          <div className="h-9 w-20 rounded-input bg-inset" />
        </div>
      </div>
    </Card>
  );
}
