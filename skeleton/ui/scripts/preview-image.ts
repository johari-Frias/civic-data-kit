/**
 * Writes each app's link-preview image (kit-ui task 13.2, requirement 26.4; design.md "Sharing": "a static file made
 * from the home drawing and the app's name, served by the app"). Next.js 15 adds the `og:image` tags for an
 * `app/opengraph-image.png` file to every page under it, and `app/opengraph-image.alt.txt` gives its text
 * (https://nextjs.org/docs/15/app/api-reference/file-conventions/metadata/opengraph-image).
 *
 * The image is the app's own built Home page, cut down to the app mark and the home drawing: the script serves
 * `apps/<app>/out/` with the strict static server of the end-to-end harness, opens Home in headless Chromium at
 * 1200 by 630 in the light theme, keeps the two elements, and saves a screenshot. It uses the built page's own
 * stylesheet and fonts, so the image has the approved look and loads nothing from another origin.
 *
 * Usage, after `pnpm build`: tsx skeleton/ui/scripts/preview-image.ts [lease-check] [inspection-finder]
 * Run it again when the home drawing, the app mark or an app's name changes, and commit the images.
 */
import { existsSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { createOutServer } from "../e2e/serve-out";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const APPS = ["lease-check", "inspection-finder"] as const;
/** The size the Open Graph documentation of most link-preview readers asks for. */
const PREVIEW_SIZE = { width: 1200, height: 630 } as const;

async function writePreview(app: (typeof APPS)[number]): Promise<string> {
  const out = join(ROOT, "apps", app, "out");
  if (!existsSync(join(out, "index.html"))) throw new Error(`${out} has no index.html. Run pnpm build first.`);
  const server = createOutServer(out);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as AddressInfo;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: PREVIEW_SIZE, deviceScaleFactor: 1, colorScheme: "light" });
    await page.route((url) => url.origin !== `http://127.0.0.1:${port}`, (route) => route.abort());
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
    await page.evaluate(async ({ width, height }) => {
      const mark = document.querySelector("header > span");
      const drawing = document.querySelector('main svg[aria-hidden="true"]');
      if (mark === null || drawing === null) throw new Error("Home has no app mark or no home drawing");
      document.documentElement.setAttribute("data-theme", "light");
      const frame = document.createElement("div");
      frame.className = "page-ground font-body text-text";
      Object.assign(frame.style, { width: `${width}px`, height: `${height}px`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "72px" });
      const markBox = document.createElement("div");
      markBox.append(mark.cloneNode(true));
      Object.assign(markBox.style, { transform: "scale(2.4)", transformOrigin: "center" });
      const art = drawing.cloneNode(true) as SVGElement;
      art.removeAttribute("class");
      Object.assign(art.style, { display: "block", width: "770px", height: "330px" });
      frame.append(markBox, art);
      document.body.replaceChildren(frame);
      await document.fonts.ready;
    }, PREVIEW_SIZE);
    const file = join(ROOT, "apps", app, "app", "opengraph-image.png");
    await page.screenshot({ path: file, clip: { x: 0, y: 0, ...PREVIEW_SIZE } });
    return file;
  } finally {
    await browser.close();
    await new Promise<void>((done) => server.close(() => done()));
  }
}

const chosen = process.argv.slice(2);
const unknown = chosen.filter((a) => !(APPS as readonly string[]).includes(a));
if (unknown.length > 0) {
  console.error(`preview-image.ts: unknown app ${unknown.join(", ")}. Use ${APPS.join(" or ")}.`);
  process.exit(2);
}
for (const app of chosen.length === 0 ? APPS : (chosen as Array<(typeof APPS)[number]>)) {
  console.log(`wrote ${await writePreview(app)}`);
}
