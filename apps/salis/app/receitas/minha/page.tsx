import { Builder } from "./builder";

/**
 * S6 · Minha receita (RMP-264) — ONE static route for every custom recipe.
 *
 * The recipes live on the device, so their ids do not exist at build time and
 * a `/receitas/minha/[id]` route could never be precached — it would die
 * offline (see `app/serwist/[path]/route.ts`). Which recipe to edit, or which
 * preset to start from, rides in the fragment (`#id=…` / `#base=…`), which
 * never reaches the network, so this one precached document serves them all.
 *
 * A static segment, so it wins over `/receitas/[recipeId]`: a preset Juliana
 * ever names `minha` would be shadowed here.
 */
export default function MinhaReceitaPage() {
  return <Builder />;
}
