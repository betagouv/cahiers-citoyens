import type { Metadata } from "next";
import Link from "next/link";
import { Accordion } from "@codegouvfr/react-dsfr/Accordion";
import { CallOut } from "@codegouvfr/react-dsfr/CallOut";
import Information from "@codegouvfr/react-dsfr/picto/Information";
import type { ReactNode } from "react";
import { EditorialHeader } from "@/app/_components/editorial-header";
import { PageShare } from "@/app/_components/page-share";
import { FaqSideMenu } from "./_components/faq-side-menu";

const TITLE = "Questions fréquentes";

export const metadata: Metadata = { title: TITLE };

const LICENCE_LINK = (
  <a
    href="https://github.com/etalab/licence-ouverte/blob/master/LO.md"
    target="_blank"
    rel="noopener noreferrer"
    title="licence etalab-2.0 - nouvelle fenêtre"
  >
    licence etalab-2.0
  </a>
);

const REPORT_ANSWER = (
  <>
    Utilisez le bouton « Signaler » sous la page concernée, dans les résultats
    de recherche. La page <Link href="/report">Signaler une page</Link> explique
    la démarche.
  </>
);

interface Question {
  question: string;
  answer: ReactNode;
}

const THEMES: {
  id: string;
  title: string;
  questions: Question[];
}[] = [
  {
    id: "cahiers-citoyens",
    title: "Les cahiers citoyens",
    questions: [
      {
        question: "Qu’est-ce qu’un cahier citoyen ?",
        answer:
          "Lors du Grand Débat national, en 2019, des cahiers ont été ouverts dans les mairies. Les habitants y ont écrit leurs doléances et leurs propositions.",
      },
      {
        question: "Toutes les communes ont-elles ouvert un cahier ?",
        answer:
          "Non. Des cahiers ont été ouverts dans des milliers de mairies, mais pas dans toutes. La carte de l’accueil montre les départements dont les cahiers sont déjà en ligne.",
      },
      {
        question: "Où sont conservés les cahiers originaux ?",
        answer:
          "Les cahiers originaux sont conservés aux archives départementales, où ils sont consultables depuis 2019.",
      },
    ],
  },
  {
    id: "transcription",
    title: "La transcription",
    questions: [
      {
        question: "Pourquoi les fautes ne sont-elles pas corrigées ?",
        answer:
          "Les textes sont transcrits sans correction d’orthographe ni résumé, pour garder les mots des habitants tels qu’ils les ont écrits.",
      },
      {
        question: "Le logiciel peut-il se tromper ?",
        answer:
          "Oui. Un logiciel reconnaît l’écriture manuscrite, puis les transcriptions sont relues. Des erreurs de lecture peuvent subsister : l’image de chaque page reste consultable à côté de sa transcription.",
      },
      {
        question: "Comment signaler une erreur de transcription ?",
        answer: REPORT_ANSWER,
      },
    ],
  },
  {
    id: "donnees-personnelles",
    title: "Les données personnelles",
    questions: [
      {
        question: "Pourquoi certains passages sont-ils masqués ?",
        answer:
          "Pour protéger les personnes : avant la publication, les noms, adresses et autres informations qui permettent d’identifier une personne sont masqués. Le reste du texte est publié tel quel.",
      },
      {
        question: "J’ai écrit dans un cahier : mon nom apparaît-il ?",
        answer:
          "Non. Les noms et les autres informations qui permettent d’identifier une personne sont masqués avant la publication.",
      },
      {
        question: "Puis-je demander le retrait d’un passage ?",
        answer: (
          <>
            Si un passage contient une information qui ne devrait pas être
            publiée, signalez-le. {REPORT_ANSWER}
          </>
        ),
      },
    ],
  },
  {
    id: "reutiliser-les-textes",
    title: "Réutiliser les textes",
    questions: [
      {
        question: "Puis-je citer un extrait de cahier ?",
        answer: (
          <>
            Oui. Les contenus du site sont proposés sous {LICENCE_LINK}, sauf
            mention contraire : vous pouvez les citer en indiquant leur source.
          </>
        ),
      },
      {
        question: "Les données sont-elles en open data ?",
        answer:
          "Les modalités de diffusion des données en open data seront précisées ici.",
      },
      {
        question: "Sous quelle licence les textes sont-ils publiés ?",
        answer: (
          <>
            Sauf mention explicite de propriété intellectuelle détenue par des
            tiers, les contenus du site sont proposés sous {LICENCE_LINK}.
          </>
        ),
      },
    ],
  },
];

function ThemeSection({ id, title, questions }: (typeof THEMES)[number]) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="fr-mb-3w">
        {title}
      </h2>
      <div className="fr-accordions-group">
        {questions.map(({ question, answer }) => (
          <Accordion key={question} label={question} titleAs="h3">
            <p className="fr-mb-0">{answer}</p>
          </Accordion>
        ))}
      </div>
    </section>
  );
}

function ShareAndBackToTop() {
  return (
    <div className="flex flex-col items-start gap-6 border-t border-[var(--border-default-grey)] pt-12 md:flex-row md:items-end md:justify-between">
      <PageShare title={TITLE} />
      <a
        className="fr-link fr-icon-arrow-up-fill fr-link--icon-left"
        href="#top"
      >
        Haut de page
      </a>
    </div>
  );
}

export default function Page() {
  return (
    <>
      <EditorialHeader
        title={TITLE}
        updatedOn="22 décembre 2026"
        pictogram={<Information color="brown-opera" fontSize="5rem" />}
        breadcrumbSegments={[]}
        column="start"
        lead="Les réponses aux questions les plus courantes sur les cahiers citoyens, leur transcription et la réutilisation des textes."
      />
      <div className="fr-container fr-pt-6w fr-pb-9w">
        <div className="fr-grid-row fr-grid-row--gutters">
          <div className="fr-col-12 fr-col-md-3">
            <FaqSideMenu
              themes={THEMES.map(({ id, title }) => ({ id, title }))}
            />
          </div>
          <div className="fr-col-12 fr-col-md-9">
            <div className="flex max-w-[792px] flex-col gap-12">
              {THEMES.map((theme) => (
                <ThemeSection key={theme.id} {...theme} />
              ))}
              <CallOut
                className="fr-mb-0"
                colorVariant="brown-opera"
                title="Vous ne trouvez pas la réponse à votre question ?"
                titleAs="h2"
              >
                Pour une erreur de transcription ou un passage à retirer,
                utilisez le bouton « Signaler » sous la page concernée. Les
                autres moyens de nous écrire seront précisés ici.
              </CallOut>
              <ShareAndBackToTop />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
