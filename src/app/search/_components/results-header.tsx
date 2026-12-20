import { fr } from "@codegouvfr/react-dsfr";
import type { TypedKeyword } from "@/lib/page-search/search-params";
import { ShareButton } from "./share-button";

function exportHref(placeCode: string, { keyword, exact }: TypedKeyword) {
  const params = new URLSearchParams({ place: placeCode });
  if (keyword !== "") params.set("q", keyword);
  if (keyword !== "" && exact) params.set("exact", "1");
  return `/search/export?${params}`;
}

// « Votre recherche : Palise (25870) », « Votre recherche : « retraite » à
// Palise (25870) », « Votre recherche : « retraite » ».
export function searchHeading(
  placeName: string | undefined,
  keyword: string,
): string {
  const parts = [
    ...(keyword === "" ? [] : [`« ${keyword} »`]),
    ...(placeName === undefined ? [] : [placeName]),
  ];
  return `Votre recherche : ${parts.join(" à ")}`;
}

// Le titre des résultats, avec « Partager » et, pour les pages des cahiers
// d'un lieu, « Exporter » à sa droite.
export function ResultsHeader({
  title,
  exportedPlace,
  typed,
}: {
  title: string;
  // Le lieu dont exporter les pages ; vide quand il n'y a rien à exporter :
  // aucun lieu, ou aucune page des cahiers dans la source affichée.
  exportedPlace: string;
  typed: TypedKeyword;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h1 id="results-title" className={fr.cx("fr-h3", "fr-mb-0")}>
        {title}
      </h1>
      <div className="flex gap-2">
        <ShareButton title={title} />
        {exportedPlace !== "" && (
          <a
            href={exportHref(exportedPlace, typed)}
            className={fr.cx(
              "fr-btn",
              "fr-btn--tertiary",
              "fr-btn--icon-right",
              "fr-icon-arrow-down-s-line",
            )}
            rel="nofollow"
            download
          >
            Exporter
            <span className={fr.cx("fr-sr-only")}>
              {" "}
              les pages en texte brut (.txt)
            </span>
          </a>
        )}
      </div>
    </div>
  );
}
