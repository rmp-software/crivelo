import Link from "next/link";
import { TopBar } from "../top-bar";
import { lessons } from "./lessons";

/**
 * Aprender — Juliana's lessons, as a list of short articles in her `order`
 * (`docs/01` § Aprender: "No wireframe needed; it is a list of articles").
 * Each row pushes `/aprender/[lessonId]`. The plane chart that RMP-262 put here
 * now lives in the plane lesson, so it has one home.
 */
export default function AprenderPage() {
  return (
    <>
      <TopBar title="Aprender" subtitle="As aulas da Juliana, em texto curto." />
      <ol className="flex flex-col gap-3 px-gutter pb-6">
        {lessons.map((lesson, index) => (
          <li key={lesson.id}>
            {/* text-fg + no-underline: the base stylesheet paints a bare <a> in
                link blue; a row is ink, like the concentrate rows. */}
            <Link
              href={`/aprender/${lesson.id}`}
              className="flex min-h-tap-min items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-fg no-underline shadow-xs transition-transform duration-120 ease-standard active:scale-[.99] motion-reduce:transition-none"
            >
              {/* Same numbered badge as the concentrate prep steps. */}
              <span className="grid size-6 shrink-0 place-items-center rounded-xs bg-brand-soft font-mono text-data-xs font-medium text-brand-soft-ink">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 text-pretty text-body font-semibold text-fg">
                {lesson.title_pt}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
