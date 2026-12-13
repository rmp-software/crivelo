"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@crivelo/ui/button";
import { Toggle } from "@crivelo/ui/toggle";
import { cn } from "@crivelo/ui/lib/utils";
import { content } from "../content";
import { updateDeviceState } from "../device-store";
import { Icon } from "../icons";
import { Quantities } from "../quantities";
import { SalisMark } from "../salis-mark";
import { titleFocus } from "../top-bar";

/**
 * S0 · Primeira abertura — two screens, skippable, under a minute.
 *
 * The thesis, then "quais concentrados você já tem?" as a tap grid (see the
 * wireframes in `docs/01-v1-plan.md` § Screens). It exists because of the plan's
 * first principle: a student cannot make any water until a bottle exists, so the
 * app learns what they have before it sells them the recipe list.
 *
 * There is no dropper step: the course standardises 20 gotas/mL for v1, so the
 * calibration screen was removed after the first live test with Juliana (see
 * `apps/salis/CLAUDE.md` § open questions). The dropper lives in
 * `guards.default_drops_per_ml` and nothing user-facing sets it.
 *
 * **One route, two steps, one commit.** The steps are local state rather than
 * routes: `AppShell` keys its scroll container on the pathname, so a route per
 * step would remount the subtree and the selections would have to live above the
 * shell (see the note in `app-shell.tsx`). One route also means one write —
 * inventory and completion land together through {@link updateDeviceState}
 * instead of two writes a user could abandon halfway through. Finishing (or
 * skipping) always lands on `/receitas`.
 *
 * **No tab bar, by virtue of the route.** `/onboarding` is not one of the three
 * tab paths, so `isRootTabPath` hides the bar with no flag to pass (`app/tabs.ts`).
 * There is no `TopBar` either: onboarding is not a screen inside the app's
 * chrome, it is what runs before it — its own top row carries the mark and the
 * close control.
 *
 * DELIBERATE SCOPE: the plan calls these "swipes" and they advance by button,
 * the control its own wireframe draws. A real swipe carousel would put both
 * panels in the accessibility tree at once and needs scroll-position plumbing
 * for the dots and the buttons — for a flow that is run once, the buttons are
 * the whole of the interaction the design asks for.
 */

const STEP_COUNT = 2;
const LAST_STEP = STEP_COUNT - 1;

/** Step 1's numbered list — the whole loop, in the course's order. */
const LOOP = [
  "Escolha uma receita da Juliana",
  "Prepare seus concentrados",
  "Pingue as gotas na sua água",
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [owned, setOwned] = useState<string[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  /**
   * Move focus to the new step's heading. `AppShell` does this for route changes
   * only, and the steps share a route — without it the advance button unmounts
   * under the user's focus, which drops focus to `<body>` and announces nothing.
   */
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  /**
   * Make Back walk the steps instead of leaving onboarding.
   *
   * Two steps in one route means the browser sees ONE history entry, so Back
   * from step 2 would leave `/onboarding` entirely — and since `/` arrives here
   * through `replace`, coming back would remount this component at step 0 with
   * an empty grid, silently discarding every tile the student had tapped.
   *
   * So the advance pushes a history entry carrying the step it leads to, and
   * this listener reads the step back off whatever entry the traversal landed
   * on. Entries are `[/onboarding, {salisStep:1}]`: Back from step 2 lands on the
   * original entry, which has no marker → step 0; Forward lands on
   * `{salisStep:1}` → step 1. Back from step 0 still leaves onboarding — there is
   * no entry of ours below it — which is correct: that is the way out.
   *
   * Only `step` moves, so the selections survive the traversal; nothing remounts
   * because the pushed entry is the same URL (Next's patched `pushState` copies
   * its own router internals onto our state object, so its `popstate` handler
   * restores the same route tree).
   */
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      setStep(event.state?.salisStep ?? 0);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  /** Advance one step, leaving a history entry behind for Back to return to. */
  function advance() {
    const next = step + 1;
    // No URL argument: the entry is the same address, only a marker deeper.
    window.history.pushState({ salisStep: next }, "");
    setStep(next);
  }

  /**
   * Finish (or skip): inventory + completion as one write, then the recipes. A
   * first failed write reports instead of navigating, so the student is told
   * their choices did not survive the device rather than finding out on the next
   * launch; a second tap goes through anyway.
   *
   * What that second tap buys is exactly one session. The store updates its
   * in-memory snapshot even when the write fails, so the rest of this launch
   * behaves as if onboarding were done — but on a device that denies storage
   * permanently the next launch finds `onboarding_done: false` and runs it
   * again. That is `device-store.ts`'s documented degraded mode reaching the
   * screen, not a gap to patch here.
   */
  function finish() {
    const saved = updateDeviceState({
      owned_concentrate_ids: owned,
      onboarding_done: true,
    });
    if (saved || saveFailed) {
      router.replace("/receitas");
      return;
    }
    setSaveFailed(true);
  }

  function toggleOwn(id: string) {
    setOwned((prev) =>
      prev.includes(id) ? prev.filter((owned) => owned !== id) : [...prev, id],
    );
  }

  return (
    <div className="flex min-h-full flex-col">
      {/* Matches the 56 px top bar every other screen has — mark + name, as the
          root TopBar draws them — so the content starts at the same height
          throughout the app. The close control is "Pular" to a reader. */}
      <div className="flex h-topbar shrink-0 items-center gap-2.5 pr-2 pl-gutter">
        <SalisMark px={26} className="text-mark-ink" />
        <p className="min-w-0 flex-1 text-h2 font-semibold text-fg">Salis</p>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Pular"
          onClick={finish}
          className="size-tap-min text-fg-2"
        >
          <Icon name="x" size={22} />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-6 px-gutter pb-6">
        {step === 0 ? (
          <Thesis headingRef={headingRef} step={step} />
        ) : (
          <Inventory
            headingRef={headingRef}
            step={step}
            owned={owned}
            onToggle={toggleOwn}
          />
        )}

        <div className="mt-auto flex flex-col gap-3 pt-6">
          {saveFailed && (
            <p role="alert" className="text-body-sm text-danger-ink">
              Não foi possível salvar neste dispositivo. Toque de novo para
              continuar sem salvar.
            </p>
          )}
          <Dots step={step} />
          {step < LAST_STEP ? (
            <>
              <Button onClick={advance} className="h-13 w-full text-body">
                Começar
              </Button>
              {/* Not on the last step: there "Pronto" is the same action, and
                  two controls for one outcome is one too many. The X stays. */}
              <Button
                variant="secondary"
                onClick={finish}
                className="h-13 w-full text-body"
              >
                Pular
              </Button>
            </>
          ) : (
            <Button onClick={finish} className="h-13 w-full text-body">
              Pronto
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Shared heading for every step: focusable, so the step change is announced.
 *
 * `titleFocus` is imported from `app/top-bar.tsx` rather than restated — this
 * heading and the route headings are the same kind of thing (a `tabIndex={-1}`
 * announcement target), and the local copy is how this screen ended up painting
 * a focus ring around the first sentence a new student ever reads.
 */
function StepHeading({
  headingRef,
  step,
  children,
  className,
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  step: number;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className={cn("font-semibold text-fg", titleFocus, className)}
      >
        {children}
      </h1>
      <p className="sr-only">{`Passo ${step + 1} de ${STEP_COUNT}.`}</p>
    </div>
  );
}

/**
 * Step 1 — the thesis, then the loop as a numbered list. No period on the title
 * (the voice rule in apps/salis/CLAUDE.md: titles and buttons carry none).
 *
 * A real `<ol>`, so a reader hears "lista, 3 itens"; the visible numbers are the
 * list's own markers drawn as badges, hence `aria-hidden` on them.
 */
function Thesis({
  headingRef,
  step,
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  step: number;
}) {
  return (
    <div className="flex flex-col gap-8 pt-4">
      <div className="flex flex-col gap-3">
        <StepHeading headingRef={headingRef} step={step} className="text-display">
          A água é o primeiro ingrediente
        </StepHeading>
        <p className="text-body text-fg-2">
          Salis calcula as gotas; a Juliana ensina o porquê.
        </p>
      </div>
      <ol className="flex flex-col gap-4">
        {LOOP.map((item, index) => (
          <li key={item} className="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft font-mono text-data-sm font-medium text-brand-soft-ink"
            >
              {index + 1}
            </span>
            <span className="text-body text-fg">{item}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Step 2 — the inventory grid, and the last step: "Pronto" commits it.
 *
 * Independent `Toggle`s in a two-column grid rather than a `ToggleGroup`: the
 * group primitive is built for a segmented row (items stretch, inner corners and
 * borders are stripped, focus roves across the set with the arrow keys), all of
 * which has to be undone for a grid of separate yes/no answers. Each tile being
 * its own tab stop is also the better keyboard story here.
 *
 * The plan's wireframe also offers a "Nenhum ainda →" shortcut. It is left out
 * because it is the same action as continuing with nothing selected, and two
 * controls for one outcome is one too many to explain.
 */
function Inventory({
  headingRef,
  step,
  owned,
  onToggle,
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  step: number;
  owned: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4 pt-2">
      <StepHeading headingRef={headingRef} step={step} className="text-h1">
        Quais concentrados você já tem?
      </StepHeading>
      <p className="text-body-sm text-fg-2">
        Marque os que você já preparou. Você pode ajustar isso depois.
      </p>
      <div
        role="group"
        aria-label="Concentrados que você já tem"
        className="grid grid-cols-2 gap-2.5"
      >
        {content.concentrates.map((concentrate) => {
          const mineral = content.minerals.find(
            (candidate) => candidate.id === concentrate.mineral_id,
          );
          const selected = owned.includes(concentrate.id);
          return (
            <Toggle
              key={concentrate.id}
              variant="outline"
              pressed={selected}
              onPressedChange={() => onToggle(concentrate.id)}
              className={cn(
                "h-auto min-h-tap-min items-start justify-start gap-2.5 rounded-lg border-border bg-surface p-3 text-left whitespace-normal",
                "hover:bg-surface-sunken hover:text-fg",
                "data-[state=on]:border-mineral data-[state=on]:bg-mineral-soft data-[state=on]:text-fg",
              )}
            >
              {/* The handoff's checkbox: 22 px box, 1.5 px border, radius 4.
                  Selection is not carried by colour alone — the check is the
                  non-colour cue, and `aria-pressed` carries it to a reader. */}
              <span
                aria-hidden="true"
                className={cn(
                  "mt-px grid size-5.5 shrink-0 place-items-center rounded-xs border-[1.5px]",
                  selected
                    ? "border-mineral bg-mineral text-fg-inverse"
                    : "border-border-strong bg-surface",
                )}
              >
                {selected && <CheckGlyph />}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-mono text-data-sm font-medium">
                  <Quantities text={concentrate.label_pt} />
                </span>
                {mineral && (
                  <span className="text-caption font-normal text-fg-3">
                    {mineral.name_pt}
                  </span>
                )}
              </span>
            </Toggle>
          );
        })}
      </div>
    </div>
  );
}

/** The wireframe's ● ○. Decorative — `StepHeading` carries the step in text. */
function Dots({ step }: { step: number }) {
  return (
    <div
      aria-hidden="true"
      className="flex items-center justify-center gap-1.5"
    >
      {Array.from({ length: STEP_COUNT }, (_, index) => (
        <span
          key={index}
          className={cn(
            "size-1.5 rounded-full",
            index === step ? "bg-brand" : "bg-border-strong",
          )}
        />
      ))}
    </div>
  );
}

/**
 * Lucide `check`, inlined here rather than added to `app/icons.tsx`: it is this
 * tile's own mark, drawn heavier (2.5) than the chrome's 1.75 stroke.
 */
function CheckGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
