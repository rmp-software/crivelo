import { describe, expect, it, vi } from "vitest";
import type { Content, Recipe } from "@/engine/types";
import { defaultDeviceState, type DeviceState } from "../../device-store";
import { recipeAsChosen } from "./substitution";
import { recipeWarningTexts } from "./warnings";

/**
 * RMP-263 · the *espresso ok* badge and the guard warnings, through the app's
 * own path (`recipeAsChosen` — what S1's cards, S2 and S3 read).
 *
 * The shipped content cannot show the badge (`docs/content-assumptions.md` §7:
 * CaCl2 is the only calcium stock and the CaCl2 → CaSO4 rule was removed), so
 * the content module is extended here with a FIXTURE gypsum bottle and that
 * rule — test-only, never shipped. Everything else is the real content.
 */
vi.mock("../../content", async (importOriginal) => {
  const { content } = await importOriginal<{ content: Content }>();
  const ca = content.concentrates.find((c) => c.id === "ca-30k")!;
  return {
    content: {
      ...content,
      concentrates: [
        ...content.concentrates,
        { ...ca, id: "caso4-fixture", mineral_id: "caso4-2h2o", label_pt: "CaSO4 fixture" },
      ],
      equivalences: [
        ...content.equivalences,
        {
          from_mineral_id: "cacl2-2h2o",
          to_mineral_id: "caso4-2h2o",
          shared_ion: "Ca",
          note_pt: "fixture",
          factor: 1,
        },
      ],
    } satisfies Content,
  };
});

const { content } = await import("../../content");

/** A real preset (Mg · Ca · NaHCO3) re-flagged espresso-safe — a fixture. */
const flagged: Recipe = {
  ...content.recipes.find((r) => r.id === "mais-doce")!,
  espresso_safe: true,
};

function device(patch: Partial<DeviceState>): DeviceState {
  return { ...defaultDeviceState(), onboarding_done: true, ...patch };
}

describe("espresso ok badge", () => {
  it("is withheld from a flagged recipe that uses CaCl2", () => {
    const state = device({ owned_concentrate_ids: ["mg-30k", "ca-30k", "nahco3-30k"] });
    expect(recipeAsChosen(flagged, state).espresso_safe).toBe(false);
  });

  it("is withheld while the CaCl2 bottle is missing — a row counts whether owned or not", () => {
    const state = device({ owned_concentrate_ids: ["mg-30k", "nahco3-30k"] });
    expect(recipeAsChosen(flagged, state).espresso_safe).toBe(false);
  });

  it("appears once CaCl2 is swapped for CaSO4", () => {
    const state = device({
      owned_concentrate_ids: ["mg-30k", "caso4-fixture", "nahco3-30k"],
      substitutions: { [flagged.id]: { "cacl2-2h2o": "caso4-2h2o" } },
    });
    const result = recipeAsChosen(flagged, state);
    expect(result.rows[1].concentrate_id).toBe("caso4-fixture");
    expect(result.espresso_safe).toBe(true);
  });

  it("is withheld again when a swap brings chloride in (MgSO4 → MgCl2, a real rule)", () => {
    const state = device({
      owned_concentrate_ids: ["mgcl2-30k", "caso4-fixture", "nahco3-30k"],
      substitutions: {
        [flagged.id]: { "cacl2-2h2o": "caso4-2h2o", "mgso4-7h2o": "mgcl2-6h2o" },
      },
    });
    const result = recipeAsChosen(flagged, state);
    expect(result.rows[0].concentrate_id).toBe("mgcl2-30k");
    expect(result.espresso_safe).toBe(false);
  });

  it("never shows on unflagged chloride-free water — Juliana's flag is necessary", () => {
    const state = device({
      owned_concentrate_ids: ["mg-30k", "caso4-fixture", "nahco3-30k"],
      substitutions: { "mais-doce": { "cacl2-2h2o": "caso4-2h2o" } },
    });
    const unflagged = content.recipes.find((r) => r.id === "mais-doce")!;
    expect(recipeAsChosen(unflagged, state).espresso_safe).toBe(false);
  });

  it("shows on no shipped recipe (content-assumptions §7)", () => {
    const owned = content.concentrates.map((c) => c.id);
    for (const recipe of content.recipes) {
      expect(recipeAsChosen(recipe, device({ owned_concentrate_ids: owned })).espresso_safe).toBe(false);
    }
  });
});

describe("guard warnings on the chosen jug", () => {
  const owned = ["mg-30k", "ca-30k", "khco3-30k", "nahco3-30k"];

  it("says 'pode ficar chata' on Minalba, whose KH 91 is over the ceiling", () => {
    const result = recipeAsChosen(
      content.recipes.find((r) => r.id === "leve")!,
      device({ owned_concentrate_ids: owned, base_water_id: "minalba" }),
    );
    expect(recipeWarningTexts(result.warnings)).toEqual([
      "Alcalinidade alta. A água pode ficar chata.",
    ]);
  });

  it("says nothing for the same recipe on distilled water", () => {
    const result = recipeAsChosen(
      content.recipes.find((r) => r.id === "leve")!,
      device({ owned_concentrate_ids: owned }),
    );
    expect(recipeWarningTexts(result.warnings)).toEqual([]);
  });

  it("raises precipitation and 'pode ficar ácida' when the targets cross them", () => {
    const leve = content.recipes.find((r) => r.id === "leve")!;
    const chalky = { ...leve, targets: { ...leve.targets, Ca: 120, HCO3: 100 } };
    const sour = { ...leve, targets: { ...leve.targets, HCO3: 10 } };
    const state = device({ owned_concentrate_ids: owned });
    expect(recipeWarningTexts(recipeAsChosen(chalky, state).warnings)).toContain(
      "Cálcio e bicarbonato altos na mesma água. Pode deixar um depósito branco na água pronta.",
    );
    expect(recipeWarningTexts(recipeAsChosen(sour, state).warnings)).toEqual([
      "Alcalinidade baixa. A água pode ficar ácida.",
    ]);
  });
});
