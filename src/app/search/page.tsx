import type { Metadata } from "next";
import { Suspense } from "react";
import { parsePageSearch } from "@/lib/page-search/search-params";
import { pageSearchMetadata } from "./_components/page-search-metadata";
import { SearchSection } from "./_components/search-section";

export async function generateMetadata({
  searchParams,
}: PageProps<"/search">): Promise<Metadata> {
  const pageSearch = parsePageSearch(await searchParams);
  return pageSearch === undefined
    ? { title: "Rechercher" }
    : pageSearchMetadata(pageSearch);
}

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    // L'enveloppe statique ne sait pas encore quelle recherche afficher : ni
    // le bandeau par lieu ni la barre de la question, pour n'en faire
    // clignoter aucun.
    <Suspense
      fallback={
        <p className="fr-container fr-py-6w">Chargement de la recherche…</p>
      }
    >
      <SearchSection searchParams={searchParams} />
    </Suspense>
  );
}
