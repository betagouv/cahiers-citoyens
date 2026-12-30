import type { Metadata } from "next";
import { ButtonsGroup } from "@codegouvfr/react-dsfr/ButtonsGroup";
import { Tile } from "@codegouvfr/react-dsfr/Tile";
import Archive from "@codegouvfr/react-dsfr/picto/Archive";
import Catalog from "@codegouvfr/react-dsfr/picto/Catalog";
import CityHall from "@codegouvfr/react-dsfr/picto/CityHall";
import Community from "@codegouvfr/react-dsfr/picto/Community";
import HumanCooperation from "@codegouvfr/react-dsfr/picto/HumanCooperation";
import { EditorialHeader } from "@/app/_components/editorial-header";
import { PageShare } from "@/app/_components/page-share";

const TITLE = "L’aventure des cahiers citoyens";

export const metadata: Metadata = { title: TITLE };

const ACTORS = [
  {
    title: "Collectifs citoyens",
    desc: "Valorisation des cahiers, mobilisation et relecture des transcriptions.",
    Pictogram: Community,
  },
  {
    title: "DITSP",
    desc: "Accompagnement institutionnel de la démarche.",
    Pictogram: HumanCooperation,
  },
  {
    title: "Parlementaires, CESE et maire engagé",
    desc: "Participation et relais institutionnels.",
    Pictogram: CityHall,
  },
  {
    title: "Campus Condorcet et services d’archives",
    desc: "Volet scientifique confié au Campus Condorcet, en lien avec les services d’archives.",
    Pictogram: Archive,
  },
];

// Tuile DSFR non cliquable, à la manière de la maquette : filet bleu comme
// une tuile cliquable (le DSFR le met en gris), sans la place réservée à la
// flèche d'un lien.
const ACTOR_TILE_CLASSES = {
  title:
    "before:bg-[linear-gradient(0deg,var(--border-action-high-blue-france),var(--border-action-high-blue-france))]",
  content: "pb-0",
};

function ActorsDiagram() {
  return (
    <div className="fr-p-3w fr-p-md-4w flex flex-col gap-4 bg-[var(--brown-opera-950-100)]">
      <div className="flex items-center gap-4 pb-2">
        <Catalog color="brown-opera" fontSize="5rem" className="shrink-0" />
        <div className="flex flex-col gap-1">
          <h3 className="fr-h4 fr-mb-0">Cahiers citoyens</h3>
          <p className="fr-text--lead fr-mb-0">
            Transcription, valorisation et publication
          </p>
        </div>
      </div>
      <p className="fr-mb-0 font-bold text-[var(--text-title-grey)]">
        Une coopération entre acteurs complémentaires, sans ordre ni hiérarchie.
      </p>
      <ul className="fr-raw-list grid grid-cols-1 gap-4 md:grid-cols-2">
        {ACTORS.map(({ title, desc, Pictogram }) => (
          <li key={title}>
            <Tile
              className="h-full"
              title={title}
              titleAs="h4"
              desc={desc}
              pictogram={<Pictogram />}
              orientation="horizontal"
              small
              classes={ACTOR_TILE_CLASSES}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function OriginsSection() {
  return (
    <section>
      <h2>Du Grand Débat national à la publication des cahiers</h2>
      <p>
        En 2019, dans le contexte du mouvement des Gilets jaunes, le Grand Débat
        national est lancé. Les cahiers de doléances, ouverts dans des milliers
        de mairies, constituent l’une des principales modalités de participation
        des citoyens.
      </p>
      <p className="fr-mb-0">
        500 000 pages conservées et consultables depuis 2019 aux archives
        départementales, ce patrimoine démocratique s’inscrit dans un projet de
        publication en ligne engagé au printemps 2025, à la suite d’une
        résolution adoptée par l’Assemblée nationale et sous l’impulsion de
        l’Élysée.
      </p>
    </section>
  );
}

function CollectivesSection() {
  return (
    <section>
      <h2>Un projet construit avec les collectifs citoyens</h2>
      <p>
        Dès la clôture du Grand Débat national, des citoyens se sont constitués
        en collectifs pour faire connaître les cahiers et favoriser
        l’utilisation des contributions recueillies.
      </p>
      <ActorsDiagram />
    </section>
  );
}

function ScalingSection() {
  return (
    <section>
      <h2>De l’expérimentation à la mise à l’échelle</h2>
      <p>
        Une première expérimentation menée sur un échantillon de cahiers a
        permis de développer une méthode scientifique associant intelligence
        artificielle et vérification humaine. Avant leur publication, les textes
        font également l’objet d’une pseudonymisation, qui consiste à masquer
        les informations permettant d’identifier directement les personnes.
      </p>
      <p className="fr-mb-0">
        La méthode sera progressivement déployée sur l’ensemble du corpus.
      </p>
    </section>
  );
}

function FirstPublicationSection() {
  return (
    <section>
      <h2>Les premiers Cahiers citoyens sont en ligne !</h2>
      <p>
        Cette première publication marque le début d’une mise en ligne
        progressive des cahiers, avec pour objectif de rendre accessible
        l’intégralité du corpus d’ici à la fin de l’année 2027.
      </p>
      <p>
        Vous aussi, prenez part à cette aventure collective ! En participant à
        la relecture des transcriptions, vous contribuez à faire connaître et à
        transmettre ce patrimoine démocratique.
      </p>
      <ButtonsGroup
        className="fr-mb-n2w"
        buttonsSize="large"
        inlineLayoutWhen="md and up"
        buttons={[
          {
            children: "Participer à la relecture des Cahiers citoyens",
            linkProps: { href: "/understanding/transcription" },
          },
          {
            children: "En savoir plus sur le projet",
            priority: "secondary",
            linkProps: { href: "/publication" },
          },
        ]}
      />
    </section>
  );
}

function ShareAndBackToTop() {
  return (
    <div className="flex flex-col gap-6 border-t border-[var(--border-default-grey)] pt-12 md:flex-row md:items-end md:justify-between">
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
        pictogram={<Catalog color="brown-opera" fontSize="5rem" />}
        breadcrumbSegments={[
          { label: "Comprendre les cahiers", href: "/understanding" },
        ]}
      />
      <div className="fr-container fr-pt-6w fr-pb-9w">
        <div className="fr-grid-row">
          <div className="fr-col-12 fr-col-lg-8 fr-col-offset-lg-2 flex flex-col gap-12">
            <OriginsSection />
            <CollectivesSection />
            <ScalingSection />
            <FirstPublicationSection />
            <ShareAndBackToTop />
          </div>
        </div>
      </div>
    </>
  );
}
