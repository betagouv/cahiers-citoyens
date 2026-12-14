import Link from "next/link";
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
import { pageSearchHref } from "@/lib/page-search/search-params";

// Une réponse ouverte : la question en gras, puis le texte, mot-clé surligné.
// Une réponse à choix tient sur une ligne, en petit gris.
function Answer({
  answer,
  words,
}: {
  answer: DebateAnswer;
  words: ReadonlySet<string>;
}) {
  if (answer.text === null) {
    return (
      <p className="fr-text--sm fr-mb-0 text-[var(--text-mention-grey)]">
        {answer.question} <strong>{answer.choices.join(", ")}</strong>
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

function Details({ hit }: { hit: DebateHit }) {
  const items = [
    { term: "Déposée le", value: formatDebateDate(hit.createdAt) },
    {
      term: hit.themes.length > 1 ? "Thèmes" : "Thème",
      value: hit.themes.map((theme) => THEME_LABELS[theme]).join(", "),
    },
    {
      term: "Auteur",
      value: hit.authorType === null ? "" : AUTHOR_TYPE_LABELS[hit.authorType],
    },
    { term: "Code postal", value: hit.postalCode ?? "" },
    { term: "Référence", value: hit.reference ?? "" },
  ].filter(({ value }) => value !== "");
  return (
    <dl className="fr-mb-0 flex shrink-0 flex-col gap-3 self-start border border-[var(--border-default-grey)] p-6 md:sticky md:top-6 md:w-64">
      {items.map(({ term, value }) => (
        <div key={term}>
          <dt className="fr-text--xs fr-mb-0 text-[var(--text-mention-grey)]">
            {term}
          </dt>
          <dd className="fr-text--sm fr-mb-0 ms-0 text-[var(--text-title-grey)]">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Separator() {
  return (
    <span
      aria-hidden="true"
      className={fr.cx("fr-icon-arrow-right-s-line", "fr-icon--sm")}
    />
  );
}

// D'où vient la contribution : département, code postal, Grand Débat.
function Origin({ hit }: { hit: DebateHit }) {
  const grey = "text-[var(--text-mention-grey)]";
  return (
    <footer className="border-t border-[var(--border-default-grey)] px-4 py-4 md:px-6">
      <p className="fr-text--xs fr-mb-0 flex flex-wrap items-center gap-1">
        {hit.departmentCode !== null && (
          <>
            <Link
              href={pageSearchHref(
                hit.departmentCode,
                "",
                1,
                "",
                "single",
                "debate",
              )}
              className={grey}
            >
              {hit.departmentName ?? "Département"} ({hit.departmentCode})
            </Link>
            <Separator />
          </>
        )}
        {hit.postalCode !== null && (
          <>
            <span className={grey}>Code postal {hit.postalCode}</span>
            <Separator />
          </>
        )}
        <span className={grey}>Grand Débat</span>
        <Separator />
        <strong>{contributionLabel(hit)}</strong>
      </p>
    </footer>
  );
}

// Une contribution du Grand Débat trouvée : ses réponses dans l'ordre du
// formulaire, les mots `words` surlignés, ses informations à droite, son
// origine en pied.
export function DebateContributionCard({
  hit,
  words,
}: {
  hit: DebateHit;
  words: ReadonlySet<string>;
}) {
  const titleId = `debate-${hit.id}`;
  return (
    <article
      aria-labelledby={titleId}
      className="w-full bg-[var(--background-default-grey)] shadow-[var(--overlap-shadow)]"
    >
      <div className="flex flex-col gap-6 px-4 pt-6 pb-8 md:flex-row md:pt-10 md:pr-10 md:pl-14">
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <p
            className={fr.cx(
              "fr-badge",
              "fr-badge--sm",
              "fr-badge--blue-ecume",
              "fr-mb-0",
            )}
          >
            Grand Débat
          </p>
          <h2 id={titleId} className={fr.cx("fr-sr-only")}>
            {contributionLabel(hit)}
          </h2>
          <Answers hit={hit} words={words} />
        </div>
        <Details hit={hit} />
      </div>
      <Origin hit={hit} />
    </article>
  );
}
