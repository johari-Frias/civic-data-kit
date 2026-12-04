export type ThemeChoice = "device" | "light" | "dark";
export const THEME_STORAGE_KEY = "cdk-theme";

/** The theme to set on <html>: "light" or "dark" when a valid choice is saved, undefined to follow the device. */
export function resolveTheme(saved: string | null | undefined): "light" | "dark" | undefined {
  return saved === "light" || saved === "dark" ? saved : undefined;
}

/** The choice a saved value stands for. Anything but "light" or "dark" follows the device. */
export function choiceOf(saved: string | null | undefined): ThemeChoice {
  return resolveTheme(saved) ?? "device";
}
