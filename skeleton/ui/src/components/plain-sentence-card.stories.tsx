import { summarise } from "@civic-data-kit/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { LOADED_AT, buildingPlace, buildingRecords, buildingSummary, businessPlace, businessRecords } from "../../stories/data";
import { atWidth, localeOf } from "../../stories/helpers";
import { severityRows } from "../logic/severity-rows";
import { t } from "../messages/format";
import { PlainSentenceCard } from "./plain-sentence-card";

/** The apps' sentences, as their catalogues would write them from the summary. */
const SENTENCES = {
  en: {
    some: "4 things are still open here.",
    someSupporting: "4 older ones were closed. The most recent record is from November 2026.",
    none: "Nothing is open here right now.",
    noneSupporting: "The city closed every record it has for this building.",
    business: "The city inspected this place 3 times.",
    businessSupporting: "Each record is one item the inspector listed.",
    long: "4 things are still open here, and 4 older ones were closed.",
  },
  es: {
    some: "Aquí siguen abiertas 4 cosas.",
    someSupporting: "Se cerraron 4 más antiguas. El registro más reciente es de noviembre de 2026.",
    none: "Ahora no hay nada abierto aquí.",
    noneSupporting: "La ciudad cerró todos los registros que tiene de este edificio.",
    business: "La ciudad inspeccionó este lugar 3 veces.",
    businessSupporting: "Cada registro es un punto que anotó el inspector.",
    long: "Aquí siguen abiertas 4 cosas, y se cerraron 4 más antiguas.",
  },
} as const;
const text = (globals: Record<string, unknown>): (typeof SENTENCES)["en" | "es"] => SENTENCES[localeOf(globals)];

const closedRecords = buildingRecords.filter((r) => r.status === "closed");
const closedSummary = summarise(buildingPlace.placeId, closedRecords, { dataLoadedAt: LOADED_AT, stale: false });
const businessSummary = summarise(businessPlace.placeId, businessRecords, { dataLoadedAt: LOADED_AT, stale: false });
const notRated = buildingRecords.filter((r) => r.severity === "unknown");
const notRatedSummary = summarise(buildingPlace.placeId, notRated, { dataLoadedAt: LOADED_AT, stale: false });

const meta = {
  title: "Summary/PlainSentenceCard",
  component: PlainSentenceCard,
  args: { sentence: SENTENCES.en.some, supporting: SENTENCES.en.someSupporting, summary: buildingSummary },
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
} satisfies Meta<typeof PlainSentenceCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Open and closed records: the sentence, the pills and the most recent record date. */
export const WithRecords: Story = {
  render: (args, { globals }) => <PlainSentenceCard {...args} sentence={text(globals).some} supporting={text(globals).someSupporting} />,
  play: async ({ canvasElement, globals }) => {
    const locale = localeOf(globals);
    await expect(canvasElement).toHaveTextContent(t(locale, "count.open", { count: 4 }));
    await expect(canvasElement).toHaveTextContent(t(locale, "count.closed", { count: 4 }));
    await expect(canvasElement).toHaveTextContent(t(locale, "summary.mostRecent"));
  },
};

export const NoneOpen: Story = {
  args: { summary: closedSummary },
  render: (args, { globals }) => <PlainSentenceCard {...args} sentence={text(globals).none} supporting={text(globals).noneSupporting} />,
};

/** N3: the breakdown by severity, with the city's labels at each level. */
export const SeverityBreakdown: Story = {
  args: { severityRows: severityRows(buildingRecords) },
  render: (args, { globals }) => <PlainSentenceCard {...args} sentence={text(globals).some} supporting={text(globals).someSupporting} />,
  play: async ({ canvas, canvasElement, globals }) => {
    const locale = localeOf(globals);
    await expect(canvas.getByRole("heading", { level: 3, name: t(locale, "breakdown.heading") })).toBeVisible();
    await expect(canvasElement.querySelectorAll("[data-severity-row]")).toHaveLength(5);
  },
};

/** One level only. */
export const OneLevel: Story = {
  args: {
    summary: summarise(buildingPlace.placeId, buildingRecords.slice(0, 2), { dataLoadedAt: LOADED_AT, stale: false }),
    severityRows: severityRows(buildingRecords.slice(0, 2)),
  },
  render: (args, { globals }) => <PlainSentenceCard {...args} sentence={text(globals).some} supporting={text(globals).someSupporting} />,
};

/** Only "not rated" records: no breakdown, the pills suffice (N3). */
export const OnlyNotRated: Story = {
  args: { summary: notRatedSummary, severityRows: severityRows(notRated) },
  render: (args, { globals }) => <PlainSentenceCard {...args} sentence={text(globals).some} supporting={text(globals).someSupporting} />,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-breakdown]")).toBeNull();
  },
};

/** A business whose records have another status: the "other status" pill joins the open and closed pills. */
export const BusinessOtherStatus: Story = {
  args: { summary: businessSummary, severityRows: severityRows(businessRecords) },
  render: (args, { globals }) => <PlainSentenceCard {...args} sentence={text(globals).business} supporting={text(globals).businessSupporting} />,
  play: async ({ canvasElement, globals }) => {
    await expect(canvasElement).toHaveTextContent(t(localeOf(globals), "count.other", { count: 3 }));
  },
};

/** Stale data does not change the card: the freshness line and the stale notice say it. */
export const Stale: Story = {
  args: { summary: { ...buildingSummary, stale: true } },
  render: (args, { globals }) => <PlainSentenceCard {...args} sentence={text(globals).some} supporting={text(globals).someSupporting} />,
};

const Long: Story = {
  args: { severityRows: severityRows(buildingRecords) },
  render: (args, { globals }) => <PlainSentenceCard {...args} sentence={text(globals).long} supporting={text(globals).someSupporting} />,
};
export const LongAt390: Story = { ...Long, decorators: [atWidth(390)] };
export const LongAt320: Story = { ...Long, decorators: [atWidth(320)] };
