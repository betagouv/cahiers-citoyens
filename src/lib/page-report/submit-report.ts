import type { Throttle } from "@/lib/delivery-notify/throttle";
import { errorMessage } from "@/ingestion/error-message";
import { notebookHref } from "@/lib/notebook-links";
import type { ImageContentType } from "@/ingestion/notebook";
import {
  type PageReport,
  type ReportMessage,
  type ReportTarget,
  formatReportMessage,
  parsePageReport,
} from "./page-report";
import type { ReportImage } from "./report-image";

export type ReportState =
  | { status: "idle" }
  | { status: "sent" }
  | { status: "invalid" }
  | { status: "busy" }
  | { status: "failed" };

// L'image de la page, déjà déposée sur le serveur Matrix.
export interface UploadedImage {
  image: ReportImage;
  filename: string;
  // `mxc://…`
  url: string;
}

// La page visée, et la ligne de `reports` quand elle a pu être enregistrée.
export interface ReportKey extends ReportTarget {
  reportId?: string;
}

export interface ReportStore {
  // Renvoie l'identifiant du signalement enregistré, ouvert.
  insert: (report: PageReport) => Promise<string>;
  setEventId: (reportId: string, eventId: string) => Promise<void>;
}

export interface ReportTchap {
  uploadImage: (image: ReportImage, filename: string) => Promise<string>;
  // Un seul message : l'image de la page, le signalement en légende. Sans
  // image, le signalement seul. La page visée et le signalement partent
  // avec, pour que l'assistant les retrouve. Renvoie l'identifiant du
  // message posté.
  send: (
    message: ReportMessage,
    key: ReportKey,
    image: UploadedImage | undefined,
  ) => Promise<string>;
  // Les boutons « Masquer la page » et « Laisser en ligne », en réactions au
  // signalement.
  addButtons: (eventId: string) => Promise<void>;
}

const IMAGE_EXTENSIONS: Record<ImageContentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
};

export interface SubmitReportDeps {
  notebookExists: (id: string) => Promise<boolean>;
  throttle: Throttle;
  now: () => number;
  // `https://hôte` de la requête, pour donner au modérateur un lien complet.
  origin: string;
  store: ReportStore;
  // Absent : `TCHAP_*` non configurées, le signalement n'est que journalisé.
  tchap: ReportTchap | undefined;
  loadImage: (
    notebookId: string,
    page: number,
  ) => Promise<ReportImage | undefined>;
  log: (line: string) => void;
}

// Un signalement valide, sur un cahier publié, part dans le salon Tchap.
// Le formulaire est public : un signalement au plus par intervalle et par
// processus, pour qu'un robot ne noie pas le salon.
export async function submitReport(
  formData: FormData,
  deps: SubmitReportDeps,
): Promise<ReportState> {
  const report = parsePageReport(formData);
  if (report === undefined) return { status: "invalid" };
  if (!(await deps.notebookExists(report.notebookId))) {
    return { status: "invalid" };
  }
  if (!deps.throttle.tryStart(deps.now())) return { status: "busy" };
  const pageUrl = `${deps.origin}${notebookHref(report.notebookId, report.page)}`;
  const message = formatReportMessage(report, pageUrl);
  const { tchap } = deps;
  if (tchap === undefined) {
    deps.log(JSON.stringify({ event: "report.unsent", report }));
    return { status: "failed" };
  }
  const reportId = await storeReport(report, deps);
  const image = await uploadReportImage(report, tchap, deps);
  const key = { notebookId: report.notebookId, page: report.page };
  let eventId: string;
  try {
    eventId = await tchap.send(
      message,
      reportId === undefined ? key : { ...key, reportId },
      image,
    );
  } catch (error) {
    deps.log(
      JSON.stringify({ event: "report.failed", error: errorMessage(error) }),
    );
    return { status: "failed" };
  }
  if (reportId !== undefined) {
    await bestEffort(
      () => deps.store.setEventId(reportId, eventId),
      "report.store-failed",
      deps,
    );
  }
  await bestEffort(
    () => tchap.addButtons(eventId),
    "report.button-failed",
    deps,
  );
  return { status: "sent" };
}

// Sans la base, le signalement part quand même dans Tchap, sans identifiant :
// les modérateurs le traitent comme avant, sans statut.
async function storeReport(
  report: PageReport,
  { store, log }: SubmitReportDeps,
): Promise<string | undefined> {
  try {
    return await store.insert(report);
  } catch (error) {
    log(
      JSON.stringify({
        event: "report.store-failed",
        error: errorMessage(error),
      }),
    );
    return undefined;
  }
}

// Sans bouton, un modérateur masque encore la page en mentionnant
// l'assistant dans le fil ; sans identifiant de message, le statut reste
// juste en base. L'échec est journalisé, le signalement transmis.
async function bestEffort(
  task: () => Promise<void>,
  event: "report.store-failed" | "report.button-failed",
  { log }: SubmitReportDeps,
): Promise<void> {
  try {
    await task();
  } catch (error) {
    log(JSON.stringify({ event, error: errorMessage(error) }));
  }
}

// L'image aide le modérateur sans être indispensable : son échec est
// journalisé, le signalement part sans elle.
async function uploadReportImage(
  { notebookId, page }: PageReport,
  tchap: ReportTchap,
  { loadImage, log }: SubmitReportDeps,
): Promise<UploadedImage | undefined> {
  try {
    const image = await loadImage(notebookId, page);
    if (image === undefined) {
      log(JSON.stringify({ event: "report.image-failed", reason: "missing" }));
      return undefined;
    }
    const extension = IMAGE_EXTENSIONS[image.contentType];
    const filename = `${notebookId}-page-${page}.${extension}`;
    return { image, filename, url: await tchap.uploadImage(image, filename) };
  } catch (error) {
    log(
      JSON.stringify({
        event: "report.image-failed",
        error: errorMessage(error),
      }),
    );
    return undefined;
  }
}
