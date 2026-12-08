import Book from "@codegouvfr/react-dsfr/picto/Book";
import DocumentSearch from "@codegouvfr/react-dsfr/picto/DocumentSearch";
import HumanCooperation from "@codegouvfr/react-dsfr/picto/HumanCooperation";

const TRANSCRIPTION_POINTS = [
  {
    title: "Les mots des habitants",
    desc: "Les textes sont transcrits sans correction d’orthographe ni résumé.",
    Pictogram: Book,
  },
  {
    title: "Pas d’IA générative",
    desc: "Un logiciel reconnaît l’écriture manuscrite. Aucune IA n’a reformulé ni interprété les textes.",
    Pictogram: DocumentSearch,
  },
  {
    title: "Un travail de recherche publique",
    desc: "Le Campus Condorcet transcrit les cahiers et masque les informations personnelles.",
    Pictogram: HumanCooperation,
  },
];

export function TranscriptionSection() {
  return (
    <section aria-labelledby="transcription-title">
      <div className="fr-container fr-py-5w fr-py-md-9w">
        <h2
          id="transcription-title"
          className="fr-mb-3w fr-mb-md-4w text-2xl leading-8 md:text-center md:text-[2rem] md:leading-10"
        >
          Comment ces textes ont été transcrits
        </h2>
        <ul className="fr-raw-list grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-6">
          {TRANSCRIPTION_POINTS.map(({ title, desc, Pictogram }) => (
            <li key={title}>
              <Pictogram fontSize="4rem" className="block" />
              <h3 className="fr-h6 fr-mt-2w fr-mb-1w text-xl leading-7">
                {title}
              </h3>
              <p className="fr-mb-0">{desc}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
