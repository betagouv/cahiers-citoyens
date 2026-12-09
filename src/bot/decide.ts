import type { PageActionKind } from "../lib/tchap";
import { parseCommand } from "./commands";
import type { RoomEvent, RoomMessage, RoomReaction } from "./matrix-sync";

interface MentionReply {
  roomId: string;
  inReplyTo: string;
  // Le fil du message, ou un nouveau fil dont il devient la racine.
  threadRootId: string;
  sender: string;
}

export type BotAction =
  | {
      kind: "ignore";
      reason:
        | "own-event"
        | "room-not-allowed"
        | "not-mentioned"
        | "not-a-confirmation"
        | "not-a-moderator";
    }
  | ({ kind: "reply"; text: string } & MentionReply)
  // Le fil est celui d'un signalement, à vérifier en relisant sa racine.
  | ({ kind: "preview"; command: PageActionKind } & MentionReply)
  | {
      kind: "confirm";
      roomId: string;
      reactionEventId: string;
      previewEventId: string;
      confirmedBy: string;
    };

export interface DecideContext {
  botUserId: string;
  roomIds: ReadonlySet<string>;
  // Comptes dont un ✅ confirme une action.
  moderatorIds: ReadonlySet<string>;
}

export const HELP_REPLY =
  "Bonjour, je suis l’assistant des cahiers citoyens. Pour masquer une page signalée, ou la remettre en ligne, mentionnez-moi avec « masque » ou « démasque » dans le fil du signalement.";

export const OUTSIDE_THREAD_REPLY =
  "Utilisez cette commande dans le fil d’un signalement.";

// Selon le client, ✅ arrive avec ou sans sélecteur de variante (U+FE0F).
const CONFIRM_KEYS = new Set(["✅", "✔", "☑"]);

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

function decideMessage(
  message: RoomMessage,
  { botUserId }: DecideContext,
): BotAction {
  if (!mentions(message, botUserId)) {
    return { kind: "ignore", reason: "not-mentioned" };
  }
  const reply = {
    roomId: message.roomId,
    inReplyTo: message.eventId,
    threadRootId: message.threadRootId ?? message.eventId,
    sender: message.sender,
  };
  const command = parseCommand(message.body);
  if (command === undefined)
    return { kind: "reply", text: HELP_REPLY, ...reply };
  if (message.threadRootId === undefined) {
    return { kind: "reply", text: OUTSIDE_THREAD_REPLY, ...reply };
  }
  return { kind: "preview", command, ...reply };
}

function decideReaction(
  reaction: RoomReaction,
  { moderatorIds }: DecideContext,
): BotAction {
  if (!CONFIRM_KEYS.has(reaction.key.replace(/️/g, ""))) {
    return { kind: "ignore", reason: "not-a-confirmation" };
  }
  if (!moderatorIds.has(reaction.sender)) {
    return { kind: "ignore", reason: "not-a-moderator" };
  }
  return {
    kind: "confirm",
    roomId: reaction.roomId,
    reactionEventId: reaction.eventId,
    previewEventId: reaction.targetEventId,
    confirmedBy: reaction.sender,
  };
}

export function decide(event: RoomEvent, context: DecideContext): BotAction {
  if (event.sender === context.botUserId) {
    return { kind: "ignore", reason: "own-event" };
  }
  if (!context.roomIds.has(event.roomId)) {
    return { kind: "ignore", reason: "room-not-allowed" };
  }
  switch (event.kind) {
    case "message":
      return decideMessage(event, context);
    case "reaction":
      return decideReaction(event, context);
  }
}
