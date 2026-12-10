import { badRequest, queryParam } from "@/lib/page-search/cached-json";
import { exportFileName, exportText } from "@/lib/page-search/export-text";
import { findPlace } from "@/lib/page-search/find-place";
import { parseKeyword } from "@/lib/page-search/keyword";
import {
  listPlaceNotebooks,
  selectedNotebookId,
} from "@/lib/page-search/place-notebooks";
import {
  formatPlaceCodes,
  parsePlaceCodes,
} from "@/lib/page-search/place-codes";
import { listReaderPages } from "@/lib/page-search/reader-pages";

// Les pages d'une commune ou d'un département en texte brut, telles que les
// lit `/search?place=<code>` : bouton « Exporter » des résultats.
export async function GET(request: Request) {
  const codes = parsePlaceCodes(queryParam(request, "place"));
  if (codes === undefined) return badRequest("Lieu invalide");
  const place = await findPlace(codes);
  if (place === undefined) {
    return new Response("Lieu introuvable", { status: 404 });
  }
  const keyword = parseKeyword(queryParam(request, "q"));
  const notebooks = await listPlaceNotebooks(codes, keyword);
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
      "Content-Disposition": `attachment; filename="${exportFileName(formatPlaceCodes(codes))}"`,
      "Cache-Control": "no-store",
    },
  });
}
