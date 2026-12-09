import type { TchapMessageContent } from "../lib/tchap";
import type { BotDeps } from "./bot-deps";

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Confort d'affichage seulement : un échec n'empêche ni l'envoi ni le journal.
export async function bestEffort(
  task: () => Promise<void>,
  failure: "bot.typing-failed" | "bot.react-failed",
  deps: BotDeps,
): Promise<void> {
  try {
    await task();
  } catch (error) {
    deps.log({ event: failure, error: errorMessage(error) });
  }
}

export async function showTyping(
  roomId: string,
  botUserId: string,
  on: boolean,
  deps: BotDeps,
): Promise<void> {
  await bestEffort(
    () => deps.typing(roomId, botUserId, on),
    "bot.typing-failed",
    deps,
  );
}

// 👀 sur le message, l'indicateur d'écriture le temps de préparer la
// réponse. Même identifiant à chaque passage : un lot rejoué ne double pas la
// réaction.
export async function acknowledged(
  roomId: string,
  eventId: string,
  botUserId: string,
  deps: BotDeps,
  task: () => Promise<void>,
): Promise<void> {
  await bestEffort(
    () => deps.react(roomId, eventId, "👀", `react-${eventId}`),
    "bot.react-failed",
    deps,
  );
  await showTyping(roomId, botUserId, true, deps);
  await task();
  await showTyping(roomId, botUserId, false, deps);
}

export type SendResult =
  { status: "sent"; eventId: string } | { status: "failed"; error: string };

// Renvoie l'erreur d'envoi, pour le journal, sans la lever : le lot continue.
// Identifiant de transaction tiré de l'événement traité : si le lot est
// rejoué après un redémarrage, Matrix reconnaît l'envoi et ne le duplique pas.
export async function sendReply(
  roomId: string,
  content: TchapMessageContent,
  txnId: string,
  deps: BotDeps,
): Promise<SendResult> {
  try {
    return { status: "sent", eventId: await deps.send(roomId, content, txnId) };
  } catch (error) {
    const message = errorMessage(error);
    deps.log({ event: "bot.reply-failed", error: message });
    return { status: "failed", error: message };
  }
}
