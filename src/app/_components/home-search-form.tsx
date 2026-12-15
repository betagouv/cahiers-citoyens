import Form from "next/form";
import type { DebateFilters } from "@/lib/debate-search/debate-filters";
import type { SelectedPlace } from "@/lib/page-search/place-label";
import type { SearchSource } from "@/lib/page-search/search-source";
import { PlaceKeywordFields } from "./place-keyword/place-keyword-fields";

interface HomeSearchFormProps {
  id?: string;
  initialPlace?: SelectedPlace | null;
  initialPlaceText?: string;
  initialKeyword?: string;
  initialSource?: SearchSource;
  // Sous-filtres du Grand Débat, montrés quand il est la source.
  initialFilters?: DebateFilters;
  initialExact?: boolean;
}

// Un vrai formulaire GET vers `/search` : sans JavaScript, il envoie le lieu
// saisi et le mot-clé ; avec, il propose lieux et mots et compte les pages.
// `place` part toujours, même vide : c'est ce qui distingue cette recherche de
// la question posée par la barre de recherche (`?q=` seul).
export function HomeSearchForm({
  id = "place-keyword",
  initialPlace = null,
  initialPlaceText = "",
  initialKeyword = "",
  initialSource = "all",
  initialFilters = {},
  initialExact = false,
}: HomeSearchFormProps) {
  return (
    <Form
      action="/search"
      role="search"
      aria-label="Rechercher par lieu et mot-clé"
      className="grid grid-cols-1 items-end gap-4 md:grid-cols-2 xl:flex xl:flex-row xl:flex-wrap"
    >
      <PlaceKeywordFields
        id={id}
        initialPlace={initialPlace}
        initialPlaceText={initialPlaceText}
        initialKeyword={initialKeyword}
        initialSource={initialSource}
        initialFilters={initialFilters}
        initialExact={initialExact}
      />
    </Form>
  );
}
