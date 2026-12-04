import type { AppMessages } from "@civic-data-kit/ui";

/**
 * Inspection Finder's English wording (inspection-finder design.md "Wording"): the keys the deadline screens use.
 * The report has no open-records part, so it has none of that part's texts. `report.sentence` counts records, not
 * violations: in New York a row is one violation cited at one inspection, or an inspection with none cited.
 */
const en: AppMessages = {
  appName: "Inspection Finder",
  description: "Look up a restaurant's city inspection records in plain words. Free to use, with no sign-in.",
  otherApp: { prompt: "Checking a building before you rent?", name: "Open Lease Check" },
  home: {
    headline: "See what the city's inspectors recorded before you eat.",
    intro: "Type a business name or an address to see the city's inspection records in plain words.",
    searchLabel: "Business name or address",
    searchPlaceholder: "Start typing a name or an address",
    searchSubmit: "Check inspections",
    resultsHeading: "Places that match",
  },
  report: {
    title: "Inspection check",
    sentence: { one: "The city has {count} inspection record for this place.", other: "The city has {count} inspection records for this place." },
    supporting: "The most recent inspection was on {date}.",
    allHeading: "All records",
  },
  datasets: {
    "restaurant-inspections": "Restaurant inspections",
  },
  parts: {
    serious: {
      heading: "Serious violations",
      none: "None of these records are marked as serious by the city.",
    },
    history: {
      heading: "Inspection history",
    },
  },
};

export default en;
