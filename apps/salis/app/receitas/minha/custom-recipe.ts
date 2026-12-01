import { computeFromDoses, type Dose, type DosesResult } from "@/engine/dosing";
import type { PlanePoint, Recipe } from "@/engine/types";
import { TARGET_IONS } from "@/engine/types";
import { content } from "../../content";
import { baseWaterOf, type CustomRecipe, type DeviceState } from "../../device-store";
import type { PlaneMark } from "../../sensory-plane";
import { recipeAsChosen } from "../[recipeId]/substitution";

/**
 * S6 · Minha receita (RMP-264) — the pure half, so it runs in the node test
 * environment. No chemistry lives here: `computeFromDoses` in the engine is
 * the one entry point, and it runs `computeRecipe`, the path every preset takes.
 */

/**
 * The base the plan names for an empty *Minhas* ("a single card that opens S6
 * with Mais doce as base", docs/01 § States), falling back to Juliana's first
 * preset should a later import rename it — the screen must always open.
 */
export function defaultBaseRecipe(): Recipe {
  return content.recipes.find((r) => r.id === "mais-doce") ?? content.recipes[0];
}

/**
 * What a copy remembers of its base, for "base atualizada": the preset's
 * chemistry (targets, in a fixed ion order) and its bottles. Not its name or
 * promise — a reworded promise is not a different water.
 */
export function presetFingerprint(recipe: Recipe): string {
  return JSON.stringify([
    TARGET_IONS.map((ion) => recipe.targets[ion] ?? 0),
    recipe.concentrate_ids,
  ]);
}

/** The base preset, while content still ships it. */
export function baseOf(custom: Pick<CustomRecipe, "base_recipe_id">): Recipe | undefined {
  return content.recipes.find((r) => r.id === custom.base_recipe_id);
}

/**
 * Juliana changed the preset after the student copied it. A removed preset is
 * NOT "updated": there is nothing newer to look at, and the copy renders from
 * its own doses regardless.
 */
export function isBaseUpdated(
  custom: Pick<CustomRecipe, "base_recipe_id" | "base_fingerprint">,
): boolean {
  const base = baseOf(custom);
  return base !== undefined && presetFingerprint(base) !== custom.base_fingerprint;
}

/**
 * The jug S2 shows for a preset on this device (swaps and starting water
 * included), at 1 L, as EXACT doses — the "era" baseline, so it reads the
 * preset's own GH/KH. The builder starts from {@link snapDoses} of this.
 */
export function seedDoses(preset: Recipe, state: DeviceState): Dose[] {
  return recipeAsChosen(preset, { ...state, water_ml: 1000 }).rows.map((row) => ({
    concentrate_id: row.concentrate_id,
    ml_per_l: row.ml,
  }));
}

/**
 * Doses on whole drops at this dropper — what a student can actually count,
 * so the number on a stepper is exactly the amount computed under it, and a
 * dose of 0,4 drop cannot hide behind a "0" that the − button refuses to move.
 */
export function snapDoses(doses: readonly Dose[], dropsPerMl: number): Dose[] {
  return doses.map((dose) => ({
    ...dose,
    ml_per_l: Math.round(dose.ml_per_l * dropsPerMl) / dropsPerMl,
  }));
}

/**
 * A custom recipe as the engine computes it — one litre, this device's dropper
 * and starting water (the doses go ON TOP of that water, so S1's card and S6
 * must both use it to agree). `mark` is what `SensoryPlane` draws.
 */
export function customAsComputed(
  custom: Pick<CustomRecipe, "id" | "name" | "doses">,
  state: DeviceState,
): { result: DosesResult; mark: PlaneMark } {
  const result = computeFromDoses({
    id: `minha-${custom.id}`,
    doses: custom.doses,
    baseWater: baseWaterOf(state),
    concentrates: content.concentrates,
    minerals: content.minerals,
    guards: content.guards,
    drops_per_ml: state.drops_per_ml,
    volume_l: 1,
  });
  return { result, mark: { id: result.recipe_id, name_pt: custom.name, plane: result.plane } };
}

/**
 * One press of − or + on a dose: one whole drop at this device's dropper,
 * snapped onto the drop grid, never below zero.
 */
export function stepDose(mlPerL: number, dropsPerMl: number, direction: 1 | -1): number {
  const drops = Math.round(mlPerL * dropsPerMl);
  return Math.max(0, drops + direction) / dropsPerMl;
}

/** Below this the dot has not visibly moved; past the second it clearly has. */
const SAME = 0.05;
const A_LITTLE = 0.25;

/**
 * The wireframe's sentence under the GH/KH line ("Mais brilhante e um pouco
 * mais forte que a base."), from where the dot moved on the plane.
 */
export function comparisonText(before: PlanePoint, after: PlanePoint): string {
  const part = (delta: number, up: string, down: string) => {
    const size = Math.abs(delta);
    if (size < SAME) return null;
    return `${size < A_LITTLE ? "um pouco mais" : "mais"} ${delta > 0 ? up : down}`;
  };
  const parts = [
    part(after.x - before.x, "brilhante", "doce"),
    part(after.y - before.y, "forte", "leve"),
  ].filter((p): p is string => p !== null);
  if (parts.length === 0) return "Parecida com a base.";
  const text = `${parts.join(" e ")} que a base.`;
  return text[0].toUpperCase() + text.slice(1);
}

/**
 * A fresh id for a new recipe. `randomUUID` needs a secure context (https, or
 * localhost); a student on a plain-http LAN address still gets a unique-enough
 * id from the fallback.
 */
export function newCustomId(): string {
  return globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
