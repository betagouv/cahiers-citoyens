import type { Metadata } from "next";
import Link from "next/link";
import JusticeScales from "@codegouvfr/react-dsfr/picto/JusticeScales";
import { EditorialHeader } from "@/app/_components/editorial-header";

const TITLE = "Mentions légales";

export const metadata: Metadata = { title: TITLE };

const SECTIONS = [
  {
    title: "Éditeur du site",
    body: "Ce site est édité par la DITP et la DINUM, avec le Campus Condorcet.",
  },
  {
    title: "Directeur de la publication",
    body: "Le directeur de la publication sera précisé ici.",
  },
  {
    title: "Hébergement",
    body: "Les informations sur l'hébergement du site seront précisées ici.",
  },
  {
    title: "Propriété intellectuelle",
    body: (
      <>
        Sauf mention explicite de propriété intellectuelle détenue par des
        tiers, les contenus de ce site sont proposés sous{" "}
        <a
          href="https://github.com/etalab/licence-ouverte/blob/master/LO.md"
          target="_blank"
          rel="noopener noreferrer"
          title="licence etalab-2.0 - nouvelle fenêtre"
        >
          licence etalab-2.0
        </a>
        .
      </>
    ),
  },
  {
    title: "Accessibilité",
    body: (
      <>
        Le site n&apos;est pas encore conforme au référentiel général
        d&apos;amélioration de l&apos;accessibilité (RGAA). Le détail figure
        dans la{" "}
        <Link href="/accessibility">déclaration d&apos;accessibilité</Link>.
      </>
    ),
  },
];

export default function Page() {
  return (
    <>
      <EditorialHeader
        title={TITLE}
        updatedOn="22 décembre 2026"
        pictogram={<JusticeScales color="brown-opera" fontSize="5rem" />}
        breadcrumbSegments={[]}
      />
      <div className="fr-container fr-pt-6w fr-pb-9w">
        <div className="fr-grid-row">
          <div className="fr-col-12 fr-col-lg-8 fr-col-offset-lg-2 flex flex-col gap-10">
            {SECTIONS.map((section) => (
              <section key={section.title} className="flex flex-col gap-4">
                <h2 className="fr-h4 fr-mb-0">{section.title}</h2>
                <p className="fr-mb-0">{section.body}</p>
              </section>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
