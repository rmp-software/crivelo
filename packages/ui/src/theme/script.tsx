/**
 * Theme resolution + the no-FOUC pre-paint script — server-safe (no "use client"),
 * so a root layout can render <ThemeScript> in its <head>.
 *
 * The contract every consuming app's CSS keys off: `<html data-theme>` is ALWAYS
 * the resolved theme, 'light' | 'dark' — never 'system'. The script stamps it
 * before first paint; ThemeProvider keeps it in sync afterwards.
 */

export type ThemePref = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_MEDIA = "(prefers-color-scheme: dark)";

/** Anything that is not a known preference (null, garbage, an old format) is 'system'. */
export function parseThemePref(value: unknown): ThemePref {
  return value === "light" || value === "dark" || value === "system"
    ? value
    : "system";
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): ResolvedTheme {
  return pref === "system" ? (systemDark ? "dark" : "light") : pref;
}

/**
 * The inline script body for one app's storage key. Same rules as
 * parseThemePref + resolveTheme, in ES5 so it runs untranspiled before any
 * bundle loads (theme.test.ts asserts the two agree).
 */
export function themeScript(storageKey: string): string {
  // `<` escaped so a key can never close the inline <script>.
  const key = JSON.stringify(storageKey).replace(/</g, "\\u003c");
  return `(function(){try{var p=localStorage.getItem(${key});var d=p==='dark'||(p!=='light'&&window.matchMedia&&window.matchMedia(${JSON.stringify(THEME_MEDIA)}).matches);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`;
}

/**
 * Render in the root layout's <head>, with `suppressHydrationWarning` on <html>
 * (the script sets data-theme before React hydrates, by design). Pass the same
 * `storageKey` as the app's <ThemeProvider>.
 */
export function ThemeScript({ storageKey }: { storageKey: string }) {
  return <script dangerouslySetInnerHTML={{ __html: themeScript(storageKey) }} />;
}
