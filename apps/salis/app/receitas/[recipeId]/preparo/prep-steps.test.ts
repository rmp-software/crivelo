import { describe, expect, it } from "vitest";
import {
  NO_PROGRESS,
  SHAKE,
  WATER,
  doseStepIds,
  hasShake,
  settle,
  prepReducer,
  prepView,
  parseProgress,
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

describe("S3 jug with nothing to dose", () => {
  // Every row "Já presente": the water alone, no shake.
  const covered = doseStepIds(rows.map((r) => ({ ...r, covered_by_base: true })));

  it("has no shake and counts 0 de 1", () => {
    expect(hasShake(covered)).toBe(false);
    expect(prepView(covered, NO_PROGRESS)).toMatchObject({ current: WATER, total: 1 });
  });

  it("finishes the moment the water is ticked", () => {
    const p = prepReducer(covered, NO_PROGRESS, { type: "dose" });
    expect(p.finished).toBe(true);
    expect(prepView(covered, p)).toMatchObject({ current: null, doneCount: 1, ready: true });
    const tapped = prepReducer(covered, NO_PROGRESS, { type: "toggle", id: WATER });
    expect(tapped.finished).toBe(true);
  });

  it("reopens when the water is unticked after finishing", () => {
    const finished = prepReducer(covered, NO_PROGRESS, { type: "dose" });
    const reopened = prepReducer(covered, finished, { type: "toggle", id: WATER });
    expect(reopened.finished).toBe(false);
    expect(prepView(covered, reopened).current).toBe(WATER);
  });

  it("Concluir agora finishes it with the water ticked", () => {
    const p = prepReducer(covered, NO_PROGRESS, { type: "finishAll", missing: [] });
    expect(p).toEqual({ done: [WATER], skipped: [], finished: true });
  });

  it("settles restored progress as finished, but never a jug with a shake", () => {
    const restored = { done: [WATER], skipped: [], finished: false };
    expect(settle(covered, restored).finished).toBe(true);
    expect(settle(ids, { ...restored, done: [...ids] }).finished).toBe(false);
  });

  it("finishes a restored jug whose water was already ticked", () => {
    const restored = { done: [WATER], skipped: [], finished: false };
    expect(prepReducer(covered, restored, { type: "dose" }).finished).toBe(true);
  });
});

describe("S3 checklist state", () => {
  it("starts on the water, 0 de 5 — the shake is counted", () => {
    expect(ids).toEqual([WATER, "mg", "ca", "khco3"]);
    const view = prepView(ids, NO_PROGRESS);
    expect(view).toMatchObject({ current: WATER, doneCount: 0, total: 5, ready: false });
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
    const finished = run({ type: "finishAll", missing: [] });
    expect(prepView(ids, finished).ready).toBe(true);
    const unticked = prepReducer(ids, finished, { type: "toggle", id: "mg" });
    expect(prepView(ids, unticked)).toMatchObject({ current: "mg", doneCount: 3, ready: false });
  });

  it("never confirms the shake ahead of the doses", () => {
    expect(run({ type: "toggle", id: SHAKE })).toEqual(NO_PROGRESS);
  });

  it("Concluir agora leaves a missing concentrate out: incomplete, not ready", () => {
    const finished = run({ type: "dose" }, { type: "finishAll", missing: ["ca"] });
    expect(finished).toEqual({ done: [WATER, "mg", "khco3"], skipped: ["ca"], finished: true });
    expect(prepView(ids, finished)).toMatchObject({ ready: false, incomplete: true, skippedOpen: 1 });
  });

  it("Concluir agora keeps a skip, but not one that was dosed after all", () => {
    const skipped = run({ type: "skip" }); // the water, skipped
    expect(prepView(ids, prepReducer(ids, skipped, { type: "finishAll", missing: [] }))).toMatchObject({
      incomplete: true,
      ready: false,
    });
    // A missing bottle dosed anyway stays dosed.
    const dosedAnyway = run({ type: "toggle", id: "ca" }, { type: "finishAll", missing: ["ca"] });
    expect(prepView(ids, dosedAnyway)).toMatchObject({ ready: true, doneCount: 5 });
  });

  it("skip then tick: the skipped row is dosed and no longer open", () => {
    const p = run({ type: "skip" }, { type: "toggle", id: WATER });
    expect(p.skipped).toEqual([]);
    expect(prepView(ids, p)).toMatchObject({ current: "mg", doneCount: 1, skippedOpen: 0 });
  });

  it("a toggle on a stale id changes nothing the screen counts", () => {
    const p = run({ type: "toggle", id: "nahco3" });
    expect(prepView(ids, p)).toEqual(prepView(ids, NO_PROGRESS));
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

describe("parseProgress", () => {
  it("restores done and skipped, never finished", () => {
    expect(parseProgress('{"done":["water","mg"],"skipped":["ca"],"finished":true}')).toEqual({
      done: ["water", "mg"],
      skipped: ["ca"],
      finished: false,
    });
  });

  it("drops non-string ids", () => {
    expect(parseProgress('{"done":["mg",3,null],"skipped":[{}]}')).toEqual({
      done: ["mg"],
      skipped: [],
      finished: false,
    });
  });

  it("rejects absent or malformed input", () => {
    for (const raw of [null, "", "not json", "null", "[]", '{"done":"mg","skipped":[]}', '{"done":[]}']) {
      expect(parseProgress(raw)).toBeNull();
    }
  });
});
