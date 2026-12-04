import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { buildingRecords } from "../../stories/data";
import { atWidth, localeOf, textOf } from "../../stories/helpers";
import { t } from "../messages/format";
import { viewsOf } from "../../stories/record-views";
import { RecordList } from "./record-list";

const OPEN = buildingRecords.filter((r) => r.status === "open");
const EMPTY = { en: "Nothing is open here right now.", es: "Ahora no hay nada abierto aquí." } as const;

const meta = {
  title: "Records/RecordList",
  component: RecordList,
  args: { heading: "What is still open", rows: [] },
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
} satisfies Meta<typeof RecordList>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The designed list: open records and the row-end link. */
export const OpenWithSeeAll: Story = {
  render: (_, { globals }) => (
    <RecordList
      heading={textOf(globals).recordsHeading}
      rows={viewsOf(globals, OPEN)}
      end={{ href: "#all-records", label: textOf(globals).seeAll }}
    />
  ),
  play: async ({ canvas, globals }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(OPEN.length);
    await expect(canvas.getByRole("link", { name: textOf(globals).seeAll })).toHaveAttribute("href", "#all-records");
  },
};

/** Every record: open and closed, violations and complaints, each wording case. */
export const AllRecords: Story = {
  render: (_, { globals }) => <RecordList heading={textOf(globals).recordsHeading} rows={viewsOf(globals)} />,
};

/** No rows and no filter chosen: the app's sentence. */
export const NoneOpen: Story = {
  render: (_, { globals }) => <RecordList heading={textOf(globals).recordsHeading} rows={[]} emptyText={EMPTY[localeOf(globals)]} />,
};

/** The filters leave no rows: the no-match message and "Clear filters", never the empty-state sentence (requirement 14.7). */
export const FiltersLeaveNone: Story = {
  args: { onClearFilters: fn() },
  render: (args, { globals }) => <RecordList heading={textOf(globals).recordsHeading} rows={[]} onClearFilters={args.onClearFilters} />,
  play: async ({ args, canvas, canvasElement, userEvent, globals }) => {
    const locale = localeOf(globals);
    await expect(canvasElement).toHaveTextContent(t(locale, "filters.none"));
    await expect(canvasElement).not.toHaveTextContent(t(locale, "empty.none"));
    await userEvent.click(canvas.getByRole("button", { name: t(locale, "filters.clear") }));
    await expect(args.onClearFilters).toHaveBeenCalledOnce();
  },
};

export const AllAt390: Story = { ...AllRecords, decorators: [atWidth(390)] };
export const AllAt320: Story = { ...AllRecords, decorators: [atWidth(320)] };
