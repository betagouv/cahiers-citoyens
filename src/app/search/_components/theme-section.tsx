import { Suspense } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { formatNumber } from "@/lib/format";
import { firstHighlight } from "@/lib/page-search/highlight";
import { findThemePages } from "@/lib/page-search/theme-pages";
import { type ThemeSearch, themeHref } from "@/lib/search/theme";
import { HitList } from "./hit-list";
import { QuestionTracking } from "./question-tracking";
import { ThemeTags } from "./theme-tags";

// « 12 pages parlent de « santé » » : le premier mot cherché nomme le thème.
export function themeSummary(total: number, subject: string): string {
  if (total === 0) return `Aucune page publiée ne parle de « ${subject} »`;
  if (total === 1) return `1 page parle de « ${subject} »`;
  return `${formatNumber(total)} pages parlent de « ${subject} »`;
}

async function ThemeResults({ search }: { search: ThemeSearch }) {
  const { theme, pageIndex, question } = search;
  const { total, hits } = await findThemePages(theme, pageIndex);
  return (
    <section aria-labelledby="theme-title">
      <h2 id="theme-title" className={fr.cx("fr-h4")}>
        {themeSummary(total, theme.include[0])}
      </h2>
      {total > 0 && (
        <HitList
          hits={hits}
          total={total}
          pageIndex={pageIndex}
          keywordOf={(hit) => firstHighlight(hit.excerpt)}
          pageHref={(page) => themeHref(theme, page, question)}
        />
      )}
      <QuestionTracking question={question} hasResults={total > 0} />
    </section>
  );
}

// Toutes les pages d'un thème demandé en langage courant, sous les mots qui
// le définissent.
export function ThemeSection({ search }: { search: ThemeSearch }) {
  const { theme, question } = search;
  return (
    <div className="fr-mt-4w">
      <ThemeTags theme={theme} question={question} />
      {theme.include.length === 0 ? (
        <p>Ajoutez un mot cherché pour voir les pages qui en parlent.</p>
      ) : (
        <Suspense
          key={themeHref(theme, search.pageIndex)}
          fallback={<p role="status">Recherche des pages…</p>}
        >
          <ThemeResults search={search} />
        </Suspense>
      )}
    </div>
  );
}
