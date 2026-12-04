import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type ReactNode } from "react";
import { expect } from "storybook/test";
import { LOADED_AT, SOURCE_UPDATED_AT } from "../../stories/data";
import { atWidth, localeOf } from "../../stories/helpers";
import { formatDateTime, formatRelative } from "../format/dates";
/** UiProvider shows exact date-times in the browser's own zone after hydration (Bugfix `load-time-zone`). */
const BROWSER_ZONE = new Intl.DateTimeFormat().resolvedOptions().timeZone;
import { t } from "../messages/format";
import { FreshnessBadge } from "./freshness-badge";
import { Notice } from "./notice";
/** The stories' fixed clock (.storybook/preview.tsx). */
const NOW = new Date("2026-11-23T12:00:00Z");
const SNAPSHOT_AT = "2026-11-20T06:00:00Z";
const meta = {
  title: "Report/FreshnessBadge",
  component: FreshnessBadge,
  decorators: [
    (Story) => (
      <div className="max-w-column rounded-card bg-card p-4.5">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FreshnessBadge>;
export default meta;
type Story = StoryObj<typeof meta>;
/** As designed: "Loaded 2 days ago", with the exact time in the `time` element and in hidden text. */
export const Fresh: Story = {
  args: { freshness: { loadedAt: LOADED_AT, stale: false } },
  play: async ({ canvasElement, globals }) => {
    const locale = localeOf(globals);
    const time = canvasElement.querySelector("time");
    await expect(time).toHaveAttribute("datetime", LOADED_AT);
    await expect(time).toHaveTextContent(formatRelative(LOADED_AT, NOW, locale));
    const line = canvasElement.querySelector("p");
    await expect(line).toHaveTextContent(t(locale, "fresh.loaded", { time: formatRelative(LOADED_AT, NOW, locale) }));
    await expect(line).toHaveTextContent(formatDateTime(LOADED_AT, locale, BROWSER_ZONE));
  },
};
/** Stale (N17): the clock icon and "It may be out of date." */
export const Stale: Story = {
  args: { freshness: { loadedAt: "2026-10-01T06:00:00Z", stale: true } },
  play: async ({ canvasElement, globals }) => {
    const locale = localeOf(globals);
    await expect(canvasElement.querySelector("p")).toHaveTextContent(
      t(locale, "fresh.loadedStale", { time: formatRelative("2026-10-01T06:00:00Z", NOW, locale) }).split(".")[0] as string,
    );
  },
};
/** Snapshot (N17): the archive icon and "Snapshot from {date}". */
export const Snapshot: Story = {
  args: { freshness: { loadedAt: LOADED_AT, stale: true, snapshotTakenAt: SNAPSHOT_AT } },
  play: async ({ canvasElement, globals }) => {
    const locale = localeOf(globals);
    await expect(canvasElement.querySelector("p")).toHaveTextContent(t(locale, "fresh.snapshot", { date: formatDateTime(SNAPSHOT_AT, locale, BROWSER_ZONE) }));
    await expect(canvasElement.querySelector("time")).toHaveAttribute("datetime", SNAPSHOT_AT);
  },
};
/** Loaded a moment ago, on the page ground rather than a card. */
export const JustLoaded: Story = {
  args: { freshness: { loadedAt: "2026-11-23T11:59:30Z", stale: false } },
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
};
/** A report whose data turns out stale after the page has loaded: the badge changes and the notice appears. */
function LateStaleNotice(): ReactNode {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setStale(true), 400);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="flex flex-col gap-3.5">
      {stale && <Notice kind="stale" sourceUpdatedAt={SOURCE_UPDATED_AT} loadedAt={LOADED_AT} />}
      <div className="rounded-card bg-card p-4.5">
        <FreshnessBadge freshness={{ loadedAt: LOADED_AT, stale }} />
      </div>
    </div>
  );
}
/**
 * Requirement 10.5: a notice added after the page has loaded is a status message (`role="status"`, polite), so screen
 * readers announce it, and the badge shows the stale state with its own words and icon at the same time.
 */
export const NoticeAddedAfterRender: StoryObj = {
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
  render: () => <LateStaleNotice />,
  play: async ({ canvas, globals }) => {
    const locale = localeOf(globals);
    await expect(canvas.queryByRole("status")).toBeNull();
    const notice = await canvas.findByRole("status", {}, { timeout: 3000 });
    await expect(notice).toHaveTextContent(t(locale, "notice.stale.title"));
    await expect(notice).toHaveAttribute("role", "status");
    await expect(canvas.getByText(t(locale, "fresh.loadedStale", { time: "\u2063" }).split("\u2063")[1] as string, { exact: false })).toBeVisible();
  },
};
export const StaleAt390: Story = { ...Stale, decorators: [atWidth(390)] };
export const StaleAt320: Story = { ...Stale, decorators: [atWidth(320)] };
export const SnapshotAt320: Story = { ...Snapshot, decorators: [atWidth(320)] };
