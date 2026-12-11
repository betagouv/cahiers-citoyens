import { ROOM_REQUEST_KEY, type TchapTextContent } from "../lib/tchap";
import type { FetchedEvent } from "../lib/tchap-account";

// Les deux boutons de la demande : des réactions, comme les boutons des
// signalements.
export const ROOM_BUTTONS = { accept: "✅", refuse: "❌" } as const;

export type AdminDecision = keyof typeof ROOM_BUTTONS;

const DECISIONS = ["accept", "refuse"] as const satisfies AdminDecision[];

// Selon le client, la clé arrive avec un sélecteur de variante (U+FE0F) ou
// des espaces autour.
export function decisionOf(key: string): AdminDecision | undefined {
  const label = key.replace(/️/g, "").trim();
  return DECISIONS.find((decision) => ROOM_BUTTONS[decision] === label);
}

// Ce que l'admin voit d'un salon avant de décider.
export interface RoomFacts {
  roomId: string;
  inviter: string;
  // Le nom affiché de qui invite, quand il se trouve.
  inviterName: string | undefined;
  name: string | undefined;
  // `undefined` quand le serveur ne le donne pas.
  memberCount: number | undefined;
  encrypted: boolean;
}

export function roomLabel(name: string | undefined, roomId: string): string {
  return name === undefined ? `sans nom (${roomId})` : `« ${name} »`;
}

export function promptContent(facts: RoomFacts): TchapTextContent {
  const inviter =
    facts.inviterName === undefined
      ? facts.inviter
      : `${facts.inviterName} (${facts.inviter})`;
  const lines = [
    "On m’invite dans un salon. Je le rejoins ?",
    "",
    `Salon : ${roomLabel(facts.name, facts.roomId)}`,
    `Invité par : ${inviter}`,
    `Membres : ${facts.memberCount ?? "inconnu"}`,
    `Chiffré : ${facts.encrypted ? "oui" : "non"}`,
    "",
    `${ROOM_BUTTONS.accept} pour accepter, ${ROOM_BUTTONS.refuse} pour refuser.`,
  ];
  return {
    msgtype: "m.text",
    body: lines.join("\n"),
    [ROOM_REQUEST_KEY]: {
      room_id: facts.roomId,
      inviter: facts.inviter,
      ...(facts.name === undefined ? {} : { name: facts.name }),
    },
  };
}

// Une demande relue sur le message de l'assistant qui la présente.
export interface RoomPrompt {
  eventId: string;
  roomId: string;
  inviter: string;
  name: string | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

// Seul un message de l'assistant compte : le salon à rejoindre se lit dans ce
// que l'assistant a lui-même écrit, jamais en base.
export function parseRoomPrompt(
  event: FetchedEvent,
  botUserId: string,
): RoomPrompt | undefined {
  if (event.sender !== botUserId) return undefined;
  const request = event.content[ROOM_REQUEST_KEY];
  if (
    !isRecord(request) ||
    !isText(request.room_id) ||
    !isText(request.inviter)
  ) {
    return undefined;
  }
  return {
    eventId: event.eventId,
    roomId: request.room_id,
    inviter: request.inviter,
    name: isText(request.name) ? request.name : undefined,
  };
}
