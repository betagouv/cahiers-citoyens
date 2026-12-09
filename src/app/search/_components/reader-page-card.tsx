import Link from "next/link";
import { fr } from "@codegouvfr/react-dsfr";
import { notebookHref, pageImageSrc } from "@/lib/notebook-links";
import { keywordWords } from "@/lib/page-search/keyword-match";
import type { ReaderPage } from "@/lib/page-search/reader-pages";
import type { ReportTarget } from "@/lib/page-report/page-report";
import { MaskedPassagesDialog } from "./masked-passages-dialog";
import { PageThumbnail } from "./page-thumbnail";
import { ReportDialog } from "./report-dialog";
import { TranscriptionText } from "./transcription-text";

function reportTarget(page: ReaderPage): ReportTarget {
  return { notebookId: page.notebookId, page: page.number };
}

// L'identifiant du titre d'une carte : unique quand les pages se suivent.
function titleId(page: ReaderPage): string {
  return `reader-page-${page.notebookId}-${page.number}`;
}

// La transcription, puis l'avis sur les passages masqués en bas de colonne.
function ReaderPageText({
  text,
  keyword,
  target,
}: {
  text: string;
  keyword: string;
  target: ReportTarget;
}) {
  if (text === "") {
    return (
      <p className="fr-mb-0 max-w-[680px] text-[var(--text-mention-grey)]">
        Aucun texte transcrit sur cette page.
      </p>
    );
  }
  return (
    <div className="flex h-full flex-col justify-between gap-6">
      <p className="fr-mb-0 max-w-[680px] whitespace-pre-line">
        <TranscriptionText text={text} words={keywordWords(keyword)} />
      </p>
      <MaskedPassagesDialog target={target} />
    </div>
  );
}

// Une page trouvée, lue en entier : sa transcription, le mot-clé surligné,
// la page numérisée en vignette, puis la source (cahier et page).
export function ReaderPageCard({
  page,
  notebookLabel,
  keyword,
}: {
  page: ReaderPage;
  notebookLabel: string;
  keyword: string;
}) {
  return (
    <article
      aria-labelledby={titleId(page)}
      className="w-full bg-[var(--background-default-grey)] shadow-[var(--overlap-shadow)]"
    >
      <h2 id={titleId(page)} className={fr.cx("fr-sr-only")}>
        {notebookLabel}, page {page.number}
      </h2>
      <div className="flex flex-col gap-6 px-4 pt-6 pb-6 md:flex-row md:px-10 md:pt-10">
        <div className="min-w-0 flex-1">
          <ReaderPageText
            text={page.text}
            keyword={keyword}
            target={reportTarget(page)}
          />
        </div>
        {page.onlineVersion !== null && (
          <PageThumbnail
            src={pageImageSrc(page.notebookId, page.number, page.onlineVersion)}
            number={page.number}
            width={page.width}
            height={page.height}
          />
        )}
      </div>
      <ReaderPageFooter
        page={page}
        notebookLabel={notebookLabel}
        keyword={keyword}
      />
    </article>
  );
}

// La source de la page (cahier et page) et le bouton « Signaler ».
function ReaderPageFooter({
  page,
  notebookLabel,
  keyword,
}: {
  page: ReaderPage;
  notebookLabel: string;
  keyword: string;
}) {
  return (
    <footer className="flex items-center justify-between gap-4 border-t border-[var(--border-default-grey)] px-4 py-4 md:px-6">
      <p className="fr-text--xs fr-mb-0 flex items-center gap-1">
        <Link
          href={notebookHref(page.notebookId, page.number, keyword)}
          className="text-[var(--text-mention-grey)]"
        >
          {notebookLabel}
        </Link>
        <span
          aria-hidden="true"
          className={fr.cx("fr-icon-arrow-right-s-line", "fr-icon--sm")}
        />
        <strong>Page {page.number}</strong>
      </p>
      <ReportDialog target={reportTarget(page)} notebookLabel={notebookLabel} />
    </footer>
  );
}
