import { Suspense } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { HomeSearchForm } from "@/app/_components/home-search-form";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import { listPlaceNotebooks } from "@/lib/page-search/place-notebooks";
import { formatPlaceCodes } from "@/lib/page-search/place-codes";
import {
  type DepartmentCrumb,
  searchBreadcrumb,
} from "@/lib/page-search/search-breadcrumb";
import type { PageSearch } from "@/lib/page-search/search-params";
import { onlyInDebate } from "@/lib/debate-search/only-in-debate";
import { DebatePreview, DebateResults } from "./debate-results";
import { PlaceResults } from "./place-results";
import { PageResults } from "./page-results";
import { resolvePlaceForRequest } from "./resolve-place";
import { SearchBanner } from "./search-banner";

// Le département d'une commune, lu sur ses cahiers : le maillon du fil
// d'Ariane entre l'accueil et la commune.
async function municipalityDepartment(
  place: ResolvedPlace | undefined,
  keyword: string,
): Promise<DepartmentCrumb | undefined> {
  if (place?.codes.kind !== "municipality") return undefined;
  const [first] = await listPlaceNotebooks(place.codes, keyword);
  if (
    first === undefined ||
    first.departmentName === null ||
    first.departmentCode === null
  ) {
    return undefined;
  }
  return { name: first.departmentName, code: first.departmentCode };
}

// Sous le titre des contributions, quand aucune page ne contient le mot.
function notebooksNotice(keyword: string, placeLabel: string | undefined) {
  const where = placeLabel === undefined ? "" : ` de ${placeLabel}`;
  return `Aucune page des cahiers publiés${where} ne contient « ${keyword} ».`;
}

async function Results({
  place,
  search,
}: {
  place: ResolvedPlace | undefined;
  search: PageSearch;
}) {
  const debateFirst =
    search.source === "all" &&
    (await onlyInDebate(place?.codes, search.keyword));
  if (search.source === "debate" || debateFirst) {
    return (
      <DebateResults
        place={place}
        keyword={search.keyword}
        pageIndex={search.pageIndex}
        notice={
          debateFirst
            ? notebooksNotice(search.keyword, place?.displayName)
            : undefined
        }
      />
    );
  }
  return (
    <>
      {place === undefined ? (
        <PageResults
          place={place}
          keyword={search.keyword}
          pageIndex={search.pageIndex}
          source={search.source}
        />
      ) : (
        <PlaceResults
          place={place}
          keyword={search.keyword}
          pageIndex={search.pageIndex}
          notebookId={search.notebookId}
          display={search.display}
          source={search.source}
        />
      )}
      {search.source === "all" && (
        <DebatePreview place={place} keyword={search.keyword} />
      )}
    </>
  );
}

// Recherche par lieu et mot-clé : le bandeau et son formulaire prérempli,
// puis les pages d'un lieu dans le lecteur, en liste sans lieu.
export async function PageSearchSection({ search }: { search: PageSearch }) {
  const resolution = await resolvePlaceForRequest(search.place);
  const place = resolution.status === "found" ? resolution.place : undefined;
  const department = await municipalityDepartment(place, search.keyword);
  const searching =
    place !== undefined ||
    (resolution.status === "none" && search.keyword !== "");
  return (
    <>
      <SearchBanner breadcrumb={searchBreadcrumb(place, department)}>
        {/* Next garde la page en mémoire d'une navigation à l'autre : sans clé
            propre à la recherche, les champs gardent les valeurs de la visite
            précédente au lieu de celles de l'URL. */}
        <HomeSearchForm
          key={`${search.place}|${search.keyword}|${search.source}`}
          id="search-pages"
          initialPlace={
            place === undefined
              ? null
              : {
                  code: formatPlaceCodes(place.codes),
                  label: place.label,
                  pageCount: place.pageCount,
                }
          }
          initialPlaceText={search.place}
          initialKeyword={search.keyword}
          initialSource={search.source}
        />
      </SearchBanner>
      <div className="fr-container fr-pt-4w fr-pb-7w">
        {!searching && (
          <h1 className={fr.cx("fr-h3")}>Rechercher dans les cahiers</h1>
        )}
        {resolution.status === "unknown" && (
          <p>
            Aucun lieu ne correspond à « {resolution.input} ». Vérifiez son
            orthographe, ou saisissez son code postal ou son département.
          </p>
        )}
        {resolution.status === "none" && search.keyword === "" && (
          <p>
            Saisissez un lieu, un mot-clé, ou les deux, pour voir les pages des
            cahiers qui y correspondent.
          </p>
        )}
        {searching && (
          <Suspense
            key={`${search.place}|${search.keyword}|${search.source}|${search.notebookId}|${search.display}|${search.pageIndex}`}
            fallback={<p role="status">Recherche en cours…</p>}
          >
            <Results place={place} search={search} />
          </Suspense>
        )}
      </div>
    </>
  );
}
