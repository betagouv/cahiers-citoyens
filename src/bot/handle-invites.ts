import type { BotDeps } from "./bot-deps";
import type { AdminRooms } from "./admin-room";
import { ROOM_BUTTONS, type RoomFacts, promptContent } from "./room-prompt";
import type { RoomInvite } from "./room-invite";
import type { RoomRegistry } from "./room-registry";
import { bestEffort, errorMessage } from "./respond";

// Ce que les invitations et les décisions de l'admin demandent du worker.
export interface RoomSession {
  rooms: RoomRegistry;
  // Vide : les invitations hors liste restent ignorées, comme avant l'admin.
  adminIds: ReadonlySet<string>;
  adminRooms: AdminRooms;
}

async function quietly<T>(task: () => Promise<T>): Promise<T | undefined> {
  try {
    return await task();
  } catch {
    return undefined;
  }
}

async function roomFacts(
  invite: RoomInvite,
  inviter: string,
  deps: BotDeps,
): Promise<RoomFacts> {
  return {
    roomId: invite.roomId,
    inviter,
    inviterName: await quietly(() => deps.displayName(inviter)),
    name: invite.name,
    memberCount: await quietly(() => deps.memberCount(invite.roomId)),
    encrypted: invite.encrypted,
  };
}

// Envoie la demande à un admin, avec ses deux boutons. `txnId` tiré du lot :
// un lot rejoué ne double pas la demande, une nouvelle invitation en fait une
// nouvelle.
async function prompt(
  adminId: string,
  facts: RoomFacts,
  txnId: string,
  { adminRooms }: RoomSession,
  deps: BotDeps,
): Promise<void> {
  const roomId = await adminRooms.roomOf(adminId);
  const eventId = await deps.send(roomId, promptContent(facts), txnId);
  for (const [decision, key] of Object.entries(ROOM_BUTTONS)) {
    await bestEffort(
      () => deps.react(roomId, eventId, key, `${txnId}-${decision}`),
      "bot.react-failed",
      deps,
    );
  }
}

// La demande est gardée en attente dès qu'un admin l'a reçue.
async function requestApproval(
  invite: RoomInvite,
  token: string,
  session: RoomSession,
  deps: BotDeps,
): Promise<void> {
  const { roomId, inviter } = invite;
  if (inviter === undefined) {
    deps.log({
      event: "bot.room-request-failed",
      room: roomId,
      error: "invitation sans expéditeur",
    });
    return;
  }
  const facts = await roomFacts(invite, inviter, deps);
  let prompted = false;
  for (const adminId of session.adminIds) {
    try {
      await prompt(
        adminId,
        facts,
        `room-request-${token}-${roomId}-${adminId}`,
        session,
        deps,
      );
      prompted = true;
    } catch (error) {
      deps.log({
        event: "bot.room-request-failed",
        room: roomId,
        error: errorMessage(error),
      });
    }
  }
  if (prompted) {
    await session.rooms.track({ status: "pending", roomId, inviter });
  }
}

// Un salon autorisé se rejoint aussitôt. Un autre attend l'accord d'un admin,
// sauf sans admin : il est ignoré. Un échec est journalisé sans faire
// échouer le cycle, qui ne doit pas rester bloqué sur une invitation.
export async function handleInvites(
  invites: readonly RoomInvite[],
  token: string,
  session: RoomSession,
  deps: BotDeps,
): Promise<void> {
  for (const invite of invites) {
    if (session.rooms.allowed.has(invite.roomId)) {
      try {
        await deps.join(invite.roomId);
      } catch (error) {
        deps.log({ event: "bot.join-failed", error: errorMessage(error) });
      }
    } else if (
      session.adminIds.size > 0 &&
      session.rooms.status(invite.roomId) !== "pending"
    ) {
      await requestApproval(invite, token, session, deps);
    }
  }
}

// Un salon autorisé que l'assistant a quitté, ou dont il a été exclu ou
// banni, sort de la liste.
export async function handleLeaves(
  roomIds: readonly string[],
  { rooms }: RoomSession,
): Promise<void> {
  for (const roomId of roomIds.filter((id) => rooms.allowed.has(id))) {
    await rooms.remove(roomId);
  }
}
