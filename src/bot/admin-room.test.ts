import { describe, expect, it, vi } from "vitest";
import type { RoomMember } from "../lib/tchap-room";
import { type AdminRoomDeps, adminRooms } from "./admin-room";

const BOT = "@bot:matrix.test";
const ADMIN = "@admin:matrix.test";

// Salons connus du serveur : leurs membres et leur chiffrement. Un salon
// absent répond 403, comme un salon que l'assistant a quitté.
function setUp(
  direct: Record<string, string[]>,
  rooms: Record<string, { members: string[]; encrypted: boolean }>,
): AdminRoomDeps & { trace: unknown[] } {
  const trace: unknown[] = [];
  function room(roomId: string) {
    const found = rooms[roomId];
    if (found === undefined) throw new Error("Tchap en 403");
    return found;
  }
  return {
    trace,
    directRooms: vi.fn(async (userId: string) => {
      trace.push(["direct", userId]);
      return direct;
    }),
    saveDirectRooms: vi.fn(async (userId, saved) => {
      trace.push(["save", userId, saved]);
    }),
    createDirectRoom: vi.fn(async (inviteeId: string) => {
      trace.push(["create", inviteeId]);
      return "!cree:matrix.test";
    }),
    members: vi.fn(async (roomId: string) =>
      room(roomId).members.map((userId): RoomMember => ({
        userId,
        membership: "join",
      })),
    ),
    stateContent: vi.fn(async (roomId: string) =>
      room(roomId).encrypted
        ? { algorithm: "m.megolm.v1.aes-sha2" }
        : undefined,
    ),
  };
}

describe("adminRooms", () => {
  it("retrouve le salon privé le plus récent où l'admin est, chiffré, une fois par processus", async () => {
    const deps = setUp(
      { [ADMIN]: ["!ancien:matrix.test", "!recent:matrix.test"] },
      {
        "!ancien:matrix.test": { members: [BOT, ADMIN], encrypted: true },
        "!recent:matrix.test": { members: [BOT, ADMIN], encrypted: true },
      },
    );
    const roomOf = adminRooms(BOT, deps);

    await expect(roomOf(ADMIN)).resolves.toBe("!recent:matrix.test");
    await expect(roomOf(ADMIN)).resolves.toBe("!recent:matrix.test");

    expect(deps.trace).toEqual([["direct", BOT]]);
  });

  it("crée un salon chiffré et l'inscrit dans m.direct quand aucun ne sert plus", async () => {
    const deps = setUp(
      {
        "@autre:matrix.test": ["!autre:matrix.test"],
        [ADMIN]: [
          "!quitte:matrix.test",
          "!en-clair:matrix.test",
          "!sans-admin:matrix.test",
        ],
      },
      {
        "!en-clair:matrix.test": { members: [BOT, ADMIN], encrypted: false },
        "!sans-admin:matrix.test": { members: [BOT], encrypted: true },
      },
    );

    await expect(adminRooms(BOT, deps)(ADMIN)).resolves.toBe(
      "!cree:matrix.test",
    );

    expect(deps.trace).toEqual([
      ["direct", BOT],
      ["create", ADMIN],
      [
        "save",
        BOT,
        {
          "@autre:matrix.test": ["!autre:matrix.test"],
          [ADMIN]: [
            "!quitte:matrix.test",
            "!en-clair:matrix.test",
            "!sans-admin:matrix.test",
            "!cree:matrix.test",
          ],
        },
      ],
    ]);
  });

  it("crée le premier salon privé avec un admin", async () => {
    const deps = setUp({}, {});

    await adminRooms(BOT, deps)(ADMIN);

    expect(deps.trace.at(-1)).toEqual([
      "save",
      BOT,
      { [ADMIN]: ["!cree:matrix.test"] },
    ]);
  });
});
