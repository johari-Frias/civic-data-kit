import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { LOADED_AT } from "../../stories/data";
import { atWidth, localeOf, textOf } from "../../stories/helpers";
import { t } from "../messages/format";
import type { Coverage } from "../types";
import { EmptyState } from "./empty-state";
/** N13 and requirement 21.1 and 21.2, on the report column. */
const meta = {
  title: "Report/EmptyState",
  args: { onRetry: fn() },
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
} satisfies Meta<{ onRetry: () => void }>;
export default meta;
type Story = StoryObj<typeof meta>;
type Globals = Record<string, unknown>;
const complete = (globals: Globals): Coverage => {
  const text = textOf(globals);
  return {
    complete: true,
    datasets: [
      { name: text.datasetViolations, freshness: { loadedAt: LOADED_AT, stale: false } },
      { name: text.datasetComplaints, freshness: { loadedAt: "2026-11-22T06:00:00Z", stale: false } },
    ],
  };
};
const incomplete = (globals: Globals): Coverage => {
  const text = textOf(globals);
  return {
    complete: false,
    datasets: [
      { name: text.datasetViolations, covered: true, freshness: { loadedAt: LOADED_AT, stale: false } },
      { name: text.datasetComplaints, covered: false },
    ],
  };
};
/** Every source read and no records: the fixed sentence and the datasets searched, with when each was loaded. */
export const NoneFound: Story = {
  render: (_args, { globals }) => <EmptyState coverage={complete(globals)} />,
  play: async ({ canvas, globals }) => {
    const locale = localeOf(globals);
    await expect(canvas.getByRole("heading", { level: 2 })).toHaveTextContent(t(locale, "empty.none"));
    await expect(canvas.getByText(t(locale, "empty.searched"))).toBeVisible();
    await expect(canvas.getAllByRole("listitem")).toHaveLength(2);
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};
/** A source could not be read: the fixed sentence is never shown, and the unread dataset is named (DS13). */
export const Incomplete: Story = {
  render: (args, { globals }) => <EmptyState coverage={incomplete(globals)} onRetry={args.onRetry} />,
  play: async ({ canvas, canvasElement, globals, userEvent, args }) => {
    const locale = localeOf(globals);
    await expect(canvasElement).not.toHaveTextContent(t(locale, "empty.none"));
    await expect(canvas.getByRole("heading", { level: 2 })).toHaveTextContent(t(locale, "empty.incomplete.title"));
    await expect(canvas.getByText(t(locale, "empty.datasetFailed", { dataset: textOf(globals).datasetComplaints }))).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: t(locale, "empty.retry") }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};
/** Nothing could be read, and the app gives no way to try again. */
export const NothingRead: Story = {
  render: (_args, { globals }) => {
    const text = textOf(globals);
    return (
      <EmptyState
        coverage={{
          complete: false,
          datasets: [
            { name: text.datasetViolations, covered: false },
            { name: text.datasetComplaints, covered: false },
          ],
        }}
      />
    );
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};
export const NoneFoundAt390: Story = { ...NoneFound, decorators: [atWidth(390)] };
export const NoneFoundAt320: Story = { ...NoneFound, decorators: [atWidth(320)] };
export const IncompleteAt320: Story = { ...Incomplete, decorators: [atWidth(320)] };
