import { notFound } from "next/navigation";
import { content } from "../../content";
import { SensoryPlane } from "../../sensory-plane";
import { TopBar } from "../../top-bar";
import { LessonBody } from "../lesson-body";
import { PLANE_LESSON_ID, lessons } from "../lessons";

/**
 * Lessons are static content known at build time: every id is prerendered and
 * any other id is a static 404, never an on-demand render.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return lessons.map((lesson) => ({ lessonId: lesson.id }));
}

/**
 * One lesson: her title in the pushed bar, her markdown below. A Server
 * Component end to end — the markdown parser never reaches the client.
 */
export default async function LessonPage({
  params,
}: {
  params: Promise<{ lessonId: string }>;
}) {
  const { lessonId } = await params;
  const lesson = lessons.find((item) => item.id === lessonId);
  if (!lesson) {
    notFound();
  }

  return (
    <>
      <TopBar title={lesson.title_pt} backHref="/aprender" />
      <article className="flex flex-col gap-6 px-gutter pt-2 pb-8">
        <LessonBody markdown={lesson.body_md} />
        {/* The plane lesson teaches the chart, so it carries the full plane
            with every preset plotted (`docs/01` § Aprender). Her body explains
            both axes; the caption is the one RMP-262 sentence it does not
            cover — what the shaded zone means. */}
        {lesson.id === PLANE_LESSON_ID && (
          <figure className="flex flex-col gap-3">
            <SensoryPlane recipes={content.recipes} />
            <figcaption className="text-pretty text-body-sm text-fg-2">
              A área sombreada mostra onde pode cair uma água dentro da faixa da
              SCA.
            </figcaption>
          </figure>
        )}
      </article>
    </>
  );
}
