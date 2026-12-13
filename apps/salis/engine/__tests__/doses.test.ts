import { describe, expect, it } from "vitest";
import contentJson from "../../content/content.json";
import { computeFromDoses, planeFor, targetsFromDoses, type Dose } from "../dosing.ts";
import type { Content } from "../types.ts";

/** S6 (RMP-264): a custom recipe is doses on top of a starting water. */
const content = contentJson as unknown as Content;
const water = (id: string) => content.base_waters.find((w) => w.id === id)!;

const run = (doses: Dose[], baseWater = water("destilada"), volume_l = 1) =>
  computeFromDoses({
    id: "minha-x",
    doses,
    baseWater,
    concentrates: content.concentrates,
    minerals: content.minerals,
    guards: content.guards,
    drops_per_ml: 20,
    volume_l,
  });

const DOSES: Dose[] = [
  { concentrate_id: "mg-30k", ml_per_l: 0.6 },
  { concentrate_id: "ca-30k", ml_per_l: 0.25 },
  { concentrate_id: "nahco3-30k", ml_per_l: 0.7 },
];

describe("targetsFromDoses", () => {
  it("adds mL × the concentrate's own yield on top of the starting water", () => {
    const mg = content.concentrates.find((c) => c.id === "mg-30k")!;
    const minalba = water("minalba");
    const { targets } = targetsFromDoses(DOSES, content.concentrates, minalba);
    expect(targets.Mg).toBeCloseTo((minalba.ions.Mg ?? 0) + 0.6 * mg.ion_mg_per_ml, 9);
  });

  it("returns an unknown concentrate instead of silently skipping it", () => {
    const gone = { concentrate_id: "renamed-away", ml_per_l: 1 };
    const { available, unavailable } = targetsFromDoses(
      [...DOSES, gone],
      content.concentrates,
      water("destilada"),
    );
    expect(unavailable).toEqual([gone]);
    expect(available).toEqual(DOSES);
  });
});

describe("computeFromDoses", () => {
  for (const id of ["destilada", "minalba"]) {
    it(`round-trips: the rows dose exactly the input mL at 1 L on ${id}`, () => {
      const result = run(DOSES, water(id));
      expect(result.rows.map((r) => [r.concentrate_id, r.ml])).toEqual(
        DOSES.map((d) => [d.concentrate_id, expect.closeTo(d.ml_per_l, 9)]),
      );
    });
  }

  it("scales the rows with the volume, like a preset", () => {
    expect(run(DOSES, water("destilada"), 2).rows[0].ml).toBeCloseTo(1.2, 9);
  });

  it("takes the plane from the formula and never claims espresso ok", () => {
    const result = run(DOSES);
    expect(result.plane_is_override).toBe(false);
    expect(result.plane).toEqual(planeFor(result.ions));
    expect(result.espresso_safe).toBe(false);
  });

  it("a zeroed dose is a row at 0, never 'already in the starting water'", () => {
    // Minalba carries Ca and HCO3, so a target equal to the base would read as
    // covered on a preset. Here the student set it to zero: it is just zero.
    const zeroed = DOSES.map((d) => (d.concentrate_id === "ca-30k" ? { ...d, ml_per_l: 0 } : d));
    const result = run(zeroed, water("minalba"));
    const ca = result.rows.find((r) => r.concentrate_id === "ca-30k")!;
    expect(ca.drops).toBe(0);
    expect(ca.covered_by_base).toBe(false);
    expect(result.warnings.map((w) => w.code)).not.toContain("base_water_covers");
    expect(result.ions.Ca).toBe(water("minalba").ions.Ca);
  });

  it("leaves an unavailable bottle out of the maths and reports it", () => {
    const result = run([...DOSES, { concentrate_id: "renamed-away", ml_per_l: 1 }]);
    expect(result.rows).toHaveLength(3);
    expect(result.unavailable.map((d) => d.concentrate_id)).toEqual(["renamed-away"]);
    expect(result.gh_caco3).toBeCloseTo(run(DOSES).gh_caco3, 9);
  });
});
