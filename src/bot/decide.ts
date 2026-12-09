import type { RoomMessage } from "./matrix-sync";

export type BotAction =
  | {
      kind: "ignore";
      reason: "own-message" | "room-not-allowed" | "not-mentioned";
    }
  | {
      kind: "reply";
      roomId: string;
      inReplyTo: string;
      // Le fil du message, ou un nouveau fil dont il devient la racine.
      threadRootId: string;
      text: string;
    };

export interface DecideContext {
  botUserId: string;
  roomIds: ReadonlySet<string>;
}

export const SKELETON_REPLY =
  "Bonjour, je suis l’assistant des cahiers citoyens. Je ne sais encore rien faire : les questions et les retraits arrivent bientôt.";

// Selon le client, la mention arrive par `m.mentions`, par un lien
// `matrix.to` dans le HTML, ou par l'identifiant tapé dans le texte.
function mentions(message: RoomMessage, botUserId: string): boolean {
  const html = message.formattedBody ?? "";
  return (
    message.mentionedUserIds.includes(botUserId) ||
    message.body.includes(botUserId) ||
    html.includes(`matrix.to/#/${botUserId}`) ||
    html.includes(`matrix.to/#/${encodeURIComponent(botUserId)}`)
  );
}

export function decide(
  message: RoomMessage,
  { botUserId, roomIds }: DecideContext,
): BotAction {
  if (message.sender === botUserId) {
    return { kind: "ignore", reason: "own-message" };
  }
  if (!roomIds.has(message.roomId)) {
    return { kind: "ignore", reason: "room-not-allowed" };
  }
  if (!mentions(message, botUserId)) {
    return { kind: "ignore", reason: "not-mentioned" };
  }
  return {
    kind: "reply",
    roomId: message.roomId,
    inReplyTo: message.eventId,
    threadRootId: message.threadRootId ?? message.eventId,
    text: SKELETON_REPLY,
  };
}
