"use client";
import type { ReactNode } from "react";
import { Icon } from "../icons";

export interface AppMarkProps {
  /** The app's name, from the app's catalogue ("Lease Check"). */
  appName: string;
}

/**
 * The app mark of the home top bar (design.md 6.3): the 40 px `accent` logo tile with the 22 px house icon in
 * `on-accent`, and the app name at `--text-app-name`, 10 px apart. The tile is the placeholder logo until the
 * maintainer approves a final one (requirement 8.5).
 */
export function AppMark({ appName }: AppMarkProps): ReactNode {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="inline-flex size-logo shrink-0 items-center justify-center rounded-logo bg-accent text-on-accent">
        <Icon name="house" size={22} />
      </span>
      <span className="font-heading text-app-name text-text">{appName}</span>
    </span>
  );
}
