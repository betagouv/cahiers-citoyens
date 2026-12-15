"use client";

import { useEffect } from "react";
import { pageTracker, readPage } from "@/lib/audience/browser-tracker";
import type { SearchReport } from "@/lib/audience/search-report";

// Transmet au suivi de l'onglet ce que le serveur dit d'une recherche. Next
// garde les pages visitées en mémoire et relance l'effet au retour arrière :
// le suivi compte alors une page vue, pas une nouvelle recherche.
export function TrackSearch({ report }: { report: SearchReport }) {
  useEffect(() => {
    pageTracker().reportSearch(readPage(), report);
  }, [report]);
  return null;
}
