import {
  PAGE_ACTION_KINDS,
  PAGE_BUTTONS,
  type PageActionKind,
} from "../lib/tchap";
import { parseMention } from "./commands";
import type { FileSource } from "./file-source";
import type { MentionReply } from "./mention-replies";
import type {
  RoomEvent,
  RoomFile,
  RoomMessage,
  RoomReaction,
} from "./matrix-sync";
import { mentionText } from "./mention-text";
import { type AdminDecision, decisionOf } from "./room-prompt";

interface ReplyTarget {
  roomId: string;
  inReplyTo: string;
  // Le fil du message, ou un nouveau fil dont il devient la racine.
  // `undefined` : la réponse part dans la conversation, hors fil.
  threadRootId: string | undefined;
  sender: string;
}

// Une réponse qui part toujours dans un fil.
interface ThreadedTarget extends ReplyTarget {
  threadRootId: string;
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
  | ({ kind: "reply"; reply: MentionReply } & ReplyTarget)
  // Commande d'un modérateur dans un fil : la racine, à relire, doit être un
  // signalement.
  | ({ kind: "command"; command: PageActionKind } & ThreadedTarget)
  // Question d'un modérateur sur la base, dans un fil ou hors fil.
  | ({ kind: "ask"; question: string } & ReplyTarget)
  // Message d'un modérateur dans un fil, sans mention : une relance si le
  // fil, à relire, porte une réponse de l'assistant à une question.
  | ({ kind: "follow-up"; question: string } & ThreadedTarget)
  // ZIP posté par un modérateur : un dépôt de cahiers à transmettre au site.
  | ({
      kind: "delivery";
      filename: string;
      source: FileSource;
    } & ThreadedTarget)
  // Clic d'un modérateur sur un bouton : le message visé, à relire, doit
  // porter une page.
  | {
      kind: "button";
      button: PageActionKind;
      roomId: string;
      reactionEventId: string;
      targetEventId: string;
      moderator: string;
    }
  // Clic d'un admin sur ✅ ou ❌ : le message visé, à relire, doit être une
  // demande de l'assistant pour rejoindre un salon.
  | {
      kind: "room-decision";
      decision: AdminDecision;
      roomId: string;
      reactionEventId: string;
      promptEventId: string;
      admin: string;
    };

export interface DecideContext {
  botUserId: string;
  roomIds: ReadonlySet<string>;
  // Comptes qui peuvent masquer une page ou la remettre en ligne.
  moderatorIds: ReadonlySet<string>;
  // Comptes qui décident des salons où l'assistant entre.
  adminIds: ReadonlySet<string>;
  // Conversations privées de l'assistant avec un admin, tenues à jour quand
  // il en crée une.
  adminRoomIds: ReadonlySet<string>;
}

// Dans sa conversation privée avec l'assistant, un admin agit comme dans un
// salon autorisé, et chacun de ses messages s'adresse à l'assistant. Un autre
// compte n'y obtient rien.
function fromAdminInPrivate(
  event: RoomEvent,
  { adminIds, adminRoomIds }: DecideContext,
): boolean {
  return adminRoomIds.has(event.roomId) && adminIds.has(event.sender);
}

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
  context: DecideContext,
): BotAction {
  const { botUserId, moderatorIds } = context;
  if (!mentions(message, botUserId) && !fromAdminInPrivate(message, context)) {
    return decideUnmentioned(message, moderatorIds);
  }
  // Seul avec l'assistant, l'admin converse hors fil : un fil n'y sert qu'à
  // répondre dans un fil déjà ouvert.
  const target: ReplyTarget = {
    roomId: message.roomId,
    inReplyTo: message.eventId,
    threadRootId:
      message.threadRootId ??
      (fromAdminInPrivate(message, context) ? undefined : message.eventId),
    sender: message.sender,
  };
  const request = parseMention(mentionText(message, botUserId));
  const moderator = moderatorIds.has(message.sender);
  switch (request.kind) {
    case "empty":
      return { kind: "reply", reply: "help", ...target };
    case "question":
      return moderator
        ? { kind: "ask", question: request.question, ...target }
        : { kind: "reply", reply: "not-a-moderator-ask", ...target };
    case "command": {
      const { threadRootId } = message;
      if (threadRootId === undefined) {
        return { kind: "reply", reply: "outside-thread", ...target };
      }
      return moderator
        ? { kind: "command", command: request.command, ...target, threadRootId }
        : { kind: "reply", reply: "not-a-moderator", ...target };
    }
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
  const target = {
    roomId: file.roomId,
    inReplyTo: file.eventId,
    threadRootId: file.threadRootId ?? file.eventId,
    sender: file.sender,
  };
  if (!moderatorIds.has(file.sender)) {
    return { kind: "reply", reply: "not-a-moderator-delivery", ...target };
  }
  return {
    kind: "delivery",
    filename: file.filename,
    source: file.source,
    ...target,
  };
}

// La décision d'un admin compte quel que soit le salon : seul son compte
// l'autorise, jamais le salon où elle est posée.
function adminDecision(
  reaction: RoomReaction,
  { adminIds }: DecideContext,
): BotAction | undefined {
  const decision = decisionOf(reaction.key);
  if (decision === undefined || !adminIds.has(reaction.sender)) {
    return undefined;
  }
  return {
    kind: "room-decision",
    decision,
    roomId: reaction.roomId,
    reactionEventId: reaction.eventId,
    promptEventId: reaction.targetEventId,
    admin: reaction.sender,
  };
}

export function decide(event: RoomEvent, context: DecideContext): BotAction {
  if (event.sender === context.botUserId) {
    return { kind: "ignore", reason: "own-event" };
  }
  const decision =
    event.kind === "reaction" ? adminDecision(event, context) : undefined;
  if (decision !== undefined) return decision;
  if (
    !context.roomIds.has(event.roomId) &&
    !fromAdminInPrivate(event, context)
  ) {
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
