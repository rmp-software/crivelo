import { applySubstitution, type RecipeResult } from "@/engine/dosing";
import type { Concentrate, Equivalence, Mineral } from "@/engine/types";
import { content } from "../../content";

/**
 * RMP-260 · in-row substitution — the decisions S2 and S3 share, pure so they
 * run in the node test environment. The arithmetic is the engine's
 * (`applySubstitution`); this only decides WHICH of Juliana's rules apply.
 */

/**
 * What a missing row can offer: the first of Juliana's rules for this mineral
 * whose substitute is on the shelf, or `null` — then the row keeps the prep CTA.
 * First rule wins, in content order: the tie-break S5 already uses
 * (`app/concentrados/inventory.tsx` § substituteFor).
 */
export function substitutionOffer(
  mineralId: string,
  owned: ReadonlySet<string>,
): { rule: Equivalence; substitute: Concentrate; mineral: Mineral } | null {
  for (const rule of content.equivalences) {
    if (rule.from_mineral_id !== mineralId) continue;
    const substitute = content.concentrates.find(
      (concentrate) =>
        concentrate.mineral_id === rule.to_mineral_id && owned.has(concentrate.id),
    );
    const mineral = content.minerals.find((m) => m.id === rule.to_mineral_id);
    if (substitute && mineral) return { rule, substitute, mineral };
  }
  return null;
}

/**
 * The recipe as the student chose to make it: every stored swap applied, but
 * only while it still holds — the original bottle still missing, the
 * substitute still owned. Preparing the original later makes the swap lapse on
 * its own; nothing has to clean the store up.
 */
export function withChosenSubstitutions(
  result: RecipeResult,
  chosen: Readonly<Record<string, string>> | undefined,
  owned: ReadonlySet<string>,
): RecipeResult {
  if (!chosen) return result;
  const inventory = content.concentrates.filter((c) => owned.has(c.id));
  let next = result;
  for (const row of result.rows) {
    const to = chosen[row.mineral_id];
    if (!to || owned.has(row.concentrate_id)) continue;
    const rule = content.equivalences.find(
      (e) => e.from_mineral_id === row.mineral_id && e.to_mineral_id === to,
    );
    // A no-op when the substitute is not owned — the engine's own rule.
    if (rule) next = applySubstitution(next, rule, inventory);
  }
  return next;
}

/** Juliana's note for a row that replaced `fromMineralId`. */
export function substitutionNote(
  fromMineralId: string,
  toMineralId: string,
): string | undefined {
  return content.equivalences.find(
    (e) => e.from_mineral_id === fromMineralId && e.to_mineral_id === toMineralId,
  )?.note_pt;
}
