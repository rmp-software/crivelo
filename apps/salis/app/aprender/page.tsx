import { EmptyState } from "@crivelo/ui/empty-state";
import { content } from "../content";
import { SensoryPlane } from "../sensory-plane";
import { TopBar } from "../top-bar";

/**
 * Aprender — Juliana's lessons as a tab.
 *
 * Two parts:
 *
 * 1. **Como ler o plano** (RMP-262) — the plane once, with every preset named
 *    on it (`docs/01` § Aprender: "how to read the plane, with all presets
 *    plotted"). This is the one place the plane is a lesson rather than a
 *    property of a recipe, so it carries the two sentences that explain the
 *    axes and the SCA tint, in Juliana's teaching voice.
 *
 * 2. **PLACEHOLDER lessons**: RMP-265 builds the real lesson list from
 *    `content.lessons`. Until it does, `EmptyState` (`@crivelo/ui`) on
 *    `bg-surface-tint` — the quiet teal wash for "this is Salis" panels — says
 *    honestly that the lessons are coming. No icon: `EmptyState`'s slot takes a
 *    `LucideIcon`, and Salis inlines its four chrome glyphs rather than carrying
 *    that dependency (`app/icons.tsx`). The copy names no date and no
 *    particular lesson; nobody here knows the content plan.
 */
export default function AprenderPage() {
  return (
    <>
      <TopBar title="Aprender" subtitle="As aulas da Juliana, em texto curto." />
      <div className="flex flex-col gap-6 px-gutter pb-6">
        <section aria-labelledby="plane-heading" className="flex flex-col gap-3">
          <h2 id="plane-heading" className="text-h3 font-semibold text-fg">
            Como ler o plano
          </h2>
          <p className="text-pretty text-body-sm text-fg-2">
            Leia da esquerda para a direita: a água vai de doce a brilhante.
            Leia de baixo para cima: a água vai de leve a forte. A área
            sombreada mostra onde pode cair uma água dentro da faixa da SCA.
          </p>
          <SensoryPlane recipes={content.recipes} />
        </section>
        <EmptyState
          className="border-brand-soft bg-surface-tint"
          title="As aulas ainda não estão aqui"
          description="Juliana está escrevendo as aulas do curso para você consultar no celular, em texto curto, enquanto prepara a água. Esta aba avisa quando a primeira ficar pronta."
        />
      </div>
    </>
  );
}
