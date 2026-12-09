import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notebookHref } from "@/lib/notebook-links";
import { notebookTitle } from "@/lib/notebook-place";
import { getNotebook } from "@/lib/notebooks";
import { parseReportTarget } from "@/lib/page-report/page-report";
import { ReportForm } from "./_components/report-form";

export const metadata: Metadata = { title: "Signaler une page" };

// Sans page désignée, sur un cahier non publié ou une page absente du
// cahier : comment signaler.
function ReportHelp() {
  return (
    <p>
      Pour signaler une transcription qui ne correspond pas à la page
      manuscrite, une image illisible ou un contenu qui ne devrait pas être
      publié, utilisez le bouton « Signaler » sous la page concernée, dans les
      résultats de recherche.
    </p>
  );
}

async function ReportSection({
  searchParams,
}: Pick<PageProps<"/report">, "searchParams">) {
  const { notebook, page } = await searchParams;
  const target = parseReportTarget(notebook, page);
  if (target === undefined) return <ReportHelp />;
  const found = await getNotebook(target.notebookId);
  if (!found?.pages.some(({ number }) => number === target.page)) {
    return <ReportHelp />;
  }
  return (
    <>
      <p>
        Page signalée :{" "}
        <Link href={notebookHref(target.notebookId, target.page)}>
          {notebookTitle(found.id, found)}, page {target.page}
        </Link>
      </p>
      <ReportForm target={target} />
    </>
  );
}

// Cible du bouton « Signaler » d'une page lue dans la recherche :
// `/report?notebook=<id>&page=<n>`.
export default function Page({ searchParams }: PageProps<"/report">) {
  return (
    <div className="fr-container fr-py-8w">
      <h1>Signaler une page</h1>
      <Suspense fallback={<p>Chargement…</p>}>
        <ReportSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
