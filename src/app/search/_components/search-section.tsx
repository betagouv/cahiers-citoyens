import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumb } from "@codegouvfr/react-dsfr/Breadcrumb";
import { SearchForm } from "@/app/_components/search-form";
import { parsePageSearch } from "@/lib/page-search/search-params";
import { classifyRequest } from "@/lib/search/classify";
import { findPassagePages } from "@/lib/search/passage-pages";
import { parseQuestion, searchNotebooks } from "@/lib/search/search";
import {
  type ThemeSearch,
  parseThemeParams,
  themeHref,
} from "@/lib/search/theme";
import { EmptyQuestion } from "./empty-question";
import { Outcome } from "./outcome";
import { PageSearchSection } from "./page-search-section";
import { QuestionTracking } from "./question-tracking";
import { ThemeSection } from "./theme-section";

// Une demande de thème part vers sa liste complète, décrite par l'URL ; sous
// Suspense, Next fait cette redirection côté navigateur.
async function Results({ question }: { question: string }) {
  const intent = await classifyRequest(question);
  if (intent.kind === "theme") redirect(themeHref(intent.theme, 1, question));
  const outcome = await searchNotebooks(question);
  const pages =
    outcome.status === "found"
      ? await findPassagePages(question, outcome.passages)
      : [];
  return (
    <>
      <Outcome question={question} notices={outcome.notices} pages={pages} />
      <QuestionTracking question={question} hasResults={pages.length > 0} />
    </>
  );
}

function QuestionResults({ question }: { question: string }) {
  if (question === "") return <EmptyQuestion />;
  return (
    <div className="fr-mt-4w">
      <Suspense
        key={question}
        fallback={<p role="status">Recherche des passages…</p>}
      >
        <Results question={question} />
      </Suspense>
    </div>
  );
}

function QuestionSection({
  question,
  theme,
}: {
  question: string;
  theme: ThemeSearch | undefined;
}) {
  return (
    <div className="fr-container fr-py-6w">
      <Breadcrumb
        currentPageLabel="Rechercher"
        homeLinkProps={{ href: "/" }}
        segments={[]}
      />
      <h1>Rechercher dans les cahiers</h1>
      <SearchForm key={question} id="search-page" defaultValue={question} big />
      {theme === undefined ? (
        <QuestionResults question={question} />
      ) : (
        <ThemeSection search={theme} />
      )}
    </div>
  );
}

// `in` (thème) passe avant `place` (lieu et mot-clé), puis `q` seul : une
// demande en langage courant, question ou thème selon Albert.
export async function SearchSection({
  searchParams,
}: Pick<PageProps<"/search">, "searchParams">) {
  const params = await searchParams;
  const theme = parseThemeParams(params);
  if (theme !== undefined) {
    return <QuestionSection question={theme.question} theme={theme} />;
  }
  const pageSearch = parsePageSearch(params);
  if (pageSearch !== undefined)
    return <PageSearchSection search={pageSearch} />;
  return (
    <QuestionSection question={parseQuestion(params.q)} theme={undefined} />
  );
}
