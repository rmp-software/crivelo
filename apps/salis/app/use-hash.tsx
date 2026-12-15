"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useSyncExternalStore,
  type ComponentProps,
  type MouseEvent,
} from "react";

/**
 * The URL fragment, or `null` before the client has read it (server render and
 * hydration).
 *
 * WHY A FRAGMENT. Device-local screens (S6's saved recipes, RMP-264) cannot
 * have a route per id — the ids do not exist at build time, so no such URL can
 * be precached, and a precache miss dies offline. A query string would not do
 * either: it changes the document URL and misses the precache too. A fragment
 * never reaches the network, so `/receitas/minha#id=…` is served by the one
 * precached `/receitas/minha` document.
 *
 * `useSyncExternalStore` re-checks the snapshot when it subscribes (after the
 * commit in which Next's router writes the new URL), so a client push from
 * `/receitas` to `/receitas/minha#base=…` is read correctly even though
 * `pushState` fires no `hashchange`. A fragment change on the SAME document is
 * a different story — see {@link AppLink}.
 *
 * Links INTO a fragment URL pass `scroll={false}`: with a hash, Next scrolls
 * the new segment's first node into view (no element has the fragment's id),
 * which lands the screen part-way down under the sticky bar. The shell resets
 * scroll on every pathname change already.
 */
function subscribe(onChange: () => void): () => void {
  // popstate too: back/forward between two entries of the same document is
  // where a fragment changes without a `hashchange` being guaranteed.
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

export function useHash(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => null,
  );
}

/**
 * HISTORY: "go to X — pop if the previous entry is X, else push".
 *
 * Every back-style control in the app names a destination (a cold load or a
 * shared link has nothing to pop, so the href must stand on its own), but when
 * the student DID arrive from that destination, pushing it again stacks
 * recipe → prep → recipe and the browser's back button then loops. So every
 * entry the app creates is stamped with the entry it came from, and a control
 * whose target IS that previous entry pops instead of pushing.
 *
 * The stamp is `{ session, href }` in `history.state` under {@link PREV_KEY}:
 *  - `href` is path + search + hash, so a fragment match on another route (or
 *    the other way round) is not mistaken for the previous entry.
 *  - `session` is a per-page-load marker. A reload (or a cold launch that
 *    restores an old entry) starts a new session, so a stamp written before it
 *    is never trusted — the fallback is a push, which is always safe; a wrong
 *    `history.back()` could leave the app or land on an unrelated entry.
 *
 * How an entry gets stamped — {@link useStampEntry}, mounted once in
 * `AppShell`, watches every committed location change. A change that is not a
 * traversal (back/forward fires `popstate` first, which re-syncs the tracker)
 * is a new entry, so it is stamped with the location seen before it. That
 * covers a `Link`, a `router.push` and an {@link AppLink} alike, with no
 * per-link wiring. {@link goToFragment} writes its stamp in its own
 * `pushState` and re-syncs the tracker itself, because only it knows whether
 * it pushed or replaced.
 *
 * The stamp is written with a `replaceState` that carries Next's `__NA`, so
 * Next's patched `replaceState` passes it straight through; Next's own later
 * writes on a hash push restore with `preserveCustomHistoryState` and keep it.
 *
 * ponytail: known ceilings —
 *  - a later Next `replaceState` that drops custom state (`router.refresh()`,
 *    a navigation whose data lands in a second commit) loses the stamp; the
 *    control then pushes, the pre-existing behaviour;
 *  - a `router.replace` (`/` → `/receitas`, onboarding → `/receitas`) is
 *    stamped as if pushed, claiming the replaced URL as previous. Harmless
 *    while no control targets `/` or `/onboarding`; if one ever does, have the
 *    replace re-sync the tracker as {@link goToFragment} does.
 */
const PREV_KEY = "salis_prev";
// ponytail: Math.random, not crypto.randomUUID — the latter needs a secure
// context, and the PWA is tried over plain http on the LAN.
const SESSION = Math.random().toString(36).slice(2);

type Stamp = { session: string; href: string };

/** path + search + hash of `href` resolved against `base`. */
export function entryKey(href: string, base: string): string {
  const url = new URL(href, base);
  return url.pathname + url.search + url.hash;
}

/** Whether `state`'s stamp says the previous entry is `target` (an entryKey). */
export function previousIs(state: unknown, target: string, session: string): boolean {
  const stamp = (state as Record<string, Stamp | undefined> | null)?.[PREV_KEY];
  return stamp?.session === session && stamp.href === target;
}

function here(): string {
  return entryKey(window.location.href, window.location.href);
}

/** Pops when the previous entry is `href`; returns whether it did. */
function popIfPrevious(href: string): boolean {
  if (!previousIs(window.history.state, entryKey(href, window.location.href), SESSION)) {
    return false;
  }
  window.history.back();
  return true;
}

/** The location the app last committed — the "previous entry" of a push. */
let last: string | null = null;

// A traversal lands on an entry that already carries its stamp (or none), so
// it must re-sync `last` BEFORE anything re-renders on the same `popstate`.
// Registered at module load, ahead of `useHash`'s subscriber: listeners run in
// registration order, and `useSyncExternalStore` re-renders (and flushes the
// stamping effect below) synchronously inside its own listener. Registered from
// an effect instead, it ran second — the entry Salvar popped back to got
// stamped with the editor as its "previous", and the next pencil tap popped
// past it to /receitas (Dec 2026 tester bug).
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    last = here();
  });
}

/**
 * Stamps each new history entry with the one before it (see HISTORY above).
 * Runs after Next's own history write, which is an insertion effect in the
 * same commit that changes the pathname.
 */
export function useStampEntry(): void {
  const pathname = usePathname();
  const hash = useHash();
  useEffect(() => {
    const now = here();
    // `last === null` is the cold load: there is no in-app predecessor.
    if (last !== null && last !== now) {
      const stamp: Stamp = { session: SESSION, href: last };
      window.history.replaceState({ ...window.history.state, [PREV_KEY]: stamp }, "");
    }
    last = now;
  }, [pathname, hash]);
}

/**
 * Move to another fragment of THIS document (S6's `#id=` ↔ `#edit=` ↔
 * `#preparo=`), as a history entry the back button pops.
 *
 * Why not `<Link>` or a plain `<a>`:
 *  - Next treats a same-path href as a hash-only change — a `pushState`, no
 *    `hashchange`, no re-render of the page — so {@link useHash} never sees it.
 *  - A plain `<a href="#…">` creates a history entry WITHOUT Next's state, and
 *    Next's popstate handler ignores such entries: browser-back onto one from
 *    another route leaves the old screen up under the new URL.
 *  `history.pushState` is the supported middle: Next patches it to copy its
 *  own state into the entry (so back/forward restore it), and the
 *  `hashchange` dispatched here is what wakes {@link useHash}.
 *
 * Going to the previous entry is a step back, not a new one (see HISTORY
 * above): Cancelar on the builder, Concluir on modo de preparo and Salvar all
 * return to the view without leaving a duplicate for the back button.
 * `replace` keeps the current stamp — the entry before it has not changed.
 */
export function goToFragment(href: string, { replace = false } = {}): void {
  if (popIfPrevious(href)) return;
  const hash = href.slice(href.indexOf("#"));
  const state = window.history.state as Record<string, unknown> | null;
  if (replace) {
    window.history.replaceState({ [PREV_KEY]: state?.[PREV_KEY] }, "", hash);
  } else {
    const stamp: Stamp = { session: SESSION, href: here() };
    window.history.pushState({ [PREV_KEY]: stamp }, "", hash);
  }
  last = here();
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/**
 * A `Link` that survives fragment-only navigation and never stacks a
 * duplicate: an href that IS the previous entry pops it (see HISTORY above);
 * otherwise a same-document href goes through {@link goToFragment} and any
 * other href is a normal `Link`, with the scroll reset off when it carries a
 * fragment (see {@link useHash}). It stays an `<a>` with the named href, so a
 * modified click (new tab) is still the browser's and a cold load still has
 * somewhere to go.
 */
export function AppLink({
  href,
  ...props
}: Omit<ComponentProps<"a">, "href"> & { href: string }) {
  const pathname = usePathname();
  const hashAt = href.indexOf("#");
  const sameDocument = hashAt >= 0 && href.slice(0, hashAt) === pathname;
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    props.onClick?.(event);
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    if (popIfPrevious(href)) {
      event.preventDefault();
    } else if (sameDocument) {
      event.preventDefault();
      goToFragment(href);
    }
  };
  if (sameDocument) return <a href={href} {...props} onClick={onClick} />;
  return <Link href={href} scroll={hashAt < 0} {...props} onClick={onClick} />;
}
