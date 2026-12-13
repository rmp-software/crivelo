import { describe, expect, it } from "vitest";
import { computeRecipe } from "@/engine/dosing";
import { content } from "../../content";
import { rowNoteKind } from "./format";
import { hasRecipeWarning, rowWarningText } from "./warnings";
import { defaultDeviceState } from "../../device-store";
import {
  presetOnCard,
  recipeAsChosen,
  substitutionNote,
  substitutionOffer,
  withChosenSubstitutions,
} from "./substitution";

// Against the shipped content: `leve` calls for khco3-30k, and Juliana's
// placeholder rules map KHCO3 → NaHCO3.
const recipe = content.recipes.find((r) => r.id === "leve")!;
const compute = (r = recipe, volume_l = 1) =>
  computeRecipe({
    recipe: r,
    baseWater: content.base_waters.find((w) => w.id === "destilada")!,
    concentrates: content.concentrates,
    minerals: content.minerals,
    guards: content.guards,
    drops_per_ml: content.guards.default_drops_per_ml,
    volume_l,
  });
const base = compute();
const NAHCO3_SHELF = new Set(["mg-30k", "ca-30k", "nahco3-30k"]);
const NEITHER = new Set(["mg-30k", "ca-30k"]);

describe("substitutionOffer", () => {
  it("offers NaHCO3 for KHCO3 when the student owns it", () => {
    const offer = substitutionOffer("khco3", NAHCO3_SHELF);
    expect(offer?.substitute.id).toBe("nahco3-30k");
    expect(offer?.mineral.formula).toBe("NaHCO3");
    expect(offer?.rule.note_pt).toBe(substitutionNote("khco3", "nahco3"));
  });

  it("offers nothing when the substitute is not owned — the prep CTA stays", () => {
    expect(substitutionOffer("khco3", NEITHER)).toBeNull();
  });

  it("offers nothing for a mineral Juliana wrote no rule for", () => {
    expect(substitutionOffer("cacl2-2h2o", new Set(content.concentrates.map((c) => c.id)))).toBeNull();
  });
});

describe("withChosenSubstitutions", () => {
  const chosen = { khco3: "nahco3" };

  it("swaps the row from the substitute's own yield, KH unchanged, Na added", () => {
    const swapped = withChosenSubstitutions(base, chosen, NAHCO3_SHELF);
    const row = swapped.rows[2];
    expect(row.concentrate_id).toBe("nahco3-30k");
    expect(row.substituted_for_mineral_id).toBe("khco3");
    // Both stocks are 30.000 ppm of HCO3, so the same drops — derived, not scaled.
    expect(row.drops).toBe(base.rows[2].drops);
    expect(swapped.kh_caco3).toBeCloseTo(base.kh_caco3, 6);
    expect(base.ions.Na ?? 0).toBe(0);
    expect(swapped.ions.Na).toBeGreaterThan(0);
    expect(swapped.ions.K ?? 0).toBe(0);
  });

  it("lapses when the original bottle is owned again", () => {
    const shelf = new Set([...NAHCO3_SHELF, "khco3-30k"]);
    expect(withChosenSubstitutions(base, chosen, shelf)).toBe(base);
  });

  it("lapses when the substitute is no longer owned", () => {
    expect(withChosenSubstitutions(base, chosen, NEITHER)).toBe(base);
  });

  it("applies two stored swaps in one recipe, each row marked", () => {
    const shelf = new Set(["ca-30k", "nahco3-30k", "mgcl2-30k"]);
    const swapped = withChosenSubstitutions(
      base,
      { khco3: "nahco3", "mgso4-7h2o": "mgcl2-6h2o" },
      shelf,
    );
    expect(swapped.rows.map((row) => [row.concentrate_id, row.substituted_for_mineral_id])).toEqual([
      ["mgcl2-30k", "mgso4-7h2o"],
      ["ca-30k", undefined],
      ["nahco3-30k", "khco3"],
    ]);
    expect(swapped.kh_caco3).toBeCloseTo(base.kh_caco3, 6);
    expect(swapped.gh_caco3).toBeCloseTo(base.gh_caco3, 6);
  });

  it("skips a swap whose substitute is already a row — no duplicate row", () => {
    // Synthetic: the importer forbids two HCO3 rows, so no shipped recipe has one.
    const doubled = compute({
      ...recipe,
      concentrate_ids: ["mg-30k", "khco3-30k", "nahco3-30k"],
    });
    const swapped = withChosenSubstitutions(doubled, chosen, NAHCO3_SHELF);
    expect(swapped).toBe(doubled);
    expect(new Set(swapped.rows.map((row) => row.concentrate_id)).size).toBe(3);
  });

  it("keeps the substitute's own row warning — the swap does not swallow it", () => {
    // 4 L: 18 drops/L of NaHCO3 is 72, over the 60-drop ceiling.
    const swapped = withChosenSubstitutions(compute(recipe, 4), chosen, NAHCO3_SHELF);
    const row = swapped.rows.find((r) => r.concentrate_id === "nahco3-30k")!;
    expect(row.substituted_for_mineral_id).toBe("khco3");
    expect(row.high_drop_count).toBe(true);
    expect(rowWarningText(swapped.warnings, row.concentrate_id)).toBeDefined();
    // The warning band is decided without regard to the swap (the swap note is
    // its own band, `SwapNote`), so it still lands.
    expect(
      rowNoteKind({
        missing: false,
        coveredByBase: row.covered_by_base,
        expired: false,
        highDropCount: row.high_drop_count,
        hasPrepDate: true,
      }),
    ).toBe("high-drop-count");
  });
});

// RMP-261: the starting water and the swaps compose — S2 and S3 both call
// computeRecipe(baseWater) → withChosenSubstitutions, and the swap must keep
// subtracting the same base.
describe("base water × substitution", () => {
  const minalba = content.base_waters.find((w) => w.id === "minalba")!;
  const onMinalba = (r = recipe) =>
    computeRecipe({
      recipe: r,
      baseWater: minalba,
      concentrates: content.concentrates,
      minerals: content.minerals,
      guards: content.guards,
      drops_per_ml: content.guards.default_drops_per_ml,
      volume_l: 1,
    });

  it("a swapped row still subtracts the chosen base water", () => {
    // Minalba's HCO3 (110,8) covers leve's 27: the swapped row doses zero too.
    const swapped = withChosenSubstitutions(onMinalba(), { khco3: "nahco3" }, NAHCO3_SHELF);
    const row = swapped.rows.find((r) => r.concentrate_id === "nahco3-30k")!;
    expect(row.substituted_for_mineral_id).toBe("khco3");
    expect(row.covered_by_base).toBe(true);
    expect(row.drops).toBe(0);
    expect(rowWarningText(swapped.warnings, row.concentrate_id)).toBe(
      "Bicarbonato já presente na água de partida.",
    );
    expect(swapped.kh_caco3).toBeCloseTo(110.8 * 0.82, 1);
  });

  it("mais-doce on Minalba: Mg doses the shortfall, Ca and HCO3 are already there", () => {
    const maisDoce = content.recipes.find((r) => r.id === "mais-doce")!;
    const result = onMinalba(maisDoce);
    const byIon = Object.fromEntries(result.rows.map((r) => [r.ion, r]));
    expect(byIon.Mg.delta_mg_per_l).toBeCloseTo(18 - 11.1, 6);
    expect(byIon.Mg.covered_by_base).toBe(false);
    expect(byIon.Ca.covered_by_base).toBe(true);
    expect(byIon.HCO3.covered_by_base).toBe(true);
    // The summary reports the real total — Minalba's Ca and HCO3, not the targets.
    expect(result.gh_caco3).toBeCloseTo(16.8 * 2.497 + 18 * 4.118, 1);
    expect(result.kh_caco3).toBeCloseTo(110.8 * 0.82, 1);
  });
});

describe("presetOnCard", () => {
  it("judges a preset card on destilada, the water its GH/KH come from", () => {
    const maisDoce = content.recipes.find((r) => r.id === "mais-doce")!;
    const onMinalba = { ...defaultDeviceState(), base_water_id: "minalba" };
    // On Minalba the jug S2 shows trips the KH ceiling…
    expect(hasRecipeWarning(recipeAsChosen(maisDoce, onMinalba).warnings)).toBe(true);
    // …but the card pairs destilada's numbers with destilada's verdict.
    const card = presetOnCard(maisDoce, onMinalba);
    expect(hasRecipeWarning(card.warnings)).toBe(false);
    expect(card.gh_caco3).toBeCloseTo(maisDoce.gh_caco3, 9);
    expect(card.kh_caco3).toBeCloseTo(maisDoce.kh_caco3, 9);
  });
});
