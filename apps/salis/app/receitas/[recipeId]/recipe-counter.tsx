"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@crivelo/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@crivelo/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@crivelo/ui/toggle-group";
import { cn } from "@crivelo/ui/lib/utils";
import type { DoseRow } from "@/engine/dosing";
import type { BaseWater, Recipe } from "@/engine/types";
import {
  formatBrDate,
  prepHref,
} from "../../concentrados/[concentrateId]/prep-content";
import { shelfLife } from "../../concentrados/shelf-life";
import { content } from "../../content";
import {
  baseWaterOf,
  setBaseWater,
  setSubstitution,
  setWaterMl,
  useDeviceStore,
} from "../../device-store";
import { Formula } from "../../formula";
import { SensoryPlane } from "../../sensory-plane";
import { Num, Quantities } from "../../quantities";
import { StepButton } from "../../step-button";
import { TopBar } from "../../top-bar";
import { AppLink } from "../../use-hash";
import {
  WATER_MAX_ML,
  WATER_MIN_ML,
  WATER_PRESETS_ML,
  clampWaterMl,
  dropsUnit,
  formatMl,
  formatWhole,
  isMissing,
  recipeHrefs,
  rowNoteKind,
  stepWaterMl,
} from "./format";
import {
  substitutionNote,
  substitutionOffer,
  recipeAsChosen,
} from "./substitution";
import { RecipeWarnings } from "./recipe-warnings";
import { rowWarningText } from "./warnings";
import { EspressoBadge } from "../espresso-badge";

/** Row identity needs the salt's full name; the dose rows carry only its id. */
const MINERAL_NAME_BY_ID = new Map(
  content.minerals.map((mineral) => [mineral.id, mineral.name_pt]),
);

/**
 * How long each bottle stays good, from Juliana's sheet. The dose rows carry
 * only a concentrate id, and the shelf-life question needs the bottle's own
 * window beside the device's prep date.
 */
const SHELF_LIFE_DAYS_BY_ID = new Map(
  content.concentrates.map((concentrate) => [
    concentrate.id,
    concentrate.shelf_life_days,
  ]),
);

/**
 * S2 · Receita — the counter screen, and the one the whole app exists for.
 *
 * A Client Component end to end, because every number on it is a function of
 * device state: the water volume the student last used, this device's dropper
 * calibration, and what is on their shelf. The Server Component above resolves
 * the recipe (and 404s) so there is no second lookup, and no unreachable
 * not-found branch, down here.
 *
 * **The arithmetic is NOT here.** `computeRecipe` is Phase 1 work with tests
 * behind it; it already owns base-water subtraction, the rounding rule, the
 * <3 / >60 drop display rule, the guards and the plane. This file decides
 * layout and Portuguese, nothing else. A number computed in a component is a
 * number that disagrees with the engine the day one of them changes.
 *
 * **The summary does not move with the stepper.** GH/KH is a concentration, so
 * the engine reads it off the recipe's targets, not off the rounded drop
 * counts. Doubling the water doubles every row and leaves "GH 94 · KH 49"
 * exactly where it was — if that line ever twitches when the volume changes,
 * that is a bug in the engine, not a rounding artefact to paper over here.
 *
 * **One screen for presets AND S6 recipes.** `customId` set means `recipe` was
 * built from a saved recipe's doses (`../minha/as-recipe.ts`); only the links
 * change — its screens are fragments of `/receitas/minha` — plus an edit
 * control into the builder.
 */
export function RecipeCounter({
  recipe,
  customId,
}: {
  recipe: Recipe;
  customId?: string;
}) {
  const { state, loaded } = useDeviceStore();
  const hrefs = recipeHrefs(recipe.id, customId);

  const waterMl = clampWaterMl(state.water_ml);
  const owned = new Set(state.owned_concentrate_ids);
  const baseWater = baseWaterOf(state);
  // RMP-260: the swaps the student chose, re-applied on every render from the
  // device store — the same call S3 makes, so both screens dose one jug. The
  // engine recomputes the swapped row from the substitute's own ion yield.
  const result = recipeAsChosen(recipe, state);
  const substituted = result.rows.some((row) => row.substituted_for_mineral_id);
  const espressoOk = loaded && result.espresso_safe;

  // `loaded` is false on the hydration render, where the store still holds the
  // server defaults — an empty shelf. Ownership is therefore UNKNOWN, not
  // false and not true: `null` until the device has been read, which is what
  // S5 does with the same question (`app/concentrados/inventory.tsx` § Row).
  // Defaulting to "present" kept the banners off the first frame but told a
  // student who owns nothing that they own all three — the vial solid, the
  // label at full ink. Neutral says nothing instead, and says it in the same
  // box: the card keeps its 1 px border and the dashed rule is an outline, so
  // the card's own geometry does not move. A row that turns out to be MISSING
  // does gain its note band when the real ownership arrives — a deliberate
  // trade against 46 px of permanent void on every other row, argued in full
  // at § RowNote.
  // The drop counts are NOT gated this way: they are the reason the screen
  // exists, and the default volume they are computed at is the one the course
  // teaches with.
  const haveConcentrate = (concentrateId: string) =>
    loaded ? owned.has(concentrateId) : null;

  return (
    <>
      <TopBar
        title={recipe.name_pt}
        // "Com substituição" rides on the subtitle, not the <h1>: the title
        // truncates at 390 px and the marker is the part that would go. The
        // volume left the subtitle after Juliana's live test — the stepper
        // already says it.
        subtitle={substituted ? "Com substituição" : undefined}
        backHref={hrefs.list}
        rightAction={
          hrefs.edit && (
            <Button
              asChild
              variant="ghost"
              size="icon"
              // Same shape as the back control opposite, so the title stays
              // centred (see TopBar § rightAction).
              className="size-tap-min text-fg active:scale-[.94]"
            >
              <AppLink href={hrefs.edit} aria-label="Editar receita">
                <Glyph name="pencil" className="size-5" />
              </AppLink>
            </Button>
          )
        }
      />
      <div className="flex flex-col gap-6 px-gutter pt-1 pb-8">
        {/* An S6 recipe has no promise; the badge is `loaded`-gated like the
            card's — before the store is read the swaps are unknown, and a swap
            can remove it. */}
        {(recipe.promise_pt || espressoOk) && (
          <div className="flex flex-col items-start gap-1">
            {recipe.promise_pt && (
              <p className="text-pretty text-body text-fg-2">{recipe.promise_pt}</p>
            )}
            {espressoOk && <EspressoBadge />}
          </div>
        )}

        {/* Where the handoff's RecipeDetailScreen puts it: full width under
            the promise. No ghosts of the other presets: testers read the
            unlabelled grey dots as noise (Dec 2026). */}
        <SensoryPlane focus={recipe} />

        <WaterStepper waterMl={waterMl} baseWater={baseWater} />

        <section className="flex flex-col gap-2.5">
          <h2 className="text-h3 font-semibold text-fg">Concentrados</h2>
          <ul className="flex flex-col gap-2.5">
            {result.rows.map((row) => (
              <li key={row.concentrate_id}>
                <DoseRowCard
                  recipeId={recipe.id}
                  origin={hrefs.self}
                  swappable={!customId}
                  row={row}
                  have={haveConcentrate(row.concentrate_id)}
                  owned={owned}
                  preparedOn={state.prepared_on[row.concentrate_id]}
                  warning={rowWarningText(result.warnings, row.concentrate_id)}
                />
              </li>
            ))}
          </ul>
        </section>

        <Summary gh={result.gh_caco3} kh={result.kh_caco3} />

        <RecipeWarnings warnings={result.warnings} />

        <Button asChild size="lg" className="h-tap-min w-full text-body">
          <AppLink href={hrefs.preparo}>Modo de preparo</AppLink>
        </Button>
      </div>
    </>
  );
}

/**
 * The water amount: a 100 mL stepper and the three quick chips.
 *
 * The volume lives in the device store, not in local state — it is the one
 * thing on this screen a student expects to survive closing the app, and the
 * store is the only place that persists anything. There is no local mirror, so
 * there is no second source of truth to drift.
 *
 * `setWaterMl`'s return value is deliberately ignored. It reports whether the
 * write reached localStorage, and the honest answer to a failure here is
 * nothing: the volume on screen is correct either way, every drop count below
 * it is correct either way, and all a student loses is two taps on the next
 * launch. A toast on every press of + would cost more than that.
 */
function WaterStepper({
  waterMl,
  baseWater,
}: {
  waterMl: number;
  baseWater: BaseWater;
}) {
  return (
    <section
      aria-labelledby="water-heading"
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
    >
      {/* The one uppercase in the system: a mono, tracked overline. */}
      <h2
        id="water-heading"
        className="font-mono text-overline uppercase text-fg-3"
      >
        Quantidade de água
      </h2>

      <div className="flex items-center gap-3">
        <StepButton
          icon="minus"
          label="Diminuir água"
          disabled={waterMl <= WATER_MIN_ML}
          onClick={() => setWaterMl(stepWaterMl(waterMl, -1))}
        />
        {/* aria-live: the number changes under the student's finger and the
            buttons that change it keep focus, so nothing else would announce
            it. The unit is a separate, quieter span — the handoff's stepper. */}
        <p
          aria-live="polite"
          className="flex flex-1 items-baseline justify-center gap-1.5"
        >
          <span className="font-mono text-data-xl font-medium text-fg">
            <Num>{formatWhole(waterMl)}</Num>
          </span>
          <span className="font-mono text-data-md text-fg-2">mL</span>
        </p>
        <StepButton
          icon="plus"
          label="Aumentar água"
          disabled={waterMl >= WATER_MAX_ML}
          onClick={() => setWaterMl(stepWaterMl(waterMl, 1))}
        />
      </div>

      {/*
        MILLILITRES EVERYWHERE, never "1 L". The handoff's `fmtVolume` switches
        unit at 1.000 mL, which in a 100 mL stepper means the hero number reads
        900 → 1 → 1,1 across two presses. One unit for the whole screen is what
        keeps the number comparable while it is being stepped, and it is how the
        S2 wireframe prints it ("1.000 mL").

        A single-select set of volumes, so `type="single"` — Radix gives it
        radio-group semantics and roving focus for free. Radix clears the value
        when the active item is tapped again; this is a volume, not a toggle, so
        an empty value is ignored (the same call S1's filter makes).
      */}
      <ToggleGroup
        type="single"
        value={WATER_PRESETS_ML.includes(waterMl) ? String(waterMl) : ""}
        onValueChange={(next) => next && setWaterMl(Number(next))}
        aria-label="Quantidades rápidas"
        className="w-full gap-2"
      >
        {WATER_PRESETS_ML.map((preset) => (
          <ToggleGroupItem
            key={preset}
            value={String(preset)}
            // h-tap-min, not the handoff's 32 px chip: this screen is used
            // with wet hands and 44 px is the floor the whole app holds to.
            // first/last-rounded are re-stated because the shared item squares
            // off the ends of a group by default.
            className="h-tap-min rounded-full first:rounded-l-full last:rounded-r-full border border-border-strong font-mono text-data-sm text-fg-2 data-[state=on]:border-mineral data-[state=on]:bg-mineral-soft data-[state=on]:text-mineral-soft-ink"
          >
            {/* One span, so the chip's `inline-flex gap-2` does not insert
                8 px between the number and its unit. */}
            <span>
              <Num>{formatWhole(preset)}</Num> mL
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <BaseWaterPicker baseWater={baseWater} />
    </section>
  );
}

/**
 * RMP-261 · the starting water: a chip that names it and opens Juliana's
 * profiles. The wireframe's "Partida (destilada / RO ▾)", one line under the
 * volume, because both say what goes into the jug before any drop does.
 *
 * A sheet, not inline chips: each profile carries her `source` note ("Valores
 * variam por lote."), which is the reason to trust — or doubt — the numbers,
 * and three chips with a sentence each do not fit a 390 px row.
 *
 * Global, from the device store (`base_water_id`): what the student buys is a
 * property of their kitchen, not of a recipe, and S3 reads the same field.
 *
 * The question sits ABOVE a full-width chip: beside it, Juliana's question
 * wrapped to two lines at 390 px and cut the water's name to "Destilada /…",
 * which is the one thing the chip exists to say.
 */
function BaseWaterPicker({ baseWater }: { baseWater: BaseWater }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <span id="base-water-label" className="text-body-sm text-fg-2">
        Qual água você tem disponível?
      </span>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger
          aria-describedby="base-water-label"
          className="flex min-h-tap-min w-full min-w-0 cursor-pointer items-center justify-between gap-1 rounded-full border border-border-strong px-3.5 text-body-sm font-semibold text-fg focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-focus-ring"
        >
          <span className="truncate">{baseWater.name_pt}</span>
          <Glyph name="chevron-down" className="size-4 shrink-0 text-fg-3" />
        </SheetTrigger>
        <SheetContent
          side="bottom"
          closeLabel="Fechar"
          className="mx-auto max-w-content gap-0 rounded-t-sheet bg-surface pb-8"
        >
          <SheetHeader className="gap-1 px-4 pb-2">
            <SheetTitle className="text-h3 text-fg">Água de partida</SheetTitle>
            <SheetDescription className="text-body-sm text-fg-2">
              Os sais completam o que falta na água que você usa.
            </SheetDescription>
          </SheetHeader>
          <ToggleGroup
            type="single"
            orientation="vertical"
            value={baseWater.id}
            // Radix clears the value when the active item is tapped again; a
            // starting water is never "none", so an empty value just closes.
            onValueChange={(next) => {
              if (next) setBaseWater(next);
              setOpen(false);
            }}
            aria-label="Água de partida"
            className="w-full flex-col items-stretch gap-2 px-4"
          >
            {content.base_waters.map((water) => (
              <ToggleGroupItem
                key={water.id}
                value={water.id}
                // hover re-stated with house tokens: the shared Toggle's
                // `hover:bg-muted` is a shadcn alias that reads as a grey slab.
                className="h-auto min-h-tap-min flex-col items-start gap-0.5 rounded-lg first:rounded-lg last:rounded-lg border border-border px-4 py-3 text-left whitespace-normal hover:bg-surface-sunken data-[state=on]:border-mineral data-[state=on]:bg-mineral-soft data-[state=on]:hover:bg-mineral-soft"
              >
                <span className="text-body font-semibold text-fg">
                  {water.name_pt}
                </span>
                <span className="text-pretty text-body-sm font-normal text-fg-3">
                  {water.source}
                </span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/**
 * One concentrate's dose — the hero of the screen.
 *
 * The drop count is the biggest thing on the row (`text-data-lg`, the handoff's
 * 28 px `ConcentrateVial`) and the millilitres are the quiet second line,
 * EXCEPT when the engine says otherwise: under 3 drops the count is too small
 * to measure by eye and over 60 it is too many to count, so `row.display`
 * swaps which unit leads. That decision is the engine's — read, never
 * re-derived here.
 *
 * A missing concentrate dims its identity and dashes its border, and keeps the
 * drop count at full ink. The recipe is never hidden and the row is never
 * emptied: a student who is one bottle short still gets to make the other two.
 */
function DoseRowCard({
  recipeId,
  origin,
  swappable,
  row,
  have,
  owned,
  preparedOn,
  warning,
}: {
  recipeId: string;
  /** This screen's href, so the prep screen can return here. */
  origin: string;
  /**
   * Whether a missing row may offer one of Juliana's swaps. Not on an S6
   * recipe: the device store keeps swaps keyed by preset id only.
   */
  swappable: boolean;
  row: DoseRow;
  /** The shelf, for the substitution offer. */
  owned: ReadonlySet<string>;
  /** `null` before the device state loads: neither owned nor missing. */
  have: boolean | null;
  /**
   * `state.prepared_on[row.concentrate_id]` — undefined before the device state
   * loads, and for a bottle S0 seeded without a date.
   */
  preparedOn: string | undefined;
  /** This row's engine warning in Juliana's Portuguese, if it raised one. */
  warning: string | undefined;
}) {
  // Only a KNOWN absence dims the row and dashes it. Unknown reads as the plain
  // card, which claims nothing either way — and a row the base water covers
  // needs no bottle at all (RMP-261).
  const missing = isMissing(have, row.covered_by_base);
  const leadsWithMl = row.display === "ml";

  return (
    <div
      className={cn(
        // Both states carry the SAME 1 px border box. The dashed warning rule is
        // 1,5 px and a border that thick is 1 px of extra card height — which
        // `missing` flips on hydration, so the dashed treatment was itself a
        // (small) layout shift on every cold launch, on top of the banner's.
        // An inset `outline` is the primitive for a rule that marks state
        // without occupying space: same 1,5 px, same dashes, same place (offset
        // −1,5 px puts its outer edge on the card edge, where the border was),
        // and no contribution to layout at all.
        "overflow-hidden rounded-lg border bg-surface",
        missing
          ? "border-transparent outline-[1.5px] outline-dashed outline-warning -outline-offset-[1.5px]"
          : "border-border shadow-xs",
      )}
    >
      <div className="flex min-h-tap-min items-center gap-3.5 px-4 py-3.5">
        {/* A covered row's unowned bottle is not missing, so its vial claims
            nothing (the neutral state) rather than the dashed empty tube. */}
        <Vial have={have === false && !missing ? null : have} />
        <div className="flex min-w-0 flex-1 flex-col">
          {/* label_pt verbatim, not through a <Formula>: docs/03 defines it as
              what the student writes on the bottle, and the row has to match
              the sticker they are reading on the counter. */}
          <span
            className={cn(
              "truncate font-mono text-data-sm font-medium",
              missing ? "text-fg-3" : "text-fg",
            )}
          >
            <Quantities text={row.label_pt} />
          </span>
          {/* Wraps to two lines: "Sulfato de magnésio (sal de Epsom)" is the
              salt's name, and the end of it is the part a cut would lose. */}
          <span className="line-clamp-2 text-body-sm text-fg-3">
            {MINERAL_NAME_BY_ID.get(row.mineral_id)}
          </span>
          {/* Its own line, as on S3: beside the label or the name it truncated
              one of them, and both say which bottle this is. */}
          {row.substituted_for_mineral_id && (
            <span className="text-body-sm text-fg-3">(substituto)</span>
          )}
        </div>
        {row.covered_by_base ? (
          // RMP-261: nothing to measure, so no number leads — "0,00 mL" over
          // "0 gotas" reads as a dose. The note band below says which ion.
          <p className="shrink-0 text-body-sm font-semibold text-fg-2">
            Já presente
          </p>
        ) : (
        <div className="flex shrink-0 flex-col items-end gap-0.5">
          <p className="flex items-baseline gap-1">
            <span className="font-mono text-data-lg font-medium text-fg">
              <Num>{leadsWithMl ? formatMl(row.ml) : formatWhole(row.drops)}</Num>
            </span>
            <span className="font-mono text-data-xs text-fg-3">
              {leadsWithMl ? "mL" : dropsUnit(row.drops)}
            </span>
          </p>
          <p className="font-mono text-data-xs text-fg-3">
            <Num>
              {leadsWithMl ? formatWhole(row.drops) : formatMl(row.ml)}
            </Num>{" "}
            {leadsWithMl ? dropsUnit(row.drops) : "mL"}
          </p>
        </div>
        )}
      </div>

      {row.substituted_for_mineral_id && (
        <SwapNote
          recipeId={recipeId}
          fromMineralId={row.substituted_for_mineral_id}
          toMineralId={row.mineral_id}
        />
      )}
      <RowNote
        recipeId={recipeId}
        origin={origin}
        swappable={swappable}
        row={row}
        owned={owned}
        missing={missing}
        preparedOn={preparedOn}
        warning={warning}
      />
    </div>
  );
}

/**
 * The row's note band: ONE band per dose row, ONE line tall, rendered only when
 * there is something to say.
 *
 * The prompt to prepare a missing concentrate, the shelf-life ⚠, the engine's
 * row-scoped warnings, or the quiet prep date. Everything a dose row has to say
 * under its numbers says it here.
 *
 * **Why ONE band and not one per note.** A row with two things to say would
 * otherwise stack two strips under its numbers and push the next row's hero
 * count off a 390 px frame. `rowNoteKind` (`./format.ts`) decides which note
 * gets the band and documents the order; the price is that a missing row does
 * not also print the high-drop hint, whose numbers its hero and sub-line are
 * already showing.
 *
 * **Why ONE line, strictly.** `min-h-tap-min` is a floor, so the band is 44 px
 * only while its text does not wrap — and two of these notes interpolate
 * store-derived numbers, so a wrap would vary with the water volume and the
 * device's calibration. `truncate` is what makes the line count a constant
 * instead of a function of the copy, the width and the dropper. The copy is
 * sized to fit a 390 px frame with room to spare; truncation is the guarantee,
 * not the plan.
 *
 * **It used to be RESERVED on every row, and that was the wrong trade.** An
 * `invisible` copy of the band stood in for the empty case, so a card was 124 px
 * whether or not it had a note. Every input here comes from the device store,
 * which still holds the server defaults through the hydration render (see
 * `haveConcentrate`), so the reservation bought one thing: a missing row did not
 * grow by 44 px when the real ownership arrived. What it cost was 46 px of
 * nothing under EVERY row that has nothing to say — the common row, on the
 * screen a student spends the most time on, 37 % of each card. Three such rows
 * are 138 px of void on an 844 px phone, and that void is most of why the app
 * reads as empty.
 *
 * So the shift is now accepted, deliberately and with eyes open: it lasts one
 * commit, it only moves rows the student does not own yet (an all-owned shelf —
 * the steady state the app is trying to reach — does not move at all), and it
 * happens while the page is still arriving rather than mid-count. Permanent
 * emptiness to avoid a transient reflow is not a trade worth making. If it ever
 * needs to be bought back, buy it with content (fold the prep date into the
 * numbers row), not with an invisible box.
 */
function RowNote({
  recipeId,
  origin,
  swappable,
  row,
  owned,
  missing,
  preparedOn,
  warning,
}: {
  recipeId: string;
  origin: string;
  swappable: boolean;
  row: DoseRow;
  owned: ReadonlySet<string>;
  missing: boolean;
  preparedOn: string | undefined;
  warning: string | undefined;
}) {
  // The date maths lives in `app/concentrados/shelf-life.ts` — the inventory row
  // and this row ask the same question of the same two values, and RMP-256's
  // criterion is that both answer it the same way. Null here means the question
  // does not apply: no prep date (S0 can seed an inventory without one).
  const life = shelfLife(
    preparedOn,
    SHELF_LIFE_DAYS_BY_ID.get(row.concentrate_id) ?? Number.NaN,
  );

  const kind = rowNoteKind({
    missing,
    coveredByBase: row.covered_by_base,
    expired: life?.expired === true,
    highDropCount: row.high_drop_count,
    hasPrepDate: life !== null,
  });

  // One class string for every state, so the notes cannot drift from each
  // other — whichever one lands, the band is the same box.
  const shape =
    "flex min-h-tap-min items-center gap-2 px-4 py-2.5 text-body-sm";

  // RMP-260: a missing row whose mineral has one of Juliana's equivalences, with
  // the substitute on the shelf, offers the swap IN the row — her note under
  // it — instead of the prep CTA (`docs/01-v1-plan.md` § Linha apagada: one of
  // two offers). The one exception to the band's single line: the note is the
  // whole reason to trust the swap, so it wraps rather than truncates. It is
  // Juliana's fixed text, so the height does not move with the volume.
  const offer =
    swappable && kind === "missing" ? substitutionOffer(row.mineral_id, owned) : null;
  if (offer) {
    return (
      <button
        type="button"
        onClick={() =>
          setSubstitution(recipeId, row.mineral_id, offer.rule.to_mineral_id)
        }
        className={cn(
          shape,
          "w-full cursor-pointer bg-warning-soft text-left text-warning-ink",
          "focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring",
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">
            Usar <Formula formula={offer.mineral.formula} />
          </span>
          <span className="text-pretty">{offer.rule.note_pt}</span>
        </span>
        <Glyph name="chevron-right" className="size-4.5 shrink-0" />
      </button>
    );
  }

  // No substitute on the shelf: the prep recipe is the way out.
  if (kind === "missing") {
    return (
      <PrepareConcentrateLink concentrateId={row.concentrate_id} origin={origin} />
    );
  }

  // The two row-scoped engine warnings, rendered where the student is looking.
  // Their copy — like every warning's — comes from `./warnings.ts`; the `&&` is
  // type narrowing, not a policy: `rowNoteKind` picked this kind off the very
  // row flags the engine raised the warning from, so the string is there.
  if (kind === "covered-by-base" && warning) {
    return (
      // The quiet treatment, not the warning one: the dose is simply zero and
      // the water is already right. Nothing for the student to do about it.
      <p className={cn(shape, "bg-surface-sunken text-fg-2")}>
        <span className="truncate">
          <Quantities text={warning} />
        </span>
      </p>
    );
  }

  // RMP-256: past its shelf life, the inventory row AND every recipe row using
  // the bottle carry the ⚠ — and the row still computes. Nothing above this
  // reads `expired`: the drop count, the millilitres and *Modo de preparo* are
  // exactly what they were. Same sentence as S5's row
  // (`app/concentrados/inventory.tsx` § OwnedStatus), so a student who checks
  // the shelf after reading this finds the words they just read.
  if (kind === "expired" && life) {
    return (
      <p className={cn(shape, "bg-warning-soft text-warning-ink")}>
        {/* The glyph never carries the meaning on its own — it is decorative and
            the sentence beside it is the message, which is also what a screen
            reader and a student who cannot tell orange from grey get. */}
        <Glyph name="triangle-alert" className="size-4 shrink-0" />
        <span className="truncate font-medium">
          Venceu em{" "}
          <span className="font-mono text-data-sm">
            {formatBrDate(life.expiresOn)}
          </span>
          .
        </span>
      </p>
    );
  }

  if (kind === "high-drop-count" && warning) {
    return (
      <p className={cn(shape, "bg-warning-soft text-warning-ink")}>
        <span className="truncate">
          <Quantities text={warning} />
        </span>
      </p>
    );
  }

  if (kind === "prepared-on" && preparedOn) {
    return (
      <p className={cn(shape, "text-fg-3")}>
        <span className="truncate">
          Preparado em{" "}
          <span className="font-mono text-data-sm">
            {formatBrDate(preparedOn)}
          </span>
          .
        </span>
      </p>
    );
  }

  // Nothing to say: an owned bottle with no prep date, and every row on the
  // hydration render. The card ends at its numbers.
  return null;
}

/**
 * A swapped row's own band (RMP-260): Juliana's note on what changes in the
 * cup, and the way back. Its OWN element, above the row's note band rather
 * than one of its kinds — a substitute has its own ion yield, which is exactly
 * when `high_drop_count` can newly fire, and its own bottle's shelf life. The
 * swap must never be the reason a warning or a prep date goes unseen, so both
 * bands render.
 */
function SwapNote({
  recipeId,
  fromMineralId,
  toMineralId,
}: {
  recipeId: string;
  fromMineralId: string;
  toMineralId: string;
}) {
  return (
    <div className="flex min-h-tap-min items-center gap-2 bg-surface-sunken py-2.5 pr-2 pl-4 text-body-sm text-fg-2">
      {/* Wraps rather than truncates: her note is fixed content, so the band's
          height cannot move with the volume or the dropper — and the end of
          the note ("adiciona sódio") is the part that matters. */}
      <span className="flex-1 text-pretty">
        {substitutionNote(fromMineralId, toMineralId)}
      </span>
      <button
        type="button"
        aria-label="Desfazer substituição"
        onClick={() => setSubstitution(recipeId, fromMineralId, null)}
        className="-my-2.5 flex min-h-tap-min shrink-0 cursor-pointer items-center px-2 font-semibold text-link focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring"
      >
        Desfazer
      </button>
    </div>
  );
}

/**
 * The way out of a missing bottle: S4's prep recipe, remembering where the
 * student was (`prepHref`), so finishing or backing out of the prep lands back
 * here. Shared with S3, whose missing tiles offer the same thing.
 */
export function PrepareConcentrateLink({
  concentrateId,
  origin,
  className,
}: {
  concentrateId: string;
  /** The href of the screen rendering this link. */
  origin: string;
  className?: string;
}) {
  return (
    <Link
      href={prepHref(concentrateId, origin)}
      scroll={false}
      className={cn(
        "flex min-h-tap-min items-center gap-2 bg-warning-soft px-4 py-2.5 text-body-sm font-semibold text-warning-ink no-underline",
        className,
      )}
    >
      <span className="flex-1 truncate">Preparar concentrado</span>
      <Glyph name="chevron-right" className="size-4.5 shrink-0" />
    </Link>
  );
}

/**
 * The ONE summary line: hardness and alkalinity as ppm CaCO3, the words
 * written out (Juliana's live test: students read "GH/KH" as jargon). Both
 * rounded — a student reads them against a test strip, not a spreadsheet. The
 * per-ion sheet left with the same test.
 */
function Summary({ gh, kh }: { gh: number; kh: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-body text-fg">
        Dureza{" "}
        <span className="font-mono text-data-md">
          <Num>{formatWhole(gh)}</Num>
        </span>
        <span aria-hidden className="px-1.5 text-fg-3">
          ·
        </span>
        Alcalinidade{" "}
        <span className="font-mono text-data-md">
          <Num>{formatWhole(kh)}</Num>
        </span>
      </p>
      <p className="text-body-sm text-fg-3">
        Dureza e alcalinidade não mudam com a quantidade de água.
      </p>
    </div>
  );
}

/**
 * The handoff's concentrate vial (`components/recipe/ConcentrateVial.jsx`): a
 * bordered tube with a fill level, built from CSS rather than drawn as an icon
 * so it can carry the have/lack state. Decorative — the row's own copy says
 * which concentrate it is and whether it is missing.
 *
 * 14 × 30 px with a 1,5 px rule and the handoff's asymmetric corners, none of
 * which are on a Tailwind scale.
 */
function Vial({ have }: { have: boolean | null }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative h-7.5 w-3.5 shrink-0 overflow-hidden rounded-t-[3px] rounded-b-[7px] border-[1.5px] bg-surface",
        have === null
          ? "border-border"
          : have
            ? "border-brand"
            : "border-dashed border-warning",
      )}
    >
      {/* The fill is the brand SOFTENED, not a raw scale step. `bg-teal-300` was
          hardcoded here and the dark theme remaps `--brand` to exactly that
          step (`packages/salis-tokens/styles/foundation.css`), so rim and fill
          collapsed into one solid capsule and the vial stopped showing a level
          at all. Compositing the same token toward the surface can never
          collapse: the rim is the dense teal and the fill the soft one in
          whichever direction the theme runs. */}
      {have === true && (
        <span className="absolute inset-x-0 bottom-0 h-[62%] bg-brand/40" />
      )}
      <span
        className={cn(
          "absolute inset-x-[-1px] top-0 h-1",
          have === null
            ? "bg-surface-sunken"
            : have
              ? "bg-brand"
              // Dashed rule under the cap, matching S5 and the handoff's
              // ConcentrateVial — an empty tube reads as empty, not just pale.
              : "border-b-[1.5px] border-dashed border-warning bg-warning-soft",
        )}
      />
    </span>
  );
}

/**
 * The glyphs this screen and S3 need, from the handoff's Lucide subset.
 *
 * Not added to `app/icons.tsx`: that map is the navigation frame's, shared with
 * screens other sub-issues own. Decorative in every use here — each control
 * carries its own accessible name, and the shelf-life ⚠ has the sentence beside
 * it (the same call `prep-status.tsx` made for its check mark).
 *
 * Each entry is ONE `d`, so a multi-subpath glyph concatenates its subpaths
 * rather than growing this into a list-of-paths map: `triangle-alert` is the
 * body, the stem and the dot, all stroked identically. The handoff bans emoji
 * and Unicode pictographs as icons, so the plan's `⚠` is drawn, not typed.
 */
const GLYPH_PATHS = {
  "chevron-right": "m9 18 6-6-6-6",
  "chevron-down": "m6 9 6 6 6-6",
  pencil:
    "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4",
  "triangle-alert":
    "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01",
} satisfies Record<string, string>;

function Glyph({
  name,
  className,
}: {
  name: keyof typeof GLYPH_PATHS;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={GLYPH_PATHS[name]} />
    </svg>
  );
}
