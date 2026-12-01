import { TopBar } from "../top-bar";
import { RecipeList } from "./recipe-list";

/**
 * S1 · Receitas — the home tab, where the four-tap spine starts
 * (`docs/01-v1-plan.md` § Screens).
 *
 * The screen stays a Server Component: the header is static, and the list is
 * the only part that reads device state, so the `"use client"` boundary sits one
 * level down in `RecipeList`.
 *
 * The title is the SECTION, not the brand. The wireframe's header reads
 * `Salis` and it still does — as the drop mark in the bar's left slot (see
 * `TopBar` § Root tab), which frees the heading to say where you are. `Salis`
 * on a bar that now never scrolls away would have named the app on all three
 * tabs and told a student nothing.
 *
 * NO `rightAction`. The wireframe shows `⚙` there, but the settings screen it
 * would open does not exist in v1's scope, and a control that goes nowhere is
 * worse than no control.
 */
export default function ReceitasPage() {
  return (
    <>
      <TopBar title="Receitas" subtitle="Escolha uma receita." />
      <RecipeList />
    </>
  );
}
