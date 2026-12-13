import { AppLink } from "./use-hash";
import type { ReactNode } from "react";
import { Button } from "@crivelo/ui/button";
import { cn } from "@crivelo/ui/lib/utils";
import { Icon } from "./icons";
import { Quantities } from "./quantities";
import { SalisMark } from "./salis-mark";

/**
 * The focus treatment for a route-announcement heading — NO visible ring, ever.
 *
 * These headings are `tabIndex={-1}`: they exist so `AppShell` (and onboarding's
 * step change) can move focus to them and have the new screen announced. They
 * are not in the tab order, so **no keyboard user can ever land on one by
 * tabbing** — a ring here is never information, only noise.
 *
 * It used to keep a `:focus-visible` ring "for the keyboard", and that was the
 * bug: on a cold load there has been no pointer interaction yet, so the browser
 * counts a programmatic `focus()` as focus-VISIBLE. `/` redirects to
 * `/onboarding`, the shell focuses its `<h1>`, and the first thing a new student
 * ever saw was a blue box around "A água é o primeiro ingrediente".
 *
 * `outline-none` alone is correct here precisely BECAUSE no `outline-*` utility
 * follows it on this element. In Tailwind v4 `outline-none` sets
 * `--tw-outline-style: none`, which silently neuters a later `outline-2` on the
 * same element — the trap this file used to document. That custom property is
 * registered `inherits: false`, so it cannot reach descendants either: every
 * real focus ring in the app, the shared `@crivelo/ui` primitives' `--ring`
 * included, is untouched. Verified in the browser, not read off the class list.
 *
 * Exported because onboarding's `StepHeading` focuses its heading for the same
 * reason and must not drift from this.
 */
export const titleFocus = "outline-none";

/**
 * The screen header, in the handoff's two shapes.
 *
 * - **Root tab** (no `backHref`): the 56 px bar carries the drop mark and the
 *   section name, and sticks to the top of the scroll region; the helper line
 *   sits under it and scrolls away.
 * - **Pushed screen** (`backHref`): the same 56 px bar with a back control and
 *   the title centred and compact. The shell hides the tab bar.
 *
 * **Why the root tab has no large title any more.** It used to render the iOS
 * large-title pair: an empty 56 px bar, then a 26 px `<h1>` below it in the
 * scroll flow. No screen ever passed a `rightAction`, so the bar was 56 sticky
 * pixels of nothing, and the only thing naming the screen scrolled away — four
 * recipes down, a student saw a bare list under a blank white strip.
 *
 * The iOS pattern fixes that by collapsing the large title INTO the bar on
 * scroll, which costs an `IntersectionObserver`, a client boundary on a header
 * three Server Components render, and a hydration-safe initial state. Putting
 * the one title in the bar outright costs none of that: wayfinding is then
 * unconditional — correct before hydration, with JS off, and at any scroll
 * offset — there is exactly one copy of the name in the DOM, and it fits in
 * pixels that were already reserved. The large title's block is reclaimed, not
 * added to.
 *
 * The mark is what the title gives up: with `Salis` in the bar's left slot as a
 * glyph, each tab's heading is free to say where you are (S1 is `Receitas`,
 * not `Salis`). It is also the brand's only appearance inside the app — until
 * now the drop lived exclusively in the installed icon.
 *
 * Back NAMES a fixed destination rather than calling `router.back()`. A
 * student reaches a pushed screen from a shared link or a cold standalone
 * launch just as often as from inside the app, and in those cases there is no
 * history entry to pop — so the destination has to be named. When the student
 * DID arrive from it, the `AppLink` pops instead of pushing (see HISTORY in
 * `use-hash.tsx`), so back never stacks a duplicate. It is the
 * owning tab, EXCEPT for a screen pushed from another pushed screen, which
 * returns to its parent (S3 modo de preparo → S2 the recipe; S4 → the screen
 * named in its `#de=` fragment). It is an `AppLink`, so a back target on the
 * same document (S6's `#edit=` → `#id=`) still switches the screen.
 */
export function TopBar({
  title,
  subtitle,
  backHref,
  backLabel,
  rightAction,
}: {
  title: string;
  /**
   * The helper line under the title — body text under the root tab's bar, mono
   * inside the compact one (the handoff's `TopBar.d.ts`: "Compact bar renders
   * it in mono (e.g. 'para 1 L')"). Both shapes render it.
   */
  subtitle?: string;
  /** Set on a pushed screen: where the back control goes — see above. */
  backHref?: string;
  /**
   * A WORD beside the back chevron — S6's "‹ Cancelar" (`docs/01` § S6
   * wireframe: `‹ Cancelar   Minha receita   Salvar`). Switches the bar to the
   * text-action shape: two side slots of EQUAL width (a `1fr auto 1fr` grid,
   * each slot as wide as the wider action needs), so a word on either side
   * keeps the title centred — the 44 px icon slots cannot. Pair it with a text
   * `rightAction`. Screens without it render exactly as before.
   */
  backLabel?: string;
  /**
   * Trailing control on the 56 px bar — `⚙` on a root tab, `⋯` on a pushed
   * screen (see the wireframes in `docs/01-v1-plan.md` § Screens).
   *
   * CENTRING HOLDS ONLY UP TO 44 px. The slot's 44 px is a floor, not a cap,
   * and the back control opposite it is a fixed 44 px — so an action WIDER
   * than that (a two-icon group, say) makes the flex row asymmetric and pulls
   * the centred title left by half the difference. The wireframes only ever
   * show one icon here; put anything more behind a single overflow control
   * rather than widening the slot.
   */
  rightAction?: ReactNode;
}) {
  if (backHref && backLabel) {
    return (
      <header className="sticky top-0 z-10 grid h-topbar grid-cols-[1fr_auto_1fr] items-center gap-1 bg-bg px-2">
        <Button
          asChild
          variant="ghost"
          // text-fg / no-underline: the base stylesheet paints a bare <a> in
          // link blue and underlines it on hover. Same press scale as above.
          className="h-tap-min justify-self-start gap-0.5 px-1.5 text-body font-normal text-fg no-underline active:scale-[.94]"
        >
          <AppLink href={backHref}>
            <Icon name="chevron-left" size={22} />
            {backLabel}
          </AppLink>
        </Button>
        <div className="flex min-w-0 flex-col items-center">
          <h1
            tabIndex={-1}
            className={cn(
              "max-w-full truncate text-center text-[17px]/[22px] font-semibold text-fg",
              titleFocus,
            )}
          >
            {title}
          </h1>
          {subtitle && (
            <p className="max-w-full truncate font-mono text-data-xs text-fg-3">
              <Quantities text={subtitle} />
            </p>
          )}
        </div>
        <div className="flex justify-end">{rightAction}</div>
      </header>
    );
  }

  if (backHref) {
    return (
      <header className="sticky top-0 z-10 flex h-topbar items-center gap-1 bg-bg px-2">
        <Button
          asChild
          variant="ghost"
          size="icon"
          // text-fg: the ghost variant sets no colour, and the base stylesheet
          // paints a bare <a> in link blue. The handoff's back control is ink.
          // scale-[.94]: the handoff's IconButton press scale, off Tailwind's
          // scale steps (95 would be nearest-step rounding).
          className="size-tap-min text-fg active:scale-[.94]"
        >
          <AppLink href={backHref} aria-label="Voltar">
            <Icon name="chevron-left" size={22} />
          </AppLink>
        </Button>
        <div className="flex min-w-0 flex-1 flex-col items-center">
          {/* 17px/22px: the handoff's compact-bar title size, off the named
              scale (between text-h3 at 18px and text-body at 16px). */}
          <h1
            tabIndex={-1}
            className={cn(
              "max-w-full truncate text-center text-[17px]/[22px] font-semibold text-fg",
              titleFocus,
            )}
          >
            {title}
          </h1>
          {subtitle && (
            <p className="max-w-full truncate font-mono text-data-xs text-fg-3">
              <Quantities text={subtitle} />
            </p>
          )}
        </div>
        {/* min-w-tap-min mirrors the back control so the title stays centred —
            the handoff's `minWidth: 44`. A floor, not a cap: see rightAction's
            note on why anything wider than 44 px skews the title. */}
        <div className="flex min-w-tap-min shrink-0 justify-end">
          {rightAction}
        </div>
      </header>
    );
  }

  return (
    <>
      {/* px-gutter, not the pushed bar's px-2: there is no 44 px icon button on
          this side to absorb the difference, so the mark lines up with the
          screen gutter every card below it uses. */}
      <header className="sticky top-0 z-10 flex h-topbar items-center gap-2.5 bg-bg px-gutter">
        <SalisMark px={26} className="text-mark-ink" />
        <h1
          tabIndex={-1}
          className={cn(
            "min-w-0 flex-1 truncate text-h2 font-semibold text-fg",
            titleFocus,
          )}
        >
          {title}
        </h1>
        {rightAction}
      </header>
      {subtitle && (
        <p className="px-gutter pb-3 text-body-sm text-fg-2">
          <Quantities text={subtitle} />
        </p>
      )}
    </>
  );
}
