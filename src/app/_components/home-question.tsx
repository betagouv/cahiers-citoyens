import { fr } from "@codegouvfr/react-dsfr";
import { SearchForm } from "./search-form";

// Sous le filtre de l'accueil : une question en langage courant, qui ouvre
// les passages trouvés par `/search?q=…`.
export function HomeQuestion() {
  return (
    <div className="fr-mt-3w border-t border-[var(--border-default-grey)] pt-6">
      <p className={fr.cx("fr-text--bold", "fr-mb-1v")}>
        Ou posez une question
      </p>
      <p className={fr.cx("fr-hint-text", "fr-mb-2w")}>
        La recherche trouve les passages des cahiers qui en parlent, même sans
        les mêmes mots. Leur texte est affiché tel quel, sans aucune
        modification.
      </p>
      <SearchForm
        id="home-question"
        label="Poser une question aux cahiers"
        big
      />
    </div>
  );
}
