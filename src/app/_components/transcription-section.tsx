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
    <section
      aria-labelledby="transcription-title"
      className="[border-bottom:1px_solid_var(--border-default-grey)]"
    >
      <div className="fr-container fr-py-8w">
        <h2 id="transcription-title" className="md:text-center">
          Comment ces textes ont été transcrits
        </h2>
        <ul className="fr-raw-list fr-grid-row fr-grid-row--gutters">
          {TRANSCRIPTION_POINTS.map(({ title, desc, Pictogram }) => (
            <li key={title} className="fr-col-12 fr-col-md-4">
              <Pictogram fontSize="5rem" />
              <h3 className="fr-h6 fr-mt-2w fr-mb-1w">{title}</h3>
              <p className="fr-mb-0">{desc}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
