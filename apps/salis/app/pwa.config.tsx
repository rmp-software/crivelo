import type { PwaConfig } from "@crivelo/pwa";

/**
 * Salis PWA config — the single source of truth for the manifest, the icon
 * tiles and the iOS splash. Consumed by app/manifest.ts, app/icon.tsx,
 * app/apple-icon.tsx, app/pwa-icon/[variant]/route.tsx and
 * app/pwa-splash/[size]/route.tsx.
 *
 * Colours are literal hex, NOT `var(--…)`: next/og's Satori cannot resolve CSS
 * variables, and the manifest's `theme_color`/`background_color` are read by the
 * OS, which has no stylesheet either. Each literal names the `@salis/tokens`
 * variable it mirrors — if a token moves, these move with it.
 */

/**
 * The Salis mark: the drop with a diamond aperture, verbatim from
 * `@salis/tokens/assets/salis-mark-drop-white.svg` (same `d`, same
 * `fill-rule="evenodd"` — the rule is what punches the diamond out of the drop).
 *
 * Inlined rather than imported because Satori renders React elements, not SVG
 * files, and the mark has to carry a concrete `color`. The brand assets stay the
 * authority on the geometry: this path is copied, never redrawn.
 *
 * The asset's viewBox is the tight `8 2 32 43` crop around the glyph, kept here
 * so the drop fills its box the way the brand files draw it.
 *
 * **The mark is 32×43, NOT square, so the width is derived and never `size`.**
 * `renderIcon` hands this callback one number for a square tile, and a browser
 * would rescue `width = height` on a non-square viewBox via the default
 * `preserveAspectRatio="xMidYMid meet"`. Satori does not implement that — it
 * stretches the viewBox to whatever box it is given, so `width={size}` drew the
 * drop 43/32 ≈ 34% too fat on every icon and on the iOS splash. `size` is the
 * HEIGHT; the width follows the aspect, exactly as `app/salis-mark.tsx` does
 * for the in-app chrome. The tile centres it either way (`renderIcon` uses a
 * flex row with both axes centred), so a narrower child stays centred.
 */
function SalisDrop({ size, color }: { size: number; color: string }) {
  return (
    <svg
      width={(size * 32) / 43}
      height={size}
      viewBox="8 2 32 43"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M24 3C19.5 10.5 9.5 19.5 9.5 29.5A14.5 14.5 0 0 0 38.5 29.5C38.5 19.5 28.5 10.5 24 3ZM24 22.1L31.4 29.5L24 36.9L16.6 29.5Z"
        fill={color}
        fillRule="evenodd"
      />
    </svg>
  );
}

export const salisPwa: PwaConfig = {
  name: "Salis",
  description: "Água mineralizada para café especial, em gotas.",
  lang: "pt-BR",
  // Default "/" start_url, and that is correct here: Salis is single-locale with
  // no locale segment, so "/" is a real route AND is precached by the offline SW
  // (see @crivelo/pwa's `locales: []` convention). crivelo-web has to override
  // this only because its "/" is a middleware redirect that never runs offline.

  /**
   * THEME COLOUR — the one static value, and Salis has a full dark theme.
   *
   * Picked as the brand teal, not a `--bg` neutral, because `theme_color` has to
   * serve two consumers at once and only one of them is themeable:
   *  - it tints the installed app's OS chrome (Android title bar / task
   *    switcher), which is static — it cannot follow the dark theme;
   *  - `renderIcon` paints it as the icon-tile field, and the brand's own
   *    `assets/app-icon.svg` is `#0F5452` with the white drop. A `--bg` value
   *    would make the tile a near-white square with a white glyph on it.
   * Teal reads as Salis in both themes (it is `--brand` in light and the field
   * the dark theme's `--teal-300` brand is derived from), whereas either `--bg`
   * would be visibly wrong in the other theme. Matches `--teal-700`.
   */
  themeColor: "#0F5452",
  // The splash field BEHIND the icon while the app launches. `--bg` in light
  // (--slate-25). The manifest is static and cannot follow the OS dark theme,
  // so a dark-mode phone sees a light splash for a moment before the page
  // paints dark. ponytail: accepted; a per-scheme splash needs media-query
  // apple-touch-startup-image links if it ever bothers anyone.
  backgroundColor: "#f6f9f9",
  mark: ({ size, color }) => <SalisDrop size={size} color={color} />,
  // White drop on the teal tile — `assets/salis-mark-drop-white.svg`, which is
  // also what app-icon.svg composites. (The default, stated for the record.)
  markColor: "#ffffff",
  // 0.62 reproduces `assets/app-icon.svg`'s lockup exactly, rather than being
  // eyeballed. That file scales the drop by 0.6921 about the tile centre in
  // 48-unit space, where the glyph is 41 units tall → 0.591 of the tile. Here
  // `iconScale` sets the mark's HEIGHT (see SalisDrop — the width follows the
  // 32:43 aspect), and the drop's ink is 41 of the viewBox's 43 vertical units,
  // so 0.62 × 41/43 = 0.591. Same drop, same size.
  //
  // Maskable safe zone: the glyph's furthest ink from the tile centre is the
  // drop's tip/base, 20.5 viewBox units out → 20.5 × 0.62/43 = 0.296 of the
  // tile. The platform mask keeps the central 40% radius, so there is room to
  // spare. Larger than the 0.54 default only because the asset's viewBox is
  // already cropped tight to the glyph.
  iconScale: 0.62,
  // app-icon.svg's rx is 10.8 on a 48 tile = 0.225. Salis's radius ramp is
  // "modest, precise" (see packages/salis-tokens/CLAUDE.md), so the tile is
  // squarer than the 0.29 default.
  radiusScale: 0.225,
};
