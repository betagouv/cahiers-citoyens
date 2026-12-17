import {
  type Fetch,
  type TchapConfig,
  parseTchapAccount,
  sendTchapMessage,
} from "../lib/tchap";
import { errorCodes } from "./delivery-alerts";
import { MAX_ATTEMPTS } from "./delivery-rows";
import type { ReportError } from "./delivery-report";
import { errorMessage } from "./error-message";
import type { PlanCounts } from "./plan";

// Étapes d'un dépôt annoncées dans le salon des dépôts. La cause d'un échec
// n'y figure pas : elle peut citer un hôte, et Condorcet lit ce salon.
export type DeliveryStep =
  | { step: "received"; delivery: string }
  | { step: "duplicate"; delivery: string }
  | { step: "applying"; delivery: string; notebooks: number }
  | { step: "attempt-failed"; delivery: string; attempt: number }
  | { step: "applied"; delivery: string; counts: PlanCounts }
  | { step: "rejected"; delivery: string; errors: readonly ReportError[] }
  | { step: "abandoned"; delivery: string; attempts: number };

// Ne lève jamais : une annonce perdue ne doit pas faire échouer le job.
export type AnnounceStep = (step: DeliveryStep) => Promise<void>;

export function stepText(step: DeliveryStep): string {
  const name = step.delivery;
  switch (step.step) {
    case "received":
      return `📥 Dépôt ${name} reçu. Vérification en cours.`;
    case "duplicate":
      return `⛔ Dépôt ${name} refusé : ce nom a déjà été traité. Renvoyez-le avec un nouveau lien d'envoi.`;
    case "applying":
      return `🔎 Dépôt ${name} vérifié : ${step.notebooks} cahier(s). Mise en ligne en cours.`;
    case "attempt-failed":
      return step.attempt < MAX_ATTEMPTS
        ? `⚠️ Dépôt ${name} : la tentative ${step.attempt} sur ${MAX_ATTEMPTS} a échoué de notre côté. Nouvel essai au prochain passage.`
        : `⚠️ Dépôt ${name} : la tentative ${step.attempt} sur ${MAX_ATTEMPTS} a échoué de notre côté.`;
    case "applied": {
      const { published, replaced, unchanged } = step.counts;
      return `✅ Dépôt ${name} publié : ${published} nouveau(x) cahier(s), ${replaced} remplacé(s), ${unchanged} inchangé(s).`;
    }
    case "rejected":
      return `❌ Dépôt ${name} refusé : ${step.errors.length} erreur(s) (${errorCodes(step.errors)}). Le rapport du dépôt les détaille.`;
    case "abandoned":
      return `🛑 Dépôt ${name} abandonné après ${step.attempts} tentatives. L'équipe de la plateforme est prévenue.`;
  }
}

// Une étape ne s'annonce qu'une fois : le serveur Matrix ignore un second
// envoi du même identifiant, par exemple quand un job reprend un dépôt.
function txnId(step: DeliveryStep): string {
  const attempt = step.step === "attempt-failed" ? `-${step.attempt}` : "";
  return `delivery-step-${step.delivery}-${step.step}${attempt}`;
}

// Le compte de service de `TCHAP_*`, dans le salon `TCHAP_DELIVERY_ROOM_ID`.
export function parseDeliveryRoom(
  env: Record<string, string | undefined>,
): TchapConfig | undefined {
  const account = parseTchapAccount(env);
  const roomId = env.TCHAP_DELIVERY_ROOM_ID?.trim();
  if (!account || !roomId) return undefined;
  return { ...account, roomId };
}

export interface StepAnnouncerOptions {
  // Absent : aucune annonce.
  tchap: TchapConfig | undefined;
  fetch: Fetch;
  log: (message: string) => void;
}

export function createStepAnnouncer({
  tchap,
  fetch,
  log,
}: StepAnnouncerOptions): AnnounceStep {
  return async (step) => {
    if (tchap === undefined) return;
    try {
      await sendTchapMessage(
        tchap,
        { msgtype: "m.text", body: stepText(step), "m.mentions": {} },
        { fetch, txnId: txnId(step) },
      );
    } catch (error) {
      log(
        JSON.stringify({
          event: "ingest.announce-failed",
          delivery: step.delivery,
          step: step.step,
          error: errorMessage(error),
        }),
      );
    }
  };
}
