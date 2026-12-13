import { describe, expect, it } from "vitest";
import { parseThemePref, resolveTheme, themeScript } from "./script";

/** Runs the real inline script against a stubbed storage / OS / <html>. */
function runScript(storageKey: string, stored: string | null, systemDark: boolean) {
  const store: Record<string, string> = stored === null ? {} : { [storageKey]: stored };
  const html = { dataset: {} as Record<string, string> };
  new Function("localStorage", "window", "document", themeScript(storageKey))(
    { getItem: (k: string) => store[k] ?? null },
    { matchMedia: () => ({ matches: systemDark }) },
    { documentElement: html },
  );
  return html.dataset.theme;
}

describe("theme resolution", () => {
  const cases: [string | null, boolean, "light" | "dark"][] = [
    ["light", true, "light"],
    ["dark", false, "dark"],
    ["system", true, "dark"],
    ["system", false, "light"],
    [null, true, "dark"], // nothing stored → system
    ["bogus", true, "dark"], // invalid → system
    ["bogus", false, "light"],
  ];

  it.each(cases)("stored %j, OS dark %s → %s (provider and script agree)", (stored, sysDark, want) => {
    expect(resolveTheme(parseThemePref(stored), sysDark)).toBe(want);
    expect(runScript("salis-theme", stored, sysDark)).toBe(want);
  });

  it("reads only the configured key", () => {
    expect(runScript("coa-theme", "dark", false)).toBe("dark");
    expect(themeScript("coa-theme")).not.toContain("salis-theme");
  });
});
