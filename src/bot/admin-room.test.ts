import { describe, expect, it, vi } from "vitest";
import type { RoomMember } from "../lib/tchap-room";
import { type AdminRoomDeps, openAdminRooms } from "./admin-room";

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
    log: vi.fn((line) => {
      trace.push(["log", line]);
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

const ADMINS = new Set([ADMIN]);

describe("openAdminRooms", () => {
  it("retrouve au démarrage le salon privé le plus récent où l'admin est, chiffré, une fois par processus", async () => {
    const deps = setUp(
      { [ADMIN]: ["!ancien:matrix.test", "!recent:matrix.test"] },
      {
        "!ancien:matrix.test": { members: [BOT, ADMIN], encrypted: true },
        "!recent:matrix.test": { members: [BOT, ADMIN], encrypted: true },
      },
    );
    const rooms = await openAdminRooms(BOT, ADMINS, deps);

    expect([...rooms.ids]).toEqual(["!recent:matrix.test"]);
    await expect(rooms.roomOf(ADMIN)).resolves.toBe("!recent:matrix.test");
    await expect(rooms.roomOf(ADMIN)).resolves.toBe("!recent:matrix.test");

    expect(deps.trace).toEqual([["direct", BOT]]);
  });

  it("sans admin, ne lit rien", async () => {
    const deps = setUp({}, {});

    const rooms = await openAdminRooms(BOT, new Set(), deps);

    expect(rooms.ids.size).toBe(0);
    expect(deps.trace).toEqual([]);
  });

  it("démarre quand m.direct est illisible, et retrouve le salon à la première demande", async () => {
    const deps = setUp(
      { [ADMIN]: ["!prive:matrix.test"] },
      { "!prive:matrix.test": { members: [BOT, ADMIN], encrypted: true } },
    );
    deps.directRooms = vi
      .fn<AdminRoomDeps["directRooms"]>()
      .mockRejectedValueOnce(new Error("Tchap en 500"))
      .mockResolvedValue({ [ADMIN]: ["!prive:matrix.test"] });

    const rooms = await openAdminRooms(BOT, ADMINS, deps);

    expect(rooms.ids.size).toBe(0);
    expect(deps.trace).toEqual([
      ["log", { event: "bot.lookup-failed", error: "Tchap en 500" }],
    ]);
    await expect(rooms.roomOf(ADMIN)).resolves.toBe("!prive:matrix.test");
    expect([...rooms.ids]).toEqual(["!prive:matrix.test"]);
  });

  it("ne crée rien au démarrage, et ajoute le salon créé à la première demande", async () => {
    const deps = setUp({}, {});
    const rooms = await openAdminRooms(BOT, ADMINS, deps);

    expect(rooms.ids.size).toBe(0);
    await expect(rooms.roomOf(ADMIN)).resolves.toBe("!cree:matrix.test");
    expect([...rooms.ids]).toEqual(["!cree:matrix.test"]);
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

    const rooms = await openAdminRooms(BOT, ADMINS, deps);
    await expect(rooms.roomOf(ADMIN)).resolves.toBe("!cree:matrix.test");

    expect(deps.trace).toEqual([
      ["direct", BOT],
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

    await (await openAdminRooms(BOT, ADMINS, deps)).roomOf(ADMIN);

    expect(deps.trace.at(-1)).toEqual([
      "save",
      BOT,
      { [ADMIN]: ["!cree:matrix.test"] },
    ]);
  });
});
