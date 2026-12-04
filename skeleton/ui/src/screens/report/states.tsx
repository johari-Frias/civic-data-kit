"use client";
/**
 * The report's states that are not parts: no records (complete, or incomplete with "Try again"), requirement 14 and
 * property KU5; and the link that does not point to a place (S7, requirement 15.1). A report with no place has no
 * address card, so its empty or incomplete state is the first card under the notices (S8).
 */
import { useId, type ReactNode } from "react";
import { Button } from "../../components/button";
import { Card } from "../../components/card";
import { EmptyState } from "../../components/empty-state";
import { Icon } from "../../icons";
import { useUi } from "../../provider";
import type { ReportView } from "../logic/report-view";

/**
 * No records. Complete: the fixed sentence and the datasets searched with when each was loaded. Not complete: it never
 * says that no records were found, names each source that could not be read and offers "Try again".
 */
export function ReportEmpty({ view, onRetry }: { view: ReportView; onRetry: () => void }): ReactNode {
  return (
    <div data-part="empty">
      <EmptyState coverage={view.coverage} onRetry={onRetry} />
    </div>
  );
}

/** S7: the link does not point to a place the app can show, with the main button back to Home. In the look of N14. */
export function NotFoundState({ homeHref }: { homeHref: string }): ReactNode {
  const ui = useUi();
  const headingId = useId();
  return (
    <Card as="section" aria-labelledby={headingId} padding={20} className="flex flex-col gap-3">
      <div role="status" className="flex flex-col gap-2">
        <Icon name="alert" size={24} className="text-text" />
        <h2 id={headingId} className="font-heading text-section text-text">
          {ui.t("screen.notFound.title")}
        </h2>
        <p className="font-body text-body text-text-muted">{ui.t("screen.notFound.body")}</p>
      </div>
      <Button href={homeHref}>{ui.t("screen.notFound.action")}</Button>
    </Card>
  );
}
