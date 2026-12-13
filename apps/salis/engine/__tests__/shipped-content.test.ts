import { describe, expect, it } from "vitest";
import contentJson from "../../content/content.json";
import { computeRecipe } from "../dosing.ts";
import type { Content } from "../types.ts";

/** The compiled file the app actually ships — not the template re-imported. */
const content = contentJson as unknown as Content;
const plane = (id: string) => content.recipes.find((r) => r.id === id)!.plane;

describe("the shipped content on the sensory plane", () => {
  it("puts every preset on the side its name claims", () => {
    // Guards the docs/01 contradiction: its original "Mais doce" targets
    // (Ca 25 · Mg 15 · HCO3 30) land at x = +0.86, the BRIGHT end. The presets
    // were redesigned to fix that (docs/content-assumptions.md § 6). When
    // Juliana's real targets replace them, a preset whose name and point
    // disagree must fail here, not ship as a mislabelled chart. The ±0.2
    // margin matches the chart's own spoken description (`side()` in
    // app/sensory-plane.tsx): inside it, the label would say "entre".
    expect(plane("mais-doce").x).toBeLessThanOrEqual(-0.2); // doce
    expect(plane("mais-brilhante").x).toBeGreaterThanOrEqual(0.2); // brilhante
    expect(plane("leve").y).toBeLessThanOrEqual(-0.2); // leve
    expect(plane("encorpada").y).toBeGreaterThanOrEqual(0.2); // forte
  });

  // Override precedence is covered in dosing.test.ts ("uses Juliana's override");
  // the shipped content has no overrides yet, so this checks the formula half.
  it("places every recipe without an override at the formula's point", () => {
    const distilled = content.base_waters.find((w) => w.id === "destilada")!;
    for (const recipe of content.recipes) {
      const formula = computeRecipe({
        recipe: { ...recipe, plane_is_override: false },
        baseWater: distilled,
        concentrates: content.concentrates,
        minerals: content.minerals,
        guards: content.guards,
        drops_per_ml: content.guards.default_drops_per_ml,
        volume_l: 1,
      }).plane;
      if (!recipe.plane_is_override) expect(recipe.plane).toEqual(formula);
    }
  });
});
