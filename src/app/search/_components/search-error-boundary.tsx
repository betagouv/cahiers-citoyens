"use client";

import { type ErrorInfo, catchError } from "next/error";
import { SearchFailure } from "./search-failure";

function Failure(_props: object, { retry }: ErrorInfo) {
  return <SearchFailure onRetry={retry} />;
}

// Autour des seuls résultats : le formulaire et les filtres restent affichés.
// Next n'efface l'erreur qu'en changeant de chemin, et `/search` ne change que
// ses paramètres : lui donner une clé propre à la recherche.
export const SearchErrorBoundary = catchError(Failure);
