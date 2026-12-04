"use client";
import type { Place } from "@civic-data-kit/core";
import type { ReactNode } from "react";
import { Icon } from "../icons";
import { useUi } from "../provider";
import type { Freshness } from "../types";
import { BuildingOutline } from "./building-outline";
import { Card } from "./card";

/**
 * The freshness line of design.md 6.5 and N17, drawn inside the summary cards: a 16 px icon and "Loaded {time}" at
 * `--text-fresh`. Fresh: the circled check in `link`. Stale: the clock in `text` and "It may be out of date."
 * Snapshot: the archive box in `text` and "Snapshot from {date}". The relative time is a `time` element, and screen
 * readers also hear the exact date and time. Words and an icon tell each state, never colour alone.
 */
export function FreshnessLine({ freshness }: { freshness: Freshness }): ReactNode {
  const ui = useUi();
  const snapshot = freshness.snapshotTakenAt;
  if (snapshot !== undefined) {
    return (
      <p className="flex items-center gap-1.5 text-fresh text-text">
        <Icon name="archive" size={16} />
        <time dateTime={snapshot}>{ui.t("fresh.snapshot", { date: ui.dateTime(snapshot) })}</time>
      </p>
    );
  }
  const time = ui.relative(freshness.loadedAt);
  return (
    <p className="flex items-center gap-1.5 text-fresh text-text">
      {freshness.stale ? <Icon name="clock" size={16} /> : <Icon name="circled-check" size={16} className="text-link" />}
      <span>
        <time dateTime={freshness.loadedAt}>{ui.t(freshness.stale ? "fresh.loadedStale" : "fresh.loaded", { time })}</time>
        <span className="sr-only"> {ui.t("fresh.exact", { dateTime: ui.dateTime(freshness.loadedAt) })}</span>
      </span>
    </p>
  );
}

export interface AddressCardProps {
  place: Place;
  /** The place's open records: the outline marks up to 8 of them. */
  openCount: number;
  freshness: Freshness;
}

/**
 * The address card (design.md 6.5, requirement 12.1): the report outline on a card in a 104 px column, then the
 * address as the page's first heading, the locality in `text-muted`, and the freshness line. For a business, the trade
 * name is the heading and the address takes the next line. The designs' "Sample data" pill is never built.
 */
export function AddressCard({ place, openCount, freshness }: AddressCardProps): ReactNode {
  const business = place.kind === "business" && place.tradeName !== undefined;
  return (
    <Card padding={18} className="grid grid-cols-[var(--spacing-outline)_minmax(0,1fr)] gap-4">
      <BuildingOutline variant="report" openCount={openCount} surface="card" />
      <div className="flex min-w-0 flex-col justify-center gap-2">
        <h1 className="font-heading text-address [overflow-wrap:anywhere]">{business ? place.tradeName : place.address}</h1>
        {(business || place.locality !== undefined) && (
          <div className="flex flex-col text-meta text-text-muted">
            {business && <span>{place.address}</span>}
            {place.locality !== undefined && <span>{place.locality}</span>}
          </div>
        )}
        <FreshnessLine freshness={freshness} />
      </div>
    </Card>
  );
}
