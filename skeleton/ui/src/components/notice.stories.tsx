import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { LOADED_AT, SOURCE_UPDATED_AT } from "../../stories/data";
import { atWidth, textOf } from "../../stories/helpers";
import { Notice } from "./notice";

// The props are a union of kinds, so each story renders its own kind instead of using args.
const meta = {
  title: "Foundations/Notice",
  decorators: [
    (Story) => (
      <div className="max-w-column">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Stale: Story = { render: () => <Notice kind="stale" sourceUpdatedAt={SOURCE_UPDATED_AT} loadedAt={LOADED_AT} /> };

export const Snapshot: Story = { render: () => <Notice kind="snapshot" snapshotTakenAt="2026-11-20T06:00:00Z" /> };

export const Offline: Story = {
  render: () => <Notice kind="offline" />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toBeVisible();
  },
};

export const Incomplete: Story = {
  render: (_args, { globals }) => <Notice kind="incomplete" datasets={[textOf(globals).datasetComplaints]} />,
};

export const IncompleteTwoSources: Story = {
  render: (_args, { globals }) => {
    const text = textOf(globals);
    return <Notice kind="incomplete" datasets={[text.datasetViolations, text.datasetComplaints]} />;
  },
};

export const MapUnavailable: Story = { render: () => <Notice kind="map-unavailable" /> };
/** Stale when the city does not say when it last updated the dataset: the body gives the load time only. */
export const StaleSourceTimeUnknown: Story = { render: () => <Notice kind="stale" loadedAt={LOADED_AT} /> };
/** A report read by the address spelling of one search hit (kit-ui requirement 14.4). */
export const AddressSpelling: Story = { render: () => <Notice kind="address-spelling" /> };
/** Saved places cannot be read or written in this browser (kit-ui S12). */
export const SavingUnavailable: Story = { render: () => <Notice kind="saving-unavailable" /> };
/** The share button copied the report's address (kit-ui S12). */
export const LinkCopied: Story = {
  render: () => <Notice kind="link-copied" />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toBeVisible();
  },
};

export const LongTextAt390: Story = { ...Stale, decorators: [atWidth(390)] };
export const LongTextAt320: Story = { ...Stale, decorators: [atWidth(320)] };
