import type { Recipe } from "@/engine/types";
import type { CustomRecipe, DeviceState } from "../../device-store";
import { customAsComputed } from "./custom-recipe";

/**
 * An S6 recipe in the shape S2 and S3 render, so a saved recipe opens the same
 * apply-to-water screen as a preset instead of a fork of it.
 *
 * The targets are the ones `computeFromDoses` derived (starting water + what
 * each dose adds), so `recipeAsChosen` recovers exactly the saved doses at any
 * volume. The rest follows the custom-recipe rules: the formula's plane, never
 * espresso-safe. The id is the engine's `minha-<id>`, never a preset's, so
 * no preset's stored swaps can apply to it.
 *
 * One deliberate difference from the builder: a dose of zero whose ion the
 * starting water already carries reads "Já presente" here, as on a preset —
 * on the apply-to-water screen that is simply true.
 */
export function customAsRecipe(
  custom: Pick<CustomRecipe, "id" | "name" | "doses">,
  state: DeviceState,
): Recipe {
  const { result } = customAsComputed(custom, state);
  const { targets, concentrate_ids } = result.input.recipe;
  return {
    id: result.recipe_id,
    name_pt: custom.name,
    promise_pt: "",
    methods: [],
    level: "iniciante",
    targets,
    target_Ca: targets.Ca ?? 0,
    target_Mg: targets.Mg ?? 0,
    target_HCO3: targets.HCO3 ?? 0,
    target_Na: targets.Na ?? 0,
    target_K: targets.K ?? 0,
    concentrate_ids,
    espresso_safe: false,
    plane: result.plane,
    plane_is_override: false,
    gh_caco3: result.gh_caco3,
    kh_caco3: result.kh_caco3,
    tds_estimate: result.tds_estimate,
  };
}
