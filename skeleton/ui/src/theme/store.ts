import { THEME_STORAGE_KEY, choiceOf, type ThemeChoice } from "./resolve";

/** The saved choice. Storage that throws (private modes, blocked storage) means "follow the device". */
export function readThemeChoice(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): ThemeChoice {
  try {
    return choiceOf(storage?.getItem(THEME_STORAGE_KEY));
  } catch {
    return "device";
  }
}

/**
 * Saves the choice and sets `data-theme` on <html>. Choosing the device setting removes both,
 * so CSS follows the device again, including later changes. Nothing else is stored or sent.
 */
export function applyThemeChoice(
  choice: ThemeChoice,
  root: Pick<HTMLElement, "setAttribute" | "removeAttribute"> = document.documentElement,
  storage: Pick<Storage, "setItem" | "removeItem"> | undefined = safeStorage(),
): void {
  try {
    if (choice === "device") storage?.removeItem(THEME_STORAGE_KEY);
    else storage?.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    /* storage blocked: the choice still applies for this page */
  }
  if (choice === "device") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
}

function safeStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}
