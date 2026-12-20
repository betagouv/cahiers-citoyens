import { notebookHref } from "@/lib/notebook-links";
import type { PassagePage } from "@/lib/search/passage-pages";
import { ReaderPageCard } from "./reader-page-card";
import { ReadingNotice } from "./reading-notice";

// Les pages des passages trouvés, dans le même cadre que les pages d'un lieu :
// la recherche ne fait que les choisir et les ordonner, le texte affiché est
// celui de la transcription, sans rien rédiger ni résumer.
export function Passages({ pages }: { pages: readonly PassagePage[] }) {
  return (
    <section aria-labelledby="passages-title" className="fr-mt-4w">
      <h2 id="passages-title" className="fr-h4 fr-mb-1w">
        {pages.length === 1
          ? "1 page des cahiers"
          : `${pages.length} pages des cahiers`}
      </h2>
      <p className="fr-text--sm fr-mb-3w">
        Les pages les plus proches du sens de votre question, de la plus
        pertinente à la moins pertinente. Leur texte est celui de la
        transcription des cahiers, sans aucune modification.
      </p>
      <div className="bg-[var(--background-alt-brown-opera)] px-4 pt-4 pb-8 md:px-8">
        <ReadingNotice />
        <div className="flex flex-col gap-4">
          {pages.map((page) => (
            <ReaderPageCard
              key={`${page.notebookId}-${page.number}`}
              page={page}
              notebookLabel={page.notebookLabel}
              crumbs={[
                {
                  label: page.notebookLabel,
                  href: notebookHref(page.notebookId, page.number, ""),
                },
              ]}
              words={new Set(page.matchedWords)}
              matchedWords={page.matchedWords}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
