/** kit-ui task 2.2: app wording, dataset names and the check that two languages of an app's wording agree. */
import { describe, expect, it } from "vitest";
import { checkAppWording, fillText, wordingProblems, type AppMessages } from "../../src/screens/app-messages";
import { FEATURE_SWITCHES, type AppConfig } from "../../src/screens/config";
import { datasetName } from "../../src/screens/logic/datasets";

const wording: AppMessages = {
  appName: "Lease Check",
  description: "Look up a building's city records.",
  otherApp: { prompt: "Checking a restaurant instead?", name: "Open Inspection Finder" },
  home: { headline: "H", intro: "I", searchLabel: "Address", searchPlaceholder: "Start typing", searchSubmit: "Check building", resultsHeading: "Buildings that match" },
  report: { title: "Building check", sentence: { one: "{count} thing is still open here.", other: "{count} things are still open here." }, supporting: "The most recent report was in {month}.", allHeading: "All records" },
  datasets: { "housing-violations": "Housing violations" },
};

const config = (parts: AppConfig["report"]["parts"]): AppConfig => ({
  app: "lease-check",
  siteUrl: "https://a.example",
  otherAppUrl: "https://b.example",
  switches: Object.fromEntries(FEATURE_SWITCHES.map((s) => [s, false])) as AppConfig["switches"],
  services: {},
  report: { parts },
  search: { placeKind: "building" },
});

describe("datasetName", () => {
  const city = { name: "New York City" };
  it("gives the app's name for a dataset it names", () => {
    expect(datasetName(wording, city, { datasetKey: "housing-violations", kind: "violation" }, "en")).toBe("Housing violations");
  });
  it("falls back to the city and the kind of record, so a new city needs no app wording", () => {
    expect(datasetName(wording, city, { datasetKey: "housing-complaints", kind: "complaint" }, "en")).toBe("New York City complaint records");
    expect(datasetName(wording, { name: "Chicago" }, { datasetKey: "building-violations", kind: "violation" }, "en")).toBe("Chicago violation records");
    expect(datasetName(wording, { name: "Chicago" }, { datasetKey: "food-inspections", kind: "inspection" }, "es")).toBe("Registros de inspecciones de Chicago");
  });
  it("does not read inherited keys as names", () => {
    expect(datasetName(wording, city, { datasetKey: "toString", kind: "permit" }, "en")).toBe("New York City permit records");
  });
});

describe("checkAppWording", () => {
  it("accepts wording that has every text its parts show", () => {
    expect(checkAppWording(config(["address", "summary", "records", "sources"]), wording)).toBe(wording);
  });
  it("names each text the open-records part needs and the wording lacks", () => {
    expect(() => checkAppWording(config(["open-records"]), wording)).toThrow(/report\.sentenceNoneOpen \(for the "open-records" part\)[\s\S]*report\.seeAll/);
  });
  it("names each text of parts the serious part needs, and accepts the wording once they are plain texts", () => {
    expect(() => checkAppWording(config(["serious"]), wording)).toThrow(/parts\.serious\.heading \(for the "serious" part\)[\s\S]*parts\.serious\.none/);
    const plural = { ...wording, parts: { serious: { heading: "Serious violations", none: { one: "{count}", other: "{count}" } } } };
    expect(() => checkAppWording(config(["serious"]), plural)).toThrow(/parts\.serious\.none/);
    const full = { ...wording, parts: { serious: { heading: "Serious violations", none: "None of these records are marked as serious by the city." } } };
    expect(checkAppWording(config(["serious"]), full)).toBe(full);
  });
  it("names the heading and each question rule of decision 002 the questions part needs, and accepts plural rule texts", () => {
    expect(() => checkAppWording(config(["questions"]), wording)).toThrow(
      /parts\.questions\.heading \(for the "questions" part\)[\s\S]*parts\.questions\.open-serious[\s\S]*parts\.questions\.open-other[\s\S]*parts\.questions\.open-over-a-year[\s\S]*parts\.questions\.repeated-category[\s\S]*parts\.questions\.recent-complaints/,
    );
    const rule = { one: "{count} record.", other: "{count} records." };
    const questions = { heading: "Ask the landlord", "open-serious": rule, "open-other": rule, "open-over-a-year": rule, "repeated-category": "{count} in {category}.", "recent-complaints": rule };
    const full = { ...wording, parts: { questions } };
    expect(checkAppWording(config(["questions"]), full)).toBe(full);
    const noRule = { ...wording, parts: { questions: { ...questions, "recent-complaints": undefined as unknown as string } } };
    expect(() => checkAppWording(config(["questions"]), noRule)).toThrow(/parts\.questions\.recent-complaints/);
    const pluralHeading = { ...wording, parts: { questions: { ...questions, heading: rule } } };
    expect(() => checkAppWording(config(["questions"]), pluralHeading)).toThrow(/parts\.questions\.heading/);
  });
});

describe("wordingProblems", () => {
  const spanish = {
    ...wording,
    report: { ...wording.report, sentence: { one: "Queda {count} cosa abierta aquí.", many: "Quedan {count} cosas abiertas aquí.", other: "Quedan {count} cosas abiertas aquí." }, supporting: "El informe más reciente fue en {month}." },
  };
  it("finds nothing when the keys, placeholders and plural forms agree", () => {
    expect(wordingProblems({ locale: "en", messages: wording }, { locale: "es", messages: spanish })).toEqual([]);
  });
  it("finds a missing key in either language", () => {
    const { allHeading: _a, ...report } = spanish.report;
    expect(wordingProblems({ locale: "en", messages: wording }, { locale: "es", messages: { ...spanish, report } })).toEqual(["es lacks report.allHeading"]);
    expect(wordingProblems({ locale: "en", messages: wording }, { locale: "es", messages: { ...spanish, extra: "x" } })).toEqual(["en lacks extra"]);
  });
  it("finds different placeholders and a text against a plural message", () => {
    const bad = { ...spanish, report: { ...spanish.report, supporting: "El informe más reciente fue el {date}.", title: { one: "{count}", many: "{count}", other: "{count}" } } };
    const found = wordingProblems({ locale: "en", messages: wording }, { locale: "es", messages: bad });
    expect(found).toContain('report.supporting: placeholders ["month"] in en, ["date"] in es');
    expect(found).toContain("report.title: is a text in en and not in es");
  });
  it("finds a missing or unused plural form and a form without {count}", () => {
    const bad = { ...spanish, report: { ...spanish.report, sentence: { one: "Queda una cosa abierta.", zero: "{count}", other: "Quedan {count} cosas." } } };
    const found = wordingProblems({ locale: "en", messages: wording }, { locale: "es", messages: bad });
    expect(found).toContain('es report.sentence: needs the plural form "many"');
    expect(found).toContain('es report.sentence: has the plural form "zero", which es-US does not use');
    expect(found).toContain('es report.sentence: the plural form "one" does not hold {count}');
  });
});

describe("fillText", () => {
  it("chooses the plural form with Intl.PluralRules and fills the placeholders", () => {
    expect(fillText("en", wording.report.sentence, { count: 1 })).toBe("1 thing is still open here.");
    expect(fillText("en", wording.report.sentence, { count: 3 })).toBe("3 things are still open here.");
    expect(fillText("en", "The most recent report was in {month}.", { month: "October 2026" })).toBe("The most recent report was in October 2026.");
  });
  it("names a missing parameter", () => {
    expect(() => fillText("en", "in {month}.")).toThrow('fillText: missing parameter "month"');
    expect(() => fillText("en", wording.report.sentence)).toThrow('numeric "count"');
  });
});
