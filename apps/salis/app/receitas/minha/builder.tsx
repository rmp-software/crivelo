"use client";

import { useState } from "react";
import { Button } from "@crivelo/ui/button";
import { Input } from "@crivelo/ui/input";
import { Label } from "@crivelo/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@crivelo/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@crivelo/ui/toggle-group";
import type { Dose } from "@/engine/dosing";
import type { Recipe } from "@/engine/types";
import { content } from "../../content";
import {
  CUSTOM_NAME_MAX,
  saveCustomRecipe,
  type CustomRecipe,
  type DeviceState,
} from "../../device-store";
import { Icon } from "../../icons";
import { Num, Quantities } from "../../quantities";
import { SensoryPlane } from "../../sensory-plane";
import { StepButton } from "../../step-button";
import { TopBar } from "../../top-bar";
import { goToFragment } from "../../use-hash";
import { dropsUnit, formatMl, formatWhole } from "../[recipeId]/format";
import { RecipeWarnings } from "../[recipeId]/recipe-warnings";
import { BaseUpdatedBadge } from "../base-updated-badge";
import {
  baseOf,
  comparisonText,
  customAsComputed,
  isBaseUpdated,
  newCustomId,
  presetFingerprint,
  seedDoses,
  snapDoses,
  stepDose,
} from "./custom-recipe";

const CONCENTRATE_BY_ID = new Map(content.concentrates.map((c) => [c.id, c]));
const MINERAL_NAME_BY_ID = new Map(content.minerals.map((m) => [m.id, m.name_pt]));

/**
 * S6 · Minha receita — start from a preset, move drops, watch the dot
 * (`docs/01-v1-plan.md` § Screens). By drops only: ion-target input is v1.1.
 *
 * `page.tsx` decides what the form starts from (`#edit=` a saved recipe,
 * `#base=` a preset, nothing → Mais doce) once the device store and the
 * fragment are both read, so the form is never re-seeded under the student's
 * finger. Saving lands on the recipe's own view (`#id=`).
 */
export function Builder({
  saved,
  preset,
  state,
}: {
  saved: CustomRecipe | undefined;
  preset: Recipe;
  state: DeviceState;
}) {
  // Minted ONCE per form: a second Salvar (double tap, or after a failed
  // write) upserts the same recipe instead of creating another.
  const [id] = useState(() => saved?.id ?? newCustomId());
  const [name, setName] = useState(saved?.name ?? "");
  const [baseId, setBaseId] = useState(saved?.base_recipe_id ?? preset.id);
  // A fresh copy starts on whole drops (see `snapDoses`); a saved one is the
  // student's own and is never rewritten on open.
  const [doses, setDoses] = useState<Dose[]>(
    () => saved?.doses ?? snapDoses(seedDoses(preset, state), state.drops_per_ml),
  );
  // Kept from the save until the student picks a base again: re-saving a
  // rename must not silently clear "base atualizada".
  const [fingerprint, setFingerprint] = useState(
    saved?.base_fingerprint ?? presetFingerprint(preset),
  );
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const named = name.trim() !== "";

  const base = baseOf({ base_recipe_id: baseId });
  const { result, mark } = customAsComputed({ id, name: name || "Minha receita", doses }, state);
  // The preset's exact jug — its own GH/KH for "era" — through the same
  // formula-only path, so the ghost dot is never an override.
  const baseline = base
    ? customAsComputed({ id: "base", name: base.name_pt, doses: seedDoses(base, state) }, state)
    : null;
  // The "5 → 7" arrows start from where THIS form started: the saved recipe's
  // own drops when editing it, the base's on a new recipe or after picking
  // another base. (Testers read arrows from the preset on a reopened recipe as
  // the edit being lost.) The ghost dot and "era"/"que a base" stay on the base.
  const startDoses =
    saved && baseId === saved.base_recipe_id ? saved.doses : base ? seedDoses(base, state) : [];
  const startDrops = new Map(
    customAsComputed({ id: "start", name: "", doses: startDoses }, state).result.rows.map(
      (row) => [row.concentrate_id, row.drops],
    ),
  );
  const mlById = new Map(doses.map((dose) => [dose.concentrate_id, dose.ml_per_l]));
  const updated = isBaseUpdated({ base_recipe_id: baseId, base_fingerprint: fingerprint });

  function pickBase(next: Recipe) {
    setBaseId(next.id);
    setDoses(snapDoses(seedDoses(next, state), state.drops_per_ml));
    setFingerprint(presetFingerprint(next));
  }

  function step(concentrateId: string, direction: 1 | -1) {
    setDoses((prev) =>
      prev.map((dose) =>
        dose.concentrate_id === concentrateId
          ? { ...dose, ml_per_l: stepDose(dose.ml_per_l, state.drops_per_ml, direction) }
          : dose,
      ),
    );
  }

  function save() {
    setSaving(true);
    const ok = saveCustomRecipe({
      id,
      name,
      base_recipe_id: baseId,
      base_fingerprint: fingerprint,
      doses,
    });
    if (!ok) {
      setSaving(false);
      setSaveFailed(true);
      return;
    }
    // Replace, not push: back from the view must not reopen the form.
    goToFragment(`#id=${encodeURIComponent(id)}`, { replace: true });
  }

  return (
    <>
      <TopBar
        title="Minha receita"
        subtitle="Por litro"
        backHref={saved ? `/receitas/minha#id=${encodeURIComponent(saved.id)}` : "/receitas"}
        backLabel="Cancelar"
        rightAction={
          <Button
            variant="ghost"
            disabled={!named || saving}
            onClick={save}
            className="h-tap-min px-2.5 text-body font-semibold text-brand active:scale-[.94]"
          >
            Salvar
          </Button>
        }
      />
      <div className="flex flex-col gap-6 px-gutter pt-1 pb-8">
        <div className="flex flex-col gap-2">
          <Label htmlFor="custom-name" className="text-body-sm text-fg-2">
            Nome
          </Label>
          <Input
            id="custom-name"
            value={name}
            maxLength={CUSTOM_NAME_MAX}
            placeholder="Ex.: Geisha domingo"
            aria-describedby={named ? undefined : "custom-name-help"}
            onChange={(event) => {
              setName(event.target.value);
              setSaveFailed(false);
            }}
            className="h-tap-min border-border-strong bg-surface text-body text-fg"
          />
          {!named && (
            <p id="custom-name-help" className="text-body-sm text-fg-3">
              Dê um nome para salvar.
            </p>
          )}
          {saveFailed && (
            <p role="alert" className="text-body-sm text-danger">
              Não foi possível salvar.
            </p>
          )}
        </div>

        <BasePicker base={base} updated={updated} onPick={pickBase} />

        {/* No heading: the wireframe goes straight from Base to the rows. */}
        <ul aria-label="Concentrados" className="flex flex-col gap-2.5">
          {result.rows.map((row) => {
            const concentrate = CONCENTRATE_BY_ID.get(row.concentrate_id);
            const was = startDrops.get(row.concentrate_id);
            return (
              <li
                key={row.concentrate_id}
                className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-xs"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-mono text-data-sm font-medium text-fg">
                    <Quantities text={row.label_pt} />
                  </span>
                  <span className="line-clamp-2 text-body-sm text-fg-3">
                    {concentrate && MINERAL_NAME_BY_ID.get(concentrate.mineral_id)}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <StepButton
                    icon="minus"
                    label={`Menos 1 gota de ${row.label_pt}`}
                    // A true zero, not the rounded count: a dose under half a
                    // drop still reads 0 and must still be removable.
                    disabled={(mlById.get(row.concentrate_id) ?? 0) <= 0}
                    onClick={() => step(row.concentrate_id, -1)}
                  />
                  <p aria-live="polite" className="flex flex-1 flex-col items-center gap-0.5">
                    <span className="flex items-baseline gap-1.5">
                      {was !== undefined && was !== row.drops && (
                        <span className="font-mono text-data-md text-fg-3">
                          <Num>{formatWhole(was)}</Num> →
                        </span>
                      )}
                      <span className="font-mono text-data-lg font-medium text-fg">
                        <Num>{formatWhole(row.drops)}</Num>
                      </span>
                      <span className="font-mono text-data-xs text-fg-3">
                        {dropsUnit(row.drops)}
                      </span>
                    </span>
                    <span className="font-mono text-data-xs text-fg-3">
                      <Num>{formatMl(row.ml)}</Num> mL
                    </span>
                  </p>
                  <StepButton
                    icon="plus"
                    label={`Mais 1 gota de ${row.label_pt}`}
                    onClick={() => step(row.concentrate_id, 1)}
                  />
                </div>
              </li>
            );
          })}
          {/* A bottle Juliana's current content no longer ships: kept on the
              device (the store never deletes the student's work), left out of
              the maths, and said so — never silently dropped. */}
          {result.unavailable.map((dose) => (
            <li
              key={dose.concentrate_id}
              className="flex flex-col gap-0.5 rounded-lg border border-dashed border-border-strong bg-surface-sunken p-4"
            >
              {/* No id line: the slug means nothing to a student, and the
                  bottle's name left content with it. */}
              <span className="text-body-sm text-fg-2">
                Este concentrado não está mais na lista. A dose fica guardada.
              </span>
            </li>
          ))}
        </ul>

        {/* The base as a grey ghost: "watch the dot" needs somewhere it
            started from. Always the formula's point (docs/01: "Custom recipes
            always use the formula"). */}
        <SensoryPlane focus={mark} recipes={baseline ? [baseline.mark] : []} />

        <div className="flex flex-col gap-1.5">
          {/* Words, not "GH/KH" — the same line S2 prints (Juliana's live
              test), with the base's figures beside it. */}
          <p className="text-body text-fg">
            Dureza{" "}
            <span className="font-mono text-data-md">
              <Num>{formatWhole(result.gh_caco3)}</Num>
            </span>
            <span aria-hidden className="px-1.5 text-fg-3">
              ·
            </span>
            Alcalinidade{" "}
            <span className="font-mono text-data-md">
              <Num>{formatWhole(result.kh_caco3)}</Num>
            </span>
            {baseline && (
              <span className="ml-2 font-mono text-data-sm text-fg-3">
                (era <Num>{formatWhole(baseline.result.gh_caco3)}</Num> ·{" "}
                <Num>{formatWhole(baseline.result.kh_caco3)}</Num>)
              </span>
            )}
          </p>
          {baseline && (
            <p className="text-body-sm text-fg-2">
              {comparisonText(baseline.result.plane, result.plane)}
            </p>
          )}
        </div>

        {/* Same guards, same copy as S2 (docs/01 § Guards: "warnings on S2
            and S6"). Informs; Salvar is never disabled by it. */}
        <RecipeWarnings warnings={result.warnings} />

        {/* NO espresso badge, ever — see `computeFromDoses`. */}
      </div>
    </>
  );
}

/** The wireframe's "Base (Mais doce ▾)": a chip opening Juliana's presets. */
function BasePicker({
  base,
  updated,
  onPick,
}: {
  base: Recipe | undefined;
  updated: boolean;
  onPick: (recipe: Recipe) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span id="base-label" className="text-body-sm text-fg-2">
          Base
        </span>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger
            aria-describedby="base-label"
            className="flex min-h-tap-min min-w-0 cursor-pointer items-center gap-1 rounded-full border border-border-strong px-3.5 text-body-sm font-semibold text-fg focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-focus-ring"
          >
            <span className="truncate">{base?.name_pt ?? "Escolher"}</span>
            <span className="text-fg-3">
              <Icon name="chevron-down" size={16} />
            </span>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            closeLabel="Fechar"
            className="mx-auto max-w-content gap-0 rounded-t-sheet bg-surface pb-8"
          >
            <SheetHeader className="gap-1 px-4 pb-2">
              <SheetTitle className="text-h3 text-fg">Base</SheetTitle>
              <SheetDescription className="text-body-sm text-fg-2">
                As gotas voltam às da receita escolhida.
              </SheetDescription>
            </SheetHeader>
            <ToggleGroup
              type="single"
              orientation="vertical"
              value={base?.id ?? ""}
              onValueChange={(next) => {
                const picked = content.recipes.find((r) => r.id === next);
                if (picked) onPick(picked);
                setOpen(false);
              }}
              aria-label="Base"
              className="w-full flex-col items-stretch gap-2 px-4"
            >
              {content.recipes.map((recipe) => (
                <ToggleGroupItem
                  key={recipe.id}
                  value={recipe.id}
                  className="h-auto min-h-tap-min flex-col items-start gap-0.5 rounded-lg first:rounded-lg last:rounded-lg border border-border px-4 py-3 text-left whitespace-normal hover:bg-surface-sunken data-[state=on]:border-mineral data-[state=on]:bg-mineral-soft data-[state=on]:hover:bg-mineral-soft"
                >
                  <span className="text-body font-semibold text-fg">{recipe.name_pt}</span>
                  <span className="text-pretty text-body-sm font-normal text-fg-3">
                    {recipe.promise_pt}
                  </span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </SheetContent>
        </Sheet>
      </div>
      {updated && (
        <div className="flex flex-wrap items-center gap-2">
          <BaseUpdatedBadge />
          <span className="text-body-sm text-fg-3">
            Suas gotas não mudaram.
          </span>
        </div>
      )}
    </div>
  );
}
