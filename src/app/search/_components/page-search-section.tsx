import { type ReactNode, Suspense } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { HomeSearchForm } from "@/app/_components/home-search-form";
import type {
  PlaceResolution,
  ResolvedPlace,
} from "@/lib/page-search/find-place";
import { listPlaceNotebooks } from "@/lib/page-search/place-notebooks";
import { formatPlaceCodes } from "@/lib/page-search/place-codes";
import type { SelectedPlace } from "@/lib/page-search/place-label";
import {
  type DepartmentCrumb,
  searchBreadcrumb,
} from "@/lib/page-search/search-breadcrumb";
import { type PageSearch, hasCriteria } from "@/lib/page-search/search-params";
import type { SearchSource } from "@/lib/page-search/search-source";
import { searchedKeyword } from "@/lib/page-search/searched-keyword";
import { activeFilters } from "@/lib/page-search/active-filters";
import { ActiveFilters } from "./active-filters";
import { CorrectionNotice } from "./correction-notice";
import { RemovedFiltersNotice } from "./removed-filters-notice";
import { resolvePlaceForRequest } from "./resolve-place";
import { Results } from "./results";
import { SearchBanner } from "./search-banner";
import { SearchErrorBoundary } from "./search-error-boundary";
import { SearchTracking } from "./search-tracking";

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

// Rien à chercher : un lieu inconnu, ou aucun critère.
function NothingSearched({
  resolution,
  source,
}: {
  resolution: PlaceResolution;
  source: SearchSource;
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
          {source === "debate"
            ? "Saisissez un lieu ou un mot-clé, ou choisissez un thème ou un format, pour voir les contributions qui y correspondent."
            : "Saisissez un lieu, un mot-clé, ou les deux, pour voir les pages des cahiers qui y correspondent."}
        </p>
      )}
    </>
  );
}

// Les résultats en flux. Une erreur les remplace sans toucher au formulaire, et
// « Réessayer » rend le focus à cette région. À clé par recherche : l'état
// d'erreur ne s'efface pas tant que la page reste `/search`.
function ResultsRegion({ children }: { children: ReactNode }) {
  return (
    <div role="region" aria-label="Résultats de la recherche" tabIndex={-1}>
      <SearchErrorBoundary>
        <Suspense fallback={<p role="status">Recherche en cours…</p>}>
          {children}
        </Suspense>
      </SearchErrorBoundary>
    </div>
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
  const searching = resolution.status !== "unknown" && hasCriteria(search);
  // Le lieu reconnu passe par son code dans les liens, comme ailleurs.
  const linkedSearch =
    place === undefined
      ? search
      : { ...search, place: formatPlaceCodes(place.codes) };
  const filters = activeFilters(linkedSearch, place?.label ?? search.place);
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
        {!searching && (
          <NothingSearched resolution={resolution} source={search.source} />
        )}
        {searching && keyword !== search.keyword && (
          <CorrectionNotice search={search} correction={keyword} />
        )}
        {searching && (
          <ResultsRegion
            key={`${searchKey}|${search.notebookId}|${search.display}|${search.pageIndex}`}
          >
            <Results place={place} search={linkedSearch} keyword={keyword} />
          </ResultsRegion>
        )}
        <SearchTracking
          resolution={resolution}
          search={linkedSearch}
          keyword={keyword}
        />
      </div>
    </>
  );
}
