/**
 * Sharing a report (kit-ui design.md "Sharing", requirement 26). The report's share button offers the device's share
 * sheet where the browser has one (`navigator.share`), and otherwise copies the report's address
 * (`navigator.clipboard.writeText`) and says that the link was copied. When neither works, the screen shows the
 * address in a field the user can select and copy (26.3).
 *
 * The address shared is the report address of requirement 5 on the page's origin, written by `reportHref`, so it holds
 * the city, the place and, for an `addr:` place, its match, and nothing else: no hash, no search text and no tracking
 * parameter (26.1, 26.6). Nothing is sent anywhere by the app itself.
 */
import { reportHref, type ReportTarget } from "../address";

/** The parts of `navigator` that sharing uses, so tests can hand in their own. */
export interface ShareNavigator {
  share?: (data: { title: string; url: string }) => Promise<void>;
  canShare?: (data: { title: string; url: string }) => boolean;
  clipboard?: { writeText?: (text: string) => Promise<void> };
}

/**
 * What happened: the share sheet took the address (`shared`), the user closed it (`cancelled`), the address was copied
 * (`copied`), or neither was possible and the field must be shown (`field`).
 */
export type ShareOutcome = "shared" | "cancelled" | "copied" | "field";

/** The address to share: the report address on the page's origin. */
export function shareUrl(origin: string, target: ReportTarget): string {
  return new URL(reportHref(target), origin).href;
}

/** True for the error a share sheet gives when the user closes it without sharing. */
function isAbort(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { name?: unknown }).name === "AbortError";
}

/** Shares the report: the share sheet, then the clipboard, then the field (requirements 26.2 and 26.3). */
export async function shareReport(nav: ShareNavigator | undefined, data: { title: string; url: string }): Promise<ShareOutcome> {
  const share = nav?.share;
  if (typeof share === "function") {
    let usable = true;
    try {
      usable = typeof nav?.canShare !== "function" || nav.canShare(data);
    } catch {
      usable = false;
    }
    if (usable) {
      try {
        await share.call(nav, data);
        return "shared";
      } catch (error) {
        // Closing the sheet is the user's choice: nothing else happens. Any other failure falls back to copying.
        if (isAbort(error)) return "cancelled";
      }
    }
  }
  const writeText = nav?.clipboard?.writeText;
  if (typeof writeText === "function") {
    try {
      await writeText.call(nav?.clipboard, data.url);
      return "copied";
    } catch {
      return "field";
    }
  }
  return "field";
}
