import { badRequest, queryParam } from "@/lib/page-search/cached-json";
import { exportFileName, exportText } from "@/lib/page-search/export-text";
import { findPlace } from "@/lib/page-search/find-place";
import { parseKeyword } from "@/lib/page-search/keyword";
import {
  listMunicipalityNotebooks,
  selectedNotebookId,
} from "@/lib/page-search/municipality-notebooks";
import { parsePlaceCodes } from "@/lib/page-search/place-codes";
import { listReaderPages } from "@/lib/page-search/reader-pages";

// Les pages d'une commune en texte brut, telles que les lit
// `/search?place=<code INSEE>` : bouton « Exporter » des résultats.
export async function GET(request: Request) {
  const codes = parsePlaceCodes(queryParam(request, "place"));
  if (codes?.kind !== "municipality") return badRequest("Commune invalide");
  const place = await findPlace(codes);
  if (place === undefined) {
    return new Response("Commune introuvable", { status: 404 });
  }
  const keyword = parseKeyword(queryParam(request, "q"));
  const notebooks = await listMunicipalityNotebooks(codes, keyword);
  const pages = await listReaderPages({
    place: codes,
    keyword,
    notebookId: selectedNotebookId(notebooks, queryParam(request, "notebook")),
  });
  const text = exportText({
    placeLabel: place.displayName,
    keyword,
    notebooks,
    pages,
  });
  return new Response(text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(codes.code)}"`,
      "Cache-Control": "no-store",
    },
  });
}
