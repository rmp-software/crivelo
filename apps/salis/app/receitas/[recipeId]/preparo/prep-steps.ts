/**
 * S3's checklist state, pure — so the node test environment can assert it
 * without a renderer (`vitest.config.ts` is node-only).
 *
 * The steps are the jug in mixing order: the starting water, every concentrate
 * row that doses something (engine order, which is Juliana's), then the shake.
 * A row the base water already covers ("Já presente", RMP-261) is NOT a step:
 * nothing to pour, nothing to tick, never current, not counted in "2 de 4". It
 * still renders in its place so the order reads complete.
 *
 * The progress counts every numbered step, the shake included ("0 de 5" for
 * water, three bottles and the shake): testers read a step the counter skipped
 * as a bug. The shake is done when the jug is `finished` ("Pronto").
 *
 * A jug with nothing to dose (the base water already covers every row) has no
 * shake at all — there is nothing to mix — so it is the water alone, and
 * ticking it finishes the jug.
 */

export const WATER = "water";
export const SHAKE = "shake";

export interface PrepProgress {
  readonly done: readonly string[];
  /** Steps passed over with "Pular por agora" — they stay in place, tagged "Falta". */
  readonly skipped: readonly string[];
  /** The shake was confirmed with "Pronto" (or "Concluir agora" was used). */
  readonly finished: boolean;
}

export const NO_PROGRESS: PrepProgress = { done: [], skipped: [], finished: false };

export type PrepAction =
  | { type: "toggle"; id: string }
  | { type: "dose" }
  | { type: "skip" }
  /** `missing`: the not-owned steps, which "Concluir agora" must not tick. */
  | { type: "finishAll"; missing: readonly string[] };

/** The countable steps: the water, then every row that doses something. */
export function doseStepIds(
  rows: readonly { concentrate_id: string; covered_by_base: boolean }[],
): string[] {
  return [
    WATER,
    ...rows.filter((row) => !row.covered_by_base).map((row) => row.concentrate_id),
  ];
}

/** Whether this jug ends with a shake: only when something is dosed into it. */
export function hasShake(stepIds: readonly string[]): boolean {
  return stepIds.length > 1;
}

export interface PrepView {
  /** The step to do now, `SHAKE` once every dose is ticked or skipped, `null` when finished. */
  current: string | null;
  doneCount: number;
  total: number;
  /** Skipped and still not dosed. */
  skippedOpen: number;
  /** "Água pronta": finished with nothing left out. */
  ready: boolean;
  /** "Água incompleta": at the end with a skipped concentrate still undosed. */
  incomplete: boolean;
}

/**
 * Everything the screen derives from the progress. Ids outside `stepIds` are
 * ignored: the rows can change under the progress (ownership hydrating swaps a
 * substitution in), and a stale id must not count.
 */
export function prepView(stepIds: readonly string[], progress: PrepProgress): PrepView {
  const isDone = (id: string) => progress.done.includes(id);
  const shake = hasShake(stepIds);
  const current = progress.finished
    ? null
    : (stepIds.find((id) => !isDone(id) && !progress.skipped.includes(id)) ??
      (shake ? SHAKE : null));
  const skippedOpen = stepIds.filter(
    (id) => progress.skipped.includes(id) && !isDone(id),
  ).length;
  const atEnd = current === SHAKE || current === null;
  return {
    current,
    doneCount: stepIds.filter(isDone).length + (shake && progress.finished ? 1 : 0),
    total: stepIds.length + (shake ? 1 : 0),
    skippedOpen,
    ready: progress.finished && skippedOpen === 0,
    incomplete: atEnd && skippedOpen > 0,
  };
}

export function prepReducer(
  stepIds: readonly string[],
  progress: PrepProgress,
  action: PrepAction,
): PrepProgress {
  switch (action.type) {
    // Tap a row: tick or untick it. Any change reopens a finished jug.
    case "toggle": {
      // The shake can only be confirmed once it is current — never ahead of
      // the doses, or "Água pronta" would show over an undosed jug.
      if (action.id === SHAKE) {
        if (progress.finished) return { ...progress, finished: false };
        return prepView(stepIds, progress).current === SHAKE
          ? { ...progress, finished: true }
          : progress;
      }
      const done = progress.done.includes(action.id)
        ? progress.done.filter((id) => id !== action.id)
        : [...progress.done, action.id];
      return settle(stepIds, {
        done,
        skipped: progress.skipped.filter((id) => id !== action.id),
        finished: false,
      });
    }
    // "Marcar como dosado" / "Pronto" — never disabled, so never a dead tap.
    case "dose": {
      if (progress.finished) return progress;
      const { current } = prepView(stepIds, progress);
      // `null` unfinished: a shake-less jug restored with its water ticked.
      if (current === null || current === SHAKE) return { ...progress, finished: true };
      return settle(stepIds, { ...progress, done: [...progress.done, current] });
    }
    case "skip": {
      const { current } = prepView(stepIds, progress);
      if (current === null || current === SHAKE) return progress;
      return { ...progress, skipped: [...progress.skipped, current] };
    }
    // "Concluir agora": the power user who already dosed everything they own.
    // A bottle they do not have, or a step they skipped and never ticked, is
    // left out — so the end reads "Água incompleta", never "Água pronta" over
    // a missing dose.
    case "finishAll": {
      const leftOut = stepIds.filter(
        (id) =>
          !progress.done.includes(id) &&
          (action.missing.includes(id) || progress.skipped.includes(id)),
      );
      return {
        done: stepIds.filter((id) => !leftOut.includes(id)),
        skipped: leftOut,
        finished: true,
      };
    }
  }
}

/**
 * A shake-less jug is finished the moment its water is ticked — no "Pronto" to
 * wait for. Also applied to restored progress (`finished` is never persisted),
 * so reopening such a jug shows it done rather than a dead "Marcar" button.
 */
export function settle(stepIds: readonly string[], progress: PrepProgress): PrepProgress {
  return !hasShake(stepIds) && stepIds.every((id) => progress.done.includes(id))
    ? { ...progress, finished: true }
    : progress;
}

/**
 * `"KHCO3 30.000"` → formula `KHCO3`, strength `30.000`. The current step shows
 * the stock strength small beside the formula; the other rows drop it. A label
 * without a trailing number comes back whole.
 */
export function splitBottleLabel(label: string): { formula: string; strength: string } {
  const match = /^(.*\S)\s+(\d[\d.,]*)$/.exec(label);
  return match ? { formula: match[1], strength: match[2] } : { formula: label, strength: "" };
}

/**
 * Progress saved by an earlier visit (sessionStorage), or `null` when absent
 * or malformed. `finished` is never restored: reopening a jug resumes at the
 * shake, it does not land on "Água pronta". Non-string ids are dropped.
 */
export function parseProgress(raw: string | null): PrepProgress | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    typeof value !== "object" ||
    value === null ||
    !("done" in value) ||
    !("skipped" in value) ||
    !Array.isArray(value.done) ||
    !Array.isArray(value.skipped)
  ) {
    return null;
  }
  const strings = (list: unknown[]) =>
    list.filter((id): id is string => typeof id === "string");
  return { done: strings(value.done), skipped: strings(value.skipped), finished: false };
}
