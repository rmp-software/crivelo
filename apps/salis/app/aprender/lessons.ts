import type { Lesson } from "@/engine/types";
import { content } from "../content";

/**
 * Lessons in Juliana's `order`, not in file order. The importer does not sort,
 * and a row she moves in the sheet should move on the tab without anyone
 * touching the JSON by hand.
 */
export function sortLessons(lessons: readonly Lesson[]): Lesson[] {
  return [...lessons].sort((a, b) => a.order - b.order);
}

export const lessons = sortLessons(content.lessons);

/**
 * The one lesson that teaches the chart — it embeds the full plane with every
 * preset plotted (`docs/01` § Aprender). Keyed on the id rather than on a token
 * parsed out of the markdown, so her body stays plain text.
 */
export const PLANE_LESSON_ID = "lendo-o-plano-sensorial";
