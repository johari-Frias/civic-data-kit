"use client";
/**
 * The `sources` part (S10, requirements 9.1, 9.3, 9.4 and 17.4): "Where this comes from", one row per dataset of the
 * app with its name, how it was read (from the city, a snapshot with its date, or not at all), when it was loaded, a
 * link to the city's page for it and the city's notice about it, unchanged, after "The city wrote:".
 */
import { useId, type ReactNode } from "react";
import { Card } from "../../components/card";
import { TextLink } from "../../components/text-link";
import { useUi } from "../../provider";
import { SOURCES_ID, type ReportView, type SourceView } from "../logic/report-view";

function SourceRow({ source }: { source: SourceView }): ReactNode {
  const ui = useUi();
  const read =
    source.read === "live"
      ? ui.t("screen.sources.live")
      : source.read === "snapshot" && source.snapshotTakenAt !== undefined
        ? ui.t("screen.sources.snapshot", { date: ui.dateTime(source.snapshotTakenAt) })
        : ui.t("screen.sources.none");
  return (
    <li className="flex flex-col gap-1 border-line py-3 not-first:border-t" data-source={source.datasetKey}>
      <p className="text-body font-bold">{source.name}</p>
      <p className="text-small text-text-muted">{read}</p>
      {source.loadedAt !== undefined && (
        <p className="font-mono text-mono text-text-muted">
          <time dateTime={source.loadedAt}>{ui.t(source.stale ? "fresh.loadedStale" : "screen.sources.loaded", { time: ui.relative(source.loadedAt) })}</time>
          <span className="sr-only"> {ui.t("fresh.exact", { dateTime: ui.dateTime(source.loadedAt) })}</span>
        </p>
      )}
      <TextLink kind="action" href={source.landingUrl}>
        {ui.t("screen.sources.cityPage")}
      </TextLink>
      {source.notice !== undefined && (
        <p className="rounded-input bg-inset p-3 text-official text-text-muted [overflow-wrap:anywhere]">
          {ui.t("record.cityWrote")} <span data-official="">{source.notice}</span>
        </p>
      )}
    </li>
  );
}

export function SourcesPart({ view }: { view: ReportView }): ReactNode {
  const ui = useUi();
  const headingId = useId();
  return (
    <Card as="section" id={SOURCES_ID} aria-labelledby={headingId} padding={20} className="flex flex-col gap-1">
      <h2 id={headingId} className="font-heading text-card-lg">
        {ui.t("screen.sources.heading")}
      </h2>
      <ul className="flex flex-col">
        {view.sources.map((source) => (
          <SourceRow key={source.datasetKey} source={source} />
        ))}
      </ul>
    </Card>
  );
}
