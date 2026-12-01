/**
 * The two ways a quantity reaches the screen: `Num` for a formatted number on
 * its own, `Quantities` for a sentence with numbers in it.
 *
 * **Why `Num` exists — the separator problem.** Every quantity in Salis is set
 * in IBM Plex Mono, and a monospaced face gives `,` and `.` the same advance as
 * a digit. The comma's ink is a fraction of that cell and the rest is air, so
 * `3,27` reads as `3 , 27` — three numbers instead of one. Measured in the
 * browser at 28 px: a digit, a comma and a full stop each advance 16,86 px, and
 * `"3,27"` is exactly as wide as `"3327"`. `Num` pulls 0,15em out of each side
 * of the separator, leaving it about 0,30em — a decimal reads as one value and
 * a thousands mark still separates.
 *
 * **It cannot destabilise a column.** The pull is a constant in `em` and the
 * digits keep the face's single advance, so a quantity's width stays a pure
 * function of its characters: `9,9` and `1,1` are identical, `999` and `111`
 * are identical, and a drop count recomputing as the water volume changes never
 * jitters. That stability is the MONO FACE's doing, not `tnum`'s — toggling
 * `font-feature-settings` moves these widths by 0 px. See
 * `packages/salis-tokens/CLAUDE.md` § Type.
 *
 * **Why `Quantities` exists.** The numbers in a warning sentence are functions
 * of the water volume and the device's calibration, so proportional digits
 * change the line's width — and move the `truncate` ellipsis — on every press
 * of +. Marking them mechanically is what lets `warnings.ts` stay plain pt-BR
 * strings: Juliana reviews sentences, and a sentence spliced into JSX spans is
 * not one.
 *
 * **At `app/`, not under a screen.** S2's recipe, S3's modo preparo and S5's
 * prep sheet all print separator-bearing quantities. Keeping this under
 * `receitas/[recipeId]/` would have pulled S2's whole module graph (sheet,
 * toggle group, shelf life, prep content) into every other screen's chunk, on
 * the one app whose first requirement is working offline on a phone.
 *
 * Both splits are pure and live in `format.ts`, which has no renderer and so
 * can be asserted in the node test environment (`vitest.config.ts`).
 *
 * ponytail: `format.ts` still sits under `receitas/[recipeId]/` while this
 * module, one level above it, imports its two text splitters — the layering is
 * upside down. Lift the splitters (and their tests) out of it the next time
 * that file is opened for a real change; a path string is not worth a 50-line
 * test move today.
 */
import { splitQuantities, splitSeparators } from "./receitas/[recipeId]/format";

/**
 * A formatted pt-BR number — `1.000`, `3,27` — with its separators tightened.
 *
 * Takes the already-formatted string, never a raw number: how many decimals and
 * which grouping a quantity gets is the formatter's call and differs per
 * quantity. Set the size and the `font-mono` family on the element around this,
 * as every call site already does.
 */
export function Num({ children }: { children: string }) {
  return (
    // ONE element, not a fragment: a flex parent would otherwise make each
    // digit run and separator its own flex item and insert its `gap` between
    // them — which is exactly what the water stepper's `ToggleGroupItem`
    // (`inline-flex gap-2`) did, printing `1 . 000` at 8 px a side. `nowrap`
    // for the same reason in the other direction: a number must never break
    // after its separator.
    <span className="whitespace-nowrap">
      {splitSeparators(children).map((part, index) =>
        index % 2 === 0 ? (
          part
        ) : (
          // -0,15em a side: an off-scale typographic correction, in the glyph's
          // own em so it holds at every step of the data scale.
          <span key={index} className="-mx-[0.15em]">
            {part}
          </span>
        ),
      )}
    </span>
  );
}

/** A sentence with its quantities set in mono, separators tightened. */
export function Quantities({ text }: { text: string }) {
  return (
    <>
      {splitQuantities(text).map((part, index) =>
        index % 2 === 0 ? (
          part
        ) : (
          <span key={index} className="font-mono">
            <Num>{part}</Num>
          </span>
        ),
      )}
    </>
  );
}
