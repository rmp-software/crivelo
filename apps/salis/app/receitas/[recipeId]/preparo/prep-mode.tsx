"use client";

import { useEffect, useState } from "react";
import { Button } from "@crivelo/ui/button";
import { cn } from "@crivelo/ui/lib/utils";
import type { DoseRow } from "@/engine/dosing";
import type { Recipe } from "@/engine/types";
import { content } from "../../../content";
import { baseWaterOf, useDeviceStore } from "../../../device-store";
import { Num, Quantities } from "../../../quantities";
import { TopBar } from "../../../top-bar";
import { AppLink } from "../../../use-hash";
import {
  clampWaterMl,
  dropsUnit,
  formatMl,
  formatWhole,
  isJugReady,
  isMissing,
  recipeHrefs,
} from "../format";
import { PrepareConcentrateLink } from "../recipe-counter";
import { recipeAsChosen } from "../substitution";
import { rowWarningText } from "../warnings";

/**
 * The dose rows carry a mineral id; the tile wants the salt's full name.
 * Also duplicated from S2, pending the same extraction.
 */
const MINERAL_NAME_BY_ID = new Map(
  content.minerals.map((mineral) => [mineral.id, mineral.name_pt]),
);

/**
 * S3 · Modo de preparo — the counter mode.
 *
 * One job: get the student through the jug without looking away. Each row of
 * S2 becomes a tile big enough to hit with a wet thumb, it ticks when it is
 * dosed, and the screen stays awake while that happens.
 *
 * **The numbers are recomputed, not carried.** This screen calls `computeRecipe`
 * itself with the water volume the device store holds — the same input S2 used.
 * Passing the rows through the URL or a context would mean a deep link or a
 * reload mid-prep showed stale drop counts, or none; reading the store means
 * every entry point agrees by construction. The engine is the only place the
 * arithmetic lives (see `engine/dosing.ts`), here as on S2.
 *
 * **Mixing order IS tile order.** `result.rows` comes out of the engine in
 * `recipe.concentrate_ids` order — Juliana's mixing order, as her sheet types
 * it. There is no sort here and no salt list typed into this file: reorder the
 * data and the tiles reorder. The one part of that order this screen depends on
 * — the bicarbonate going in last — is enforced where content enters the
 * system: `scripts/import-content.ts` REJECTS a recipe whose HCO₃ concentrate
 * is not last in `concentrate_ids`, so a reordered spreadsheet fails the import
 * instead of shipping a wrong order. `mixing-order.test.ts` checks the same
 * property on the committed content as a second line of defence.
 *
 * **A concentrate the student does not own is DIMMED, never dropped.** Same
 * rule and same visual language as S2 — see `DoseTile`.
 *
 * **ROW-scoped warnings only, and that is a decision.** The engine's other
 * three codes (`precipitation_risk`, `kh_below_floor`, `kh_above_ceiling`) are
 * properties of the FINISHED water, not of any bottle: they describe the
 * recipe the student is choosing, which is S2's job, and S2 renders them in the
 * list under the summary (`../recipe-counter.tsx`). Mid-pour they are noise —
 * the jug is already being made and none of the three is actionable with a
 * dropper in hand. The row-scoped pair is the opposite: `high_drop_count` is
 * the single most useful sentence on this screen (put the dropper down, reach
 * for the syringe) and it is about the tile the thumb is on. Reading the split
 * off `warnings.ts` rather than deciding it here is what keeps a sixth code
 * from quietly landing on the wrong screen — hence `rowWarningText`, never a
 * hand-written lookup and never a second copy of the sentence.
 *
 * **Ticks are ephemeral.** ponytail: per-session `useState`, never the device
 * store. A half-ticked prep has no meaning after the app closes — the jug is
 * either made or it is not — so persisting it would buy nothing and cost a
 * migration surface in the one module that must never hold junk.
 */
export function PrepMode({
  recipe,
  customId,
}: {
  recipe: Recipe;
  /** Set for an S6 recipe: its screens are fragments of `/receitas/minha`. */
  customId?: string;
}) {
  const { state, loaded } = useDeviceStore();
  const hrefs = recipeHrefs(recipe.id, customId);
  useScreenWakeLock();

  const waterMl = clampWaterMl(state.water_ml);
  const owned = new Set(state.owned_concentrate_ids);
  // RMP-261: the starting water S2's chip chose, from the same store field.
  const baseWater = baseWaterOf(state);
  // The swaps S2 applied (RMP-260), read from the same store entry with the
  // same helper, so this jug is the one S2 showed.
  const result = recipeAsChosen(recipe, state);
  const substituted = result.rows.some((row) => row.substituted_for_mineral_id);

  // `loaded` is false on the hydration render, where the store still holds the
  // server defaults — an empty shelf. Ownership is therefore UNKNOWN, not
  // false: `null` until the device has been read, exactly as S2 does it
  // (`../recipe-counter.tsx` § RecipeCounter). Defaulting to "missing" would
  // dim every tile for one frame on every cold launch.
  const haveConcentrate = (concentrateId: string) =>
    loaded ? owned.has(concentrateId) : null;

  const [ticked, setTicked] = useState<readonly string[]>([]);
  const toggle = (concentrateId: string) =>
    setTicked((prev) =>
      prev.includes(concentrateId)
        ? prev.filter((id) => id !== concentrateId)
        : [...prev, concentrateId],
    );

  // A row the base water covers has nothing to dose, so it never waits on a
  // tick (RMP-261) — otherwise a covered jug could never reach "Pronto".
  const allDosed = isJugReady(result.rows, ticked);

  return (
    <>
      <TopBar
        title={recipe.name_pt}
        subtitle={`Para ${formatWhole(waterMl)} mL${substituted ? " · com substituição" : ""}`}
        // The wireframe draws this control as ✕; it is a chevron here because
        // `TopBar` owns the back control's shape and every pushed screen in the
        // app uses the same one. It goes back to S2 rather than to the list:
        // leaving modo de preparo lands on the recipe it was entered from.
        backHref={hrefs.self}
      />
      <div className="flex flex-col gap-4 px-gutter pt-1 pb-8">
        {/* Which water this jug assumes (RMP-261) — the first step of the
            mixing order, and the one input S3 does not otherwise show. A body
            line, not the subtitle: the bar truncates, and the water's name next
            to "com substituição" would be the part that went. */}
        <p className="text-body-sm text-fg-2">
          <Quantities
            text={`Comece com ${formatWhole(waterMl)} mL de ${baseWater.name_pt}.`}
          />{" "}
          Toque em cada concentrado depois de dosar.
        </p>

        <ol className="flex flex-col gap-3">
          {result.rows.map((row) => {
            const have = haveConcentrate(row.concentrate_id);
            const done = ticked.includes(row.concentrate_id);
            return (
              <li key={row.concentrate_id} className="flex flex-col gap-1.5">
                <DoseTile
                  row={row}
                  have={have}
                  done={done}
                  onToggle={() => toggle(row.concentrate_id)}
                  warning={rowWarningText(result.warnings, row.concentrate_id)}
                />
                {/* S2's way out of a missing bottle, returning here. Beside
                    the tile, not in it: the tile is a <button>, and a link
                    inside a button is invalid HTML. */}
                {isMissing(have, row.covered_by_base) && !done && (
                  <PrepareConcentrateLink
                    concentrateId={row.concentrate_id}
                    origin={hrefs.preparo}
                    className="rounded-lg"
                  />
                )}
              </li>
            );
          })}
        </ol>

        {/* The last step, and the one the screen ends on. It is always on
            screen — a student mid-count must not have to scroll to learn the
            jug still needs shaking — and it fills in once every tile is ticked,
            which is the only moment it is an instruction rather than a preview. */}
        <p
          aria-live="polite"
          className={cn(
            "flex min-h-tap-min items-center rounded-lg px-4 py-3 text-body",
            allDosed
              ? "bg-success-soft font-semibold text-success-ink"
              : "bg-surface-sunken text-fg-2",
          )}
        >
          Agite 10 s. Pronto para usar.
        </p>

        <Button asChild size="lg" className="h-tap-min w-full text-body">
          <AppLink href={hrefs.self}>Concluir</AppLink>
        </Button>
      </div>
    </>
  );
}

/**
 * One concentrate, as a tile to hit and tick.
 *
 * A real `<button>` — focusable, keyboard-operable (Enter and Space come free),
 * and announced with its pressed state — rather than a div with a click
 * handler. `aria-pressed` carries "dosed"; the check mark is decorative, since
 * a tick drawn in a corner is not a label.
 *
 * `min-h-24` (96 px) over the 44 px floor: this is the whole point of modo
 * preparo, and the tile is aimed at with the hand that is holding the dropper.
 * The floor still appears as `min-h-tap-min` on the band inside it.
 *
 * Which unit leads is the ENGINE's call (`row.display`), exactly as on S2 —
 * under 3 drops and over 60 the millilitres lead. Re-deriving it here is how
 * the two screens would start disagreeing about the same jug.
 *
 * **A concentrate the student does not own is DIMMED — never hidden, never
 * disabled.** Same treatment as S2's `DoseRowCard`: the identity goes to
 * `text-fg-3` and the border becomes the dashed warning rule, drawn as an inset
 * `outline` so flipping it on hydration costs no layout. The drop count stays
 * at full ink and the tile stays tappable, because "never block a brew" means
 * a student who is one bottle short still works through the ones they have and
 * still sees what the missing one would have taken.
 *
 * **The row's engine warning renders as a band UNDER the tile's two columns.**
 * Same copy and the same `bg-warning-soft` / `text-warning-ink` as S2's note
 * band, because the two screens describe one jug and must not describe it in
 * two voices. Its POSITION is the one thing that differs, and deliberately: on
 * S2 the band is the row's footer, edge to edge; here it sits inside the tile's
 * own padding, below both the identity and the numbers. Below, because the
 * sentence is a footnote to the whole tile and the hero drop count is the
 * reason this screen exists — anything beside or above it competes with the one
 * number a student mid-pour is looking for. Inside the padding, because the
 * tile is a `<button>` whose whole surface is the tap target, and a band bled
 * to its edges would read as a second, separate control.
 *
 * **It does not collide with the missing-concentrate signal, which lives on the
 * PERIMETER.** Missing is a dashed 1,5 px rule on the tile's edge with the
 * identity dimmed and no words of its own; the warning is a solid filled block
 * with a sentence in it, inset from that edge. Same colour family on purpose —
 * both are "pay attention to this bottle" — but one is a border and one is a
 * paragraph, so a tile that is BOTH (no bottle on the shelf AND over the drop
 * ceiling) reads as two facts: a dashed tile saying "you do not have this", and
 * a band inside it saying "and it would take a syringe". Neither one swallows
 * the other, and the drop count behind both stays at full ink.
 *
 * **A ticked tile keeps the band's SPACE and drops its ink** (`invisible`, the
 * same primitive S2's empty note band uses). Once the concentrate is dosed the
 * instruction is spent — "reach for the syringe" is about a pour that already
 * happened — so leaving it lit competes with the success state for a tile that
 * is finished. But removing the box would shorten the tile on tick, and every
 * tile below it would jump up under the thumb that just tapped — on the one
 * screen operated with wet hands, mid-pour, where the next tap is already on
 * its way down. Hidden, not removed.
 */
function DoseTile({
  row,
  have,
  done,
  onToggle,
  warning,
}: {
  row: DoseRow;
  /** `null` before the device state loads: neither owned nor missing. */
  have: boolean | null;
  done: boolean;
  onToggle: () => void;
  /** This row's engine warning in Juliana's Portuguese, if it raised one. */
  warning: string | undefined;
}) {
  // Only a KNOWN absence dims the tile. Unknown reads as the plain tile, which
  // claims nothing either way, and a covered row needs no bottle (RMP-261). A
  // ticked tile has been dosed, so its success state wins: there is nothing
  // left to warn about.
  const missing = isMissing(have, row.covered_by_base) && !done;
  const leadsWithMl = row.display === "ml";
  // Bicarbonate goes in last, and the tile says so where the student is
  // looking. Read off the row's ION, not off a list of concentrate ids typed
  // into this file: the day Juliana adds a second bicarbonate stock, or renames
  // one, this keeps telling the truth. The ORDER is the data's (see PrepMode);
  // this is only the label that names it.
  const last = row.ion === "HCO3";

  // RMP-261: the starting water already holds this ion. Nothing to pour, so
  // nothing to tick — a plain card, not a button, in S2's quiet note style.
  if (row.covered_by_base) {
    return (
      <div className="flex w-full flex-col gap-2.5 rounded-lg border border-border bg-surface px-4 py-3.5">
        <span className="flex w-full items-center gap-4">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-mono text-data-md font-medium text-fg-2">
              <Quantities text={row.label_pt} />
            </span>
            <span className="line-clamp-2 text-body-sm text-fg-3">
              {MINERAL_NAME_BY_ID.get(row.mineral_id)}
            </span>
          </span>
          <span className="shrink-0 text-body-sm font-semibold text-fg-2">
            Já presente
          </span>
        </span>
        {warning !== undefined && (
          <span className="block w-full truncate rounded-md bg-surface-sunken px-3 py-1.5 text-body-sm text-fg-2">
            <Quantities text={warning} />
          </span>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={done}
      onClick={onToggle}
      className={cn(
        "flex w-full min-h-24 cursor-pointer flex-col justify-center gap-2.5 rounded-lg border px-4 py-3.5 text-left transition-colors",
        // No `outline-none` anywhere near this: in Tailwind v4 it sets
        // `--tw-outline-style: none`, which `outline-2` then reads — and the
        // ring silently stops painting. See `top-bar.tsx` for the same trap.
        "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        "active:scale-[.99]",
        done
          ? "border-success bg-success-soft"
          : missing
            ? // S2's exact rule: a transparent 1 px border keeps the box the
              // same height, and the 1,5 px dashed warning rule is an inset
              // outline, which takes no space to flip on hydration.
              "border-transparent bg-surface outline-[1.5px] outline-dashed outline-warning -outline-offset-[1.5px]"
            : "border-border bg-surface shadow-xs",
      )}
    >
      <span className="flex w-full items-center gap-4">
        <Check done={done} />

        <span className="flex min-w-0 flex-1 flex-col">
          {/* label_pt verbatim, as on S2 and S4: it is what the student wrote on
              the bottle, so it has to match the sticker they are reading. */}
          <span
            className={cn(
              "truncate font-mono text-data-md font-medium",
              done ? "text-success-ink" : missing ? "text-fg-3" : "text-fg",
            )}
          >
            <Quantities text={row.label_pt} />
          </span>
          <span
            className={cn(
              "line-clamp-2 text-body-sm",
              done ? "text-success-ink" : "text-fg-3",
            )}
          >
            {MINERAL_NAME_BY_ID.get(row.mineral_id)}
          </span>
          {/* RMP-260: its own line, like "por último". Beside the label it
              truncated the sticker; beside the name it truncated the salt
              ("Bicarbonato d…") — and which bicarbonate is the whole point. */}
          {row.substituted_for_mineral_id && (
            <span
              className={cn(
                "text-body-sm",
                done ? "text-success-ink" : "text-fg-3",
              )}
            >
              (substituto)
            </span>
          )}
          {last && (
            <span
              className={cn(
                "truncate text-body-sm font-semibold",
                done ? "text-success-ink" : "text-fg-2",
              )}
            >
              por último
            </span>
          )}
        </span>

        <span className="flex shrink-0 flex-col items-end gap-0.5">
          <span className="flex items-baseline gap-1.5">
            <span
              className={cn(
                "font-mono text-data-lg font-medium",
                done ? "text-success-ink" : "text-fg",
              )}
            >
              <Num>{leadsWithMl ? formatMl(row.ml) : formatWhole(row.drops)}</Num>
            </span>
            <span
              className={cn(
                "font-mono text-data-xs",
                done ? "text-success-ink" : "text-fg-3",
              )}
            >
              {leadsWithMl ? "mL" : dropsUnit(row.drops)}
            </span>
          </span>
          <span
            className={cn(
              "font-mono text-data-xs",
              done ? "text-success-ink" : "text-fg-3",
            )}
          >
            <Num>
              {leadsWithMl ? formatWhole(row.drops) : formatMl(row.ml)}
            </Num>{" "}
            {leadsWithMl ? dropsUnit(row.drops) : "mL"}
          </span>
        </span>
      </span>

      {/* The engine's row-scoped sentence, from the module S2 reads it out
          of (`../warnings.ts`) — never re-worded here, and never re-derived
          from `row.high_drop_count`: the copy and the scope split live in one
          place so the two screens cannot drift. `truncate` makes the band's
          line count a constant rather than a function of the volume, the
          calibration and the frame width, exactly as on S2. */}
      {warning !== undefined && (
        <span
          className={cn(
            "block w-full truncate rounded-md bg-warning-soft px-3 py-1.5 text-body-sm text-warning-ink",
            // Dosed: the space stays, the ink goes. See the note above on
            // why the tile must not change height on tick.
            done && "invisible",
          )}
        >
          <Quantities text={warning} />
        </span>
      )}
    </button>
  );
}

/**
 * The tile's tick: an empty ring before, a filled check after.
 *
 * Decorative. `aria-pressed` on the tile is what carries the state to a screen
 * reader, and colour is never the only signal — the mark itself appears.
 */
function Check({ done }: { done: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full border-[1.5px]",
        done
          ? "border-success bg-success text-fg-inverse"
          : "border-border-strong bg-surface text-transparent",
      )}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 6 9 17l-5-5" />
      </svg>
    </span>
  );
}

/**
 * Keep the screen on while modo de preparo is open, if the platform lets us.
 *
 * `navigator.wakeLock` is the native API — no dependency, nothing to ship. It
 * is also absent or refused in more situations than it is granted: an
 * unsupported browser (every iOS Safari before 16.4), a request without a user
 * gesture, a hidden tab, a device in battery-saver mode, an insecure origin.
 * Every one of those paths is a no-op here: a student with a screen that dims
 * can still read, tap and finish the jug, so there is nothing to tell them and
 * nothing worth an error state on the screen they are using mid-dose.
 *
 * The platform releases the lock itself when the tab hides, and does NOT give
 * it back on return — hence the `visibilitychange` listener, which re-requests
 * once the document is visible again. Requesting while hidden rejects, so the
 * listener checks before asking.
 *
 * Two flags guard the same await, for two different leaks. `cancelled` covers
 * the effect being torn down while `request()` is in flight: a student who taps
 * Concluir during that await would otherwise leave a lock held by an unmounted
 * screen. `pending` covers a second `acquire()` starting while the first is in
 * flight — see the comment on the guard.
 */
function useScreenWakeLock(): void {
  useEffect(() => {
    // Typed non-optional in lib.dom, absent at runtime in plenty of browsers.
    const api: WakeLock | undefined = navigator.wakeLock;
    if (!api) return;

    let sentinel: WakeLockSentinel | null = null;
    let pending = false;
    let cancelled = false;

    const acquire = async () => {
      // `sentinel` says a lock is HELD; `pending` says one is on its way. Both
      // are needed: `request()` is async, so a `visibilitychange` landing
      // mid-await would otherwise pass a sentinel-only guard and issue a second
      // request. Whichever resolved last would win the variable and the other
      // sentinel would be orphaned — no handle, no `release()`, held until the
      // platform took it back.
      if (
        cancelled ||
        pending ||
        sentinel ||
        document.visibilityState !== "visible"
      ) {
        return;
      }
      pending = true;
      try {
        const next = await api.request("screen");
        if (cancelled) {
          void next.release().catch(() => {});
          return;
        }
        sentinel = next;
        // Drop our handle when the platform drops the lock (tab hidden, battery
        // saver), so the next `acquire` is free to take a fresh one.
        next.addEventListener("release", () => {
          if (sentinel === next) sentinel = null;
        });
      } catch {
        // No gesture yet, hidden tab, battery saver, policy. Prep works without
        // it; there is deliberately no user-facing failure here.
      } finally {
        pending = false;
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void acquire();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    void acquire();

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      void sentinel?.release().catch(() => {});
      sentinel = null;
    };
  }, []);
}
