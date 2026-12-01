import { applySubstitution, computeRecipe, type RecipeResult } from "@/engine/dosing";
import type { Concentrate, Equivalence, Mineral, Recipe } from "@/engine/types";
import { content } from "../../content";
import { baseWaterOf, defaultDeviceState, type DeviceState } from "../../device-store";
import { clampWaterMl } from "./format";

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

/**
 * The recipe as THIS device makes it: its volume, dropper, starting water and
 * chosen swaps. S1's espresso badge, S2 and S3 all read this one call, so a
 * card can never call a jug espresso-safe that the counter screen does not —
 * the badge is the engine's `espresso_safe`, which re-checks for chloride after
 * every swap (RMP-263).
 */
export function recipeAsChosen(recipe: Recipe, state: DeviceState): RecipeResult {
  return withChosenSubstitutions(
    computeRecipe({
      recipe,
      baseWater: baseWaterOf(state),
      concentrates: content.concentrates,
      minerals: content.minerals,
      guards: content.guards,
      drops_per_ml: state.drops_per_ml,
      volume_l: clampWaterMl(state.water_ml) / 1000,
    }),
    state.substitutions[recipe.id],
    new Set(state.owned_concentrate_ids),
  );
}

/**
 * A PRESET's S1 card: the student's swaps, but always on destilada.
 *
 * RMP-261's rule: a preset card's GH/KH are the importer's destilada figures,
 * a stable property of the recipe. Everything else the card says about the
 * water — the espresso badge, "ver aviso" — must come from that SAME water, or
 * a card would pair destilada's numbers with Minalba's warning. S2 is where the
 * device's starting water applies.
 *
 * The asymmetry with an S6 card is deliberate: a custom recipe's drops sit ON
 * TOP of the device's water, so its card uses that water for numbers and
 * warning alike (`minha/custom-recipe.ts` § customAsComputed).
 */
export function presetOnCard(recipe: Recipe, state: DeviceState): RecipeResult {
  return recipeAsChosen(recipe, {
    ...state,
    base_water_id: defaultDeviceState().base_water_id,
  });
}
