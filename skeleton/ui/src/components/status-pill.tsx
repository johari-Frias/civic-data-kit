"use client";
import type { Status } from "@civic-data-kit/core";
import type { ReactNode } from "react";
import type { MessageKey } from "../messages/keys";
import { useUi } from "../provider";
import { cx } from "./class-names";

export interface StatusPillProps {
  status: Status;
  /** When given, the pill reads "3 open"; otherwise it reads the word alone ("Open"). */
  count?: number;
  /** `large`: 36 px, padding 0 by 14, `--text-link` (the plain-sentence card). `small`: `--text-pill-sm`, padding 3 by 10 (record rows). */
  size: "large" | "small";
}

const WORD: Record<Status, MessageKey> = { open: "status.open", closed: "status.closed", other: "status.other" };
const COUNT: Record<Status, MessageKey> = { open: "count.open", closed: "count.closed", other: "count.other" };

/** Open in `open`, closed in `closed`, other (N2) in `inset` with `text`. */
const TONE: Record<Status, string> = {
  open: "bg-open text-on-open",
  closed: "bg-closed text-on-closed",
  other: "bg-inset text-text",
};

/**
 * A status pill. It always carries the status word, with the count when one is given, so statuses are never told
 * apart by colour alone (requirement 8.2, property DS7). The text never wraps; a row of pills wraps instead.
 */
export function StatusPill({ status, count, size }: StatusPillProps): ReactNode {
  const ui = useUi();
  const shown = count === undefined || !Number.isFinite(count) ? undefined : Math.max(0, Math.trunc(count));
  const text = shown === undefined ? ui.t(WORD[status]) : ui.t(COUNT[status], { count: shown });
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-pill font-body",
        size === "large" ? "h-pill-lg px-3.5 type-link" : "px-2.5 py-0.75 text-pill-sm",
        TONE[status],
      )}
    >
      {text}
    </span>
  );
}
