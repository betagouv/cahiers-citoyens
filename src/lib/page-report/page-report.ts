export const REPORT_REASONS = ["transcription", "image", "content"] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  transcription: "La transcription ne correspond pas à la page manuscrite",
  image: "L’image est illisible",
  content: "Ce contenu ne devrait pas être publié",
};

export const MAX_COMMENT_LENGTH = 1000;

// Au-delà, ce n'est pas un identifiant de cahier.
const MAX_NOTEBOOK_ID_LENGTH = 200;

// La page visée : l'adresse de la page de signalement et le formulaire la
// portent sous les mêmes noms, `notebook` et `page`.
export interface ReportTarget {
  notebookId: string;
  page: number;
}

export interface PageReport extends ReportTarget {
  reason: ReportReason;
  comment: string;
}

function firstValue(raw: unknown): unknown {
  return Array.isArray(raw) ? raw[0] : raw;
}

export function parseReportTarget(
  notebook: unknown,
  page: unknown,
): ReportTarget | undefined {
  const notebookId = firstValue(notebook);
  const pageValue = firstValue(page);
  if (typeof notebookId !== "string" || typeof pageValue !== "string") {
    return undefined;
  }
  const id = notebookId.trim();
  if (id === "" || id.length > MAX_NOTEBOOK_ID_LENGTH) return undefined;
  if (!/^\d{1,6}$/.test(pageValue) || Number(pageValue) < 1) return undefined;
  return { notebookId: id, page: Number(pageValue) };
}

function isReportReason(value: unknown): value is ReportReason {
  return REPORT_REASONS.some((reason) => reason === value);
}

// Le formulaire vient du navigateur : tout champ absent ou hors format rend
// le signalement invalide. Le commentaire est facultatif.
export function parsePageReport(formData: FormData): PageReport | undefined {
  const target = parseReportTarget(
    formData.get("notebook"),
    formData.get("page"),
  );
  const reason = formData.get("reason");
  const comment = formData.get("comment") ?? "";
  if (target === undefined || !isReportReason(reason)) return undefined;
  if (typeof comment !== "string") return undefined;
  const trimmed = comment.trim();
  if (trimmed.length > MAX_COMMENT_LENGTH) return undefined;
  return { ...target, reason, comment: trimmed };
}

// Message en texte brut posté dans le salon de modération.
export function formatReportMessage(report: PageReport, pageUrl: string) {
  const lines = [
    `Signalement : ${REPORT_REASON_LABELS[report.reason]}`,
    `Cahier ${report.notebookId}, page ${report.page}`,
    pageUrl,
  ];
  if (report.comment !== "") lines.push("", `Commentaire : ${report.comment}`);
  return lines.join("\n");
}
