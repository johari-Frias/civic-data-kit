/**
 * Invented data for stories and tests. Every place, record and text here is made up: no person, no real building and
 * no real business. Dates are fixed, and the stories' clock is fixed at 2026-11-23T12:00:00Z, so nothing changes
 * between runs. The reference screens' sample content (docs/design-reference) is kept out of this file on purpose.
 */
import type { CivicRecord, GlossaryEntry, Place, Summary } from "@civic-data-kit/core";

export const LOADED_AT = "2026-11-21T06:00:00Z";
export const SOURCE_UPDATED_AT = "2026-11-20T06:00:00Z";
const CITY = "testcity";

export const buildingPlace: Place = {
  placeId: `${CITY}:example-building:1001`,
  city: CITY,
  kind: "building",
  address: "40 Fern Example Road",
  normalisedAddress: "40 FERN EXAMPLE RD EXAMPLETON 00000",
  locality: "Exampleton",
  postcode: "00000",
  lat: 40.7001,
  lon: -73.9001,
};

export const businessPlace: Place = {
  placeId: `${CITY}:example-business:2001`,
  city: CITY,
  kind: "business",
  address: "12 Sample Row",
  normalisedAddress: "12 SAMPLE ROW EXAMPLETON 00000",
  locality: "Exampleton",
  postcode: "00000",
  tradeName: "Example Corner Cafe",
  lat: 40.7012,
  lon: -73.9012,
};

type RecordInit = Pick<CivicRecord, "eventDate" | "status" | "severity"> & Partial<CivicRecord> & { n: number };

function record(placeId: string, datasetKey: string, kind: CivicRecord["kind"], init: RecordInit): CivicRecord {
  const { n, ...rest } = init;
  return {
    id: `${CITY}:${datasetKey}:${String(n).padStart(4, "0")}`,
    city: CITY,
    datasetKey,
    kind,
    placeId,
    sourceUrl: `https://data.example.org/records/${datasetKey}/${n}`,
    loadedAt: LOADED_AT,
    ...rest,
  };
}

const b = buildingPlace.placeId;

/** A building's records: open and closed, every severity, violations and complaints, with and without a description. */
export const buildingRecords: CivicRecord[] = [
  record(b, "violations", "violation", { n: 1, eventDate: "2026-10-21", status: "open", severity: "high", sourceSeverityLabel: "Class X", category: "C1", description: "Hallway light not working on the third floor." }),
  record(b, "violations", "violation", { n: 2, eventDate: "2026-09-16", status: "open", severity: "high", sourceSeverityLabel: "Class X", category: "C1", description: "Entrance door lock not working." }),
  record(b, "violations", "violation", { n: 3, eventDate: "2026-08-26", status: "open", severity: "medium", sourceSeverityLabel: "Class Y", category: "C2" }),
  record(b, "violations", "violation", { n: 4, eventDate: "2025-11-19", status: "closed", closedDate: "2025-12-29", severity: "low", sourceSeverityLabel: "Class Z", category: "C3", description: "Paint peeling on a hallway wall." }),
  record(b, "violations", "violation", { n: 5, eventDate: "2024-06-11", status: "closed", closedDate: "2024-07-22", severity: "info", sourceSeverityLabel: "Class W", category: "C3", description: "Notice not posted at the entrance." }),
  record(b, "complaints", "complaint", { n: 6, eventDate: "2026-11-04", status: "open", severity: "unknown", sourceSeverityLabel: "Type Alpha", category: "CAT-A", description: "Complaint about a noisy pipe." }),
  record(b, "complaints", "complaint", { n: 7, eventDate: "2025-03-03", status: "closed", closedDate: "2025-03-07", severity: "unknown", sourceSeverityLabel: "Type Beta", category: "CAT-B", description: "Complaint about a stuck window." }),
  record(b, "complaints", "complaint", { n: 8, eventDate: "2023-02-13", status: "closed", closedDate: "2023-02-27", severity: "unknown", category: "CAT-A", description: "Complaint about a broken mailbox." }),
];

const c = businessPlace.placeId;

/** A business's inspection records, newest first in time order: a result, a grade and a score, as the city published them. */
export const businessRecords: CivicRecord[] = [
  record(c, "inspections", "inspection", { n: 101, eventDate: "2026-10-05", status: "other", severity: "high", sourceSeverityLabel: "Level 1", category: "V1", description: "Food was not kept at a safe temperature.", result: "Items to fix were listed.", grade: "B", score: 19 }),
  record(c, "inspections", "inspection", { n: 102, eventDate: "2026-10-05", status: "other", severity: "low", sourceSeverityLabel: "Level 3", category: "V2", description: "Floor was not kept clean.", result: "Items to fix were listed.", grade: "B", score: 19 }),
  record(c, "inspections", "inspection", { n: 103, eventDate: "2025-09-12", status: "other", severity: "info", sourceSeverityLabel: "Level 4", description: "No items to fix were listed.", result: "No items to fix were listed.", grade: "A", score: 5 }),
];

/** A summary built by hand for stories that do not run the real summary code. Tests check it against `summarise`. */
export const buildingSummary: Summary = {
  placeId: b,
  total: 8,
  open: 4,
  closed: 4,
  bySeverity: {
    high: { open: 2, closed: 0 },
    medium: { open: 1, closed: 0 },
    low: { open: 0, closed: 1 },
    info: { open: 0, closed: 1 },
    unknown: { open: 1, closed: 2 },
  },
  mostRecent: { id: `${CITY}:complaints:0006`, eventDate: "2026-11-04" },
  byYear: [
    { year: 2023, count: 1 },
    { year: 2024, count: 1 },
    { year: 2025, count: 2 },
    { year: 2026, count: 4 },
  ],
  dataLoadedAt: LOADED_AT,
  stale: false,
};

/** Glossary entries: one reviewed, one not. An unreviewed entry must never be shown (DS14). */
export const glossary: GlossaryEntry[] = [
  {
    datasetKey: "violations",
    category: "C1",
    plain: { en: "The city recorded a problem with a light or a lock.", es: "La ciudad registró un problema con una luz o una cerradura." },
    sourceText: "REPAIR OR REPLACE THE LIGHT OR THE LOCK",
    reviewedBy: "Tenant organiser",
    reviewed: true,
  },
  {
    datasetKey: "violations",
    category: "C2",
    plain: { en: "The city recorded a problem with a wall or ceiling.", es: "La ciudad registró un problema con una pared o un techo." },
    sourceText: "REPAIR THE EXAMPLE SURFACE",
    reviewedBy: "",
    reviewed: false,
  },
];

/** App-level text, as an app's own catalogue would give it to the components (headings, labels, questions). */
export const appText = {
  en: {
    appName: "Lease Check",
    searchLabel: "Address",
    searchPlaceholder: "Start typing an address",
    searchSubmit: "Check building",
    recordsHeading: "What is still open",
    questionsHeading: "Ask the landlord",
    questionOne: "Has the hallway light been fixed, and since what date?",
    questionTwo: "When will the open problems be fixed?",
    historyHeading: "Inspection history",
    reportsByYear: "Reports by year",
    seeAll: "See all 9 reports",
    screenTitle: "Building check",
    back: "Back to search",
    share: "Share this report",
    homeFooterLead: "Checking a restaurant instead?",
    homeFooterLink: "Open Inspection Finder",
    reportFooterLink: "How this works and where the data comes from",
    methodLink: "How this is worked out",
    chipTheme: "Lights and locks (2)",
    chipThemeLong: "Hallway lights, entrance locks and the doors to the yard (3)",
    longButton: "Check this building and its records",
    datasetViolations: "Housing violations",
    datasetComplaints: "Housing complaints",
    cityDisclaimer: "This data is provided as is. The city does not promise that it is complete or correct.",
  },
  es: {
    appName: "Revisar el edificio",
    searchLabel: "Dirección",
    searchPlaceholder: "Empiece a escribir una dirección",
    searchSubmit: "Revisar el edificio",
    recordsHeading: "Lo que sigue abierto",
    questionsHeading: "Pregunte al arrendador",
    questionOne: "¿Ya se arregló la luz del pasillo, y desde qué fecha?",
    questionTwo: "¿Cuándo se arreglarán los problemas abiertos?",
    historyHeading: "Historial de inspecciones",
    reportsByYear: "Informes por año",
    seeAll: "Ver los 9 informes",
    screenTitle: "Revisión del edificio",
    back: "Volver a la búsqueda",
    share: "Compartir este informe",
    homeFooterLead: "¿Quiere revisar un restaurante?",
    homeFooterLink: "Abrir Buscador de Inspecciones",
    reportFooterLink: "Cómo funciona y de dónde vienen los datos",
    methodLink: "Cómo se calcula esto",
    chipTheme: "Luces y cerraduras (2)",
    chipThemeLong: "Luces del pasillo, cerraduras de la entrada y las puertas del patio (3)",
    longButton: "Revisar este edificio y sus registros",
    datasetViolations: "Infracciones de vivienda",
    datasetComplaints: "Quejas de vivienda",
    cityDisclaimer: "Estos datos se ofrecen tal como están. La ciudad no promete que estén completos o correctos.",
  },
} as const;

export const cities = [
  { key: CITY, name: "Exampleton" },
  { key: "othercity", name: "Sampleville" },
];
