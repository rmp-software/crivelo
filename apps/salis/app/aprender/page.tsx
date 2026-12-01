import { EmptyState } from "@crivelo/ui/empty-state";
import { TopBar } from "../top-bar";

/**
 * Aprender — Juliana's lessons as a tab.
 *
 * PLACEHOLDER BODY: RMP-265 builds the real lesson list from `content.lessons`.
 *
 * Until it does, a third of the primary navigation leads to a room that still
 * has to say something. It used to be one grey sentence over ~700 px of
 * nothing, which reads as a broken screen rather than an unfinished one.
 * `EmptyState` (`@crivelo/ui`) is the house panel for exactly this, and
 * `bg-surface-tint` is the quiet teal wash the foundation defines for "this is
 * Salis" panels — this is its first use in the app, and a block that IS the
 * content is the right place for it.
 *
 * No icon: `EmptyState`'s slot takes a `LucideIcon`, and Salis inlines its four
 * chrome glyphs rather than carrying that dependency (`app/icons.tsx`).
 *
 * The copy names no date and no particular lesson. Nobody here knows the
 * content plan, and an honest empty room beats a promise the app cannot keep.
 */
export default function AprenderPage() {
  return (
    <>
      <TopBar title="Aprender" subtitle="As aulas da Juliana, em texto curto." />
      <div className="px-gutter pb-6">
        <EmptyState
          className="border-brand-soft bg-surface-tint"
          title="As aulas ainda não estão aqui"
          description="Juliana está escrevendo as aulas do curso para você consultar no celular, em texto curto, enquanto prepara a água. Esta aba avisa quando a primeira ficar pronta."
        />
      </div>
    </>
  );
}
