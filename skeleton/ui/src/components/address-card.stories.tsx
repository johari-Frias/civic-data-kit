import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { LOADED_AT, buildingPlace, businessPlace } from "../../stories/data";
import { atWidth, localeOf } from "../../stories/helpers";
import { t } from "../messages/format";
import { AddressCard } from "./address-card";

const fresh = { loadedAt: LOADED_AT, stale: false };

const meta = {
  title: "Summary/AddressCard",
  component: AddressCard,
  args: { place: buildingPlace, openCount: 4, freshness: fresh },
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
} satisfies Meta<typeof AddressCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A building with open records: the outline marks them, and the freshness line says when the data was loaded. */
export const WithRecords: Story = {
  play: async ({ canvas, globals }) => {
    const locale = localeOf(globals);
    await expect(canvas.getByRole("heading", { level: 1, name: buildingPlace.address })).toBeVisible();
    await expect(canvas.getByRole("img", { name: t(locale, "outline.some", { count: 4 }) })).toBeVisible();
  },
};

export const NoneOpen: Story = { args: { openCount: 0 } };

/** A business: the trade name is the heading and the address takes the next line. */
export const Business: Story = {
  args: { place: businessPlace, openCount: 0 },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: businessPlace.tradeName })).toBeVisible();
    await expect(canvas.getByText(businessPlace.address)).toBeVisible();
  },
};

/** Stale data (N17): the clock icon and "It may be out of date." */
export const Stale: Story = {
  args: { freshness: { loadedAt: "2026-10-01T06:00:00Z", stale: true } },
  play: async ({ canvasElement, globals }) => {
    const tail = t(localeOf(globals), "fresh.loadedStale", { time: "\u0000" }).split("\u0000")[1] ?? "";
    await expect(canvasElement).toHaveTextContent(tail.trim());
  },
};

/** Data from a snapshot (N17): the archive icon and "Snapshot from {date}". */
export const Snapshot: Story = { args: { freshness: { loadedAt: LOADED_AT, stale: false, snapshotTakenAt: "2026-11-20T06:00:00Z" } } };

/** More open records than the outline marks: the text alternative states the full number. */
export const ManyOpen: Story = { args: { openCount: 250 } };

/** Spanish and long text at phone widths (requirement 25.4). */
const LongAddress: Story = {
  args: { place: { ...buildingPlace, address: "4000 Example Boulevard Northwest, Building C", locality: "Exampleton Heights" }, openCount: 3 },
};
export const LongAt390: Story = { ...LongAddress, decorators: [atWidth(390)] };
export const LongAt320: Story = { ...LongAddress, decorators: [atWidth(320)] };
