import { fr } from "@codegouvfr/react-dsfr";
import type { PlaceNotebook } from "@/lib/page-search/place-notebooks";
import {
  type ReaderDisplay,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import type { SearchSource } from "@/lib/page-search/search-source";
import { DisplayControl } from "./display-control";
import { NotebookFilter } from "./notebook-filter";
import { ShareButton } from "./share-button";

// Au-delà, les étiquettes couvriraient l'écran (un département compte souvent
// des dizaines de cahiers) : on lit alors tous les cahiers à la suite.
export const MAX_NOTEBOOK_TAGS = 12;

function pagesLabel(count: number): string {
  return count === 1 ? "1 page" : `${count} pages`;
}

function exportHref(placeCode: string, keyword: string, notebookId: string) {
  const params = new URLSearchParams({ place: placeCode });
  if (keyword !== "") params.set("q", keyword);
  if (notebookId !== "") params.set("notebook", notebookId);
  return `/search/export?${params}`;
}

// Le titre des résultats, avec « Partager » et « Exporter » à sa droite.
export function ResultsHeader({
  title,
  placeCode,
  keyword,
  selected,
}: {
  title: string;
  placeCode: string;
  keyword: string;
  selected: string;
}) {
  return (
    <div className="fr-mb-3w flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h1 id="results-title" className={fr.cx("fr-h3", "fr-mb-0")}>
        {title}
      </h1>
      <div className="flex gap-2">
        <ShareButton title={title} />
        <a
          href={exportHref(placeCode, keyword, selected)}
          className={fr.cx("fr-btn", "fr-btn--tertiary")}
          rel="nofollow"
          download
        >
          Exporter
          <span className={fr.cx("fr-sr-only")}>
            {" "}
            les pages en texte brut (.txt)
          </span>
        </a>
      </div>
    </div>
  );
}

// Au-dessus de la page lue : le filtre par cahier, de deux à
// `MAX_NOTEBOOK_TAGS` cahiers, puis le
// choix de l'affichage, une page par écran ou à la suite.
export function ResultsFilter({
  notebooks,
  selected,
  placeCode,
  keyword,
  display,
  source,
}: {
  notebooks: readonly PlaceNotebook[];
  selected: string;
  placeCode: string;
  keyword: string;
  display: ReaderDisplay;
  source: SearchSource;
}) {
  const withPages = notebooks.filter((notebook) => notebook.pageCount > 0);
  const items = [
    {
      label: "Tous les cahiers",
      href: pageSearchHref(placeCode, keyword, 1, "", display, source),
      current: selected === "",
    },
    ...withPages.map((notebook) => ({
      label: `${notebook.label} (${pagesLabel(notebook.pageCount)})`,
      href: pageSearchHref(placeCode, keyword, 1, notebook.id, display, source),
      current: notebook.id === selected,
    })),
  ];
  return (
    <div className="fr-mb-2w flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      {withPages.length > 1 && withPages.length <= MAX_NOTEBOOK_TAGS ? (
        <NotebookFilter items={items} />
      ) : (
        <div />
      )}
      <DisplayControl
        current={display}
        hrefs={{
          single: pageSearchHref(
            placeCode,
            keyword,
            1,
            selected,
            "single",
            source,
          ),
          continuous: pageSearchHref(
            placeCode,
            keyword,
            1,
            selected,
            "continuous",
            source,
          ),
        }}
      />
    </div>
  );
}
