import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@crivelo/ui/accordion";
import { content } from "../content";
import { SensoryPlane } from "../sensory-plane";
import { TopBar } from "../top-bar";
import { ContactLinks } from "./contact-links";
import { LessonBody } from "./lesson-body";
import { PLANE_LESSON_ID, lessons } from "./lessons";

/**
 * Aprender — Juliana's FAQ on one page: each entry is an accordion item, her
 * title the trigger, her markdown the panel. The entries are still the
 * `Aprender` tab's lessons (the entity keeps that name) until her real Q&A
 * replaces the rows. `multiple`, not `single`: opening one answer never
 * collapses a long one above it and yanks the page.
 *
 * The page stays a Server Component — the markdown is parsed at build time and
 * handed to the client accordion as children, so no parser ships to the client.
 */
export default function AprenderPage() {
  return (
    <>
      <TopBar
        title="Aprender"
        subtitle="Dúvidas comuns, respondidas pela Juliana."
      />
      <div className="flex flex-col gap-8 px-gutter pb-8">
        {/* Keeps the outline whole: the triggers are Radix's <h3>s. */}
        <h2 className="sr-only">Perguntas frequentes</h2>
        <Accordion
          type="multiple"
          className="rounded-lg border border-border bg-surface px-4 shadow-xs"
        >
          {lessons.map((lesson) => (
            <AccordionItem
              key={lesson.id}
              value={lesson.id}
              className="border-divider"
            >
              <AccordionTrigger className="min-h-tap-min items-center text-pretty text-body font-semibold text-fg hover:no-underline">
                {lesson.title_pt}
              </AccordionTrigger>
              <AccordionContent className="flex flex-col gap-6 pb-5">
                <LessonBody markdown={lesson.body_md} />
                {/* The plane entry teaches the chart, so it carries the full
                    plane with every preset plotted (`docs/01` § Aprender). */}
                {lesson.id === PLANE_LESSON_ID && (
                  <figure className="flex flex-col gap-3">
                    <SensoryPlane recipes={content.recipes} />
                    <figcaption className="text-pretty text-body-sm text-fg-2">
                      A área sombreada mostra onde pode cair uma água dentro da
                      faixa da SCA.
                    </figcaption>
                  </figure>
                )}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        <ContactLinks contacts={content.contacts} />
      </div>
    </>
  );
}
