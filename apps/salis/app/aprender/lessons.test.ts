import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { content } from "../content";
import { LessonBody } from "./lesson-body";
import { PLANE_LESSON_ID, lessons, sortLessons } from "./lessons";

const render = (markdown: string) =>
  renderToStaticMarkup(createElement(LessonBody, { markdown }));

describe("sortLessons", () => {
  it("orders by `order`, not by file position", () => {
    const shuffled = [...content.lessons].reverse();
    expect(sortLessons(shuffled).map((l) => l.order)).toEqual(
      [...content.lessons.map((l) => l.order)].sort((a, b) => a - b),
    );
  });

  it("names the plane lesson by an id that exists in content", () => {
    expect(lessons.some((l) => l.id === PLANE_LESSON_ID)).toBe(true);
  });
});

describe("LessonBody", () => {
  it("keeps paragraphs, lists and bold as structure", () => {
    const html = render(
      "## Título\n\nPrimeiro parágrafo.\n\nSegundo **forte**.\n\n- um\n- dois\n\n1. passo\n2. outro",
    );
    expect(html).toContain("<h2");
    expect(html.match(/<p /g)).toHaveLength(2);
    expect(html).toContain("<strong");
    expect(html.match(/<li /g)).toHaveLength(4);
    expect(html).toContain("<ul");
    expect(html).toContain("<ol");
  });

  it("escapes raw HTML in a body as text, never as elements", () => {
    const html = render('Texto <script>alert(1)</script> <b onclick="x">b</b>');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<b ");
    expect(html).toContain("&lt;script&gt;");
  });

  it("keeps a single newline inside a paragraph as a line break", () => {
    const html = render("Primeira linha\nSegunda linha");
    expect(html.match(/<p /g)).toHaveLength(1);
    expect(html).toContain("Primeira linha<br/>");
  });

  it("caps deep headings at h3 so the outline never skips a level", () => {
    const html = render("##### Cinco\n\n###### Seis");
    expect(html).not.toMatch(/<h[4-6]/);
    expect(html.match(/<h3 /g)).toHaveLength(2);
  });

  it("drops images", () => {
    const html = render("Veja ![um frasco](https://example.com/f.png) aqui.");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("example.com");
  });

  it("opens an external link in a new tab", () => {
    const html = render("[loja](https://example.com)");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noreferrer"');
  });

  it("keeps an in-app link in the PWA shell", () => {
    const html = render("[receita](/receitas/mais-doce)");
    expect(html).toContain('href="/receitas/mais-doce"');
    expect(html).not.toContain("target=");
  });

  it("renders every real lesson body without losing its lists", () => {
    for (const lesson of lessons) {
      const html = render(lesson.body_md);
      const items = lesson.body_md
        .split("\n")
        .filter((line) => /^(- |\d+\. )/.test(line)).length;
      expect(html.match(/<li /g) ?? []).toHaveLength(items);
    }
  });
});
