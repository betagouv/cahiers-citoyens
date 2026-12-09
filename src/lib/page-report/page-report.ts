import { PAGE_BUTTONS } from "../tchap";

export const REPORT_REASONS = ["transcription", "image", "content"] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  transcription: "La transcription ne correspond pas à la page manuscrite",
  image: "L’image est illisible",
  content: "Ce contenu ne devrait pas être publié",
};

// `open` tant qu'aucun modérateur n'a tranché, puis la décision prise :
// page masquée (`hidden`) ou laissée en ligne (`kept`).
export const REPORT_STATUSES = ["open", "hidden", "kept"] as const;

export type ReportStatus = (typeof REPORT_STATUSES)[number];

export type HandledReportStatus = Exclude<ReportStatus, "open">;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// L'identifiant d'un signalement : un UUID, que Postgres refuserait sinon.
export function isReportId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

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
// Le signalement tel que Tchap l'affiche, et son texte brut pour les
// clients sans HTML. Le texte brut garde les lignes « Signalement : » et
// « Cahier …, page … » qui suffisent à l'assistant pour retrouver la page.
export interface ReportMessage {
  text: string;
  html: string;
}

// `&` d'abord, pour ne pas réécrire les entités produites ensuite.
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export const REPORT_HINT = `Cliquez sous ce message sur « ${PAGE_BUTTONS.hide} » pour retirer cette page du site, ou sur « ${PAGE_BUTTONS.keep} » si elle ne pose pas de problème.`;

export function formatReportMessage(
  report: PageReport,
  pageUrl: string,
): ReportMessage {
  const reason = REPORT_REASON_LABELS[report.reason];
  const lines = [
    `Signalement : ${reason}`,
    `Cahier ${report.notebookId}, page ${report.page}`,
    pageUrl,
  ];
  if (report.comment !== "") lines.push("", `Commentaire : ${report.comment}`);
  lines.push("", REPORT_HINT);
  const comment =
    report.comment === ""
      ? ""
      : `<blockquote>${escapeHtml(report.comment).replace(/\n/g, "<br>")}</blockquote>`;
  const html = [
    `<p><strong>🚩 Signalement : ${escapeHtml(reason)}</strong></p>`,
    `<p>Cahier <code>${escapeHtml(report.notebookId)}</code>, page ${report.page} · <a href="${escapeHtml(pageUrl)}">voir la page</a></p>`,
    comment,
    `<p><em>${escapeHtml(REPORT_HINT)}</em></p>`,
  ].join("");
  return { text: lines.join("\n"), html };
}
