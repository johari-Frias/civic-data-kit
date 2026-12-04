/**
 * kit-ui task 13.2 (requirement 26.4): each app has its link-preview image, `app/opengraph-image.png`, at 1200 by
 * 630 and under the 8 MB Next.js allows for it, and its text, `app/opengraph-image.alt.txt`, which names the app.
 * Both are written by `skeleton/ui/scripts/preview-image.ts` from the app's built Home page.
 */
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseEn from "../../../../apps/lease-check/messages/en";

const ROOT = join(import.meta.dirname, "..", "..", "..", "..");
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe.each([
  { app: "lease-check", name: leaseEn.appName },
  { app: "inspection-finder", name: inspectionEn.appName },
])("$app link-preview image", ({ app, name }) => {
  const dir = join(ROOT, "apps", app, "app");

  it("is a 1200 by 630 PNG under 8 MB", () => {
    const file = join(dir, "opengraph-image.png");
    const bytes = readFileSync(file);
    expect([...bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    // The IHDR chunk follows the signature: length (4), type (4), then width and height, big-endian.
    expect(bytes.subarray(12, 16).toString("ascii")).toBe("IHDR");
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
    expect(statSync(file).size).toBeLessThan(8 * 1024 * 1024);
  });

  it("has a text that names the app", () => {
    const alt = readFileSync(join(dir, "opengraph-image.alt.txt"), "utf8");
    expect(alt.startsWith(`${name},`)).toBe(true);
    expect(alt.trim()).toBe(alt);
  });
});
