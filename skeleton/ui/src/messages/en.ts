import type { Message } from "./keys";

/**
 * English catalogue: every string a component shows on its own. App-specific text (headings such as "Ask the landlord",
 * button labels, question wording, plain sentences, dataset names) arrives in props from the apps' catalogues.
 * The fixed texts of .kiro/steering/plain-language.md are used exactly.
 */
export const en = {
  // Fixed text (plain-language.md)
  "empty.none": "No records were found, and this does not prove there are no problems.",
  "ai.label": "AI summary. Check the records below.",
  "footer.disclaimer": "These are the city's records. They are not a verdict, and this is not legal advice.",
  "fresh.snapshot": "Snapshot from {date}",

  // Status
  "status.open": "Open",
  "status.closed": "Closed",
  "status.other": "Other status",
  "count.open": { one: "{count} open", other: "{count} open" },
  "count.closed": { one: "{count} closed", other: "{count} closed" },
  "count.other": { one: "{count} other status", other: "{count} other status" },

  // Severity
  "severity.high": "High",
  "severity.medium": "Medium",
  "severity.low": "Low",
  "severity.info": "Information",
  "severity.unknown": "Not rated",
  "severity.cityLabel": "City's label: {label}",
  "breakdown.heading": "By severity",

  // Records
  "record.cityWrote": "The city wrote:",
  "record.standardWording": "The city's standard wording for this type of record:",
  "record.seeOfficial": "See the official record",
  "record.officialSuffix": ", on the city's website",
  "record.kind.violation": "Violation",
  "record.kind.complaint": "Complaint",
  "record.kind.inspection": "Inspection",
  "record.kind.service-request": "Service request",
  "record.kind.permit": "Permit",
  "record.kindPlural.violation": "Violations",
  "record.kindPlural.complaint": "Complaints",
  "record.kindPlural.inspection": "Inspections",
  "record.kindPlural.service-request": "Service requests",
  "record.kindPlural.permit": "Permits",
  "detail.reported": "Reported",
  "detail.closed": "Closed",
  "detail.severity": "Severity",
  "detail.kind": "Kind of record",
  "detail.category": "Category",
  "detail.result": "Result",
  "detail.grade": "Grade",
  "detail.score": "Score",
  "detail.dataset": "Dataset",
  "detail.loaded": "Loaded",
  "latest.heading": "Latest inspection",
  "latest.resultLabel": "Result as the city published it:",
  "latest.grade": "Grade: {grade}",

  // Freshness and notices
  "fresh.loaded": "Loaded {time}",
  "fresh.loadedStale": "Loaded {time}. It may be out of date.",
  "fresh.exact": "Loaded {dateTime}",
  "notice.stale.title": "This data may be out of date.",
  "notice.stale.body": "The city last updated it {sourceTime}. We loaded it {loadedTime}.",
  "notice.snapshot.title": "The city's data service did not answer.",
  "notice.snapshot.body": "This shows a saved copy. Snapshot from {date}.",
  "notice.offline.title": "You are offline.",
  "notice.offline.body": "This shows what was loaded before. Some parts may be missing.",
  "notice.incomplete.title": "Some sources could not be read.",
  "notice.incomplete.body": "Not read: {datasets}. The counts on this page do not include them.",

  // Search
  "search.loading.building": "Looking up addresses.",
  "search.loading.business": "Looking up places.",
  "search.noMatch.building": "No address matches what you typed. Check the spelling, or type the house number and the street.",
  "search.noMatch.business": "No business or address matches what you typed.",
  "search.unavailable": "Suggestions are not available right now. You can still check the address.",
  "search.count": { one: "{count} suggestion", other: "{count} suggestions" },

  // Filters
  "filters.status": "Status",
  "filters.kind": "Kind",
  "filters.severity": "Severity",
  "filters.all": "All ({count})",
  "filters.option": "{word} ({count})",
  "filters.showing": "Showing {shown} of {total} records",
  "filters.none": "None of this place's records match these filters.",
  "filters.clear": "Clear filters",

  // Chart and outline
  "chart.scroll": "Reports by year. Scroll sideways to see every year.",
  "chart.year": "Year",
  "chart.count": "Reports",
  "outline.none": "Building outline with no open records marked",
  "outline.one": "Building outline with 1 open record marked",
  "outline.some": "Building outline with {count} open records marked",
  "outline.more": "Building outline with {shown} of {count} open records marked",

  // AI panel
  "ai.seeRecords": { one: "See {count} record", other: "See {count} records" },
  "ai.machineTranslated": "Machine translated",
  "ai.loading": "Writing a summary from the records.",
  "ai.rejected.title": "AI summary not shown",
  "ai.rejected.body":
    "An AI summary was written, but it did not pass our checks, so it is not shown. The records on this page come from the city.",
  "ai.unavailable": "The AI summary is not available right now.",

  // Empty, error and loading
  "empty.searched": "We searched these city records:",
  "empty.datasetLoaded": "{dataset}, loaded {time}",
  "empty.incomplete.title": "Some of the city's records could not be read.",
  "empty.incomplete.body": "We will not say there are no records until every source has been read.",
  "empty.datasetRead": "{dataset}: read, loaded {time}",
  "empty.datasetFailed": "{dataset}: could not be read",
  "empty.retry": "Try again",
  "error.title": "This could not be loaded.",
  "error.body": "Please try again. If this keeps happening, try again later.",
  "error.retry": "Try again",
  "loading.message": "Loading the records.",

  // Map
  "map.label": "Map of the places in the list below",
  "map.unavailable": "The map could not be shown. The list below has every place.",
  "map.noPlaces": "No places were found here. Try a wider area or another search.",
  "map.noPosition": "Some places have no position on the map. They are in the list.",
  "map.showOnMap": "Show on map",
  "map.seeReport": "See the report",
  "map.selected": "Selected",
  "map.distance": "{distance} mi",

  // Comparison
  "comparison.heading": "Compared with similar buildings",
  "comparison.summary":
    "The city has {place} violation records per apartment for this building. For buildings in {city} with {band} apartments, the typical figure is {typical}.",
  "comparison.bandRange": "{min} to {max}",
  "comparison.bandOpen": "{min} or more",
  "comparison.thisBuilding": "This building",
  "comparison.typical": "Typical building of this size",
  "comparison.method": "How this is worked out",

  // Print
  "print.printed": "Printed {date}",
  "print.loaded": "Data loaded {time}",
  "print.sources": "Sources",

  // Glossary
  "glossary.trigger": "What this means",
  "glossary.close": "Close",

  // Theme, language and footer
  "theme.label": "Theme",
  "theme.device": "Device",
  "theme.light": "Light",
  "theme.dark": "Dark",
  "language.es": "Español",
  "language.en": "English",
  "language.switchToEs": "Switch language to Spanish",
  "language.switchToEn": "Switch language to English",
  "footer.cityDisclaimer": "The city wrote: {disclaimer}",
  "footer.cityTerms": "{city}'s terms of use",
} satisfies Record<string, Message>;
