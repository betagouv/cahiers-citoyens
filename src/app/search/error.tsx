"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { HomeSearchForm } from "@/app/_components/home-search-form";
import { SearchForm } from "@/app/_components/search-form";
import { parsePageSearch } from "@/lib/page-search/search-params";
import { SearchBanner } from "./_components/search-banner";
import { SearchFailure } from "./_components/search-failure";

// Ce que `SearchErrorBoundary` ne couvre pas : la base ne répond pas avant même
// les résultats (lieu, correction du mot-clé), ou la recherche par question
// échoue. Chaque formulaire est repris de l'URL, le lieu par son code.
export default function SearchError({
  retry,
  reset,
}: {
  retry: () => void;
  reset: () => void;
}) {
  const params = useSearchParams();
  const query = params.toString();
  const [failedQuery] = useState(query);
  // Next n'efface l'erreur qu'en changeant de chemin : une autre recherche,
  // lancée d'ici, resterait cachée derrière elle.
  useEffect(() => {
    if (query !== failedQuery) reset();
  }, [query, failedQuery, reset]);
  const search = parsePageSearch(Object.fromEntries(params));
  return (
    <>
      {search !== undefined && (
        <SearchBanner breadcrumb={{ segments: [], current: "Rechercher" }}>
          <HomeSearchForm
            key={query}
            id="search-pages"
            initialPlaceText={search.place}
            initialKeyword={search.keyword}
            initialSource={search.source}
            initialFilters={{ theme: search.theme, format: search.format }}
            initialExact={search.exact}
          />
        </SearchBanner>
      )}
      <div className="fr-container fr-pt-4w fr-pb-7w">
        {search === undefined && (
          <SearchForm
            key={query}
            id="search-page"
            defaultValue={params.get("q") ?? ""}
            big
          />
        )}
        <div className="fr-mt-4w">
          <SearchFailure onRetry={retry} />
        </div>
      </div>
    </>
  );
}
