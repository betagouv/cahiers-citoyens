import { Suspense } from "react";
import { Tile } from "@codegouvfr/react-dsfr/Tile";
import Archive from "@codegouvfr/react-dsfr/picto/Archive";
import Information from "@codegouvfr/react-dsfr/picto/Information";
import LocationFrance from "@codegouvfr/react-dsfr/picto/LocationFrance";
import { HomeQuestion } from "@/app/_components/home-question";
import { HomeSearchForm } from "@/app/_components/home-search-form";
import {
  OnlineSection,
  OnlineSectionFallback,
} from "@/app/_components/online-section";
import { QuotesBackdrop } from "@/app/_components/quotes-backdrop";
import { TranscriptionSection } from "@/app/_components/transcription-section";

const READING_TILES = [
  {
    title: "Comprendre les cahiers",
    desc: "D’où viennent ces cahiers, ce qu’ils contiennent et ce qu’ils ne disent pas.",
    href: "/understanding",
    pictogram: <Archive />,
  },
  {
    title: "Publication des cahiers",
    desc: "Les territoires en ligne et la façon dont la publication avance.",
    href: "/publication",
    pictogram: <LocationFrance />,
  },
  {
    title: "Questions fréquentes",
    desc: "Transcription, données personnelles, réutilisation des textes.",
    href: "/faq",
    pictogram: <Information />,
  },
];

function HeroSection() {
  return (
    <section
      aria-labelledby="home-title"
      className="relative bg-[linear-gradient(240deg,var(--brown-opera-925-125)_26%,var(--brown-opera-950-100)_83%)]"
    >
      <QuotesBackdrop variant="hero" />
      <div className="fr-container fr-py-5w fr-pt-md-10w fr-pb-md-11w relative">
        <h1
          id="home-title"
          className="fr-mb-3v fr-mb-md-2w text-center text-[1.75rem] leading-9 md:text-[2.5rem] md:leading-[3rem]"
        >
          Rechercher <br className="md:hidden" />
          des cahiers citoyens
        </h1>
        <p className="fr-text--lg fr-mb-2w fr-mb-md-3w mx-auto max-w-[49.5rem] text-center md:text-xl md:leading-8">
          En 2019, des habitants ont écrit dans des cahiers ouverts en mairie.
          <br />
          Ces cahiers sont numérisés, transcrits et mis en ligne
          progressivement.
        </p>
        <div className="fr-px-2w fr-py-3w fr-p-md-4w rounded bg-[var(--background-default-grey)] shadow-[0_4px_8px_rgba(0,0,18,0.12)]">
          <HomeSearchForm />
          <HomeQuestion />
        </div>
      </div>
    </section>
  );
}

// Sur mobile, la maquette resserre la tuile DSFR : 24 px de marge au lieu de
// 32, flèche comprise (4 px de plus en bas pour le filet bleu). Ce filet est
// dans la tuile DSFR mais sous la tuile de la maquette : les écarts de la
// section (20 px entre tuiles empilées, 36 et 92 px en bas) le compensent.
const TILE_CLASSES = {
  root: "h-full max-md:p-[1.5rem_1.5rem_1.75rem]",
  header: "max-md:mr-6",
  link: "max-md:after:right-6 max-md:after:bottom-7",
};

function ReadingSection() {
  return (
    <section
      aria-labelledby="reading-title"
      className="relative overflow-hidden bg-[var(--background-action-high-blue-france)]"
    >
      <QuotesBackdrop variant="reading" />
      <div className="fr-container fr-pt-5w fr-pt-md-9w relative pb-9 md:pb-[5.75rem]">
        <h2
          id="reading-title"
          className="fr-mb-3w fr-mb-md-4w text-[var(--text-inverted-blue-france)] text-2xl leading-8 md:text-[2rem] md:leading-10"
        >
          Pour bien lire les cahiers
        </h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
          {READING_TILES.map((tile) => (
            <div key={tile.href}>
              <Tile
                title={tile.title}
                titleAs="h3"
                desc={tile.desc}
                linkProps={{ href: tile.href }}
                pictogram={tile.pictogram}
                orientation="horizontal"
                enlargeLinkOrButton
                classes={TILE_CLASSES}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <HeroSection />

      <TranscriptionSection />

      <Suspense fallback={<OnlineSectionFallback />}>
        <OnlineSection />
      </Suspense>

      <ReadingSection />
    </>
  );
}
