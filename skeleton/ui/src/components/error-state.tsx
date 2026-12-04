"use client";
import { useId, type ReactNode } from "react";
import { Icon } from "../icons";
import { useUi } from "../provider";
import { Button } from "./button";
import { Card } from "./card";
export interface ErrorStateProps {
  /** Loads the content again. */
  onRetry: () => void;
}
/**
 * Content that could not be loaded (N14, requirement 21.3): a card with padding 20, a 24 px alert icon in `text`, the
 * heading "This could not be loaded." at `--text-section`, a plain message at `--text-body` in `text-muted`, and the
 * main button "Try again". No error code is ever shown. The heading and message are a status message, so a screen
 * reader hears them when the error replaces content that was loading.
 */
export function ErrorState({ onRetry }: ErrorStateProps): ReactNode {
  const ui = useUi();
  const headingId = useId();
  return (
    <Card as="section" aria-labelledby={headingId} padding={20} className="flex flex-col gap-3">
      <div role="status" className="flex flex-col gap-2">
        <Icon name="alert" size={24} className="text-text" />
        <h2 id={headingId} className="font-heading text-section text-text">
          {ui.t("error.title")}
        </h2>
        <p className="font-body text-body text-text-muted">{ui.t("error.body")}</p>
      </div>
      <Button onPress={onRetry}>{ui.t("error.retry")}</Button>
    </Card>
  );
}
