/**
 * The app chrome's icon set.
 *
 * The four glyphs the navigation frame needs, copied from the design handoff
 * (`.design/project/assets/icons`, Lucide outline via lucide-static 0.460.0,
 * ISC). Inlined as a path map rather than pulled from a package, mirroring
 * `apps/crivelo-web/components/shell/icons.tsx`: the handoff is the authority on
 * which glyphs the brand uses, and a four-entry map needs no dependency.
 *
 * Handoff iconography rules: 24-grid, `currentColor`, round caps and joins,
 * stroke 1.75 (2 on the active tab). Decorative here in every use — the tab
 * links and the back control carry their own accessible names — so the `<svg>`
 * is always `aria-hidden`.
 */
import type { ReactNode } from "react";

const PATHS = {
  droplets: (
    <>
      <path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z" />
      <path d="M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97" />
    </>
  ),
  "flask-conical": (
    <>
      <path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2" />
      <path d="M8.5 2h7" />
      <path d="M7 16h10" />
    </>
  ),
  "graduation-cap": (
    <>
      <path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" />
      <path d="M22 10v6" />
      <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />
    </>
  ),
  "chevron-left": <path d="m15 18-6-6 6-6" />,
  // Onboarding's close control ("Pular").
  x: <path d="M18 6 6 18M6 6l12 12" />,
  // S6's dose steppers and base picker (RMP-264) — the same Lucide paths S2
  // draws through its local `Glyph`.
  "chevron-down": <path d="m6 9 6 6 6-6" />,
  minus: <path d="M5 12h14" />,
  plus: <path d="M5 12h14M12 5v14" />,
  // S3 modo de preparo: done rows, the finish banners, the prep action.
  check: <path d="M20 6 9 17l-5-5" />,
  "circle-check": (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  "triangle-alert": (
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01" />
  ),
  "chevron-right": <path d="m9 18 6-6-6-6" />,
  // The install invite's iOS steps: Lucide `share`, the shape of Safari's
  // Compartilhar button the student is told to look for.
  share: (
    <>
      <path d="M12 2v13" />
      <path d="m16 6-4-4-4 4" />
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 24,
  stroke = 1.75,
}: {
  name: IconName;
  /** Rendered box, px. Bars use 24, the back control 22. */
  size?: number;
  stroke?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="block shrink-0"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
