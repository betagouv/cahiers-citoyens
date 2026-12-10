import { Suspense } from "react";
import { Breadcrumb } from "@codegouvfr/react-dsfr/Breadcrumb";
import { SearchForm } from "@/app/_components/search-form";
import { parsePageSearch } from "@/lib/page-search/search-params";
import { findPassagePages } from "@/lib/search/passage-pages";
import { parseQuestion, searchNotebooks } from "@/lib/search/search";
import { EmptyQuestion } from "./empty-question";
import { Outcome } from "./outcome";
import { PageSearchSection } from "./page-search-section";

async function Results({ question }: { question: string }) {
  const outcome = await searchNotebooks(question);
  const pages =
    outcome.status === "found"
      ? await findPassagePages(question, outcome.passages)
      : [];
  return (
    <Outcome question={question} notices={outcome.notices} pages={pages} />
  );
}

export async function SearchSection({
  searchParams,
}: Pick<PageProps<"/search">, "searchParams">) {
  const params = await searchParams;
  const pageSearch = parsePageSearch(params);
  if (pageSearch !== undefined)
    return <PageSearchSection search={pageSearch} />;
  const question = parseQuestion(params.q);
  return (
    <div className="fr-container fr-py-6w">
      <Breadcrumb
        currentPageLabel="Rechercher"
        homeLinkProps={{ href: "/" }}
        segments={[]}
      />
      <h1>Rechercher dans les cahiers</h1>
      <SearchForm key={question} id="search-page" defaultValue={question} big />
      {question === "" ? (
        <EmptyQuestion />
      ) : (
        <div className="fr-mt-4w">
          <Suspense
            key={question}
            fallback={<p role="status">Recherche des passages…</p>}
          >
            <Results question={question} />
          </Suspense>
        </div>
      )}
    </div>
  );
}
