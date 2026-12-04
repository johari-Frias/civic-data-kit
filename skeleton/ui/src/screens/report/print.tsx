"use client";
/**
 * When the report is printed (kit-ui task 14.1, requirement 27.1): true from the browser's `beforeprint` until
 * `afterprint`, and while the page is shown in print media. The state is committed at once inside `beforeprint`
 * (`flushSync`), so the print layout's printed parts are on the page before the browser lays it out for printing.
 */
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

export function usePrintMedia(): boolean {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("print");
    const now = (value: boolean): void => flushSync(() => setPrinting(value));
    const before = (): void => now(true);
    const after = (): void => setPrinting(query.matches);
    const change = (): void => now(query.matches);
    setPrinting(query.matches);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    query.addEventListener("change", change);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
      query.removeEventListener("change", change);
    };
  }, []);
  return printing;
}
