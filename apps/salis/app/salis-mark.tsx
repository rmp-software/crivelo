/**
 * SalisMark — the drop mark, inline.
 *
 * The committed asset is `@salis/tokens/assets/salis-mark-drop.svg`, which the
 * PWA pipeline rasterises for the installed icon. This is the same mark for the
 * app chrome: the `d` is copied from that file VERBATIM (one path, `evenodd`,
 * so the inner diamond — the salt grain — is a cut-out, not a second shape) and
 * the asset's `viewBox="8 2 32 43"` is kept as-is rather than renormalised, so
 * the two can be diffed character for character. Do not redraw it.
 *
 * `currentColor` + a `text-*` utility, mirroring
 * `apps/crivelo-web/components/brand/CoaMark.tsx` — the house pattern for an
 * inline brand mark. The asset's literal `#0F5452` is `--teal-700`, i.e.
 * `--mark-ink`, so `text-mark-ink` reproduces it in the light theme AND flips it
 * to the legible `--teal-300` in the dark theme (OS dark mode), which a hardcoded
 * hex (or an `<img>` of the asset) could not do.
 *
 * `px` is the mark's HEIGHT; the width follows the 32:43 viewBox. Sizing by
 * height is what makes it line up with a text baseline next to it.
 *
 * Decorative in every use so far — the heading beside it carries the name — so
 * `aria-hidden`.
 */
import { cn } from "@crivelo/ui/lib/utils";

/** The mark's path, verbatim from the asset (viewBox `8 2 32 43`). Also the plane's marker. */
export const SALIS_MARK_D =
  "M24 3C19.5 10.5 9.5 19.5 9.5 29.5A14.5 14.5 0 0 0 38.5 29.5C38.5 19.5 28.5 10.5 24 3ZM24 22.1L31.4 29.5L24 36.9L16.6 29.5Z";
/** The grain's centre in the mark's own units — where the plane pins a recipe. */
export const SALIS_MARK_GRAIN = { x: 24, y: 29.5 } as const;

export function SalisMark({
  px = 26,
  className,
}: {
  /** Rendered height in px; the width follows the mark's 32:43 aspect. */
  px?: number;
  /** Set the fill with a `text-*` utility — the mark is `currentColor`. */
  className?: string;
}) {
  return (
    <svg
      height={px}
      width={(px * 32) / 43}
      viewBox="8 2 32 43"
      className={cn("block shrink-0", className)}
      aria-hidden="true"
    >
      <path
        d={SALIS_MARK_D}
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}
