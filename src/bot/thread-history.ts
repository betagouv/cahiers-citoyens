import { ANSWER_KEY } from "../lib/tchap";
import type { FetchedEvent } from "../lib/tchap-account";
import type { ConversationTurn } from "./agent/ask-database";
import { mentionText } from "./mention-text";
import { truncate } from "./truncate";

// Assez pour suivre l'échange, assez court pour le contexte du modèle.
export const MAX_HISTORY_TURNS = 12;
const MAX_TURN_LENGTH = 1000;

function isAnswer(event: FetchedEvent, botUserId: string): boolean {
  return event.sender === botUserId && event.content[ANSWER_KEY] === true;
}

function turnOf(
  { sender, content }: FetchedEvent,
  botUserId: string,
): ConversationTurn[] {
  const { body, formatted_body: html } = content;
  if (typeof body !== "string") return [];
  const assistant = sender === botUserId;
  const text = assistant
    ? body.trim()
    : mentionText(
        { body, formattedBody: typeof html === "string" ? html : undefined },
        botUserId,
      );
  if (text === "") return [];
  return [
    {
      role: assistant ? "assistant" : "user",
      text: truncate(text, MAX_TURN_LENGTH),
    },
  ];
}

// L'échange déjà tenu dans le fil, racine comprise, sans le message traité.
// `undefined` quand aucune réponse de l'assistant à une question n'y figure :
// un fil de signalement, où les modérateurs discutent entre eux.
export function questionHistory(
  thread: readonly FetchedEvent[],
  botUserId: string,
  currentEventId: string,
): ConversationTurn[] | undefined {
  if (!thread.some((event) => isAnswer(event, botUserId))) return undefined;
  return thread
    .filter((event) => event.eventId !== currentEventId)
    .flatMap((event) => turnOf(event, botUserId))
    .slice(-MAX_HISTORY_TURNS);
}
