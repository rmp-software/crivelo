/**
 * Crivelo shell (RMP-190) — sticky header, left-sliding family nav sheet, footer,
 * plus the theme (Light/Dark/System) + language (EN/PT) controllers.
 *
 * Ported from apps/crivelo-web/.design/project/coa-shell.jsx + the theme/lang/menu
 * ownership in coa-home.jsx. Wrap a page in <Shell> (inside the server layout's
 * <body>). The theme (provider, no-FOUC script, control) comes from
 * @crivelo/ui/theme; the layout mounts it with the 'coa-theme' storage key.
 */
export { Shell } from "./Shell";
export { Header } from "./Header";
export { NavSheet } from "./NavSheet";
export { Footer } from "./Footer";
export { LangToggle } from "./LangToggle";

export { NAV_ITEMS, CREMA_ARENA_URL } from "./nav";
export type { NavItem } from "./nav";
