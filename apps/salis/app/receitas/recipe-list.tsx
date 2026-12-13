"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Badge } from "@crivelo/ui/badge";
import { Button } from "@crivelo/ui/button";
import { EmptyState } from "@crivelo/ui/empty-state";
import { ToggleGroup, ToggleGroupItem } from "@crivelo/ui/toggle-group";
import { cn } from "@crivelo/ui/lib/utils";
import { content } from "../content";
import {
  useDeviceStore,
  type CustomRecipe,
  type DeviceState,
} from "../device-store";
import { SensoryPlane, type PlaneMark } from "../sensory-plane";
import { useHash } from "../use-hash";
import { BaseUpdatedBadge } from "./base-updated-badge";
import { EspressoBadge } from "./espresso-badge";
import { presetOnCard } from "./[recipeId]/substitution";
import { hasRecipeWarning } from "./[recipeId]/warnings";
import { countMissing, missingLabel } from "./missing";
import {
  baseOf,
  customAsComputed,
  defaultBaseRecipe,
  isBaseUpdated,
} from "./minha/custom-recipe";

/** Which collection the segmented control is showing. */
type Collection = "juliana" | "mine";

/**
 * One segment of the control. `h-8` inside the group's 3 px padding is the
 * handoff's 40 px SegmentedControl; `rounded-[7px]` is its
 * `calc(radius-md - 3px)`, off the scale and so written as an arbitrary.
 */
// h-8 is the handoff SegmentedControl's default ("md"), NOT the size="sm"
// that HomeScreen.jsx uses for its own tab row. Kept after the labels shrank
// to "Da Juliana" / "Minhas": 32px is still the comfortable wet-hand target.
const SEGMENT_CLASS =
  "h-8 flex-1 rounded-[7px] text-body-sm font-semibold text-fg-2 data-[state=on]:bg-surface data-[state=on]:text-fg data-[state=on]:shadow-xs data-[state=on]:ring-1 data-[state=on]:ring-border";

/**
 * S1's body: Juliana's recipes, and the student's own.
 *
 * A Client Component because both halves of the screen read device-local state:
 * the cards count what the shelf is missing, and the filter is a local choice.
 * `content` is imported here rather than passed down from the page — the device
 * store already pulls it into the client bundle, so a prop would only duplicate
 * it into the RSC payload as well.
 *
 * ORDER IS THE WHOLE DESIGN (`docs/01-v1-plan.md` § Screens): sensory name
 * first, what's missing second, chemistry last. The name and the promise are
 * what a student remembers from class; GH/KH is the one summary line, and it
 * sits below the lab-notebook rule in the quietest type on the card.
 *
 * The store is read ONCE here, not per card. Every card asks the same question
 * of the same inventory, so one `useSyncExternalStore` subscription answers all
 * of them — and the whole list then re-renders together when S5 toggles a
 * concentrate, instead of five independent subscriptions settling one by one.
 */
export function RecipeList() {
  const router = useRouter();
  // `/receitas#minhas` (where S6's Salvar lands) opens on the student's own;
  // a tap on the control then wins over the fragment.
  const hash = useHash();
  const [picked, setPicked] = useState<Collection | null>(null);
  const collection: Collection = picked ?? (hash === "#minhas" ? "mine" : "juliana");
  const { state, loaded } = useDeviceStore();
  const mine = loaded ? state.custom_recipes : [];

  return (
    <div className="flex flex-col gap-4 px-gutter pb-6">
      <ToggleGroup
        type="single"
        value={collection}
        // Radix's single-selection group clears the value when the active item
        // is tapped again. This is a filter, not a toggle: there is no "neither
        // collection" state to show, so an empty value is ignored.
        onValueChange={(next) => next && setPicked(next as Collection)}
        aria-label="Filtrar receitas"
        // p-[3px] is the handoff's SegmentedControl padding, off the 4 px scale.
        // gap-0.5 is its 2 px gap, an exact scale match.
        className="w-full gap-0.5 rounded-md border border-border bg-surface-sunken p-[3px]"
      >
        <ToggleGroupItem value="juliana" className={SEGMENT_CLASS}>
          Da Juliana
        </ToggleGroupItem>
        <ToggleGroupItem value="mine" className={SEGMENT_CLASS}>
          Minhas ({mine.length})
        </ToggleGroupItem>
      </ToggleGroup>

      {collection === "juliana" ? (
        <ul className="flex flex-col gap-3">
          {content.recipes.map((recipe) => {
            // The student's swaps on destilada — the same water the card's
            // GH/KH come from (see `presetOnCard` for why custom cards differ).
            // Only read once the device is: before that the swaps are unknown.
            const asChosen = loaded ? presetOnCard(recipe, state) : null;
            return (
            <li key={recipe.id}>
              <RecipeCard
                mark={recipe}
                gh={recipe.gh_caco3}
                kh={recipe.kh_caco3}
                href={`/receitas/${recipe.id}`}
                subtitle={recipe.promise_pt}
                // null until the device state has loaded: the store starts at
                // its defaults (an empty shelf) and reads storage after mount,
                // so counting eagerly would flash "falta 3" at a student who
                // owns everything.
                missing={
                  loaded
                    ? countMissing(
                        recipe.concentrate_ids,
                        state.owned_concentrate_ids,
                      )
                    : null
                }
                // The engine's verdict on the jug S2 would show — the student's
                // swaps included, since a MgSO4 → MgCl2 swap brings chloride in.
                // `false` until loaded, for the same reason as `missing`: the
                // swaps are unknown until the device is read.
                espressoOk={asChosen?.espresso_safe ?? false}
                warned={asChosen !== null && hasRecipeWarning(asChosen.warnings)}
              />
            </li>
            );
          })}
        </ul>
      ) : mine.length > 0 || !loaded ? (
        <ul className="flex flex-col gap-3">
          {mine.map((custom) => (
            <li key={custom.id}>
              <CustomCard custom={custom} state={state} />
            </li>
          ))}
        </ul>
      ) : (
        // docs/01 § States: "Empty Minhas receitas: a single card that opens
        // S6 with Mais doce as base."
        <EmptyState
          title="Nenhuma receita sua"
          description="Uma receita sua parte de uma receita da Juliana: você ajusta as gotas de cada concentrado e salva com um nome."
          action={{
            label: "Criar receita",
            onClick: () =>
              router.push(`/receitas/minha#base=${defaultBaseRecipe().id}`, { scroll: false }),
          }}
        />
      )}

      {/* The wireframe's "+ Criar a partir de…", renamed after Juliana's test:
          the builder opens on Mais doce and its Base picker does the rest. Not
          under an empty Minhas — its card is the same action. text-link names
          the token the bare <a> would inherit from the foundation anyway. */}
      {(collection === "juliana" || mine.length > 0) && (
        <Button asChild variant="outline" size="lg" className="h-tap-min self-center text-body text-link">
          <Link href="/receitas/minha" scroll={false}>
            Criar receita
          </Link>
        </Button>
      )}
    </div>
  );
}

/**
 * A saved S6 recipe, in the same card as Juliana's. Computed by the SAME call
 * S6 makes (`customAsComputed`, this device's starting water): the doses go on
 * top of that water, so computing the card against any other water would show
 * a different jug from the one the builder shows. It never wears *espresso ok*
 * (see `computeFromDoses`).
 */
function CustomCard({ custom, state }: { custom: CustomRecipe; state: DeviceState }) {
  const { result, mark } = customAsComputed(custom, state);
  const base = baseOf(custom);
  return (
    <RecipeCard
      mark={mark}
      gh={result.gh_caco3}
      kh={result.kh_caco3}
      href={`/receitas/minha#id=${custom.id}`}
      subtitle={base ? `A partir de ${base.name_pt}.` : undefined}
      badge={isBaseUpdated(custom) ? <BaseUpdatedBadge /> : null}
      missing={countMissing(
        // Bottles it actually doses; an unavailable one is not "missing" —
        // there is nothing to prepare for it.
        result.rows.filter((row) => row.ml > 0).map((row) => row.concentrate_id),
        state.owned_concentrate_ids,
      )}
      espressoOk={false}
      warned={hasRecipeWarning(result.warnings)}
    />
  );
}

/**
 * One recipe, as the handoff's RecipeCard: white surface, 1 px border, radius
 * 14, `shadow-xs`, and a 1 px **dashed** rule separating the words from the
 * numbers (the lab-notebook detail in `.design/project/readme.md` § Cards).
 *
 * The card is a `Link` carrying those utilities rather than a `Card` wrapping
 * one: the whole card is the tap target (wet hands), `Card` is a plain `div`
 * with no `asChild`, and every one of its shadcn defaults — `rounded-xl`,
 * `py-6`, `gap-6`, `shadow-sm` — is the wrong value here and would have to be
 * overridden anyway.
 *
 * `missing` is `null` while the device state is still loading; see the call
 * site.
 */
function RecipeCard({
  mark,
  gh,
  kh,
  href,
  subtitle,
  badge = null,
  missing,
  espressoOk,
  warned,
}: {
  /** Name and plane point — a preset, or an S6 recipe's computed mark. */
  mark: PlaneMark;
  gh: number;
  kh: number;
  href: string;
  subtitle?: string;
  /** A second badge beside the name — S6's "base atualizada". */
  badge?: ReactNode;
  missing: number | null;
  espressoOk: boolean;
  /** The water trips one of Juliana's guards (precipitation, KH floor/ceiling). */
  warned: boolean;
}) {
  return (
    // text-fg / no-underline: the foundation paints every bare <a> in link blue
    // and underlines it on hover (foundation.css § base). A card is ink.
    // scale-[.99] is the handoff's card press, off Tailwind's scale steps.
    <Link
      href={href}
      // A fragment link (S6's saved recipes) makes Next scroll the new
      // screen to its first node, under the sticky bar; the shell already
      // resets scroll per pathname, so opt out (see `use-hash.ts`).
      scroll={!href.includes("#")}
      className="block rounded-lg border border-border bg-surface p-4 text-fg no-underline shadow-xs transition-transform duration-120 ease-standard active:scale-[.99]"
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {/* The badge sits beside the name (docs/01 § S1 wireframe) and
              wraps under it when a long name needs the width. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-h3 font-semibold text-fg">
              {mark.name_pt}
            </span>
            {espressoOk && <EspressoBadge />}
            {badge}
          </div>
          {subtitle && (
            <span className="text-pretty text-body-sm text-fg-2">{subtitle}</span>
          )}
        </div>
        <SensoryPlane thumb focus={mark} />
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-dashed border-border-strong pt-3">
        {/* Rounded, because a student reads this against a test strip, not a
            spreadsheet. Both stay well under 1.000, so there is no pt-BR
            thousands separator to format. Written out (Juliana's test: GH/KH
            is jargon to a fresh student), one per line in a two-column grid so
            the numbers line up instead of the pair wrapping mid-phrase. */}
        <dl className="grid grid-cols-[auto_auto] gap-x-2 font-mono text-data-sm text-fg-2">
          <dt>Dureza</dt>
          <dd className="text-right">{Math.round(gh)}</dd>
          <dt>Alcalinidade</dt>
          <dd className="text-right">{Math.round(kh)}</dd>
        </dl>
        {missing !== null ? (
          <ShelfStatus missing={missing} warned={warned} />
        ) : (
          <ShelfStatusPlaceholder />
        )}
      </div>
    </Link>
  );
}

/**
 * What the student is still missing for this recipe — the second thing the card
 * says, before any chemistry.
 *
 * Mono for both labels: the count is a quantity, and `tnum` (which rides the
 * `font-mono` utility — see `packages/salis-tokens/CLAUDE.md` § Type) keeps the
 * badge from changing width as the inventory changes.
 *
 * `variant="ghost"` is the Badge variant that paints no fill of its own, so the
 * soft tone below is an addition rather than an override. Warning orange is the
 * handoff's language for a missing concentrate; honey is never a status colour.
 */
/**
 * Worn by the badge and by its placeholder, so the two occupy the same box by
 * construction rather than by two numbers kept in sync. `rounded-xs` is the
 * handoff's badge radius (4 px).
 */
const SHELF_BADGE_CLASS = "rounded-xs font-mono text-data-xs font-medium";

/**
 * `warned` (RMP-264): with every bottle on the shelf, green "tudo ok" next to
 * a water that trips a guard reads as "this water is fine" — the opposite of
 * what S2/S6 say under it. So the all-owned case says "ver aviso" in the
 * warning band's tone instead. A missing bottle still leads: "falta N" is the
 * thing to act on first, and the recipe screen shows the warning anyway.
 */
function ShelfStatus({ missing, warned }: { missing: number; warned: boolean }) {
  const ok = missing === 0 && !warned;
  return (
    <Badge
      variant="ghost"
      className={cn(
        SHELF_BADGE_CLASS,
        ok ? "bg-success-soft text-success-ink" : "bg-warning-soft text-warning-ink",
      )}
    >
      {missing > 0 ? missingLabel(missing) : warned ? "ver aviso" : "tudo ok"}
    </Badge>
  );
}

/**
 * The badge's box, held open while the device state loads.
 *
 * This row is the app's home screen and `missing` is `null` for the first frame
 * of every cold launch, so without this the chip was absent on paint and then
 * appeared on all five cards at once. The badge is 2 px taller than the GH/KH
 * line beside it (16 px line-height + `py-0.5` + the variant's transparent
 * border, against that line's 20 px), which is 2 px of growth per card and a
 * visible shift of the whole list on every single launch.
 *
 * The widest label it can be replaced by, rendered in the badge's own classes
 * with the ink taken out: the footprint is then exactly right by construction,
 * for height and for width. `tnum` makes "faltam 2" stand for any count.
 * (Since the footer turned two-line, height no longer matters; width does.)
 * Muted and still on purpose — a spinner on five rows would be louder than the
 * reflow it replaces — and `aria-hidden`, because it is a held space, not a
 * status: a reader meets the real badge when there is one to meet.
 */
function ShelfStatusPlaceholder() {
  return (
    <Badge
      variant="ghost"
      aria-hidden="true"
      className={cn(SHELF_BADGE_CLASS, "bg-surface-sunken text-transparent")}
    >
      {missingLabel(2)}
    </Badge>
  );
}
