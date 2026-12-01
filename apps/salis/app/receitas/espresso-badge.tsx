import { Badge } from "@crivelo/ui/badge";

/**
 * *espresso ok* (`docs/01-v1-plan.md` § S1) — worn by S1's cards and S2.
 *
 * Render it ONLY from the engine's `espresso_safe` (via `recipeAsChosen`),
 * never from `recipe.espresso_safe`: Juliana's flag is necessary but not
 * sufficient, and the engine withholds the badge from any jug with a chloride
 * salt in it, swaps included. It protects a boiler.
 *
 * The handoff's Badge (`components/core/Badge.jsx`): 22 px tall (12/16 type +
 * the variant's `py-0.5` + its transparent 1 px border), radius-xs, 600 sans.
 * `tracking-[0.01em]` is the handoff's Badge value, off Tailwind's scale.
 * Honey because `packages/salis-tokens/CLAUDE.md` reserves it for accent
 * badges; it is not a status, so not success green.
 */
export function EspressoBadge() {
  return (
    <Badge
      variant="ghost"
      className="rounded-xs bg-sweet-soft text-caption font-semibold tracking-[0.01em] text-sweet-ink"
    >
      espresso ok
    </Badge>
  );
}
