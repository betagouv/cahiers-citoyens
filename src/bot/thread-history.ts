import type { FetchedEvent } from "../lib/tchap-account";
import type { ConversationTurn } from "./agent/ask-database";
import { mentionText } from "./mention-text";
import { truncate } from "./truncate";

// Assez pour suivre l'échange, assez court pour le contexte du modèle.
export const MAX_HISTORY_TURNS = 12;
const MAX_TURN_LENGTH = 1000;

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
// `undefined` quand l'assistant n'y a jamais écrit : le fil n'est pas une
// conversation avec lui.
export function questionHistory(
  thread: readonly FetchedEvent[],
  botUserId: string,
  currentEventId: string,
): ConversationTurn[] | undefined {
  if (!thread.some((event) => event.sender === botUserId)) return undefined;
  return thread
    .filter((event) => event.eventId !== currentEventId)
    .flatMap((event) => turnOf(event, botUserId))
    .slice(-MAX_HISTORY_TURNS);
}
