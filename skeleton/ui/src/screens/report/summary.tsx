"use client";
/**
 * The `summary` part (kit-ui design.md "Parts"): the app's plain sentence and supporting sentence, then the open,
 * closed and other counts, the most recent record date and the counts by shared severity with the city's own labels
 * (requirements 7.2 to 7.5 and 7.7), and a link to the sources (requirement 9.1). Every count comes from the summary.
 */
import type { ReactNode } from "react";
import { PlainSentenceCard } from "../../components/plain-sentence-card";
import { TextLink } from "../../components/text-link";
import { useUi } from "../../provider";
import type { AppMessages } from "../app-messages";
import { plainSentences, type ReportView, type SentenceMode } from "../logic/report-view";

export interface SummaryPartProps {
  view: ReportView;
  messages: AppMessages;
  mode: SentenceMode;
  /** The sources card's address on this page, when the report shows it. */
  sourcesHref?: string;
}

export function SummaryPart({ view, messages, mode, sourcesHref }: SummaryPartProps): ReactNode {
  const ui = useUi();
  if (view.summary === undefined) return null;
  const sentences = plainSentences(view.summary, mode, messages, ui.locale, (value) => ui.number(value));
  if (sentences === undefined) return null;
  return (
    <div className="flex flex-col gap-1" data-part="summary">
      <PlainSentenceCard sentence={sentences.sentence} supporting={sentences.supporting} summary={view.summary} severityRows={view.severityRows} />
      {sourcesHref !== undefined && (
        <div className="pl-1">
          <TextLink kind="action" href={sourcesHref}>
            {ui.t("screen.report.seeSources")}
          </TextLink>
        </div>
      )}
    </div>
  );
}
