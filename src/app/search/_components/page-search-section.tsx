import { type ReactNode, Suspense } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { HomeSearchForm } from "@/app/_components/home-search-form";
import type {
  PlaceResolution,
  ResolvedPlace,
} from "@/lib/page-search/find-place";
import { formatPlaceCodes } from "@/lib/page-search/place-codes";
import type { SelectedPlace } from "@/lib/page-search/place-label";
import { searchBreadcrumb } from "@/lib/page-search/search-breadcrumb";
import { type PageSearch, hasCriteria } from "@/lib/page-search/search-params";
import { searchedKeyword } from "@/lib/page-search/searched-keyword";
import { CorrectionNotice } from "./correction-notice";
import { resolvePlaceForRequest } from "./resolve-place";
import { ResultDetail } from "./result-detail";
import { Results } from "./results";
import { SearchBanner } from "./search-banner";
import { SearchErrorBoundary } from "./search-error-boundary";
import { SearchTracking } from "./search-tracking";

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
function NothingSearched({ resolution }: { resolution: PlaceResolution }) {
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
          cahiers et les contributions qui y correspondent.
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
// puis la liste des résultats.
export async function PageSearchSection({ search }: { search: PageSearch }) {
  const [resolution, keyword] = await Promise.all([
    resolvePlaceForRequest(search.place),
    searchedKeyword(search.keyword, search.exact),
  ]);
  const place = resolution.status === "found" ? resolution.place : undefined;
  const searching = resolution.status !== "unknown" && hasCriteria(search);
  // Le lieu reconnu passe par son code dans les liens, comme ailleurs.
  const linkedSearch =
    place === undefined
      ? search
      : { ...search, place: formatPlaceCodes(place.codes) };
  const searchKey = `${search.place}|${search.keyword}|${search.source}|${search.exact}`;
  return (
    <>
      <SearchBanner breadcrumb={searchBreadcrumb(place)}>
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
          initialExact={search.exact}
          size="medium"
        />
      </SearchBanner>
      <div className="fr-container fr-pt-4w fr-pb-7w">
        {!searching && <NothingSearched resolution={resolution} />}
        {searching && keyword !== search.keyword && (
          <CorrectionNotice search={search} correction={keyword} />
        )}
        {searching && (
          <ResultsRegion
            key={`${searchKey}|${search.perPage}|${search.pageIndex}|${search.result}`}
          >
            {search.result === undefined ? (
              <Results place={place} search={linkedSearch} keyword={keyword} />
            ) : (
              <ResultDetail
                place={place}
                search={linkedSearch}
                keyword={keyword}
                rank={search.result}
              />
            )}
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
