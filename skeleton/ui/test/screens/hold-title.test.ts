/**
 * `holdTitle` (report screen): the report's document title stays set when React writes the layout's title back into
 * the head after the report is shown, the bug the Inspection Finder report journey found in WebKit (inspection-finder
 * task 3.2). The test environment has no DOM, so the document and the mutation observer are small stand-ins.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { holdTitle } from "../../src/screens/report";

class FakeObserver {
  static all: FakeObserver[] = [];
  observing = false;
  constructor(private readonly callback: () => void) {
    FakeObserver.all.push(this);
  }
  observe(): void {
    this.observing = true;
  }
  disconnect(): void {
    this.observing = false;
  }
  /** What the browser does after a change to the head. */
  fire(): void {
    if (this.observing) this.callback();
  }
}

function fakeDocument(title: string): Document {
  return { title, head: {} } as unknown as Document;
}

afterEach(() => {
  FakeObserver.all = [];
  vi.unstubAllGlobals();
});

describe("holdTitle", () => {
  it("sets the title, and sets it again when the head's title is written back", () => {
    vi.stubGlobal("MutationObserver", FakeObserver);
    const doc = fakeDocument("Inspection Finder");
    holdTitle(doc, "5 NAPKIN BURGER · Inspection check · Inspection Finder");
    expect(doc.title).toBe("5 NAPKIN BURGER · Inspection check · Inspection Finder");
    doc.title = "Inspection Finder";
    FakeObserver.all.forEach((o) => o.fire());
    expect(doc.title).toBe("5 NAPKIN BURGER · Inspection check · Inspection Finder");
  });

  it("leaves a change that keeps the title alone, and stops keeping it once released", () => {
    vi.stubGlobal("MutationObserver", FakeObserver);
    const doc = fakeDocument("Inspection Finder");
    const release = holdTitle(doc, "A · Inspection check · Inspection Finder");
    FakeObserver.all.forEach((o) => o.fire());
    expect(doc.title).toBe("A · Inspection check · Inspection Finder");
    release();
    expect(FakeObserver.all.every((o) => !o.observing)).toBe(true);
    doc.title = "Inspection Finder";
    FakeObserver.all.forEach((o) => o.fire());
    expect(doc.title).toBe("Inspection Finder");
  });
});
