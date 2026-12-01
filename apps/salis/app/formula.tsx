import { cn } from "@crivelo/ui/lib/utils";
import { parseFormula } from "./concentrados/[concentrateId]/prep-content";

/**
 * A chemistry formula with REAL subscripts.
 *
 * `<sub>` elements, never the Unicode subscript block: the handoff's
 * `components/data/Formula.jsx` is explicit about it, and `MgSO₄·7H₂O` typed in
 * Unicode would also fall outside the latin woff2 subsets `@salis/tokens` loads.
 * Always mono — a formula is lab data.
 *
 * Lifted out of S4 (RMP-255's page) by RMP-260, when S2's substitution offer
 * became the second screen to print a mineral's formula.
 */
export function Formula({
  formula,
  className,
}: {
  formula: string;
  className?: string;
}) {
  return (
    <span className={cn("font-mono whitespace-nowrap", className)}>
      {parseFormula(formula).map((token, index) => {
        if (token.kind === "dot") {
          return (
            // fg-3, not fg-4: the handoff paints the hydrate dot
            // --text-tertiary (slate-500), which maps to --fg-3. fg-4 is
            // slate-300, a step lighter than the design calls for.
            <span key={index} className="text-fg-3">
              {" · "}
            </span>
          );
        }
        if (token.kind === "sub") {
          // The handoff's subscript metrics. All three are off every Tailwind
          // scale: a subscript is sized relative to its own text, and the zero
          // line-height is what stops it from growing the line box.
          return (
            <sub key={index} className="text-[0.68em] leading-[0] align-[-0.28em]">
              {token.text}
            </sub>
          );
        }
        return <span key={index}>{token.text}</span>;
      })}
    </span>
  );
}
