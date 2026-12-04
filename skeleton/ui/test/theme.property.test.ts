/**
 * Task 2.5: DS10, theme resolution. THEME_SCRIPT runs in a Node vm context and must agree with resolveTheme
 * for generated saved values, including missing values and storage that throws.
 */
import fc from "fast-check";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { THEME_STORAGE_KEY, choiceOf, resolveTheme } from "../src/theme/resolve";
import { THEME_SCRIPT } from "../src/theme/script";
import { applyThemeChoice, readThemeChoice } from "../src/theme/store";

const RUNS = { numRuns: 200 } as const;

const saved = fc.oneof(
  fc.constant(null),
  fc.constantFrom("light", "dark", "device", "LIGHT", "Dark", " dark", ""),
  fc.string({ unit: "grapheme", maxLength: 12 }),
);

/** Runs the script against a fake browser. Returns the data-theme it set, or undefined when it set nothing. */
function runScript(value: string | null, storageThrows: boolean): string | undefined {
  let set: string | undefined;
  const context = vm.createContext({
    window: {
      localStorage: {
        getItem(key: string): string | null {
          if (storageThrows) throw new Error("SecurityError");
          return key === THEME_STORAGE_KEY ? value : null;
        },
      },
    },
    document: { documentElement: { setAttribute: (_n: string, v: string): void => { set = v; } } },
  });
  vm.runInContext(THEME_SCRIPT, context);
  return set;
}

describe("DS10: resolveTheme", () => {
  it("gives light or dark for exactly those two saved values, and undefined for anything else", () => {
    fc.assert(
      fc.property(saved, (v) => {
        const r = resolveTheme(v);
        if (v === "light" || v === "dark") expect(r).toBe(v);
        else expect(r).toBeUndefined();
      }),
      RUNS,
    );
    expect(resolveTheme(undefined)).toBeUndefined();
  });

  it("maps a saved value to a choice, and anything unknown to the device setting", () => {
    fc.assert(
      fc.property(saved, (v) => {
        expect(choiceOf(v)).toBe(v === "light" || v === "dark" ? v : "device");
      }),
      RUNS,
    );
  });
});

describe("DS10: THEME_SCRIPT agrees with resolveTheme", () => {
  it("sets data-theme to resolveTheme's answer, and sets nothing when it is undefined", () => {
    fc.assert(
      fc.property(saved, (v) => {
        expect(runScript(v, false)).toBe(resolveTheme(v));
      }),
      RUNS,
    );
  });

  it("sets nothing when storage throws, so CSS follows the device", () => {
    fc.assert(
      fc.property(saved, (v) => {
        expect(runScript(v, true)).toBeUndefined();
      }),
      RUNS,
    );
  });

  it("reads only the theme key, makes no request, and holds no network call", () => {
    expect(THEME_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_SCRIPT).not.toMatch(/fetch|XMLHttpRequest|sendBeacon|https?:/);
  });
});

describe("DS10: the store", () => {
  it("applyThemeChoice saves and applies light and dark, and removes both for device", () => {
    fc.assert(
      fc.property(fc.constantFrom("device", "light", "dark" as const), (choice) => {
        const store = new Map<string, string>();
        const attrs = new Map<string, string>();
        const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
        const root = { setAttribute: (n: string, v: string) => void attrs.set(n, v), removeAttribute: (n: string) => void attrs.delete(n) };
        applyThemeChoice(choice, root, storage);
        if (choice === "device") {
          expect(store.size).toBe(0);
          expect(attrs.size).toBe(0);
        } else {
          expect(store.get(THEME_STORAGE_KEY)).toBe(choice);
          expect(attrs.get("data-theme")).toBe(choice);
        }
        expect(readThemeChoice(storage)).toBe(choice);
      }),
      RUNS,
    );
  });

  it("storage that throws means 'follow the device', and still applies the choice to the page", () => {
    const throwing = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    const attrs = new Map<string, string>();
    const root = { setAttribute: (n: string, v: string) => void attrs.set(n, v), removeAttribute: (n: string) => void attrs.delete(n) };
    expect(readThemeChoice(throwing)).toBe("device");
    applyThemeChoice("dark", root, throwing);
    expect(attrs.get("data-theme")).toBe("dark");
  });
});
