import { cn } from "@crivelo/ui/lib/utils";
import { scaZoneOutline } from "@/engine/dosing";
import type { PlanePoint, Recipe } from "@/engine/types";

/**
 * What the chart reads of a recipe: who it is and where it sits. A preset
 * `Recipe` is one; so is an S6 custom recipe's computed point (RMP-264).
 */
export type PlaneMark = Pick<Recipe, "id" | "name_pt" | "plane">;

/**
 * The sensory plane — where a recipe sits between doce ↔ brilhante (x) and
 * leve ↔ forte (y). A property of a recipe, never a destination: a dot on each
 * S1 card, the full chart on S2, and once on Aprender with every preset named.
 * Read-only in v1 (`docs/01` § Scope): no drag, no handlers, no state. (It still ships
 * in the client bundle, because its callers are client components.)
 *
 * EVERY POINT IS `recipe.plane`. The importer already chose between Juliana's
 * override and `planeFor` (`plane_is_override`), so this component never calls
 * the formula — calling it here would silently discard her override.
 *
 * Geometry lives in the plane's own units: the SVG viewBox is the [-1, 1]
 * square plus a margin, so a point is drawn at `cx={x}` / `cy={-y}` (SVG's y
 * runs down) with no style bridge. Text is SVG text sized in those units for
 * the same reason; the chart is capped at `max-w-content`, so it never scales
 * far from the ~350 px it was tuned at. Colours are token utilities
 * (`fill-plane-*`, `stroke-plane-*`); the axis gradients take their hue
 * through `currentColor`, because Tailwind has no `stop-color` utility.
 *
 * Visual truth: the handoff's `components/data/SensoryPlane.jsx` (grid,
 * gradient axes, the teal dot with a square grain, grey ghosts, a labelless
 * thumbnail). Sizes below are its numbers converted to plane units.
 */
export function SensoryPlane({
  focus,
  recipes = [],
  thumb = false,
}: {
  /** The recipe this chart is about. Others in `recipes` become grey ghosts. */
  focus?: PlaneMark;
  /** Without `focus`, every recipe here is a named marker (Aprender). */
  recipes?: readonly PlaneMark[];
  /** The 56 px card thumbnail: dot only, no words, no zone. */
  thumb?: boolean;
}) {
  const markers = focus ? [focus] : recipes;
  const ghosts = focus ? recipes.filter((r) => r.id !== focus.id) : [];
  const named = !focus;
  // The ids only need to be unique per page: a focused chart is keyed by its
  // recipe (the thumbnails share a page five times over), the named one is
  // the only one of its kind.
  const gradientId = `plane-${thumb ? "thumb" : "full"}-${focus?.id ?? "all"}`;

  // Thumb margin fits a marker clamped to an edge (r + stroke = 0.218).
  const margin = thumb ? 0.22 : 0.25;
  const box = 1 + margin;
  const grid = thumb ? [-0.5, 0.5] : [-0.75, -0.5, -0.25, 0.25, 0.5, 0.75];
  const axisWidth = thumb ? 0.055 : 0.035;
  const markerR = thumb ? 0.2 : named ? 0.085 : 0.115;

  return (
    <div
      className={cn(
        "shrink-0 overflow-hidden border border-border bg-plane-bg",
        thumb ? "size-14 rounded-sm" : "aspect-square w-full rounded-lg",
      )}
    >
      <svg
        viewBox={`${-box} ${-box} ${2 * box} ${2 * box}`}
        className="block size-full"
        // The thumbnail is decoration: the card's own text (name and promise)
        // already says what the water tastes like, and five "plano sensorial"
        // announcements in a row would bury it. S2 carries the description.
        {...(thumb
          ? { "aria-hidden": true }
          : { role: "img", "aria-label": describe(markers, named) })}
      >
        <defs>
          <linearGradient
            id={`${gradientId}-x`}
            gradientUnits="userSpaceOnUse"
            x1={-1}
            x2={1}
            y1={0}
            y2={0}
          >
            <stop offset={0} stopColor="currentColor" className="text-axis-sweet" />
            <stop offset={0.5} stopColor="currentColor" className="text-plane-axis" />
            <stop offset={1} stopColor="currentColor" className="text-axis-bright" />
          </linearGradient>
          <linearGradient
            id={`${gradientId}-y`}
            gradientUnits="userSpaceOnUse"
            x1={0}
            x2={0}
            y1={1}
            y2={-1}
          >
            <stop offset={0} stopColor="currentColor" className="text-axis-lighter" />
            <stop offset={1} stopColor="currentColor" className="text-axis-stronger" />
          </linearGradient>
        </defs>

        {!thumb && (
          <>
            {/* The SCA zone's reach (see `scaZoneOutline`), in the quiet teal
                wash. Named in its own bottom-left corner, which is always
                inside it: x −1 at GH 50. */}
            <polygon
              points={scaZoneOutline()
                .map((p) => `${p.x},${-p.y}`)
                .join(" ")}
              className="fill-brand-soft"
            />
            <text
              x={-0.96}
              y={0.34}
              fontSize={0.065}
              className="fill-brand font-mono font-semibold uppercase tracking-wider"
            >
              SCA
            </text>
          </>
        )}

        <g className="stroke-plane-grid" strokeWidth={thumb ? 0.025 : 0.01}>
          {grid.map((g) => (
            <g key={g}>
              <line x1={g} x2={g} y1={-1} y2={1} />
              <line x1={-1} x2={1} y1={g} y2={g} />
            </g>
          ))}
          <rect x={-1} y={-1} width={2} height={2} fill="none" />
        </g>

        <line
          x1={-1}
          x2={1}
          y1={0}
          y2={0}
          stroke={`url(#${gradientId}-x)`}
          strokeWidth={axisWidth}
          strokeLinecap="round"
        />
        <line
          x1={0}
          x2={0}
          y1={1}
          y2={-1}
          stroke={`url(#${gradientId}-y)`}
          strokeWidth={axisWidth}
          strokeLinecap="round"
        />

        {!thumb && <AxisWords />}

        {ghosts.map((r) => (
          <circle
            key={r.id}
            cx={r.plane.x}
            cy={-r.plane.y}
            r={0.04}
            className="fill-plane-axis"
          />
        ))}

        {focus && !thumb && (
          <>
            <g
              className="stroke-plane-marker opacity-70"
              strokeWidth={0.0125}
              strokeDasharray="0.03 0.03"
            >
              <line x1={focus.plane.x} x2={focus.plane.x} y1={-focus.plane.y} y2={0} />
              <line x1={focus.plane.x} x2={0} y1={-focus.plane.y} y2={-focus.plane.y} />
            </g>
            <circle
              cx={focus.plane.x}
              cy={-focus.plane.y}
              r={0.2}
              className="fill-plane-marker opacity-10"
            />
          </>
        )}

        {markers.map((r) => (
          <Marker key={r.id} point={r.plane} r={markerR} thumb={thumb} />
        ))}
        {named && markers.map((r) => <MarkerName key={r.id} recipe={r} />)}
      </svg>
    </div>
  );
}

/** The teal dot with a square grain — an echo of the drop mark. */
function Marker({ point, r, thumb }: { point: PlanePoint; r: number; thumb: boolean }) {
  const grain = r * 0.62;
  return (
    <g transform={`translate(${point.x} ${-point.y})`}>
      <circle
        r={r}
        className="fill-plane-marker stroke-plane-bg"
        strokeWidth={thumb ? 0.036 : 0.0225}
      />
      <rect x={-grain / 2} y={-grain / 2} width={grain} height={grain} className="fill-plane-bg" />
    </g>
  );
}

/** Shared by every word drawn on the plane: a plane-coloured halo under the ink. */
const TEXT_HALO = { paintOrder: "stroke", strokeWidth: 0.035, strokeLinejoin: "round" } as const;

/**
 * The four axis words, in the overline style (mono, tracked, uppercase — the
 * system's one uppercase). Doce/brilhante sit just under the horizontal axis at
 * its ends; leve/forte in the margins. Drawn BEFORE the markers, so a recipe
 * near an end sits on top of the word rather than under it.
 */
function AxisWords() {
  const word = "font-mono font-semibold uppercase tracking-wider stroke-plane-bg";
  return (
    <g fontSize={0.08} {...TEXT_HALO}>
      <text x={0} y={-1.08} textAnchor="middle" className={cn(word, "fill-axis-stronger")}>
        Forte
      </text>
      {/* ponytail: palette step, not a token. `--axis-lighter` (teal-200) is too
          pale for text and no semantic ink sits between it and Forte's teal-800
          (`brand-soft-ink` is teal-700, which erases the light→strong cue).
          Add an `--axis-lighter-ink` token to @salis/tokens if this should theme. */}
      <text x={0} y={1.15} textAnchor="middle" className={cn(word, "fill-teal-500")}>
        Leve
      </text>
      <text x={-0.97} y={0.12} className={cn(word, "fill-sweet-ink")}>
        Doce
      </text>
      <text x={0.97} y={0.12} textAnchor="end" className={cn(word, "fill-mineral-soft-ink")}>
        Brilhante
      </text>
    </g>
  );
}

/**
 * A preset's name beside its marker, on Aprender. Above the dot by default,
 * below it near the top edge (where "Forte" lives); anchored toward the centre
 * near either side, so a name never runs off the plane.
 *
 * ponytail: placement by position only, no collision solver. It reads cleanly
 * for the five shipped presets; if Juliana's real points crowd, nudge here.
 */
function MarkerName({ recipe }: { recipe: PlaneMark }) {
  const { x, y } = recipe.plane;
  const anchor = x < -0.4 ? "start" : x > 0.4 ? "end" : "middle";
  const dx = anchor === "start" ? -0.1 : anchor === "end" ? 0.1 : 0;
  const dy = y > 0.7 ? 0.17 : -0.12;
  return (
    <text
      x={x + dx}
      y={-y + dy}
      textAnchor={anchor}
      fontSize={0.085}
      className="fill-fg font-semibold stroke-plane-bg"
      {...TEXT_HALO}
    >
      {recipe.name_pt}
    </text>
  );
}

/** Where a point sits, in the course's words. ±0,2 is "clearly to one side". */
function side(p: PlanePoint): string {
  const h = p.x < -0.2 ? "lado doce" : p.x > 0.2 ? "lado brilhante" : "entre doce e brilhante";
  const v = p.y < -0.2 ? "leve" : p.y > 0.2 ? "forte" : "entre leve e forte";
  return `${h}, ${v}`;
}

/** The chart's accessible name: what a sighted reader takes from the dots. */
function describe(recipes: readonly PlaneMark[], named: boolean): string {
  const places = recipes.map((r) => `${r.name_pt}: ${side(r.plane)}`).join("; ");
  return named
    ? `Plano sensorial com as receitas da Juliana. ${places}.`
    : `Plano sensorial. ${places}.`;
}
