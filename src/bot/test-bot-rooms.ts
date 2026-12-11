import { vi } from "vitest";
import type { SealedRoom } from "../lib/bot-api/room-request";
import type { BotDeps } from "./bot-deps";
import { createRoomSeal } from "./room-seal";

export const SEAL = createRoomSeal("phrase-fictive");

// La base relit `allowed` et aucune demande ; chaque écriture réussit.
export function fakeRoomStore(
  trace: unknown[],
  allowed: SealedRoom[],
): Pick<
  BotDeps,
  "readRooms" | "writeAllowedRoom" | "removeAllowedRoom" | "writeRoomRequest"
> {
  return {
    readRooms: vi.fn(async () => ({ allowed, requests: [] })),
    writeAllowedRoom: vi.fn<BotDeps["writeAllowedRoom"]>(
      async (epoch, room) => {
        trace.push(["allow", epoch, room]);
        return "written";
      },
    ),
    removeAllowedRoom: vi.fn<BotDeps["removeAllowedRoom"]>(
      async (epoch, roomId) => {
        trace.push(["remove", epoch, roomId]);
        return "written";
      },
    ),
    writeRoomRequest: vi.fn<BotDeps["writeRoomRequest"]>(
      async (epoch, request) => {
        trace.push(["request", epoch, request]);
        return "written";
      },
    ),
  };
}

export const ADMIN = "@admin:matrix.test";
export const ADMIN_ROOM = "!admin:matrix.test";

// Rejoindre et refuser réussissent ; le salon privé avec `ADMIN` existe
// déjà, chiffré ; un salon invité compte 4 membres.
export function fakeRoomDeps(
  trace: unknown[],
  botUserId: string,
): Pick<
  BotDeps,
  | "join"
  | "leave"
  | "memberCount"
  | "members"
  | "stateContent"
  | "directRooms"
  | "saveDirectRooms"
  | "createDirectRoom"
> {
  return {
    join: vi.fn<BotDeps["join"]>(async (roomId) => {
      trace.push(["join", roomId]);
      return "done";
    }),
    leave: vi.fn<BotDeps["leave"]>(async (roomId) => {
      trace.push(["leave", roomId]);
      return "done";
    }),
    memberCount: vi.fn(async () => 4),
    members: vi.fn(async () => [
      { userId: botUserId, membership: "join" as const },
      { userId: ADMIN, membership: "join" as const },
    ]),
    stateContent: vi.fn(async () => ({ algorithm: "m.megolm.v1.aes-sha2" })),
    directRooms: vi.fn(async () => ({ [ADMIN]: [ADMIN_ROOM] })),
    saveDirectRooms: vi.fn(async (userId, rooms) => {
      trace.push(["direct", userId, rooms]);
    }),
    createDirectRoom: vi.fn(async (inviteeId: string) => {
      trace.push(["create-direct", inviteeId]);
      return "!nouveau-prive:matrix.test";
    }),
  };
}
