import { describe, expect, it } from "vitest";
import { content } from "../../content";
import { defaultDeviceState, type DeviceState } from "../../device-store";
import { recipeAsChosen } from "../[recipeId]/substitution";
import { customAsRecipe } from "./as-recipe";
import { customAsComputed, seedDoses, snapDoses } from "./custom-recipe";

const maisDoce = content.recipes.find((r) => r.id === "mais-doce")!;

describe("customAsRecipe", () => {
  for (const base_water_id of ["destilada", "minalba"]) {
    it(`S2 doses the saved drops, scaled to the jug (${base_water_id})`, () => {
      const s: DeviceState = { ...defaultDeviceState(), base_water_id };
      const doses = snapDoses(seedDoses(maisDoce, s), 20);
      const custom = { id: "abc", name: "Geisha domingo", doses };

      const recipe = customAsRecipe(custom, s);
      expect(recipe.id).toBe("minha-abc");
      expect(recipe.espresso_safe).toBe(false);

      // 2 L: every row is the saved mL-per-litre doubled, in the saved order.
      const jug = recipeAsChosen(recipe, { ...s, water_ml: 2000 });
      expect(jug.rows.map((r) => r.concentrate_id)).toEqual(doses.map((d) => d.concentrate_id));
      for (const [i, row] of jug.rows.entries()) {
        expect(row.ml).toBeCloseTo(doses[i].ml_per_l * 2, 9);
      }

      // Same water as the builder and the S1 card.
      const { result } = customAsComputed(custom, s);
      expect(jug.gh_caco3).toBeCloseTo(result.gh_caco3, 9);
      expect(jug.kh_caco3).toBeCloseTo(result.kh_caco3, 9);
    });
  }
});
