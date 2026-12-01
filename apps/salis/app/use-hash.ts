"use client";

import { useSyncExternalStore } from "react";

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
 * `pushState` fires no `hashchange`.
 *
 * Links INTO a fragment URL pass `scroll={false}`: with a hash, Next scrolls
 * the new segment's first node into view (no element has the fragment's id),
 * which lands the screen part-way down under the sticky bar. The shell resets
 * scroll on every pathname change already.
 */
function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function useHash(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => null,
  );
}
