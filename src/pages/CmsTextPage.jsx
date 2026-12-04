import { useSiteContent } from "../context/SiteContentContext";
import "../styles/cms-text.css";

export default function CmsTextPage({ pageKey, fallback }) {
  const { content } = useSiteContent();
  const page = content[pageKey] || {};
  if (!page.title && !page.body) return fallback;

  return (
    <main className={`cms-text-page cms-text-page--${pageKey}`}>
      <section className="cms-text-hero">
        <span>{page.eyebrow || "LUXURY FURNITURE MURANG'A"}</span>
        <h1>{page.title || pageKey}</h1>
        <p>{page.subtitle || "Thoughtful furniture and service for beautiful living spaces."}</p>
      </section>
      <article className="cms-text-content">
        {String(page.body || "").split(/\n\s*\n/).map((paragraph, index) => {
          const [label, copy] = paragraph.split("::");
          return (
            <p key={index}>
              {copy ? <><strong>{label}</strong><span>{copy}</span></> : paragraph}
            </p>
          );
        })}
      </article>
      <a className="cms-text-back" href="/">Back to home →</a>
    </main>
  );
}
