import { describe, expect, it } from "vitest";
import {
  NO_PROGRESS,
  SHAKE,
  WATER,
  doseStepIds,
  prepReducer,
  prepView,
  splitBottleLabel,
  type PrepAction,
  type PrepProgress,
} from "./prep-steps";

const rows = [
  { concentrate_id: "mg", covered_by_base: false },
  { concentrate_id: "ca", covered_by_base: false },
  { concentrate_id: "khco3", covered_by_base: false },
];
const ids = doseStepIds(rows);
const run = (...actions: PrepAction[]): PrepProgress =>
  actions.reduce((p, a) => prepReducer(ids, p, a), NO_PROGRESS);

describe("S3 checklist state", () => {
  it("starts on the water, 0 de 4", () => {
    expect(ids).toEqual([WATER, "mg", "ca", "khco3"]);
    const view = prepView(ids, NO_PROGRESS);
    expect(view).toMatchObject({ current: WATER, doneCount: 0, total: 4, ready: false });
  });

  it("leaves a row the base water covers out of the steps", () => {
    expect(doseStepIds([{ concentrate_id: "mg", covered_by_base: true }, rows[1]])).toEqual([
      WATER,
      "ca",
    ]);
  });

  it("advances in order, reaches the shake, then Água pronta", () => {
    const dosed = run({ type: "dose" }, { type: "dose" });
    expect(prepView(ids, dosed)).toMatchObject({ current: "ca", doneCount: 2 });

    const atShake = run({ type: "dose" }, { type: "dose" }, { type: "dose" }, { type: "dose" });
    expect(prepView(ids, atShake)).toMatchObject({ current: SHAKE, doneCount: 4, ready: false });

    const finished = prepReducer(ids, atShake, { type: "dose" });
    expect(prepView(ids, finished)).toMatchObject({ current: null, ready: true, incomplete: false });
    // A dose with nothing current is a no-op, not a crash.
    expect(prepReducer(ids, finished, { type: "dose" })).toBe(finished);
  });

  it("skips a missing concentrate and ends incomplete, never ready", () => {
    const skipped = run({ type: "dose" }, { type: "dose" }, { type: "skip" });
    expect(prepView(ids, skipped)).toMatchObject({ current: "khco3", skippedOpen: 1 });

    const atShake = prepReducer(ids, skipped, { type: "dose" });
    expect(prepView(ids, atShake)).toMatchObject({ current: SHAKE, incomplete: true });

    const finished = prepReducer(ids, atShake, { type: "dose" });
    expect(prepView(ids, finished)).toMatchObject({ ready: false, incomplete: true });

    // Prepared it after all: ticking the skipped row completes the jug.
    const fixed = prepReducer(ids, finished, { type: "toggle", id: "ca" });
    expect(prepView(ids, fixed)).toMatchObject({ current: SHAKE, skippedOpen: 0, incomplete: false });
  });

  it("unticks a done row, which becomes current again and reopens a finished jug", () => {
    const finished = run({ type: "finishAll" });
    expect(prepView(ids, finished).ready).toBe(true);
    const unticked = prepReducer(ids, finished, { type: "toggle", id: "mg" });
    expect(prepView(ids, unticked)).toMatchObject({ current: "mg", doneCount: 3, ready: false });
  });

  it("never confirms the shake ahead of the doses", () => {
    expect(run({ type: "toggle", id: SHAKE })).toEqual(NO_PROGRESS);
  });

  it("ignores ids that are no longer steps", () => {
    const view = prepView(ids, { done: ["nahco3"], skipped: ["nahco3"], finished: false });
    expect(view).toMatchObject({ doneCount: 0, skippedOpen: 0, current: WATER });
  });
});

describe("splitBottleLabel", () => {
  it("splits the stock strength off the formula", () => {
    expect(splitBottleLabel("KHCO3 30.000")).toEqual({ formula: "KHCO3", strength: "30.000" });
    expect(splitBottleLabel("Mg")).toEqual({ formula: "Mg", strength: "" });
  });
});
