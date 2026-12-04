"use client";
import type { ReactNode } from "react";
import { Icon, type IconName } from "../icons";
import type { MessageKey } from "../messages/keys";
import { useUi } from "../provider";
import type { Freshness } from "../types";
import { cx } from "./class-names";
export interface FreshnessBadgeProps {
  freshness: Freshness;
}
/** A character that never occurs in a message, used to split a message around its time. */
const MARK = "\u2063";
/**
 * When the data was loaded (requirement 10.1 to 10.3): the designed line of design.md 6.5 and its states of N17.
 * - Fresh: the 16 px circled check in `link` and "Loaded 2 days ago".
 * - Stale: the clock icon in `text` and "Loaded 2 days ago. It may be out of date."
 * - Snapshot: the archive icon in `text` and "Snapshot from {date}". A snapshot wins over stale.
 * The time sits in a `time` element whose `dateTime` is the exact time. A relative time is followed by the exact date
 * and time in visually hidden text, so screen readers hear both. Each state has its own words and icon.
 */
export function FreshnessBadge({ freshness }: FreshnessBadgeProps): ReactNode {
  const ui = useUi();
  const snapshot = freshness.snapshotTakenAt;
  let key: MessageKey;
  let placeholder: "time" | "date";
  let icon: IconName;
  let iso: string;
  if (snapshot !== undefined) {
    key = "fresh.snapshot";
    placeholder = "date";
    icon = "archive";
    iso = snapshot;
  } else {
    key = freshness.stale ? "fresh.loadedStale" : "fresh.loaded";
    placeholder = "time";
    icon = freshness.stale ? "clock" : "circled-check";
    iso = freshness.loadedAt;
  }
  const [before = "", after = ""] = ui.t(key, { [placeholder]: MARK }).split(MARK);
  const exact = ui.dateTime(iso);
  return (
    <p className="flex items-center gap-1.5 font-body text-fresh text-text">
      <Icon name={icon} size={16} className={cx(icon === "circled-check" ? "text-link" : "text-text")} />
      <span>
        {before}
        <time dateTime={iso}>{snapshot !== undefined ? exact : ui.relative(iso)}</time>
        {snapshot === undefined && <span className="sr-only">{` (${exact})`}</span>}
        {after}
      </span>
    </p>
  );
}
