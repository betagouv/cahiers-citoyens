"use client";

import { useState } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { createModal } from "@codegouvfr/react-dsfr/Modal";
import { hasMasked } from "@/lib/page-search/masked-text";
import type { ReaderPage } from "@/lib/page-search/reader-pages";
import type { Crumb } from "@/lib/page-search/result-crumbs";
import type { ReportTarget } from "@/lib/page-report/page-report";
import { WhyButton } from "./info-line";
import { maskedModalId } from "./masked-passages-dialog";
import { originalPageModalId } from "./modal-ids";
import { PageViewer } from "./page-viewer";
import { reportModalId } from "./report-dialog";
import { TranscriptionParagraphs } from "./transcription-paragraphs";

// D'où vient la page, du département à la page, en texte : un lien
// fermerait la lecture.
function SourceLine({ items }: { items: readonly string[] }) {
  return (
    <p className="fr-text--xs fr-mb-0 mt-1 mb-6 flex flex-wrap items-center gap-1 pr-4 pl-4 text-[var(--text-mention-grey)] md:pr-[8.25rem] md:pl-8">
      {items.map((item, index) => (
        <span key={item} className="flex items-center gap-1">
          {index > 0 && (
            <span
              aria-hidden="true"
              className={fr.cx("fr-icon-arrow-right-s-line", "fr-icon--sm")}
            />
          )}
          {item}
        </span>
      ))}
    </p>
  );
}

// En pied de la transcription, quand elle a des passages masqués.
function MaskedNotice({ target }: { target: ReportTarget }) {
  return (
    <p className="fr-text--sm fr-mb-0 relative border-t border-[var(--border-default-grey)] pt-3 pl-5 text-[var(--text-label-brown-opera)]">
      <span
        aria-hidden="true"
        className={`${fr.cx("fr-icon-information-line", "fr-icon--sm")} absolute top-4 left-0 flex`}
      />
      Certains passages sont masqués.{" "}
      <WhyButton modalId={maskedModalId(target)} />
    </p>
  );
}

// La transcription en entier, qui défile seule sur ordinateur, avec
// « Signaler » en tête et l'avis des passages masqués en pied.
function TranscriptionPane({
  text,
  words,
  target,
  notebookLabel,
}: {
  text: string;
  words: ReadonlySet<string>;
  target: ReportTarget;
  notebookLabel: string;
}) {
  return (
    <div className="flex min-w-0 flex-col md:min-h-0 md:flex-1">
      <div className="flex h-14 shrink-0 items-center justify-between gap-4 bg-[var(--background-contrast-grey)] px-4 md:px-8">
        <p className="fr-text--sm fr-mb-0 font-bold text-[var(--text-title-grey)]">
          Transcription
        </p>
        <button
          type="button"
          aria-controls={reportModalId(target)}
          data-fr-opened={false}
          className={fr.cx(
            "fr-btn",
            "fr-btn--tertiary-no-outline",
            "fr-btn--sm",
          )}
        >
          Signaler
          <span className={fr.cx("fr-sr-only")}>
            {" "}
            la page {target.page} du {notebookLabel}
          </span>
        </button>
      </div>
      <div className="flex flex-col gap-5 px-4 py-8 md:min-h-0 md:flex-1 md:px-10">
        {/* Chrome rend focusable une zone qui défile ; le piège à focus du
            DSFR ne la connaît que par `tabIndex`, sinon Tab y revient à
            « Fermer » au lieu de continuer. */}
        <div
          role="region"
          aria-label="Transcription"
          tabIndex={0}
          className="md:min-h-0 md:flex-1 md:overflow-y-auto"
        >
          <TranscriptionParagraphs
            text={text}
            words={words}
            className="flex flex-col gap-5 [&>p]:leading-7"
          />
        </div>
        {hasMasked(text) && <MaskedNotice target={target} />}
      </div>
    </div>
  );
}

// La modale « Originale et transcription » d'une page : sa transcription à
// gauche, la page numérisée à droite (dessous sur mobile). Une par page,
// ouverte par « Voir l’original » ; l'image `src` est celle de la vignette.
export function OriginalPageDialog({
  page,
  src,
  notebookLabel,
  crumbs,
  words,
}: {
  page: ReaderPage;
  src: string;
  notebookLabel: string;
  crumbs: readonly Crumb[];
  words: ReadonlySet<string>;
}) {
  const target = { notebookId: page.notebookId, page: page.number };
  const [modal] = useState(() =>
    createModal({ id: originalPageModalId(target), isOpenedByDefault: false }),
  );
  return (
    <modal.Component
      title="Originale et transcription"
      titleAs="h2"
      className="original-modal"
      titleProps={{
        className: "mt-6 mb-0 pr-[7.25rem] pl-4 md:pr-[8.25rem] md:pl-8",
      }}
    >
      <SourceLine
        items={[...crumbs.map(({ label }) => label), `Page ${page.number}`]}
      />
      <div className="flex flex-col md:min-h-0 md:flex-1 md:flex-row">
        <TranscriptionPane
          text={page.text}
          words={words}
          target={target}
          notebookLabel={notebookLabel}
        />
        <PageViewer
          src={src}
          number={page.number}
          width={page.width}
          height={page.height}
          title={`${notebookLabel}, page ${page.number}`}
        />
      </div>
    </modal.Component>
  );
}
