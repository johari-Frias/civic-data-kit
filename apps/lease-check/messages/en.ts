import type { AppMessages } from "@civic-data-kit/ui";

/**
 * Lease Check's English wording (lease-check design.md "Wording"): the keys the deadline screens use. The headline,
 * intro, label, placeholder, button, title, "What is still open", "See all {count} reports" and the footer prompt are
 * the designs' sample copy (docs/design.md 7.1 and 7.2). Plural messages carry `{count}` in every form.
 */
const en: AppMessages = {
  appName: "Lease Check",
  description: "Look up a building's city records in plain words before you sign a lease. Free to use, with no sign-in.",
  otherApp: { prompt: "Checking a restaurant instead?", name: "Open Inspection Finder" },
  home: {
    headline: "See a building's bones before you sign.",
    intro: "Type an address and see what the city has on record, in plain words.",
    searchLabel: "Address",
    searchPlaceholder: "Start typing an address",
    searchSubmit: "Check building",
    resultsHeading: "Buildings that match",
  },
  report: {
    title: "Building check",
    sentence: { one: "{count} thing is still open here.", other: "{count} things are still open here." },
    sentenceNoneOpen: "Nothing on record is still open here.",
    supporting: {
      one: "The city lists {count} record here as closed. The most recent record is from {month}.",
      other: "The city lists {count} records here as closed. The most recent record is from {month}.",
    },
    supportingNoneClosed: "The city lists no records here as closed. The most recent record is from {month}.",
    openHeading: "What is still open",
    noneOpen: "None of this building's records are open.",
    allHeading: "All records",
    seeAll: { one: "See the {count} report", other: "See all {count} reports" },
  },
  datasets: {
    "housing-violations": "Housing violations",
    "housing-complaints": "Housing complaints",
  },
};

export default en;
