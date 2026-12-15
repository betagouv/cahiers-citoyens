import { Suspense } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { HomeSearchForm } from "@/app/_components/home-search-form";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import { listPlaceNotebooks } from "@/lib/page-search/place-notebooks";
import { formatPlaceCodes } from "@/lib/page-search/place-codes";
import type { SelectedPlace } from "@/lib/page-search/place-label";
import {
  type DepartmentCrumb,
  searchBreadcrumb,
} from "@/lib/page-search/search-breadcrumb";
import type { PageSearch } from "@/lib/page-search/search-params";
import { searchedKeyword } from "@/lib/page-search/searched-keyword";
import { onlyInDebate } from "@/lib/debate-search/only-in-debate";
import { activeFilters } from "@/lib/page-search/active-filters";
import { ActiveFilters } from "./active-filters";
import { CorrectionNotice } from "./correction-notice";
import { DebatePreview, DebateResults } from "./debate-results";
import { PlaceResults } from "./place-results";
import { PageResults } from "./page-results";
import { RemovedFiltersNotice } from "./removed-filters-notice";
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

// Le lieu reconnu, tel que le formulaire le préremplit.
function selectedPlace(place: ResolvedPlace | undefined): SelectedPlace | null {
  if (place === undefined) return null;
  return {
    code: formatPlaceCodes(place.codes),
    label: place.label,
    pageCount: place.pageCount,
  };
}

// Sous le titre des contributions, quand aucune page ne contient le mot.
function notebooksNotice(keyword: string, placeLabel: string | undefined) {
  const where = placeLabel === undefined ? "" : ` de ${placeLabel}`;
  return `Aucune page des cahiers publiés${where} ne contient « ${keyword} ».`;
}

async function Results({
  place,
  search,
  keyword,
}: {
  place: ResolvedPlace | undefined;
  search: PageSearch;
  // Le mot cherché : la saisie de `search`, ou sa correction.
  keyword: string;
}) {
  const typed = { keyword: search.keyword, exact: search.exact };
  const debateFirst =
    search.source === "all" && (await onlyInDebate(place?.codes, keyword));
  if (search.source === "debate" || debateFirst) {
    return (
      <DebateResults
        place={place}
        keyword={keyword}
        typed={typed}
        filters={{ theme: search.theme, format: search.format }}
        pageIndex={search.pageIndex}
        notice={
          debateFirst ? notebooksNotice(keyword, place?.displayName) : undefined
        }
      />
    );
  }
  return (
    <>
      {place === undefined ? (
        <PageResults
          place={place}
          keyword={keyword}
          typed={typed}
          pageIndex={search.pageIndex}
          source={search.source}
        />
      ) : (
        <PlaceResults
          place={place}
          keyword={keyword}
          typed={typed}
          pageIndex={search.pageIndex}
          notebookId={search.notebookId}
          display={search.display}
          source={search.source}
        />
      )}
      {search.source === "all" && (
        <DebatePreview place={place} keyword={keyword} typed={typed} />
      )}
    </>
  );
}

// Rien à chercher : un lieu inconnu, ou ni lieu ni mot-clé.
function NothingSearched({
  resolution,
}: {
  resolution: Awaited<ReturnType<typeof resolvePlaceForRequest>>;
}) {
  return (
    <>
      <h1 className={fr.cx("fr-h3")}>Rechercher dans les cahiers</h1>
      {resolution.status === "unknown" ? (
        <p>
          Aucun lieu ne correspond à « {resolution.input} ». Vérifiez son
          orthographe, ou saisissez son code postal ou son département.
        </p>
      ) : (
        <p>
          Saisissez un lieu, un mot-clé, ou les deux, pour voir les pages des
          cahiers qui y correspondent.
        </p>
      )}
    </>
  );
}

// Recherche par lieu et mot-clé : le bandeau et son formulaire prérempli,
// puis les pages d'un lieu dans le lecteur, en liste sans lieu.
export async function PageSearchSection({ search }: { search: PageSearch }) {
  const [resolution, keyword] = await Promise.all([
    resolvePlaceForRequest(search.place),
    searchedKeyword(search.keyword, search.exact),
  ]);
  const place = resolution.status === "found" ? resolution.place : undefined;
  const department = await municipalityDepartment(place, keyword);
  const searching =
    place !== undefined ||
    (resolution.status === "none" && search.keyword !== "");
  // Le lieu reconnu passe par son code dans les liens, comme ailleurs.
  const filters =
    place === undefined
      ? activeFilters(search, search.place)
      : activeFilters(
          { ...search, place: formatPlaceCodes(place.codes) },
          place.label,
        );
  const searchKey = `${search.place}|${search.keyword}|${search.source}|${search.exact}|${search.theme}|${search.format}`;
  return (
    <>
      <SearchBanner breadcrumb={searchBreadcrumb(place, department)}>
        {/* Next garde la page en mémoire d'une navigation à l'autre : sans clé
            propre à la recherche, les champs gardent les valeurs de la visite
            précédente au lieu de celles de l'URL. */}
        <HomeSearchForm
          key={searchKey}
          id="search-pages"
          initialPlace={selectedPlace(place)}
          initialPlaceText={search.place}
          initialKeyword={search.keyword}
          initialSource={search.source}
          initialFilters={{ theme: search.theme, format: search.format }}
          initialExact={search.exact}
        />
      </SearchBanner>
      <div className="fr-container fr-pt-4w fr-pb-7w">
        <RemovedFiltersNotice shown={search.filtersRemoved === true} />
        <ActiveFilters filters={filters} />
        {!searching && <NothingSearched resolution={resolution} />}
        {searching && keyword !== search.keyword && (
          <CorrectionNotice search={search} correction={keyword} />
        )}
        {searching && (
          <Suspense
            key={`${searchKey}|${search.notebookId}|${search.display}|${search.pageIndex}`}
            fallback={<p role="status">Recherche en cours…</p>}
          >
            <Results place={place} search={search} keyword={keyword} />
          </Suspense>
        )}
      </div>
    </>
  );
}
