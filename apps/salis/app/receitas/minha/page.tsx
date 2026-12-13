"use client";

import { useEffect, useRef } from "react";
import { content } from "../../content";
import { useDeviceStore } from "../../device-store";
import { TopBar } from "../../top-bar";
import { useHash } from "../../use-hash";
import { RecipeCounter } from "../[recipeId]/recipe-counter";
import { PrepMode } from "../[recipeId]/preparo/prep-mode";
import { customAsRecipe } from "./as-recipe";
import { Builder } from "./builder";
import { defaultBaseRecipe } from "./custom-recipe";

/**
 * S6 · Minha receita — ONE static route for every custom recipe and each of
 * its screens.
 *
 * The recipes live on the device, so their ids do not exist at build time and
 * a `/receitas/minha/[id]` route could never be precached — it would die
 * offline (see `app/serwist/[path]/route.ts`). Which recipe, and which of its
 * screens, rides in the fragment, which never reaches the network, so this one
 * precached document serves them all:
 *
 *   `#id=<id>`       the recipe applied to the water — S2's own screen
 *   `#preparo=<id>`  its modo de preparo — S3's own screen
 *   `#edit=<id>`     the builder, on the saved recipe
 *   `#base=<preset>` / nothing   the builder, on a new recipe
 *
 * An id the device no longer holds falls through to a new recipe: the screen
 * must always open.
 *
 * A static segment, so it wins over `/receitas/[recipeId]`: a preset Juliana
 * ever names `minha` would be shadowed here.
 */
export default function MinhaReceitaPage() {
  const { state, loaded } = useDeviceStore();
  const hash = useHash();
  useResetOnFragmentChange(hash);

  if (!loaded || hash === null) {
    // Waits for the device store AND the fragment: both decide which screen
    // this is. A bar, so the shell has a heading to focus meanwhile.
    return <TopBar title="Minha receita" backHref="/receitas" />;
  }

  const params = new URLSearchParams(hash.slice(1));
  const find = (key: string) =>
    state.custom_recipes.find((recipe) => recipe.id === params.get(key));

  const viewed = find("id");
  if (viewed) {
    return (
      <RecipeCounter recipe={customAsRecipe(viewed, state)} customId={viewed.id} />
    );
  }
  const prepared = find("preparo");
  if (prepared) {
    return (
      <PrepMode recipe={customAsRecipe(prepared, state)} customId={prepared.id} />
    );
  }

  const preset =
    content.recipes.find((recipe) => recipe.id === params.get("base")) ??
    defaultBaseRecipe();
  // Keyed by the fragment: a new `#…` is a new form, not an edit of this one.
  return <Builder key={hash} saved={find("edit")} preset={preset} state={state} />;
}

/**
 * A fragment change here is a screen change the shell cannot see — its scroll
 * reset and heading focus key on the pathname, which stays `/receitas/minha`.
 * So this does both for the fragment, skipping the first render as the shell
 * does (the browser owns initial focus on a cold load).
 */
function useResetOnFragmentChange(hash: string | null) {
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (hash === null) return;
    const first = seen.current === null;
    seen.current = hash;
    if (first) return;
    const main = document.querySelector("main");
    main?.scrollTo({ top: 0 });
    main?.querySelector<HTMLElement>("h1")?.focus();
  }, [hash]);
}
