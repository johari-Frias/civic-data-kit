"use client";
/**
 * The share button's behaviour on a report (kit-ui task 13.1, requirement 26): the device's share sheet where the
 * browser has one, otherwise the copied link and the status message "Link copied." (S12), and when neither works, a
 * field under the top bar that shows the report's address, selected, with the label "Copy this link" (26.3).
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Card } from "../../components/card";
import { Notice } from "../../components/notice";
import { useUi } from "../../provider";
import { shareReport, type ShareNavigator } from "../logic/share";

/** What the screen shows after the share button: nothing, the copied message, or the field with the address. */
export type ShareStatus = { kind: "none" } | { kind: "copied" } | { kind: "field"; url: string };

/** The share button's handler and what to show after it. Each press starts again from nothing. */
export function useShare(data: { title: string; url: string } | undefined): { status: ShareStatus; share: (() => void) | undefined } {
  const [status, setStatus] = useState<ShareStatus>({ kind: "none" });
  const ticket = useRef(0);
  const title = data?.title;
  const url = data?.url;
  // A new report clears what the last one showed.
  useEffect(() => setStatus({ kind: "none" }), [url]);
  const share = useCallback((): void => {
    if (title === undefined || url === undefined) return;
    const mine = ++ticket.current;
    setStatus({ kind: "none" });
    void shareReport(navigator as ShareNavigator, { title, url }).then((outcome) => {
      if (mine !== ticket.current) return;
      if (outcome === "copied") setStatus({ kind: "copied" });
      else if (outcome === "field") setStatus({ kind: "field", url });
    });
  }, [title, url]);
  return { status, share: data === undefined ? undefined : share };
}

/** The field of requirement 26.3: the address, read-only and selected, so it can be copied by hand. */
export function CopyLinkField({ url }: { url: string }): ReactNode {
  const ui = useUi();
  const id = useId();
  const labelId = useId();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [url]);
  // A region named by its label, because it sits above the main content with the notices (axe "region").
  return (
    <Card as="section" aria-labelledby={labelId} padding={16} className="flex flex-col gap-1.5" data-share="field">
      <label id={labelId} htmlFor={id} className="pl-1 font-body text-small font-bold text-text">
        {ui.t("screen.share.copyLabel")}
      </label>
      <input
        ref={input}
        id={id}
        type="url"
        readOnly
        value={url}
        onFocus={(event) => event.currentTarget.select()}
        className="h-input w-full rounded-input border-2 border-input-border bg-input-bg px-4 font-body text-body text-text"
      />
    </Card>
  );
}

/** What the share button left on screen, in the notices slot under the top bar. */
export function ShareStatusView({ status }: { status: ShareStatus }): ReactNode {
  if (status.kind === "copied") return <Notice kind="link-copied" />;
  if (status.kind === "field") return <CopyLinkField url={status.url} />;
  return null;
}
