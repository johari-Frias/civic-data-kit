"use client";
import type { ReactNode } from "react";
import { Icon, type IconName } from "../icons";
import { FORMAT_LOCALE } from "../messages/keys";
import { useUi } from "../provider";

/** The notices of N16 and requirement 10.4, each with the values its wording needs. */
export type NoticeProps =
  | {
      kind: "stale";
      /** When the city last updated the dataset (ISO date-time). Left out when the city does not say: the body then gives the load time only. */
      sourceUpdatedAt?: string | undefined;
      /** When it was loaded (ISO date-time). */
      loadedAt: string;
    }
  | { kind: "snapshot"; /** When the snapshot was taken (ISO date-time). */ snapshotTakenAt: string }
  | { kind: "offline" }
  | { kind: "incomplete"; /** The app's names of the datasets that could not be read. */ datasets: string[] }
  | { kind: "map-unavailable" }
  /** A report read by the address spelling of one search hit (kit-ui requirement 14.4). */
  | { kind: "address-spelling" }
  /** Saved places cannot be read or written in this browser (kit-ui requirement 12.5, S12). */
  | { kind: "saving-unavailable" }
  /** The report's address was copied by the share button (kit-ui requirement 26.2, S12). */
  | { kind: "link-copied" };

const ICON: Record<NoticeProps["kind"], IconName> = {
  stale: "clock",
  snapshot: "archive",
  offline: "cloud-off",
  incomplete: "alert",
  "map-unavailable": "map-pin",
  "address-spelling": "info",
  "saving-unavailable": "alert",
  "link-copied": "check",
};

/**
 * A notice above the first card of a screen (N16): a card with a 2 px `text-muted` border, a 20 px icon in `text`, the
 * title at 15 px bold and the body at `--text-small` in `text-muted`. Words and an icon tell each kind, never colour.
 * It is a status message, so a notice that appears after the page has loaded is announced (requirement 10.5).
 */
export function Notice(props: NoticeProps): ReactNode {
  const ui = useUi();
  let title: string;
  let body: string | undefined;
  switch (props.kind) {
    case "stale":
      title = ui.t("notice.stale.title");
      body =
        props.sourceUpdatedAt === undefined
          ? ui.t("notice.stale.bodyLoaded", { loadedTime: ui.relative(props.loadedAt) })
          : ui.t("notice.stale.body", { sourceTime: ui.relative(props.sourceUpdatedAt), loadedTime: ui.relative(props.loadedAt) });
      break;
    case "snapshot":
      title = ui.t("notice.snapshot.title");
      body = ui.t("notice.snapshot.body", { date: ui.dateTime(props.snapshotTakenAt) });
      break;
    case "offline":
      title = ui.t("notice.offline.title");
      body = ui.t("notice.offline.body");
      break;
    case "incomplete":
      title = ui.t("notice.incomplete.title");
      body = ui.t("notice.incomplete.body", {
        datasets: new Intl.ListFormat(FORMAT_LOCALE[ui.locale], { type: "conjunction" }).format(props.datasets),
      });
      break;
    case "map-unavailable":
      title = ui.t("map.unavailable");
      break;
    case "address-spelling":
      title = ui.t("notice.addressSpelling.title");
      body = ui.t("notice.addressSpelling.body");
      break;
    case "saving-unavailable":
      title = ui.t("notice.savingUnavailable");
      break;
    case "link-copied":
      title = ui.t("notice.linkCopied");
      break;
  }
  return (
    <div role="status" className="flex items-start gap-3 rounded-card border-2 border-text-muted bg-card p-4 text-text">
      <Icon name={ICON[props.kind]} size={20} className="mt-0.5" />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-body text-body font-bold">{title}</p>
        {body !== undefined && <p className="text-small text-text-muted">{body}</p>}
      </div>
    </div>
  );
}
