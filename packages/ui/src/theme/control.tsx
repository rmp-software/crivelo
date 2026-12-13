"use client";

/**
 * ThemeControl — the Light / Dark / System segmented control, on the shared
 * ToggleGroup (`type="single"`). Drives the nearest <ThemeProvider>.
 *
 * Copy is per app (`labels`, `ariaLabel`); so is any sizing/colour delta, via
 * `className` (group) and `itemClassName` (each segment), merged with cn() so a
 * consumer's utility wins over the default in the same group. The defaults are
 * crivelo-web's original control, pixel for pixel.
 */

import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { useTheme } from "./provider";
import type { ThemePref } from "./script";

// The Crivelo design handoff's sun / moon / monitor glyphs (coa-shared.jsx
// PATHS), verbatim — lucide's are close but not identical, and the control must
// stay pixel-identical in crivelo-web.
const GLYPHS: Record<ThemePref, ReactNode> = {
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2.5 12h2.5M19 12h2.5M4.2 19.8L6 18M18 6l1.8-1.8" />
    </>
  ),
  dark: <path d="M20 13.5A8 8 0 119.5 4a6.5 6.5 0 1010.5 9.5z" />,
  system: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M9 21h6M12 17v4" />
    </>
  ),
};

const ORDER: ThemePref[] = ["light", "dark", "system"];

export function ThemeControl({
  labels,
  ariaLabel,
  className,
  itemClassName,
}: {
  labels: Record<ThemePref, string>;
  ariaLabel: string;
  className?: string;
  itemClassName?: string;
}) {
  const { themePref, setThemePref } = useTheme();
  return (
    <ToggleGroup
      type="single"
      value={themePref}
      // Radix emits "" when the active item is clicked again; ignore it so the
      // control is always single-active.
      onValueChange={(value) => {
        if (value) setThemePref(value as ThemePref);
      }}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-border bg-bg-2 p-[3px]",
        className,
      )}
    >
      {ORDER.map((pref) => (
        <ToggleGroupItem
          key={pref}
          value={pref}
          // Resets the toggleVariants defaults (rounded-md, gap-2, h-9 px-2,
          // text-sm font-medium, hover tint) and maps the active state to the
          // brand pill.
          className={cn(
            "h-auto min-w-0 flex-none gap-1.5 rounded-full px-3 py-[7px] font-body text-[13.5px] font-semibold text-fg-3 first:rounded-full last:rounded-full hover:bg-transparent hover:text-fg-3 data-[state=on]:bg-brand data-[state=on]:text-white data-[state=on]:hover:bg-brand data-[state=on]:hover:text-white",
            itemClassName,
          )}
        >
          {/* size-[15px] also opts out of the primitive's default svg size-4. */}
          <svg
            width={20}
            height={20}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="block size-[15px] shrink-0"
            aria-hidden="true"
          >
            {GLYPHS[pref]}
          </svg>
          {labels[pref]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
