import { Suspense } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { HomeSearchForm } from "@/app/_components/home-search-form";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import { listMunicipalityNotebooks } from "@/lib/page-search/municipality-notebooks";
import { formatPlaceCodes } from "@/lib/page-search/place-codes";
import {
  type DepartmentCrumb,
  searchBreadcrumb,
} from "@/lib/page-search/search-breadcrumb";
import type { PageSearch } from "@/lib/page-search/search-params";
import { MunicipalityResults } from "./municipality-results";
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
  const [first] = await listMunicipalityNotebooks(place.codes, keyword);
  if (
    first === undefined ||
    first.departmentName === null ||
    first.departmentCode === null
  ) {
    return undefined;
  }
  return { name: first.departmentName, code: first.departmentCode };
}

function Results({
  place,
  search,
}: {
  place: ResolvedPlace | undefined;
  search: PageSearch;
}) {
  if (place?.codes.kind === "municipality") {
    return (
      <MunicipalityResults
        place={place}
        codes={place.codes}
        keyword={search.keyword}
        pageIndex={search.pageIndex}
        notebookId={search.notebookId}
        display={search.display}
      />
    );
  }
  return (
    <PageResults
      place={place}
      keyword={search.keyword}
      pageIndex={search.pageIndex}
    />
  );
}

// Recherche par lieu et mot-clé : le bandeau et son formulaire prérempli,
// puis les pages, une par écran pour une commune, en liste sinon.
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
          key={`${search.place}|${search.keyword}`}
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
            key={`${search.place}|${search.keyword}|${search.notebookId}|${search.display}|${search.pageIndex}`}
            fallback={<p role="status">Recherche des pages…</p>}
          >
            <Results place={place} search={search} />
          </Suspense>
        )}
      </div>
    </>
  );
}
