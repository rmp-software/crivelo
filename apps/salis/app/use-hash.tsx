"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ComponentProps } from "react";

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
 * Going to the fragment the CURRENT entry was pushed from is a step back, not
 * a new entry: Cancelar on the builder, Concluir on modo de preparo and Salvar
 * all return to the view without leaving a duplicate for the back button.
 */
export function goToFragment(href: string, { replace = false } = {}): void {
  const hash = href.slice(href.indexOf("#"));
  const state = window.history.state as { salis_prev_hash?: string } | null;
  if (state?.salis_prev_hash === hash) {
    window.history.back();
    return;
  }
  if (replace) {
    window.history.replaceState({ salis_prev_hash: state?.salis_prev_hash }, "", hash);
  } else {
    window.history.pushState({ salis_prev_hash: window.location.hash }, "", hash);
  }
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/**
 * A `Link` that survives fragment-only navigation: a same-document href goes
 * through {@link goToFragment}; any other href is a normal `Link`, with the
 * scroll reset off when it carries a fragment (see {@link useHash}). It stays
 * an `<a>`, so a modified click (new tab) is still the browser's.
 */
export function AppLink({
  href,
  ...props
}: Omit<ComponentProps<"a">, "href"> & { href: string }) {
  const pathname = usePathname();
  const hashAt = href.indexOf("#");
  if (hashAt >= 0 && href.slice(0, hashAt) === pathname) {
    return (
      <a
        href={href}
        {...props}
        onClick={(event) => {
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
          event.preventDefault();
          goToFragment(href);
        }}
      />
    );
  }
  return <Link href={href} scroll={hashAt < 0} {...props} />;
}
