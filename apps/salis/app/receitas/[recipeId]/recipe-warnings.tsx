import type { Warning } from "@/engine/dosing";
import { Quantities } from "../../quantities";
import { recipeWarningTexts } from "./warnings";

/**
 * The recipe-scoped guard warnings — precipitation, "pode ficar ácida",
 * "pode ficar chata" — in Juliana's Portuguese (`./warnings.ts`).
 *
 * A component of its own because S6 (RMP-264) shows the same list under its
 * builder (`docs/01-v1-plan.md` § Guards: "warnings on S2 and S6"); it takes
 * the engine's warnings and renders nothing when none is recipe-scoped.
 * Informs, never blocks: the drops above it are untouched.
 */
export function RecipeWarnings({ warnings }: { warnings: readonly Warning[] }) {
  const texts = recipeWarningTexts(warnings);
  if (texts.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {texts.map((copy) => (
        <li
          key={copy}
          className="rounded-md bg-warning-soft px-4 py-2.5 text-body-sm text-warning-ink"
        >
          <Quantities text={copy} />
        </li>
      ))}
    </ul>
  );
}
