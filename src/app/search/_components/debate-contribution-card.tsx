import type { ReactNode } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { HighlightedText } from "@/app/_components/highlighted-text";
import {
  AUTHOR_TYPE_LABELS,
  THEME_LABELS,
  contributionLabel,
  formatDebateDate,
} from "@/lib/debate-search/labels";
import type {
  DebateAnswer,
  DebateHit,
} from "@/lib/debate-search/list-contributions";
import { splitKeyword } from "@/lib/page-search/keyword-match";
import type { Crumb } from "@/lib/page-search/result-crumbs";
import { ResultFooter } from "./result-footer";

// Une réponse ouverte : la question en gras, puis le texte, mot-clé surligné.
// Une réponse à choix tient sur une ligne, en petit gris, cochée.
function Answer({
  answer,
  words,
}: {
  answer: DebateAnswer;
  words: ReadonlySet<string>;
}) {
  if (answer.text === null) {
    return (
      <p className="fr-text--sm fr-mb-0 flex items-start gap-1.5 text-[var(--text-mention-grey)]">
        <span
          aria-hidden="true"
          className={`${fr.cx("fr-icon-list-check", "fr-icon--sm")} flex h-6 shrink-0 items-center`}
        />
        <span>
          {answer.question}{" "}
          <span className="font-medium text-[var(--text-title-grey)]">
            {answer.choices.join(", ")}
          </span>
        </span>
      </p>
    );
  }
  return (
    <>
      <h3 className="fr-text--md fr-mb-0 font-bold text-[var(--text-title-grey)]">
        {answer.question}
      </h3>
      <p className="fr-mb-0 whitespace-pre-line">
        <HighlightedText segments={splitKeyword(answer.text, words)} />
      </p>
    </>
  );
}

// Une réponse à choix ouvre souvent la question suivante (« Si non, … ») :
// elle reste collée à la réponse qui la suit.
export function groupAnswers(
  answers: readonly DebateAnswer[],
): DebateAnswer[][] {
  const groups: DebateAnswer[][] = [];
  for (const answer of answers) {
    const last = groups.at(-1);
    if (last !== undefined && last.at(-1)?.text === null) last.push(answer);
    else groups.push([answer]);
  }
  return groups;
}

function Answers({
  hit,
  words,
}: {
  hit: DebateHit;
  words: ReadonlySet<string>;
}) {
  return (
    <div className="flex flex-col gap-6">
      {groupAnswers(hit.answers).map((group, index) => (
        <div key={index} className="flex flex-col gap-1">
          {group.map((answer, position) => (
            <Answer key={position} answer={answer} words={words} />
          ))}
        </div>
      ))}
    </div>
  );
}

function isReport(hit: DebateHit): boolean {
  return hit.formKind === "local_meeting_report";
}

// L'encadré de droite. Un compte rendu n'a ni auteur ni référence à montrer.
function Details({ hit }: { hit: DebateHit }) {
  const report = isReport(hit);
  const items = [
    {
      term: report ? "Déposé le" : "Déposée le",
      value: formatDebateDate(hit.createdAt),
    },
    {
      term: hit.themes.length > 1 ? "Thèmes" : "Thème",
      value: hit.themes.map((theme) => THEME_LABELS[theme]).join(", "),
    },
    {
      term: "Auteur",
      value:
        report || hit.authorType === null
          ? ""
          : AUTHOR_TYPE_LABELS[hit.authorType],
    },
    { term: "Code postal", value: hit.postalCode ?? "" },
    { term: "Référence", value: report ? "" : (hit.reference ?? "") },
  ].filter(({ value }) => value !== "");
  return (
    <dl className="fr-mb-0 flex shrink-0 flex-col gap-3 self-start border border-[var(--border-default-grey)] p-6 md:sticky md:top-6 md:w-64">
      {items.map(({ term, value }) => (
        <div key={term}>
          <dt className="fr-text--xs fr-mb-0 text-[var(--text-mention-grey)]">
            {term}
          </dt>
          <dd className="fr-text--sm fr-mb-0 ps-0 text-[var(--text-title-grey)]">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// Une contribution en ligne ou un compte rendu de réunion locale du Grand
// Débat : ses réponses dans l'ordre du formulaire, les mots `words` surlignés,
// ses informations à droite, son origine en pied. `notice` s'ajoute sous les
// réponses (« Commune non précisée. Pourquoi ? »).
export function DebateContributionCard({
  hit,
  words,
  crumbs,
  notice,
}: {
  hit: DebateHit;
  words: ReadonlySet<string>;
  crumbs: readonly Crumb[];
  notice?: ReactNode;
}) {
  const titleId = `debate-${hit.id}`;
  const report = isReport(hit);
  return (
    <article
      aria-labelledby={titleId}
      className="w-full bg-[var(--background-default-grey)] shadow-[var(--overlap-shadow)]"
    >
      <div className="flex flex-col gap-6 px-4 pt-6 pb-8 md:flex-row md:justify-between md:pt-10 md:pr-10 md:pl-14">
        <div className="flex max-w-[680px] min-w-0 flex-1 flex-col gap-6">
          <p className="fr-mb-0 flex items-center gap-3">
            <span
              className={fr.cx(
                "fr-badge",
                "fr-badge--sm",
                "fr-badge--brown-opera",
              )}
            >
              {report ? "Compte rendu" : "Contribution en ligne"}
            </span>
            <span className="fr-text--xs fr-mb-0 text-[var(--text-mention-grey)]">
              {report ? "Réunion locale" : "Déposée en ligne"}
            </span>
          </p>
          <h2 id={titleId} className={fr.cx("fr-sr-only")}>
            {report ? "Compte rendu" : "Contribution"} {contributionLabel(hit)}
          </h2>
          <Answers hit={hit} words={words} />
          {notice}
        </div>
        <Details hit={hit} />
      </div>
      <ResultFooter crumbs={crumbs} current={contributionLabel(hit)} />
    </article>
  );
}
