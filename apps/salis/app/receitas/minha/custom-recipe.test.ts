import { describe, expect, it } from "vitest";
import { planeFor } from "@/engine/dosing";
import type { Recipe } from "@/engine/types";
import { content } from "../../content";
import { defaultDeviceState, sanitizeDeviceState, type DeviceState } from "../../device-store";
import {
  comparisonText,
  customAsComputed,
  isBaseUpdated,
  presetFingerprint,
  seedDoses,
  snapDoses,
  stepDose,
} from "./custom-recipe";
import { recipeAsChosen } from "../[recipeId]/substitution";

const maisDoce = content.recipes.find((r) => r.id === "mais-doce")!;
const state = (patch: Partial<DeviceState> = {}): DeviceState => ({
  ...defaultDeviceState(),
  ...patch,
});
const dropsOf = (s: DeviceState, doses = seedDoses(maisDoce, s)) =>
  Object.fromEntries(
    customAsComputed({ id: "x", name: "x", doses }, s).result.rows.map((r) => [
      r.concentrate_id,
      r.drops,
    ]),
  );

describe("seedDoses / snapDoses", () => {
  it("the builder opens Mais doce on whole drops — 12 Mg, 5 Ca, 40 NaHCO3 at 20 gotas/mL", () => {
    const snapped = snapDoses(seedDoses(maisDoce, state()), 20);
    expect(dropsOf(state(), snapped)).toEqual({ "mg-30k": 12, "ca-30k": 5, "nahco3-30k": 40 });
    // What is shown is what is computed: every snapped dose is a whole drop.
    for (const dose of snapped) {
      expect(dose.ml_per_l * 20).toBeCloseTo(Math.round(dose.ml_per_l * 20), 9);
    }
  });

  it("the exact seed is the preset's own water (the 'era' baseline)", () => {
    const { result } = customAsComputed({ id: "x", name: "x", doses: seedDoses(maisDoce, state()) }, state());
    expect(result.gh_caco3).toBeCloseTo(maisDoce.gh_caco3, 9);
    expect(result.kh_caco3).toBeCloseTo(maisDoce.kh_caco3, 9);
  });

  it("snapping costs an untouched copy one rounding step — GH 93 vs the preset's 94", () => {
    const { result } = customAsComputed(
      { id: "x", name: "x", doses: snapDoses(seedDoses(maisDoce, state()), 20) },
      state(),
    );
    expect(Math.round(maisDoce.gh_caco3)).toBe(94);
    expect(Math.round(result.gh_caco3)).toBe(93);
    expect(Math.round(result.kh_caco3)).toBe(Math.round(maisDoce.kh_caco3));
  });
});

describe("the S1 card and S6 agree on the starting water", () => {
  it("a Mais doce copy seeded on Minalba computes Minalba's jug, not a near-empty one", () => {
    const s = state({ base_water_id: "minalba" });
    const copy = { id: "m", name: "m", doses: snapDoses(seedDoses(maisDoce, s), 20) };
    // The one call both screens make.
    const { result } = customAsComputed(copy, s);
    const preset = recipeAsChosen(maisDoce, { ...s, water_ml: 1000 });
    expect(Math.abs(result.gh_caco3 - preset.gh_caco3)).toBeLessThan(3);
    expect(Math.abs(result.kh_caco3 - preset.kh_caco3)).toBeLessThan(3);
    expect(result.gh_caco3).toBeGreaterThan(80);
  });
});

describe("customAsComputed", () => {
  it("lowering the bicarbonate moves KH and the dot, and trips the KH floor", () => {
    const s = state();
    let doses = seedDoses(maisDoce, s);
    const before = customAsComputed({ id: "x", name: "x", doses }, s).result;
    // 40 → 14 drops of NaHCO3.
    for (let i = 0; i < 26; i++) {
      doses = doses.map((d) =>
        d.concentrate_id === "nahco3-30k" ? { ...d, ml_per_l: stepDose(d.ml_per_l, 20, -1) } : d,
      );
    }
    const after = customAsComputed({ id: "x", name: "x", doses }, s).result;
    expect(dropsOf(s, doses)["nahco3-30k"]).toBe(14);
    expect(after.kh_caco3).toBeLessThan(before.kh_caco3);
    expect(after.kh_caco3).toBeLessThan(content.guards.kh_floor_caco3);
    expect(after.plane).not.toEqual(before.plane);
    expect(after.warnings.map((w) => w.code)).toContain("kh_below_floor");
    expect(before.warnings.map((w) => w.code)).not.toContain("kh_below_floor");
  });

  it("always takes the plane from the formula, never an override", () => {
    // A base preset WITH an override must not leak it into the copy.
    const overridden: Recipe = { ...maisDoce, plane: { x: 0.9, y: 0.9 }, plane_is_override: true };
    const { mark, result } = customAsComputed(
      { id: "x", name: "x", doses: seedDoses(overridden, state()) },
      state(),
    );
    expect(result.plane_is_override).toBe(false);
    expect(result.plane).toEqual(planeFor(result.ions));
    expect(mark.plane).toEqual(result.plane);
    expect(result.plane).not.toEqual({ x: 0.9, y: 0.9 });
  });

  it("never claims espresso ok", () => {
    const { result } = customAsComputed({ id: "x", name: "x", doses: seedDoses(maisDoce, state()) }, state());
    expect(result.espresso_safe).toBe(false);
  });

  it("a zeroed row on Minalba stays a row at 0, not 'já presente'", () => {
    const s = state({ base_water_id: "minalba" });
    const doses = seedDoses(maisDoce, s).map((d) =>
      d.concentrate_id === "ca-30k" ? { ...d, ml_per_l: 0 } : d,
    );
    const { result } = customAsComputed({ id: "x", name: "x", doses }, s);
    expect(result.rows.every((r) => !r.covered_by_base)).toBe(true);
    expect(result.warnings.map((w) => w.code)).not.toContain("base_water_covers");
  });
});

describe("stepDose", () => {
  it("moves one whole drop at this dropper and never goes below zero", () => {
    expect(stepDose(0.6, 20, 1)).toBeCloseTo(0.65, 12);
    expect(stepDose(0.6, 20, -1)).toBeCloseTo(0.55, 12);
    expect(stepDose(0.26, 20, 1)).toBeCloseTo(0.3, 12); // 5,2 drops snaps to 5, then +1
    expect(stepDose(0, 20, -1)).toBe(0);
  });
});

describe("base atualizada", () => {
  const saved = { base_recipe_id: "mais-doce", base_fingerprint: presetFingerprint(maisDoce) };

  it("is off while the preset is unchanged", () => {
    expect(isBaseUpdated(saved)).toBe(false);
  });

  it("is on when the stored fingerprint no longer matches the preset", () => {
    const old = presetFingerprint({ ...maisDoce, targets: { ...maisDoce.targets, HCO3: 30 } });
    expect(isBaseUpdated({ ...saved, base_fingerprint: old })).toBe(true);
  });

  it("ignores wording: a reworded promise is not a different water", () => {
    expect(presetFingerprint({ ...maisDoce, promise_pt: "outra" })).toBe(presetFingerprint(maisDoce));
  });

  it("is off when the preset was removed — there is nothing newer to show", () => {
    expect(isBaseUpdated({ base_recipe_id: "gone", base_fingerprint: "x" })).toBe(false);
  });
});

describe("comparisonText", () => {
  it("says where the dot went, in the wireframe's shape", () => {
    expect(comparisonText({ x: 0, y: 0 }, { x: 0.4, y: 0.1 })).toBe(
      "Mais brilhante e um pouco mais forte que a base.",
    );
    expect(comparisonText({ x: 0, y: 0 }, { x: -0.1, y: -0.3 })).toBe(
      "Um pouco mais doce e mais leve que a base.",
    );
    expect(comparisonText({ x: 0, y: 0 }, { x: 0.01, y: -0.02 })).toBe("Parecida com a base.");
  });
});

describe("custom_recipes in the device store", () => {
  const good = {
    id: "a1",
    name: "  Geisha domingo  ",
    base_recipe_id: "mais-doce",
    base_fingerprint: "fp",
    doses: [{ concentrate_id: "mg-30k", ml_per_l: 0.6 }],
  };

  it("keeps a valid recipe and trims its name", () => {
    expect(sanitizeDeviceState({ custom_recipes: [good] }).custom_recipes).toEqual([
      { ...good, name: "Geisha domingo" },
    ]);
  });

  it("defaults to none, and survives junk", () => {
    expect(sanitizeDeviceState({}).custom_recipes).toEqual([]);
    expect(sanitizeDeviceState({ custom_recipes: "nope" }).custom_recipes).toEqual([]);
    expect(sanitizeDeviceState({ custom_recipes: [null, 3, {}] }).custom_recipes).toEqual([]);
  });

  it("drops a nameless recipe, a duplicate id, and one with no usable dose", () => {
    const out = sanitizeDeviceState({
      custom_recipes: [
        { ...good, name: "   " },
        good,
        { ...good, name: "dup" },
        { ...good, id: "b", doses: [{ concentrate_id: "mg-30k", ml_per_l: -1 }] },
      ],
    }).custom_recipes;
    expect(out.map((r) => r.id)).toEqual(["a1"]);
  });

  it("KEEPS a dose whose concentrate the current content does not ship", () => {
    const gone = { concentrate_id: "renamed-away", ml_per_l: 1 };
    const out = sanitizeDeviceState({ custom_recipes: [{ ...good, doses: [gone] }] }).custom_recipes;
    expect(out[0].doses).toEqual([gone]);
    expect(customAsComputed(out[0], state()).result.unavailable).toEqual([gone]);
  });

  it("drops bad amounts, bad ids and a second bottle for the same ion", () => {
    const out = sanitizeDeviceState({
      custom_recipes: [
        {
          ...good,
          doses: [
            { concentrate_id: "mg-30k", ml_per_l: 0.6 },
            { concentrate_id: "mgcl2-30k", ml_per_l: 0.2 }, // Mg again
            { concentrate_id: "ca-30k", ml_per_l: -1 },
            { concentrate_id: "ca-30k", ml_per_l: Number.NaN },
            { concentrate_id: "mg-30k", ml_per_l: 0.1 }, // same bottle twice
            { concentrate_id: 7, ml_per_l: 1 },
            { concentrate_id: "nahco3-30k", ml_per_l: 0 },
          ],
        },
      ],
    }).custom_recipes;
    expect(out[0].doses).toEqual([
      { concentrate_id: "mg-30k", ml_per_l: 0.6 },
      { concentrate_id: "nahco3-30k", ml_per_l: 0 },
    ]);
  });

  it("keeps a recipe whose base preset content no longer ships", () => {
    const out = sanitizeDeviceState({
      custom_recipes: [{ ...good, base_recipe_id: "removed-preset" }],
    }).custom_recipes;
    expect(out).toHaveLength(1);
    expect(customAsComputed(out[0], state()).result.rows).toHaveLength(1);
  });
});
