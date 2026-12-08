import { fr } from "@codegouvfr/react-dsfr";
import type { MunicipalityNotebook } from "@/lib/page-search/municipality-notebooks";
import { pageSearchHref } from "@/lib/page-search/search-params";
import { NotebookFilter } from "./notebook-filter";
import { ShareButton } from "./share-button";

function pagesLabel(count: number): string {
  return count === 1 ? "1 page" : `${count} pages`;
}

function exportHref(placeCode: string, keyword: string, notebookId: string) {
  const params = new URLSearchParams({ place: placeCode });
  if (keyword !== "") params.set("q", keyword);
  if (notebookId !== "") params.set("notebook", notebookId);
  return `/search/export?${params}`;
}

// Au-dessus de la page lue : le filtre par cahier, dès deux cahiers, puis
// « Partager » et « Exporter ».
export function ResultsToolbar({
  notebooks,
  selected,
  placeCode,
  keyword,
  title,
}: {
  notebooks: readonly MunicipalityNotebook[];
  selected: string;
  placeCode: string;
  keyword: string;
  title: string;
}) {
  const withPages = notebooks.filter((notebook) => notebook.pageCount > 0);
  const items = [
    {
      label: "Tous les cahiers",
      href: pageSearchHref(placeCode, keyword, 1),
      current: selected === "",
    },
    ...withPages.map((notebook) => ({
      label: `${notebook.label} (${pagesLabel(notebook.pageCount)})`,
      href: pageSearchHref(placeCode, keyword, 1, notebook.id),
      current: notebook.id === selected,
    })),
  ];
  return (
    <div className="fr-mb-2w flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      {withPages.length > 1 ? <NotebookFilter items={items} /> : <div />}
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
