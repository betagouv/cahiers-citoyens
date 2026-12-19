import {
  type HandledReportStatus,
  type ReportTarget,
  escapeHtml,
} from "./page-report";
import {
  REPORT_KEY,
  type ReportKeyContent,
  type TchapEditContent,
  type TchapImageContent,
  type TchapMessageContent,
} from "../tchap";
import type { FetchedEvent } from "../tchap-account";
// Un message de l'assistant qui porte une page : un signalement, un avis
// d'ingestion, ou une réponse de l'assistant dans le fil d'un signalement.
export interface ReportMessage {
  eventId: string;
  // Le fil du signalement : le message lui-même s'il n'est dans aucun fil.
  threadRootId: string;
  target: ReportTarget;
  // Le signalement en base, pour un signalement du formulaire et les
  // réponses de l'assistant dans son fil.
  reportId?: string;
}

const DECISIONS: Record<HandledReportStatus, string> = {
  hidden: "page masquée",
  kept: "laissée en ligne",
};

const PARIS_DATE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  dateStyle: "long",
  timeStyle: "short",
});

// « ✅ Traité par Camille Martin le 9 décembre 2026 à 11:00 : page masquée »
export function statusLine(
  status: HandledReportStatus,
  handler: string,
  handledAt: Date,
): string {
  return `✅ Traité par ${handler} le ${PARIS_DATE.format(handledAt)} : ${DECISIONS[status]}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function imageInfo(value: unknown): TchapImageContent["info"] | undefined {
  if (!isRecord(value)) return undefined;
  const { mimetype, size, w, h } = value;
  if (
    typeof mimetype !== "string" ||
    typeof size !== "number" ||
    typeof w !== "number" ||
    typeof h !== "number"
  ) {
    return undefined;
  }
  return { mimetype, size, w, h };
}

interface ReportText {
  body: string;
  format: "org.matrix.custom.html";
  formatted_body: string;
  [REPORT_KEY]: ReportKeyContent;
}

// Le contenu d'origine, texte remplacé : une image garde son fichier.
function replaceText(
  content: Record<string, unknown>,
  text: ReportText,
): TchapMessageContent | undefined {
  const { msgtype, url, filename } = content;
  if (msgtype === "m.text") return { msgtype, ...text };
  const info = imageInfo(content.info);
  if (msgtype !== "m.image" || typeof url !== "string" || info === undefined) {
    return undefined;
  }
  const image = { msgtype, ...text, url, info } as const;
  return typeof filename === "string" ? { ...image, filename } : image;
}

// La modification qui affiche la décision en tête du signalement d'origine.
// Le serveur renvoie toujours le message tel que posté, sans ses
// modifications : la ligne remplace celle d'une décision précédente. Rien si
// ce message ne porte pas ce signalement.
export function reportEdit(
  original: FetchedEvent,
  { target, reportId }: ReportMessage,
  line: string,
): TchapEditContent | undefined {
  const { body, formatted_body: html, [REPORT_KEY]: key } = original.content;
  if (
    reportId === undefined ||
    !isRecord(key) ||
    key.report_id !== reportId ||
    typeof body !== "string" ||
    typeof html !== "string"
  ) {
    return undefined;
  }
  const text: ReportText = {
    body: `${line}\n\n${body}`,
    format: "org.matrix.custom.html",
    formatted_body: `<p><strong>${escapeHtml(line)}</strong></p>${html}`,
    [REPORT_KEY]: {
      notebook_id: target.notebookId,
      page: target.page,
      report_id: reportId,
    },
  };
  const content = replaceText(original.content, text);
  if (content === undefined) return undefined;
  return {
    msgtype: "m.text",
    body: `* ${text.body}`,
    format: "org.matrix.custom.html",
    formatted_body: `* ${text.formatted_body}`,
    "m.new_content": content,
    "m.relates_to": { rel_type: "m.replace", event_id: original.eventId },
  };
}
