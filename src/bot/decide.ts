import {
  PAGE_ACTION_KINDS,
  PAGE_BUTTONS,
  type PageActionKind,
} from "../lib/tchap";
import { parseMention } from "./commands";
import type {
  RoomEvent,
  RoomFile,
  RoomMessage,
  RoomReaction,
} from "./matrix-sync";
import { mentionText } from "./mention-text";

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
        | "not-a-button"
        | "not-a-moderator"
        | "not-a-delivery";
    }
  | ({ kind: "reply"; text: string } & MentionReply)
  // Commande d'un modérateur dans un fil : la racine, à relire, doit être un
  // signalement.
  | ({ kind: "command"; command: PageActionKind } & MentionReply)
  // Question d'un modérateur sur la base, dans un fil ou hors fil.
  | ({ kind: "ask"; question: string } & MentionReply)
  // Message d'un modérateur dans un fil, sans mention : une relance si le
  // fil, à relire, porte une réponse de l'assistant à une question.
  | ({ kind: "follow-up"; question: string } & MentionReply)
  // ZIP posté par un modérateur : un dépôt de cahiers à transmettre au site.
  | ({ kind: "delivery"; filename: string; mxcUrl: string } & MentionReply)
  // Clic d'un modérateur sur un bouton : le message visé, à relire, doit
  // porter une page.
  | {
      kind: "button";
      button: PageActionKind;
      roomId: string;
      reactionEventId: string;
      targetEventId: string;
      moderator: string;
    };

export interface DecideContext {
  botUserId: string;
  roomIds: ReadonlySet<string>;
  // Comptes qui peuvent masquer une page ou la remettre en ligne.
  moderatorIds: ReadonlySet<string>;
}

export const HELP_REPLY = `Bonjour, je suis l’assistant des cahiers citoyens. Sous un signalement, un modérateur clique sur la réaction « ${PAGE_BUTTONS.hide} » pour masquer la page, puis sur « ${PAGE_BUTTONS.show} » pour annuler, ou sur « ${PAGE_BUTTONS.keep} » si elle ne pose pas de problème. Sous un signalement sans ce bouton, mentionnez-moi dans son fil avec « masque » ou « démasque ». Un modérateur peut aussi me poser une question sur les cahiers, par exemple « combien de cahiers sont publiés ? », ou déposer des cahiers en envoyant un fichier .zip dans ce salon.`;

export const OUTSIDE_THREAD_REPLY =
  "Utilisez cette commande dans le fil d’un signalement.";

export const NOT_A_MODERATOR_REPLY =
  "Seul un modérateur peut masquer une page ou la remettre en ligne.";

export const NOT_A_MODERATOR_ASK_REPLY =
  "Seul un modérateur peut me poser des questions sur les cahiers.";

export const NOT_A_MODERATOR_DELIVERY_REPLY =
  "Seul un modérateur peut déposer des cahiers.";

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

function decideUnmentioned(
  message: RoomMessage,
  moderatorIds: ReadonlySet<string>,
): BotAction {
  const question = message.body.trim();
  if (
    message.threadRootId === undefined ||
    question === "" ||
    !moderatorIds.has(message.sender)
  ) {
    return { kind: "ignore", reason: "not-mentioned" };
  }
  return {
    kind: "follow-up",
    question,
    roomId: message.roomId,
    inReplyTo: message.eventId,
    threadRootId: message.threadRootId,
    sender: message.sender,
  };
}

function decideMessage(
  message: RoomMessage,
  { botUserId, moderatorIds }: DecideContext,
): BotAction {
  if (!mentions(message, botUserId)) {
    return decideUnmentioned(message, moderatorIds);
  }
  const reply = {
    roomId: message.roomId,
    inReplyTo: message.eventId,
    threadRootId: message.threadRootId ?? message.eventId,
    sender: message.sender,
  };
  const request = parseMention(mentionText(message, botUserId));
  const moderator = moderatorIds.has(message.sender);
  switch (request.kind) {
    case "empty":
      return { kind: "reply", text: HELP_REPLY, ...reply };
    case "question":
      return moderator
        ? { kind: "ask", question: request.question, ...reply }
        : { kind: "reply", text: NOT_A_MODERATOR_ASK_REPLY, ...reply };
    case "command":
      if (message.threadRootId === undefined) {
        return { kind: "reply", text: OUTSIDE_THREAD_REPLY, ...reply };
      }
      return moderator
        ? { kind: "command", command: request.command, ...reply }
        : { kind: "reply", text: NOT_A_MODERATOR_REPLY, ...reply };
  }
}

// Selon le client, la clé arrive avec un sélecteur de variante (U+FE0F) ou
// des espaces autour.
function buttonOf(key: string): PageActionKind | undefined {
  const label = key.replace(/\uFE0F/g, "").trim();
  return PAGE_ACTION_KINDS.find((kind) => PAGE_BUTTONS[kind] === label);
}

function decideReaction(
  reaction: RoomReaction,
  { moderatorIds }: DecideContext,
): BotAction {
  const button = buttonOf(reaction.key);
  if (button === undefined) return { kind: "ignore", reason: "not-a-button" };
  if (!moderatorIds.has(reaction.sender)) {
    return { kind: "ignore", reason: "not-a-moderator" };
  }
  return {
    kind: "button",
    button,
    roomId: reaction.roomId,
    reactionEventId: reaction.eventId,
    targetEventId: reaction.targetEventId,
    moderator: reaction.sender,
  };
}

// Seul un `.zip` est un dépôt : les autres fichiers sont ignorés sans réponse.
function decideFile(
  file: RoomFile,
  { moderatorIds }: DecideContext,
): BotAction {
  if (!file.filename.toLowerCase().endsWith(".zip")) {
    return { kind: "ignore", reason: "not-a-delivery" };
  }
  const reply = {
    roomId: file.roomId,
    inReplyTo: file.eventId,
    threadRootId: file.threadRootId ?? file.eventId,
    sender: file.sender,
  };
  if (!moderatorIds.has(file.sender)) {
    return { kind: "reply", text: NOT_A_MODERATOR_DELIVERY_REPLY, ...reply };
  }
  return {
    kind: "delivery",
    filename: file.filename,
    mxcUrl: file.mxcUrl,
    ...reply,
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
    case "file":
      return decideFile(event, context);
  }
}
