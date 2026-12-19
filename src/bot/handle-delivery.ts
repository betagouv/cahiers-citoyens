import type { BotDeps } from "./bot-deps";
import type { BotAction } from "./decide";
import {
  DELIVERY_TAKEN_REPLY,
  type DepositFailure,
  failedReply,
  receivedReply,
} from "./delivery-messages";
import type { FormattedText } from "./markdown-message";
import { threadReply } from "../lib/page-report/action-reply";
import { acknowledged, errorMessage, sendReply } from "./respond";
import { senderFirstName } from "./sender-name";
import { truncate } from "./truncate";

type DeliveryAction = Extract<BotAction, { kind: "delivery" }>;

// Chaque paramètre du journal tient en 1000 caractères (contrat de l'API).
const MAX_PARAM_LENGTH = 1000;

// Au-delà, le cron horaire aurait dû traiter le dépôt : l'assistant cesse
// d'attendre son rapport.
export const REPORT_WAIT_MS = 75 * 60 * 1000;

// Le fichier posté, dans le fil duquel l'assistant répond.
export interface DeliveryThread {
  roomId: string;
  eventId: string;
  threadRootId: string;
  sender: string;
  filename: string;
}

// Un dépôt reçu dont l'assistant attend le rapport. La liste vit en mémoire :
// un redémarrage la perd, et le rapport ne sera pas posté.
export interface PendingDelivery extends DeliveryThread {
  delivery: string;
  reportUrl: string;
  // Date limite d'attente du rapport, en millisecondes.
  deadline: number;
}

type Deposit =
  | { status: "received"; delivery: string; reportUrl: string }
  | { status: "taken" }
  | { status: "failed"; step: DepositFailure; error: string };

// Une réponse dans le fil du fichier, puis le journal. Le nom du fichier et
// les messages du rapport viennent du ZIP : `m.mentions` vide, un
// identifiant cité ne notifie personne.
export async function postDeliveryReply(
  thread: DeliveryThread,
  reply: { message: FormattedText; txnId: string; outcome: string },
  params: Record<string, string>,
  deps: BotDeps,
): Promise<void> {
  const { roomId, eventId } = thread;
  await sendReply(
    roomId,
    {
      ...threadReply(reply.message.body, thread.threadRootId, eventId),
      ...reply.message,
      "m.mentions": {},
    },
    reply.txnId,
    deps,
  );
  await deps.recordAudit({
    matrixUser: thread.sender,
    room: roomId,
    tool: "delivery",
    params: {
      eventId,
      filename: truncate(thread.filename, MAX_PARAM_LENGTH),
      ...params,
    },
    outcome: reply.outcome,
  });
}

// L'empreinte d'un fichier chiffré se vérifie avant de demander un lien au
// site : un fichier altéré ne prend pas le dépôt de la minute.
async function deposit(
  { source }: DeliveryAction,
  deps: BotDeps,
): Promise<Deposit> {
  if (source.kind === "rejected") {
    return { status: "failed", step: "decrypt", error: source.reason };
  }
  let step: DepositFailure = "download";
  try {
    const downloaded = await deps.downloadMedia(source.mxcUrl);
    step = "decrypt";
    const bytes =
      source.kind === "encrypted" ? source.open(downloaded) : downloaded;
    step = "offer";
    const offer = await deps.offerDelivery();
    if (offer.kind === "taken") return { status: "taken" };
    step = "upload";
    await deps.uploadDelivery(offer.uploadUrl, bytes);
    return {
      status: "received",
      delivery: offer.delivery,
      reportUrl: offer.reportUrl,
    };
  } catch (error) {
    return { status: "failed", step, error: errorMessage(error) };
  }
}

// Le ZIP est dans `incoming/` : sans notification, le cron horaire le traite.
async function notify(deps: BotDeps): Promise<void> {
  try {
    await deps.notifyDelivery();
  } catch (error) {
    deps.log({
      event: "bot.delivery-failed",
      step: "notify",
      error: errorMessage(error),
    });
  }
}

// Seul un dépôt reçu remercie par le prénom : inutile de le chercher sinon.
async function replyOf(
  result: Deposit,
  { filename, sender }: DeliveryAction,
  deps: BotDeps,
): Promise<{ message: FormattedText; params: Record<string, string> }> {
  switch (result.status) {
    case "received":
      return {
        message: receivedReply(
          filename,
          result.delivery,
          await senderFirstName(sender, deps),
        ),
        params: { delivery: result.delivery },
      };
    case "taken":
      return { message: DELIVERY_TAKEN_REPLY, params: {} };
    case "failed":
      return {
        message: failedReply(result.step),
        params: { error: truncate(result.error, MAX_PARAM_LENGTH) },
      };
  }
}

async function receive(
  action: DeliveryAction,
  pending: PendingDelivery[],
  deps: BotDeps,
): Promise<void> {
  const thread: DeliveryThread = {
    roomId: action.roomId,
    eventId: action.inReplyTo,
    threadRootId: action.threadRootId,
    sender: action.sender,
    filename: action.filename,
  };
  const result = await deposit(action, deps);
  switch (result.status) {
    case "received":
      // Inscrit avant la réponse : un lot rejoué ne redépose pas le fichier.
      pending.push({
        ...thread,
        delivery: result.delivery,
        reportUrl: result.reportUrl,
        deadline: deps.now() + REPORT_WAIT_MS,
      });
      await notify(deps);
      break;
    case "taken":
      deps.log({
        event: "bot.delivery-failed",
        step: "offer",
        error: "dépôt de la minute déjà pris",
      });
      break;
    case "failed":
      deps.log({
        event: "bot.delivery-failed",
        step: result.step,
        error: result.error,
      });
      break;
  }
  const { message, params } = await replyOf(result, action, deps);
  await postDeliveryReply(
    thread,
    { message, txnId: `delivery-${thread.eventId}`, outcome: result.status },
    params,
    deps,
  );
}

// Un ZIP posté par un modérateur : téléchargé depuis Tchap, déposé dans
// `incoming/` par une URL signée, puis l'ingestion lancée. Le rapport est
// attendu ensuite, hors du lot (`checkPendingDeliveries`).
export async function handleDelivery(
  action: DeliveryAction,
  botUserId: string,
  pending: PendingDelivery[],
  deps: BotDeps,
): Promise<void> {
  if (pending.some(({ eventId }) => eventId === action.inReplyTo)) return;
  await acknowledged(action.roomId, action.inReplyTo, botUserId, deps, () =>
    receive(action, pending, deps),
  );
}
