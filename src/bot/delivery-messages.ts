import type { DeliveryStep } from "./bot-deps";
import type { DeliveryReport, DeliveryReportError } from "./delivery-transfer";
import { truncate } from "./truncate";

// Assez court pour se lire dans Tchap.
const MAX_REPLY_LENGTH = 3000;
const MAX_LISTED_ERRORS = 20;

export const DELIVERY_TAKEN_REPLY =
  "Un dépôt vient déjà d’être reçu cette minute. Renvoyez le fichier dans une minute.";

// Les étapes où un dépôt peut échouer avant d'être reçu.
export type DepositFailure = Extract<
  DeliveryStep,
  "download" | "offer" | "upload"
>;

const FAILURE_REASONS: Record<DepositFailure, string> = {
  download: "je n’arrive pas à le télécharger depuis Tchap",
  offer: "le site ne me donne pas de lien d’envoi",
  upload: "l’envoi vers le stockage a échoué",
};

export function receivedReply(filename: string, delivery: string): string {
  return `Dépôt reçu : ${filename} est enregistré sous ${delivery}. Je publie le rapport ici dès qu’il est prêt (quelques minutes).`;
}

export function failedReply(step: DepositFailure): string {
  return `Je n’ai pas pu déposer ce fichier : ${FAILURE_REASONS[step]}.`;
}

export function noReportReply(delivery: string): string {
  return `Pas encore de rapport pour ${delivery} après 75 min. L’équipe est prévenue par les alertes de l’ingestion.`;
}

// `CC_A, page 3 : message`, sans les parties absentes.
function errorLine({ message, notebook, page }: DeliveryReportError): string {
  const place = [notebook, page === undefined ? undefined : `page ${page}`]
    .filter((part) => part !== undefined)
    .join(", ");
  return place === "" ? `- ${message}` : `- ${place} : ${message}`;
}

function rejectedReply(
  delivery: string,
  errors: readonly DeliveryReportError[],
): string {
  const hidden = errors.length - MAX_LISTED_ERRORS;
  return [
    `❌ ${delivery} refusé, rien n’est publié. ${errors.length} erreur(s) :`,
    ...errors.slice(0, MAX_LISTED_ERRORS).map(errorLine),
    ...(hidden > 0 ? [`… et ${hidden} autre(s).`] : []),
  ].join("\n");
}

// Texte brut : les messages d'erreur viennent du contenu du ZIP et ne
// doivent jamais être lus comme du HTML.
export function reportReply(delivery: string, report: DeliveryReport): string {
  switch (report.status) {
    case "applied": {
      const { published, replaced, unchanged } = report.notebooks;
      return `✅ ${delivery} publié : ${published} nouveau(x) cahier(s), ${replaced} remplacé(s), ${unchanged} inchangé(s).`;
    }
    case "rejected":
      return truncate(rejectedReply(delivery, report.errors), MAX_REPLY_LENGTH);
    case "failed":
      return `⚠️ ${delivery} n’a pas pu être traité de notre côté. L’équipe est prévenue ; rien à renvoyer.`;
  }
}
