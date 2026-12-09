import type { ImageContentType } from "@/ingestion/notebook";
import type { Notebook } from "@/lib/notebooks";
import type { PageImage, PageImageTarget } from "@/lib/page-image";
import type { StoredObject } from "@/lib/s3-storage";

export interface ReportImage {
  bytes: Uint8Array<ArrayBuffer>;
  contentType: ImageContentType;
  width: number;
  height: number;
}

export interface LoadReportImageDeps {
  getNotebook: (id: string) => Promise<Notebook | undefined>;
  getPageImage: (
    id: string,
    target: PageImageTarget,
  ) => Promise<PageImage | undefined>;
  openObject: (
    key: string,
    signal: AbortSignal,
  ) => Promise<StoredObject | undefined>;
}

// L'image en ligne de la page signalée, lue en entier pour être déposée sur
// Tchap. `undefined` si le cahier, sa version en ligne, la page ou l'objet
// manquent.
export async function loadReportImage(
  notebookId: string,
  page: number,
  deps: LoadReportImageDeps,
): Promise<ReportImage | undefined> {
  const notebook = await deps.getNotebook(notebookId);
  if (notebook === undefined || notebook.onlineVersion === null) {
    return undefined;
  }
  const version = notebook.onlineVersion;
  const content = notebook.pages.find(({ number }) => number === page);
  if (content === undefined) return undefined;
  const image = await deps.getPageImage(notebookId, { page, version });
  if (image === undefined) return undefined;
  const object = await deps.openObject(image.key, AbortSignal.timeout(10_000));
  if (object === undefined) return undefined;
  const bytes = new Uint8Array(await new Response(object.body).arrayBuffer());
  return {
    bytes,
    contentType: image.contentType,
    width: content.width,
    height: content.height,
  };
}
