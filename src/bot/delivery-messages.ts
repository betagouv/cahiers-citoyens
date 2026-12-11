import type { DeliveryStep } from "./bot-deps";
import type { DeliveryReport, DeliveryReportError } from "./delivery-transfer";
import type { FormattedText } from "./markdown-message";
import { richMessage } from "./rich-message";
import { truncate } from "./truncate";

// Assez court pour se lire dans Tchap : au plus 20 erreurs de 150
// caractères, et un nom de fichier de 200.
const MAX_LISTED_ERRORS = 20;
const MAX_ERROR_LENGTH = 150;
const MAX_FILENAME_LENGTH = 200;

export const DELIVERY_TAKEN_REPLY = richMessage(
  ["Un dépôt vient déjà d’être reçu cette minute."],
  ["Renvoyez le fichier dans une minute."],
);

// Les étapes où un dépôt peut échouer avant d'être reçu.
export type DepositFailure = Extract<
  DeliveryStep,
  "download" | "decrypt" | "offer" | "upload"
>;

const FAILURE_REASONS: Record<DepositFailure, string> = {
  download: "Je n’arrive pas à le télécharger depuis Tchap.",
  decrypt: "Je n’arrive pas à le déchiffrer.",
  offer: "Le site ne me donne pas de lien d’envoi.",
  upload: "L’envoi vers le stockage a échoué.",
};

// Le nom du fichier, celui du dépôt et les messages d'erreur viennent du ZIP
// ou de son auteur : `richMessage` les échappe, ils ne sont jamais lus comme
// du HTML ou du Markdown. « Merci Camille, … », ou « Merci, … » sans prénom.
export function receivedReply(
  filename: string,
  delivery: string,
  firstName: string | undefined,
): FormattedText {
  const thanks = firstName === undefined ? "Merci" : `Merci ${firstName}`;
  return richMessage(
    [`${thanks}, dépôt bien reçu.`],
    {
      list: [
        ["Fichier : ", truncate(filename, MAX_FILENAME_LENGTH)],
        ["Enregistré sous : ", { strong: delivery }],
      ],
    },
    ["Je publie le rapport ici dès qu’il est prêt, d’ici quelques minutes."],
  );
}

export function failedReply(step: DepositFailure): FormattedText {
  return richMessage(
    ["Je n’ai pas pu déposer ce fichier."],
    [FAILURE_REASONS[step]],
  );
}

export function noReportReply(delivery: string): FormattedText {
  return richMessage(
    ["Toujours pas de rapport pour ", { strong: delivery }, " après 75 min."],
    ["L’équipe est prévenue par les alertes de l’ingestion."],
  );
}

// `CC_A, page 3 : message`, sans les parties absentes.
function errorLine({ message, notebook, page }: DeliveryReportError): string {
  const place = [notebook, page === undefined ? undefined : `page ${page}`]
    .filter((part) => part !== undefined)
    .join(", ");
  const line = place === "" ? message : `${place} : ${message}`;
  return truncate(line, MAX_ERROR_LENGTH);
}

function rejectedReply(
  delivery: string,
  errors: readonly DeliveryReportError[],
): FormattedText {
  const hidden = errors.length - MAX_LISTED_ERRORS;
  return richMessage(
    ["❌ ", { strong: delivery }, " est refusé, rien n’est publié."],
    [`${errors.length} erreur(s) :`],
    {
      list: errors
        .slice(0, MAX_LISTED_ERRORS)
        .map((error) => [errorLine(error)]),
    },
    ...(hidden > 0 ? [[`… et ${hidden} autre(s).`]] : []),
  );
}

export function reportReply(
  delivery: string,
  report: DeliveryReport,
): FormattedText {
  switch (report.status) {
    case "applied": {
      const { published, replaced, unchanged } = report.notebooks;
      return richMessage(
        ["✅ ", { strong: delivery }, " est publié. Cahiers :"],
        {
          list: [
            ["Nouveaux : ", { strong: String(published) }],
            ["Remplacés : ", { strong: String(replaced) }],
            ["Inchangés : ", { strong: String(unchanged) }],
          ],
        },
      );
    }
    case "rejected":
      return rejectedReply(delivery, report.errors);
    case "failed":
      return richMessage(
        ["⚠️ ", { strong: delivery }, " n’a pas pu être traité de notre côté."],
        ["L’équipe est prévenue, vous n’avez rien à renvoyer."],
      );
  }
}
