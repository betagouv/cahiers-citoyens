"use client";

import { useRouter } from "next/navigation";
import { fr } from "@codegouvfr/react-dsfr";
import type { ResultsPerPage } from "@/lib/page-search/search-params";

// Le nombre de résultats par écran. Un choix recharge la liste, depuis le
// premier écran ; l'aide le dit aux lecteurs d'écran.
export function PerPageSelect({
  current,
  hrefs,
}: {
  current: ResultsPerPage;
  hrefs: readonly { perPage: ResultsPerPage; href: string }[];
}) {
  const router = useRouter();
  return (
    <div className={`${fr.cx("fr-select-group", "fr-mb-0")} md:w-[13.5625rem]`}>
      <label className={fr.cx("fr-label", "fr-sr-only")} htmlFor="per-page">
        Résultats par page
        <span className={fr.cx("fr-hint-text")}>
          Changer ce nombre recharge la liste.
        </span>
      </label>
      <select
        id="per-page"
        className={fr.cx("fr-select", "fr-mt-0")}
        value={current}
        onChange={(event) => {
          const chosen = hrefs.find(
            ({ perPage }) => String(perPage) === event.target.value,
          );
          if (chosen !== undefined) router.push(chosen.href);
        }}
      >
        {hrefs.map(({ perPage }) => (
          <option key={perPage} value={perPage}>
            {perPage} résultats par page
          </option>
        ))}
      </select>
    </div>
  );
}
