import Form from "next/form";
import Link from "next/link";
import { fr } from "@codegouvfr/react-dsfr";
import { type Theme, themeHref } from "@/lib/search/theme";

interface ThemeTagsProps {
  theme: Theme;
  question: string;
}

function TagGroup({
  label,
  words,
  removeHref,
  removeLabel,
}: {
  label: string;
  words: readonly string[];
  removeHref: (word: string) => string;
  removeLabel: (word: string) => string;
}) {
  if (words.length === 0) return null;
  return (
    <>
      <p className={fr.cx("fr-mb-1w")}>{label}</p>
      <ul className={fr.cx("fr-tags-group")}>
        {words.map((word) => (
          <li key={word}>
            <Link
              href={removeHref(word)}
              className={fr.cx("fr-tag", "fr-tag--sm", "fr-tag--dismiss")}
              aria-label={removeLabel(word)}
            >
              {word}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function without(words: readonly string[], word: string): string[] {
  return words.filter((other) => other !== word);
}

// Les champs ajoutent leur mot aux mots portés par l'URL ; un champ laissé
// vide n'ajoute rien. Aucun appel à Albert : l'URL décrit tout le thème.
function AddWordsForm({ theme, question }: ThemeTagsProps) {
  const included = theme.include.length === 0 ? [""] : theme.include;
  return (
    <Form action="/search" aria-label="Modifier les mots du thème">
      {included.map((word) => (
        <input key={`in-${word}`} type="hidden" name="in" value={word} />
      ))}
      {theme.exclude.map((word) => (
        <input key={`out-${word}`} type="hidden" name="out" value={word} />
      ))}
      {question !== "" && <input type="hidden" name="q" value={question} />}
      <div className={fr.cx("fr-grid-row", "fr-grid-row--gutters")}>
        <div className={fr.cx("fr-col-12", "fr-col-md-4", "fr-input-group")}>
          <label className={fr.cx("fr-label")} htmlFor="theme-add-in">
            Chercher aussi
          </label>
          <input className={fr.cx("fr-input")} id="theme-add-in" name="in" />
        </div>
        <div className={fr.cx("fr-col-12", "fr-col-md-4", "fr-input-group")}>
          <label className={fr.cx("fr-label")} htmlFor="theme-add-out">
            Écarter les pages qui contiennent
          </label>
          <input className={fr.cx("fr-input")} id="theme-add-out" name="out" />
        </div>
        <div className={fr.cx("fr-col-12", "fr-col-md-4")}>
          <button
            type="submit"
            className={fr.cx("fr-btn", "fr-btn--secondary", "fr-mt-md-4w")}
          >
            Mettre à jour
          </button>
        </div>
      </div>
    </Form>
  );
}

// L'interprétation de la demande, modifiable : chaque croix est un lien vers
// le même thème sans ce mot, partageable et sans nouvel appel à Albert.
export function ThemeTags({ theme, question }: ThemeTagsProps) {
  return (
    <div className={fr.cx("fr-mb-4w")}>
      <TagGroup
        label="Mots cherchés :"
        words={theme.include}
        removeHref={(word) =>
          themeHref(
            { ...theme, include: without(theme.include, word) },
            1,
            question,
          )
        }
        removeLabel={(word) => `Retirer ${word} des mots cherchés`}
      />
      <TagGroup
        label="Sauf :"
        words={theme.exclude}
        removeHref={(word) =>
          themeHref(
            { ...theme, exclude: without(theme.exclude, word) },
            1,
            question,
          )
        }
        removeLabel={(word) => `Ne plus écarter ${word}`}
      />
      <AddWordsForm
        key={themeHref(theme, 1, question)}
        theme={theme}
        question={question}
      />
    </div>
  );
}
