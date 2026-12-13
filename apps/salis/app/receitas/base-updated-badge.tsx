import { Badge } from "@crivelo/ui/badge";

/**
 * "base atualizada" (docs/01 § States) — worn by S6 and the S1 card when
 * Juliana changed the preset a student's recipe was copied from.
 *
 * The EspressoBadge's shape (radius-xs, 12/16 600, `tracking-[0.01em]`, the
 * handoff Badge's value) in the BRIGHT data blue: `packages/salis-tokens/CLAUDE.md`
 * gives `--bright*` to informational badges (interactive is teal, so a teal
 * badge would read as tappable), honey belongs to the sweet end of the plane,
 * and this is news, not a warning — so not warning orange either.
 */
export function BaseUpdatedBadge() {
  return (
    <Badge
      variant="ghost"
      className="rounded-xs bg-bright-soft text-caption font-semibold tracking-[0.01em] text-bright-ink"
    >
      base atualizada
    </Badge>
  );
}
