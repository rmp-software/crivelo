/*
 * @crivelo/ui/theme — Light / Dark / System, shared by every app.
 *
 * Per app:  <html suppressHydrationWarning><head><ThemeScript storageKey={KEY} /></head>
 *           …<ThemeProvider storageKey={KEY}>…</ThemeProvider>
 *           <ThemeControl labels={…} ariaLabel="…" />
 * and dark CSS keyed on `:root[data-theme='dark']` (always the RESOLVED theme).
 *
 * ./script is server-safe; ./provider and ./control are client modules, so this
 * barrel is importable from a Server Component layout.
 */
export { ThemeScript, themeScript, parseThemePref, resolveTheme } from "./script";
export type { ThemePref, ResolvedTheme } from "./script";
export { ThemeProvider, useTheme } from "./provider";
export { ThemeControl } from "./control";
