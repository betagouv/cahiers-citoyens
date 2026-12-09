import type { Throttle } from "@/lib/delivery-notify/throttle";
import { errorMessage } from "@/ingestion/error-message";
import { notebookHref } from "@/lib/notebook-links";
import { formatReportMessage, parsePageReport } from "./page-report";

export type ReportState =
  | { status: "idle" }
  | { status: "sent" }
  | { status: "invalid" }
  | { status: "busy" }
  | { status: "failed" };

export interface SubmitReportDeps {
  notebookExists: (id: string) => Promise<boolean>;
  throttle: Throttle;
  now: () => number;
  // `https://hôte` de la requête, pour donner au modérateur un lien complet.
  origin: string;
  // Absente : `TCHAP_*` non configurées, le signalement n'est que journalisé.
  send: ((text: string) => Promise<void>) | undefined;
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
  const text = formatReportMessage(report, pageUrl);
  if (deps.send === undefined) {
    deps.log(JSON.stringify({ event: "report.unsent", report }));
    return { status: "failed" };
  }
  try {
    await deps.send(text);
  } catch (error) {
    deps.log(
      JSON.stringify({ event: "report.failed", error: errorMessage(error) }),
    );
    return { status: "failed" };
  }
  return { status: "sent" };
}
