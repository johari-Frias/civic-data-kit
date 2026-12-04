import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { expect, waitFor, within } from "storybook/test";
import { buildingRecords } from "../../stories/data";
import { atWidth, localeOf, textOf } from "../../stories/helpers";
import { viewsOf } from "../../stories/record-views";
import { NO_FILTERS, filterRecords, type FilterValue } from "../logic/filters";
import { t } from "../messages/format";
import type { Locale } from "../messages/keys";
import { RecordFilters } from "./record-filters";
import { RecordList } from "./record-list";

/** The records section as kit-ui composes it: the filters above the record list, which shows the filtered rows. */
function FilteredRecords({ globals, initial = NO_FILTERS }: { globals: Record<string, unknown>; initial?: FilterValue }): ReactNode {
  const [value, setValue] = useState<FilterValue>(initial);
  const shown = new Set(filterRecords(buildingRecords, value).map((r) => r.id));
  return (
    <div className="flex max-w-column flex-col gap-3.5">
      <RecordFilters records={buildingRecords} value={value} onChange={setValue} />
      <RecordList
        heading={textOf(globals).recordsHeading}
        rows={viewsOf(globals).filter((v) => shown.has(v.record.id))}
        onClearFilters={() => setValue(NO_FILTERS)}
      />
    </div>
  );
}

const meta = {
  title: "Records/RecordFilters",
  component: RecordFilters,
  args: { records: buildingRecords, value: NO_FILTERS, onChange: () => undefined },
  render: (_, { globals }) => <FilteredRecords globals={globals} />,
} satisfies Meta<typeof RecordFilters>;
export default meta;
type Story = StoryObj<typeof meta>;

const total = buildingRecords.length;
const count = (pred: (r: (typeof buildingRecords)[number]) => boolean): number => buildingRecords.filter(pred).length;
const showing = (locale: Locale, shown: number): string => t(locale, "filters.showing", { shown, total });
const option = (locale: Locale, word: Parameters<typeof t>[1], n: number): string => t(locale, "filters.option", { word: t(locale, word), count: n });

/** Nothing chosen: "All" in each group, and every record shown. */
export const Default: Story = {
  play: async ({ canvas, globals }) => {
    const locale = localeOf(globals);
    await expect(canvas.getByRole("status")).toHaveTextContent(showing(locale, total));
    await expect(canvas.getAllByRole("radiogroup")).toHaveLength(3);
    const status = canvas.getByRole("radiogroup", { name: t(locale, "filters.status") });
    await expect(within(status).getByRole("radio", { name: t(locale, "filters.all", { count: total }) })).toBeChecked();
  },
};

/** Choosing a filter: the chip shows the check and its word, the list narrows, and the live count says how many are shown. */
export const OneChosen: Story = {
  play: async ({ canvas, canvasElement, userEvent, globals }) => {
    const locale = localeOf(globals);
    const openCount = count((r) => r.status === "open");
    const open = canvas.getByRole("radio", { name: option(locale, "status.open", openCount) });
    await userEvent.click(open);
    await expect(open).toBeChecked();
    await expect(open.querySelector("svg")).not.toBeNull();
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent(showing(locale, openCount)));
    await expect(canvasElement.querySelectorAll("[data-record]")).toHaveLength(openCount);
  },
};

/** Two filters: each count says what the choice would leave with the other filter kept. */
export const TwoChosen: Story = {
  play: async ({ canvas, canvasElement, userEvent, globals }) => {
    const locale = localeOf(globals);
    await userEvent.click(canvas.getByRole("radio", { name: option(locale, "status.open", count((r) => r.status === "open")) }));
    const n = count((r) => r.status === "open" && r.kind === "violation");
    await userEvent.click(canvas.getByRole("radio", { name: option(locale, "record.kindPlural.violation", n) }));
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent(showing(locale, n)));
    await expect(canvasElement.querySelectorAll("[data-record]")).toHaveLength(n);
  },
};

/** Keyboard: Tab reaches the chosen chip, the arrow keys move along the group, Enter chooses, and the focus ring shows. */
export const Keyboard: Story = {
  play: async ({ canvas, userEvent, globals }) => {
    const locale = localeOf(globals);
    await userEvent.tab();
    const status = canvas.getByRole("radiogroup", { name: t(locale, "filters.status") });
    const all = within(status).getByRole("radio", { name: t(locale, "filters.all", { count: total }) });
    await expect(all).toHaveFocus();
    await expect(getComputedStyle(all).outlineStyle).toBe("solid");
    await expect(getComputedStyle(all).outlineWidth).toBe("2px");
    await userEvent.keyboard("{ArrowRight}");
    await expect(within(status).getByRole("radio", { name: option(locale, "status.open", count((r) => r.status === "open")) })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent(showing(locale, count((r) => r.status === "open"))));
    await expect(all).not.toBeChecked();
  },
};

/** Filters that leave no records: the card says none match and offers to clear them; clearing shows every record again. */
export const LeavesNoneAndClear: Story = {
  render: (_, { globals }) => <FilteredRecords globals={globals} initial={{ status: "open", kind: "complaint", severity: "high" }} />,
  play: async ({ canvas, canvasElement, userEvent, globals }) => {
    const locale = localeOf(globals);
    await expect(canvas.getByRole("status")).toHaveTextContent(showing(locale, 0));
    await expect(canvasElement).toHaveTextContent(t(locale, "filters.none"));
    await expect(canvasElement).not.toHaveTextContent(t(locale, "empty.none"));
    await userEvent.click(canvas.getByRole("button", { name: t(locale, "filters.clear") }));
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent(showing(locale, total)));
    await expect(canvasElement.querySelectorAll("[data-record]")).toHaveLength(total);
    await expect(canvas.getByRole("heading", { level: 2, name: textOf(globals).recordsHeading })).toHaveFocus();
  },
};

/** Spanish and long chip labels at phone widths: chips wrap and grow from 44 px. */
export const At390: Story = { decorators: [atWidth(390)] };
export const At320: Story = { decorators: [atWidth(320)] };
