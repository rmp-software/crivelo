"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type Ref } from "react";
import { Button } from "@crivelo/ui/button";
import { cn } from "@crivelo/ui/lib/utils";
import type { Recipe } from "@/engine/types";
import { prepHref } from "../../../concentrados/[concentrateId]/prep-content";
import { content } from "../../../content";
import { baseWaterOf, useDeviceStore } from "../../../device-store";
import { Formula } from "../../../formula";
import { Icon } from "../../../icons";
import { Num, Quantities } from "../../../quantities";
import { TopBar, titleFocus } from "../../../top-bar";
import { AppLink } from "../../../use-hash";
import {
  clampWaterMl,
  dropsUnit,
  formatMl,
  formatWhole,
  isMissing,
  recipeHrefs,
} from "../format";
import { recipeAsChosen } from "../substitution";
import { rowWarningText } from "../warnings";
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

/** The dose rows carry a mineral id; the step wants the salt's full name. */
const MINERAL_NAME_BY_ID = new Map(
  content.minerals.map((mineral) => [mineral.id, mineral.name_pt]),
);

/** One numbered step of the jug, already shaped for the screen. */
interface Step {
  id: string;
  num: number;
  /** A bottle formula (subscripted), or a plain word for the water / shake. */
  label: string;
  isFormula: boolean;
  strength: string;
  /** The current card's line under the label. */
  detail: string;
  /** The compact row's caption. */
  note: string;
  heroValue: string;
  heroUnit: string;
  secondary: string;
  doneValue: string;
  last: boolean;
  substitute: boolean;
  /** The concentrate behind it — the water and the shake have none. */
  concentrateId?: string;
  warning?: string;
}

type Entry = { kind: "step"; step: Step } | { kind: "present"; id: string; label: string };

/**
 * S3 · Modo de preparo — the counter mode, as an ordered checklist from the
 * water to the shake (the Claude Design wireframe recorded as
 * `preparo_design_link` in `docs/specs/salis-v1.md`).
 *
 * One step is CURRENT (expanded, hero number), the rest are UPCOMING (compact
 * rows) or DONE (collapsed, muted, still tappable to untick). The sticky bar
 * in the thumb zone carries the progress and the one action; back lives only
 * in the top bar.
 *
 * **The numbers are recomputed, not carried.** `recipeAsChosen` reads the same
 * device-store volume, base water and swaps S2 used, so a deep link, a reload
 * and a push from S2 land on the same drops. The engine is the only place the
 * arithmetic lives, and which unit leads (`row.display`: <3 or >60 drops → mL
 * first) is its call, never re-derived here.
 *
 * **Mixing order IS step order.** `result.rows` comes out of the engine in
 * Juliana's `concentrate_ids` order; the importer rejects a recipe whose
 * bicarbonate is not last (`mixing-order.test.ts` re-checks the committed
 * content). No sort and no salt list in this file.
 *
 * **A concentrate the student does not own stays a step** with its drops — a
 * dashed rule, the flask and the sentence say so, "Preparar concentrado" opens
 * its prep page with this screen as the `#de=` origin, and "Pular por agora"
 * moves on while the row keeps its place tagged "Falta". Nothing is disabled.
 *
 * **Row-scoped warnings only** (`rowWarningText`), on the current card where
 * the thumb is. Recipe-scoped warnings are S2's.
 *
 * **Progress is per tab session.** Component state, mirrored to
 * `sessionStorage` under this screen + volume + base water, so the trip to a
 * concentrate's prep page and back keeps the ticks. Never the device store: a
 * half-made jug means nothing after the tab closes.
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
  const volume = formatWhole(waterMl);
  const owned = new Set(state.owned_concentrate_ids);
  const baseWater = baseWaterOf(state);
  const result = recipeAsChosen(recipe, state);
  const substituted = result.rows.some((row) => row.substituted_for_mineral_id);

  // `null` until the device has been read: ownership is UNKNOWN on the
  // hydration render, not false — otherwise every step flashes "missing".
  const haveConcentrate = (concentrateId: string) =>
    loaded ? owned.has(concentrateId) : null;

  const stepIds = doseStepIds(result.rows);
  // The key names THIS jug: screen, volume, base water and every row's id,
  // dose and swap. A changed swap, custom recipe or volume is a different key,
  // so "Dosado" is never restored onto a different count.
  const signature = result.rows
    .map(
      (row) =>
        `${row.concentrate_id}:${row.covered_by_base ? "c" : row.drops}:${row.substituted_for_mineral_id ?? ""}`,
    )
    .join(",");
  const storageKey = `salis-preparo:${hrefs.preparo}:${waterMl}:${baseWater.id}:${signature}`;

  // Progress is tagged with the key it belongs to. Before the device store
  // loads (and for one render after the key changes) the tag differs and the
  // screen shows a fresh jug — never another key's ticks.
  const [saved, setSaved] = useState<{ key: string; progress: PrepProgress }>({
    key: "",
    progress: NO_PROGRESS,
  });
  const progress = saved.key === storageKey ? settle(stepIds, saved.progress) : NO_PROGRESS;
  const view = prepView(stepIds, progress);

  // Set by a tap, so the effects below react to the student, not to mount or
  // to restoring a saved session.
  const acted = useRef(false);
  const act = (action: PrepAction) => {
    acted.current = true;
    setSaved((prev) => ({
      key: storageKey,
      progress: prepReducer(
        stepIds,
        prev.key === storageKey ? prev.progress : NO_PROGRESS,
        action,
      ),
    }));
  };

  // Restore once the device store has loaded (the key is only final then), and
  // again whenever the key changes. In an effect, not a lazy initialiser:
  // sessionStorage is client-only and reading it during render would mismatch
  // the server HTML.
  useEffect(() => {
    if (!loaded) return;
    setSaved({ key: storageKey, progress: readProgress(storageKey) ?? NO_PROGRESS });
  }, [loaded, storageKey]);

  const currentRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLHeadingElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!acted.current || !loaded || saved.key !== storageKey) return;
    writeProgress(storageKey, saved.progress);

    // Focus stays on whatever the student tapped while it still exists (the
    // primary button, a row). When the tap unmounted it — a row that became
    // the current card, "Pronto" turning into the "Concluir" link — focus goes
    // to the new current step, or to the finish banner.
    const active = document.activeElement;
    if (!active || active === document.body) {
      (currentRef.current ?? bannerRef.current)?.focus({ preventScroll: true });
    }

    // Keep the current card clear of the sticky bar.
    const card = currentRef.current;
    const bar = barRef.current;
    if (card && bar) {
      const rect = card.getBoundingClientRect();
      if (rect.bottom > bar.getBoundingClientRect().top || rect.top < 0) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        card.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      }
    }
  }, [saved, storageKey, loaded]);

  // Build the entries in mixing order: water, concentrates (a covered row is a
  // quiet "Já presente" line, not a step), shake.
  const entries: Entry[] = [
    {
      kind: "step",
      step: {
        id: WATER,
        num: 1,
        label: "Água",
        isFormula: false,
        strength: "",
        detail: `Comece com ${volume} mL de ${baseWater.name_pt}.`,
        note: baseWater.name_pt,
        heroValue: volume,
        heroUnit: "mL",
        secondary: "",
        doneValue: `${volume} mL`,
        last: false,
        substitute: false,
      },
    },
  ];
  let num = 1;
  for (const row of result.rows) {
    const { formula, strength } = splitBottleLabel(row.label_pt);
    if (row.covered_by_base) {
      entries.push({ kind: "present", id: row.concentrate_id, label: formula });
      continue;
    }
    const leadsWithMl = row.display === "ml";
    const drops = `${formatWhole(row.drops)} ${dropsUnit(row.drops)}`;
    const ml = `${formatMl(row.ml)} mL`;
    const name = MINERAL_NAME_BY_ID.get(row.mineral_id) ?? "";
    // Bicarbonate goes in last; read off the row's ion, never an id list.
    const last = row.ion === "HCO3";
    entries.push({
      kind: "step",
      step: {
        id: row.concentrate_id,
        num: ++num,
        label: formula,
        isFormula: true,
        strength,
        detail: name,
        note: last ? `por último · ${name}` : name,
        heroValue: leadsWithMl ? formatMl(row.ml) : formatWhole(row.drops),
        heroUnit: leadsWithMl ? "mL" : dropsUnit(row.drops),
        secondary: leadsWithMl ? `≈ ${drops}` : ml,
        doneValue: leadsWithMl ? ml : drops,
        last,
        substitute: Boolean(row.substituted_for_mineral_id),
        concentrateId: row.concentrate_id,
        warning: rowWarningText(result.warnings, row.concentrate_id),
      },
    });
  }
  if (hasShake(stepIds)) entries.push({
    kind: "step",
    step: {
      id: SHAKE,
      num: ++num,
      label: "Agite",
      isFormula: false,
      strength: "",
      detail: "Agite 10 s. Pronto para usar.",
      note: "Agite 10 s. Pronto para usar.",
      heroValue: "10",
      heroUnit: "s",
      secondary: "tampe e agite",
      doneValue: "10 s",
      last: false,
      substitute: false,
    },
  });

  const isDone = (id: string) =>
    id === SHAKE ? progress.finished : progress.done.includes(id);
  const isStepMissing = (step: Step) =>
    step.concentrateId !== undefined &&
    isMissing(haveConcentrate(step.concentrateId), false) &&
    !isDone(step.id);
  const currentStep = entries.find(
    (entry): entry is { kind: "step"; step: Step } =>
      entry.kind === "step" && entry.step.id === view.current,
  )?.step;
  const currentMissing = currentStep ? isStepMissing(currentStep) : false;

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="Modo de preparo" backHref={hrefs.self} />

      <div className="flex flex-col gap-1 px-gutter pb-3">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="text-h3 font-semibold text-fg">{recipe.name_pt}</h2>
          {/* 13px/20px: the wireframe's volume chip, off the data scale. */}
          <span className="rounded-xs bg-surface-sunken px-2 font-mono text-[13px]/5 text-fg-2">
            <Quantities text={`Para ${volume} mL`} />
          </span>
          {substituted && (
            <span className="rounded-xs bg-surface-sunken px-2 text-caption text-fg-2">
              com substituição
            </span>
          )}
        </div>
        <p className="text-body-sm text-fg-2">
          Toque em cada concentrado depois de dosar.
        </p>
      </div>

      <div className="flex flex-1 flex-col gap-2 px-gutter pb-3">
        {view.ready && (
          <div
            role="status"
            className="mb-2 flex flex-col items-center gap-2 rounded-lg bg-success-soft px-4 py-5 text-center"
          >
            <span className="text-success-ink">
              <Icon name="circle-check" size={40} />
            </span>
            <h2
              ref={bannerRef}
              tabIndex={-1}
              className={cn("text-h1 font-semibold text-success-ink", titleFocus)}
            >
              Água pronta
            </h2>
            <p className="font-mono text-data-sm text-fg">
              <Num>{volume}</Num> mL · {recipe.name_pt}
            </p>
            <p className="text-body-sm text-fg-2">
              {hasShake(stepIds)
                ? "Todos os concentrados foram dosados na ordem certa."
                : "A água de partida já tem os minerais desta receita."}
            </p>
          </div>
        )}

        {view.incomplete && (
          <div role="status" className="mb-2 flex items-start gap-3 rounded-lg bg-warning-soft p-4">
            <span className="text-warning-ink">
              <Icon name="triangle-alert" size={20} />
            </span>
            <div className="flex flex-col gap-0.5">
              <h2
                ref={bannerRef}
                tabIndex={-1}
                className={cn("text-label font-semibold text-warning-ink", titleFocus)}
              >
                Água incompleta
              </h2>
              <p className="text-body-sm text-fg">
                {view.skippedOpen === 1
                  ? "Falta dosar um concentrado. Prepare-o e volte a este passo."
                  : `Falta dosar ${formatWhole(view.skippedOpen)} concentrados. Prepare-os e volte a estes passos.`}
              </p>
            </div>
          </div>
        )}

        <ol aria-label="Passos do preparo" className="flex flex-col gap-2">
          {entries.map((entry) => {
            if (entry.kind === "present") {
              return (
                <li key={entry.id} className="flex min-h-tap-min items-center gap-3 px-4 py-1">
                  <span aria-hidden className="h-0.5 w-6 shrink-0 bg-border-strong" />
                  <span className="flex flex-1 items-baseline gap-2 text-fg-3">
                    <Formula formula={entry.label} className="text-[15px] font-medium" />
                    <span className="text-caption">Já presente</span>
                  </span>
                </li>
              );
            }
            const { step } = entry;
            const current = step.id === view.current;
            const missing = isStepMissing(step);
            return (
              <li key={step.id} aria-current={current ? "step" : undefined}>
                {current ? (
                  <CurrentStep
                    ref={currentRef}
                    step={step}
                    missing={missing}
                    prepLink={
                      missing && step.concentrateId
                        ? prepHref(step.concentrateId, hrefs.preparo)
                        : undefined
                    }
                  />
                ) : (
                  <StepRow
                    step={step}
                    done={isDone(step.id)}
                    missing={missing}
                    onToggle={() => act({ type: "toggle", id: step.id })}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {/* The thumb zone: progress and the one action, always on screen. */}
      <div
        ref={barRef}
        className="sticky bottom-0 flex flex-col gap-3 border-t border-border bg-surface px-gutter pt-3 pb-6"
      >
        <div className="flex items-center gap-3">
          <div aria-hidden className="flex flex-1 gap-1">
            {[...stepIds, ...(hasShake(stepIds) ? [SHAKE] : [])].map((id) => (
              <span
                key={id}
                className={cn(
                  "h-1 flex-1 rounded-full",
                  isDone(id) ? "bg-brand" : id === view.current ? "bg-brand/40" : "bg-border-strong",
                )}
              />
            ))}
          </div>
          <p aria-live="polite" className="font-mono text-data-sm text-fg-2">
            {view.doneCount} de {view.total}
            <span className="sr-only"> dosados</span>
          </p>
          {!progress.finished && (
            <Button
              variant="ghost"
              className="h-tap-min gap-1 px-2 text-body-sm font-semibold text-fg"
              onClick={() =>
                act({
                  type: "finishAll",
                  missing: result.rows
                    .filter(
                      (row) =>
                        !row.covered_by_base &&
                        isMissing(haveConcentrate(row.concentrate_id), false),
                    )
                    .map((row) => row.concentrate_id),
                })
              }
            >
              Concluir agora
              <Icon name="chevron-right" size={18} />
            </Button>
          )}
        </div>
        {currentMissing && (
          <Button
            variant="ghost"
            className="h-tap-min w-full text-body font-semibold text-fg"
            onClick={() => act({ type: "skip" })}
          >
            Pular por agora
          </Button>
        )}
        {progress.finished ? (
          <Button asChild size="lg" className="h-13 w-full text-body font-semibold no-underline">
            <AppLink href={hrefs.self} onClick={() => clearProgress(storageKey)}>
              Concluir
            </AppLink>
          </Button>
        ) : (
          <Button
            size="lg"
            className="h-13 w-full text-body font-semibold"
            onClick={() => act({ type: "dose" })}
          >
            {view.current === SHAKE ? (
              "Pronto"
            ) : (
              <>
                <Icon name="check" size={20} />
                Marcar como dosado
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}

/** The step label: a bottle formula with real subscripts, or a plain word. */
function StepLabel({ step, className }: { step: Step; className: string }) {
  return step.isFormula ? (
    <Formula formula={step.label} className={className} />
  ) : (
    <span className={className}>{step.label}</span>
  );
}

/**
 * The expanded card: number, label, salt name, the hero number with the other
 * unit beside it, the row warning (wrapping, never truncated — its number is
 * the instruction) and, for a bottle the student does not own, the words and
 * the way to make it. Not a control itself: the bar's button doses it.
 * `tabIndex={-1}` so focus can land here when the tapped control unmounts.
 */
function CurrentStep({
  ref,
  step,
  missing,
  prepLink,
}: {
  ref: Ref<HTMLDivElement>;
  step: Step;
  missing: boolean;
  prepLink: string | undefined;
}) {
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={cn(
        "overflow-hidden rounded-lg border-[1.5px] bg-surface shadow-sm",
        titleFocus,
        missing ? "border-dashed border-warning" : "border-brand",
      )}
    >
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="grid size-7 shrink-0 place-items-center rounded-xs bg-brand font-mono text-data-sm font-semibold text-fg-inverse"
          >
            {step.num}
          </span>
          <span className="flex min-w-0 flex-1 items-baseline gap-2">
            <StepLabel step={step} className="text-xl font-semibold text-fg" />
            {step.strength && (
              <span className="font-mono text-[13px] text-fg-3">
                <Num>{step.strength}</Num>
              </span>
            )}
          </span>
          {step.substitute && (
            <span className="rounded-xs bg-surface-sunken px-2 py-0.5 text-caption text-fg-2">
              (substituto)
            </span>
          )}
          {step.last && (
            <span className="rounded-xs bg-brand-soft px-2 py-0.5 text-caption font-semibold text-brand-soft-ink">
              por último
            </span>
          )}
        </div>
        <p className="text-body-sm text-fg-2">
          <Quantities text={step.detail} />
        </p>
        <div className="flex items-end justify-between gap-3">
          <span className="flex items-baseline gap-1.5">
            <span className="font-mono text-data-hero font-medium text-fg">
              <Num>{step.heroValue}</Num>
            </span>
            <span className="font-mono text-data-md text-fg-2">{step.heroUnit}</span>
          </span>
          {step.secondary && (
            <span className="pb-1.5 text-right font-mono text-base text-fg-2">
              <Quantities text={step.secondary} />
            </span>
          )}
        </div>
        {step.warning !== undefined && (
          <p
            role="note"
            className="flex items-start gap-2 rounded-md bg-warning-soft p-3 text-body-sm font-semibold text-warning-ink"
          >
            <Icon name="triangle-alert" size={18} />
            <span>
              <Quantities text={step.warning} />
            </span>
          </p>
        )}
      </div>
      {missing && prepLink && (
        <div className="flex flex-col gap-3 bg-warning-soft px-4 py-3">
          <p className="flex items-start gap-2 text-body-sm font-semibold text-warning-ink">
            <Icon name="flask-conical" size={18} />
            Você não tem este concentrado.
          </p>
          {/* The S2 mechanism: `#de=` names this screen, and the prep page's
              back link pops history to return here. */}
          <Button
            asChild
            variant="outline"
            className="h-tap-min w-full text-body-sm font-semibold text-fg no-underline"
          >
            <Link href={prepLink} scroll={false}>
              Preparar concentrado
              <Icon name="chevron-right" size={18} />
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * An upcoming or done step, as ONE `<button>` whichever state it is in, so a
 * tick or untick keeps the same DOM node and keyboard focus stays put.
 * The upcoming shake is not tappable: it can only be confirmed once current.
 */
function StepRow({
  step,
  done,
  missing,
  onToggle,
}: {
  step: Step;
  done: boolean;
  missing: boolean;
  onToggle: () => void;
}) {
  const shake = step.id === SHAKE;
  const doneWord = shake ? "Feito" : "Dosado";
  // State-free: `aria-pressed` already says dosed / not dosed. The compact row
  // only marks a warning and a swap; their full text is on the current card,
  // so the name carries it for a screen reader.
  const ariaLabel =
    `${step.label}, ${step.doneValue}` +
    (step.substitute ? ", substituto" : "") +
    (missing ? ", falta" : "") +
    (step.warning !== undefined && !done ? `. ${step.warning}` : "");
  const markers = (
    <>
      {step.substitute && (
        <span className="text-caption text-fg-3">(substituto)</span>
      )}
      {/* Dosed: the instruction is spent, as on the old tile. */}
      {step.warning !== undefined && !done && (
        <span aria-hidden className="text-warning-ink">
          <Icon name="triangle-alert" size={16} />
        </span>
      )}
    </>
  );

  const focus =
    "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

  if (done) {
    return (
      <button
        type="button"
        aria-pressed
        aria-label={ariaLabel}
        onClick={onToggle}
        className={cn(
          "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-4 py-1 text-left",
          focus,
        )}
      >
        <span
          aria-hidden
          className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-sunken text-fg-2"
        >
          <Icon name="check" size={14} stroke={2.25} />
        </span>
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <StepLabel step={step} className="text-[15px] font-medium text-fg-2" />
          <span className="text-caption text-fg-3">{doneWord}</span>
          {markers}
        </span>
        <span className="font-mono text-data-sm text-fg-3">
          <Quantities text={step.doneValue} />
        </span>
      </button>
    );
  }

  const body = (
    <>
      <span
        aria-hidden
        className="grid size-6 shrink-0 place-items-center rounded-xs border-[1.5px] border-border-strong font-mono text-data-xs font-semibold text-fg-2"
      >
        {step.num}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <StepLabel step={step} className="text-base font-semibold text-fg" />
          {markers}
        </span>
        <span className="truncate text-caption text-fg-3">
          <Quantities text={step.note} />
        </span>
      </span>
      {missing && (
        <span className="rounded-xs bg-warning-soft px-1.5 py-0.5 text-caption font-semibold text-warning-ink">
          Falta
        </span>
      )}
      <span className="flex items-baseline gap-1 font-mono text-fg">
        <span className="text-2xl font-medium">
          <Num>{step.heroValue}</Num>
        </span>
        <span className="text-data-xs text-fg-3">{step.heroUnit}</span>
      </span>
    </>
  );
  const shape = cn(
    "flex min-h-15 w-full items-center gap-3 rounded-lg bg-surface px-4 py-2 text-left",
    missing
      ? "border-[1.5px] border-dashed border-warning"
      : "border border-border",
  );

  if (shake) return <div className={shape}>{body}</div>;

  return (
    <button
      type="button"
      aria-pressed={false}
      aria-label={ariaLabel}
      onClick={onToggle}
      className={cn(shape, "cursor-pointer motion-safe:active:scale-[.99]", focus)}
    >
      {body}
    </button>
  );
}

/** The saved progress for this screen, or `null` (none, blocked storage, malformed). */
function readProgress(key: string): PrepProgress | null {
  try {
    return parseProgress(window.sessionStorage.getItem(key));
  } catch {
    // Private mode or blocked storage: the session simply starts fresh.
    return null;
  }
}

function writeProgress(key: string, progress: PrepProgress): void {
  try {
    // `finished` is not persisted: reopening resumes at the shake.
    window.sessionStorage.setItem(
      key,
      JSON.stringify({ done: progress.done, skipped: progress.skipped }),
    );
  } catch {
    // Same as above: progress just won't survive the prep-page round trip.
  }
}

function clearProgress(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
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
