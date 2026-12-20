import { fr } from "@codegouvfr/react-dsfr";
import { pageImageSrc } from "@/lib/notebook-links";
import { splitMasked } from "@/lib/page-search/masked-text";
import type { ReaderPage } from "@/lib/page-search/reader-pages";
import type { ReportTarget } from "@/lib/page-report/page-report";
import { MaskedPassagesDialog } from "./masked-passages-dialog";
import { PageThumbnail } from "./page-thumbnail";
import { ReportDialog } from "./report-dialog";
import type { Crumb } from "@/lib/page-search/result-crumbs";
import { ResultFooter } from "./result-footer";
import { TranscriptionText } from "./transcription-text";

function reportTarget(page: ReaderPage): ReportTarget {
  return { notebookId: page.notebookId, page: page.number };
}

// L'identifiant du titre d'une carte : unique quand les pages se suivent.
function titleId(page: ReaderPage): string {
  return `reader-page-${page.notebookId}-${page.number}`;
}

// La transcription, un paragraphe par bloc de lignes, puis l'avis sur la
// transcription et ses passages masqués.
function ReaderPageText({
  text,
  words,
  target,
}: {
  text: string;
  words: ReadonlySet<string>;
  target: ReportTarget;
}) {
  if (text === "") {
    return (
      <p className="fr-mb-0 text-[var(--text-mention-grey)]">
        Aucun texte transcrit sur cette page.
      </p>
    );
  }
  return (
    <>
      <div className="flex flex-col gap-4">
        {text.split(/\n\s*\n/).map((paragraph, index) => (
          <p key={index} className="fr-mb-0 whitespace-pre-line">
            <TranscriptionText text={paragraph.trim()} words={words} />
          </p>
        ))}
      </div>
      <MaskedPassagesDialog
        target={target}
        masked={splitMasked(text).some(({ masked }) => masked)}
      />
    </>
  );
}

function SourceBadge() {
  return (
    <p className="fr-mb-0 flex items-center gap-2">
      <span
        className={fr.cx(
          "fr-badge",
          "fr-badge--sm",
          "fr-badge--purple-glycine",
        )}
      >
        Cahier citoyen
      </span>
      <span className="fr-text--xs fr-mb-0 text-[var(--text-mention-grey)]">
        Écrit en mairie
      </span>
    </p>
  );
}

// Ce qui a fait remonter une page trouvée par une question : les mots de la
// question qu'elle contient, ou le sens seul.
function MatchedWords({ words }: { words: readonly string[] }) {
  return (
    <p className="fr-text--sm fr-mb-0 text-[var(--text-mention-grey)]">
      {words.length === 0
        ? "Trouvée par le sens de la question, sans mot en commun."
        : `Mots de votre question sur cette page : ${words.join(", ")}`}
    </p>
  );
}

// Une page trouvée, lue en entier : sa transcription, les mots `words`
// surlignés, la page numérisée en vignette, puis sa source (`crumbs`, puis la
// page) et « Signaler ». Pour une question, `matchedWords` liste sous le badge
// les mots de la question que la page contient.
export function ReaderPageCard({
  page,
  notebookLabel,
  crumbs,
  words,
  matchedWords,
}: {
  page: ReaderPage;
  // Le cahier, pour le titre de la carte et le signalement.
  notebookLabel: string;
  crumbs: readonly Crumb[];
  words: ReadonlySet<string>;
  matchedWords?: readonly string[];
}) {
  return (
    <article
      aria-labelledby={titleId(page)}
      className="w-full bg-[var(--background-default-grey)] shadow-[var(--overlap-shadow)]"
    >
      <h2 id={titleId(page)} className={fr.cx("fr-sr-only")}>
        {notebookLabel}, page {page.number}
      </h2>
      <div className="flex flex-col gap-6 px-4 pt-6 pb-8 md:flex-row md:justify-between md:pt-10 md:pr-10 md:pl-14">
        <div className="flex max-w-[680px] min-w-0 flex-1 flex-col gap-6">
          <SourceBadge />
          {matchedWords !== undefined && <MatchedWords words={matchedWords} />}
          <ReaderPageText
            text={page.text}
            words={words}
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
      <ResultFooter crumbs={crumbs} current={`Page ${page.number}`}>
        <ReportDialog
          target={reportTarget(page)}
          notebookLabel={notebookLabel}
        />
      </ResultFooter>
    </article>
  );
}
