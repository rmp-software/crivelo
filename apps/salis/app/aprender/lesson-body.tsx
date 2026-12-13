import Markdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";

/**
 * Juliana's lesson markdown → house-styled elements.
 *
 * A Server Component: the parser runs at build time and ships no JS. Raw HTML
 * in a body is NOT rendered — react-markdown's default, kept on purpose; the
 * sheet is content, not code (covered by `lessons.test.ts`).
 *
 * LINE BREAKS ARE HERS. She types in spreadsheet cells, where a single newline
 * (Alt+Enter) means "new line", not CommonMark's soft break — so
 * `remark-breaks` turns every single `\n` into a `<br>`. A blank line still
 * starts a paragraph and `- ` / `1. ` still start list items.
 *
 * Headings are demoted and capped to sit under the FAQ outline on `/aprender`:
 * `<h1>` is "Aprender", the list is an `<h2>`, each entry's trigger is the
 * accordion's `<h3>` (Radix's header) — so `#`/`##` in a body are sections
 * (`<h4>`) and anything deeper is a `<h5>`; the outline never skips a level.
 * They are sized BELOW the trigger (an answer's heading must not outshout its
 * question). A heading carries extra top space (beyond the body's uniform gap)
 * so it opens a section; not when it leads the body.
 *
 * Images are dropped (`img` is void, so `unwrapDisallowed` leaves nothing — the
 * flag matters only if more elements join the list): a remote image is a
 * broken box offline, and lessons are text.
 */
const H4 = "mt-3 text-body font-semibold text-fg first:mt-0";
const H5 = "mt-2 text-body-sm font-semibold text-fg-2 first:mt-0";

/** Only absolute http(s) links leave the app; a path like `/receitas/…` stays in the PWA. */
function isExternalHref(href: string | undefined): boolean {
  return href !== undefined && /^https?:\/\//i.test(href);
}

const components: Components = {
  h1: ({ children }) => <h4 className={H4}>{children}</h4>,
  h2: ({ children }) => <h4 className={H4}>{children}</h4>,
  h3: ({ children }) => <h5 className={H5}>{children}</h5>,
  h4: ({ children }) => <h5 className={H5}>{children}</h5>,
  h5: ({ children }) => <h5 className={H5}>{children}</h5>,
  h6: ({ children }) => <h5 className={H5}>{children}</h5>,
  p: ({ children }) => (
    <p className="text-pretty text-body text-fg">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="flex list-disc flex-col gap-2 pl-5 text-body text-fg marker:text-fg-3">
      {children}
    </ul>
  ),
  ol: ({ children, start }) => (
    <ol
      start={start}
      className="flex list-decimal flex-col gap-2 pl-5 text-body text-fg marker:text-fg-3"
    >
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-1">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-fg">{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  hr: () => <hr className="border-divider" />,
  a: ({ children, href }) =>
    isExternalHref(href) ? (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="text-link underline underline-offset-4"
      >
        {children}
      </a>
    ) : (
      <a href={href} className="text-link underline underline-offset-4">
        {children}
      </a>
    ),
  blockquote: ({ children }) => (
    <blockquote className="flex flex-col gap-3 border-l-2 border-brand-soft pl-4 text-fg-2">
      {children}
    </blockquote>
  ),
};

export function LessonBody({ markdown }: { markdown: string }) {
  return (
    <div className="flex flex-col gap-4">
      <Markdown
        remarkPlugins={[remarkBreaks]}
        components={components}
        disallowedElements={["img"]}
        unwrapDisallowed
      >
        {markdown}
      </Markdown>
    </div>
  );
}
