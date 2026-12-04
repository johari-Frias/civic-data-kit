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
  parts: {
    // Questions to ask the landlord (lease-check design.md "Wording" and decision 11, requirement 9): one text per rule
    // of docs/decisions/002, worded from the rule's numbers. They ask and never judge or describe an owner. The category
    // is the city's own text, as published. `repeated-category` has one form: its count is 3 or more (decision 002).
    questions: {
      heading: "Ask the landlord",
      "open-serious": {
        one: "The city lists {count} serious record that is still open. What is being done about it?",
        other: "The city lists {count} serious records that are still open. What is being done about them?",
      },
      "open-other": {
        one: "The city lists {count} open record that is not marked serious. Has it been fixed?",
        other: "The city lists {count} open records that are not marked serious. Which of them have been fixed?",
      },
      "open-over-a-year": {
        one: "The city lists {count} open record that is more than a year old, from {oldestYear}. What is the plan for it?",
        other: "The city lists {count} open records that are more than a year old, the oldest from {oldestYear}. What is the plan for them?",
      },
      "repeated-category": "The city lists {count} records in its category “{category}” from the last three years. What has been done about them?",
      "recent-complaints": {
        one: "The city received {count} complaint about this building in the last year. What was it about, and was it resolved?",
        other: "The city received {count} complaints about this building in the last year. What were they about, and were they resolved?",
      },
    },
  },
};

export default en;
