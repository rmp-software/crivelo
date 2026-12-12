import type { Contacts } from "@/engine/types";

/**
 * Juliana's social links, from the `Contatos` tab. Renders NOTHING until she
 * fills at least one cell — the importer omits blank values, so an empty sheet
 * is an empty object here.
 *
 * Text labels, not brand glyphs: the repo's icon library (lucide-react 1.x)
 * dropped every brand mark, and the handoff ships none — we never draw one.
 * The email is visible text so a student can copy it when no mail app is set up.
 */
const LINK =
  "inline-flex min-h-tap-min items-center text-body font-semibold text-link underline underline-offset-4";

export function ContactLinks({ contacts }: { contacts: Contacts }) {
  const { instagram_url, youtube_url, email } = contacts;
  if (!instagram_url && !youtube_url && !email) return null;

  return (
    <section aria-labelledby="contatos" className="flex flex-col gap-1">
      <h2 id="contatos" className="text-h3 font-semibold text-fg">
        Contato
      </h2>
      <ul className="flex flex-wrap items-center gap-x-6">
        {instagram_url && (
          <li>
            <a href={instagram_url} target="_blank" rel="noreferrer" className={LINK}>
              Instagram
            </a>
          </li>
        )}
        {youtube_url && (
          <li>
            <a href={youtube_url} target="_blank" rel="noreferrer" className={LINK}>
              YouTube
            </a>
          </li>
        )}
        {email && (
          <li>
            <a href={`mailto:${email}`} className={`${LINK} break-all`}>
              {email}
            </a>
          </li>
        )}
      </ul>
    </section>
  );
}
