import { describe, expect, it, vi } from "vitest";
import type { BotDeps } from "./bot-deps";
import {
  ENV_APPROVER,
  type RegistryDeps,
  migrateEnvRooms,
  openRoomRegistry,
} from "./room-registry";
import { SEAL, fakeRoomStore } from "./test-bot-rooms";

const ROOM = "!equipe:matrix.test";
const EPOCH = 7;
const NOW = Date.parse("2026-12-11T09:30:00.000Z");

const SEALED = SEAL.seal({
  roomId: ROOM,
  approvedBy: "@admin:matrix.test",
  approvedAt: "2026-12-01T09:00:00.000Z",
});

function setUp(): {
  deps: RegistryDeps;
  trace: unknown[];
} {
  const trace: unknown[] = [];
  const deps: RegistryDeps = {
    ...fakeRoomStore(trace, []),
    epoch: EPOCH,
    seal: SEAL,
    now: () => NOW,
    log: vi.fn<BotDeps["log"]>((line) => {
      trace.push(["log", line]);
    }),
  };
  return { deps, trace };
}

describe("openRoomRegistry", () => {
  it("ne garde que les salons au sceau valide, et journalise chacun des autres", () => {
    const { deps, trace } = setUp();
    const forged = [
      { ...SEALED, roomId: "!forge:matrix.test" },
      { ...SEALED, roomId: "!sans-sceau:matrix.test", mac: "" },
    ];

    const registry = openRoomRegistry(
      { allowed: [SEALED, ...forged], requests: [] },
      deps,
    );

    expect([...registry.allowed]).toEqual([ROOM]);
    expect(trace).toEqual([
      ["log", { event: "bot.room-seal-invalid", room: "!forge:matrix.test" }],
      [
        "log",
        { event: "bot.room-seal-invalid", room: "!sans-sceau:matrix.test" },
      ],
    ]);
  });

  it("autorise un salon : sceau sous la génération, puis aussitôt dans la liste", async () => {
    const { deps, trace } = setUp();
    const registry = openRoomRegistry({ allowed: [], requests: [] }, deps);

    await expect(
      registry.allow("!nouveau:matrix.test", "@admin:matrix.test"),
    ).resolves.toBe("written");

    const approval = {
      roomId: "!nouveau:matrix.test",
      approvedBy: "@admin:matrix.test",
      approvedAt: "2026-12-11T09:30:00.000Z",
    };
    expect(trace).toEqual([
      ["allow", EPOCH, SEAL.seal(approval)],
      [
        "log",
        {
          event: "bot.room-allowed",
          room: "!nouveau:matrix.test",
          by: "@admin:matrix.test",
        },
      ],
    ]);
    expect(registry.allowed.has("!nouveau:matrix.test")).toBe(true);
  });

  it("retire un salon de la base puis de la liste", async () => {
    const { deps, trace } = setUp();
    const registry = openRoomRegistry(
      { allowed: [SEALED], requests: [] },
      deps,
    );

    await registry.remove(ROOM);

    expect(trace).toEqual([
      ["remove", EPOCH, ROOM],
      ["log", { event: "bot.room-removed", room: ROOM }],
    ]);
    expect(registry.allowed.size).toBe(0);
  });

  it("suit l'état de chaque demande, relu puis écrit", async () => {
    const { deps, trace } = setUp();
    const registry = openRoomRegistry(
      {
        allowed: [],
        requests: [{ roomId: "!a:matrix.test", status: "refused" }],
      },
      deps,
    );
    const request = {
      status: "pending" as const,
      roomId: "!b:matrix.test",
      inviter: "@alice:matrix.test",
    };

    await registry.track(request);

    expect(trace).toEqual([["request", EPOCH, request]]);
    expect(
      ["!a:matrix.test", "!b:matrix.test", "!c:matrix.test"].map(
        registry.status,
      ),
    ).toEqual(["refused", "pending", undefined]);
  });

  it("ne change rien en mémoire sous une génération dépassée", async () => {
    const { deps } = setUp();
    deps.writeAllowedRoom = async () => "superseded";
    deps.removeAllowedRoom = async () => "superseded";
    deps.writeRoomRequest = async () => "superseded";
    const registry = openRoomRegistry(
      { allowed: [SEALED], requests: [] },
      deps,
    );

    await expect(registry.allow("!b:matrix.test", "@a:m")).resolves.toBe(
      "superseded",
    );
    await expect(registry.remove(ROOM)).resolves.toBe("superseded");
    await expect(
      registry.track({ status: "pending", roomId: ROOM, inviter: "@a:m" }),
    ).resolves.toBe("superseded");

    expect([...registry.allowed]).toEqual([ROOM]);
    expect(registry.status(ROOM)).toBeUndefined();
    expect(deps.log).not.toHaveBeenCalled();
  });
});

describe("migrateEnvRooms", () => {
  it("inscrit les salons de la variable, scellés, puis ne réécrit rien au démarrage suivant", async () => {
    const first = setUp();
    const envRoomIds = new Set([ROOM, "!b:matrix.test"]);
    await migrateEnvRooms(
      openRoomRegistry({ allowed: [], requests: [] }, first.deps),
      envRoomIds,
    );
    const written = vi
      .mocked(first.deps.writeAllowedRoom)
      .mock.calls.map(([, room]) => room);

    const second = setUp();
    await migrateEnvRooms(
      openRoomRegistry({ allowed: written, requests: [] }, second.deps),
      envRoomIds,
    );

    expect(written).toMatchObject([
      { roomId: ROOM, approvedBy: ENV_APPROVER },
      { roomId: "!b:matrix.test", approvedBy: ENV_APPROVER },
    ]);
    expect(second.trace).toEqual([]);
  });

  it("rescelle un salon de la variable dont la ligne est forgée", async () => {
    const { deps, trace } = setUp();
    const registry = openRoomRegistry(
      { allowed: [{ ...SEALED, mac: "" }], requests: [] },
      deps,
    );

    await migrateEnvRooms(registry, new Set([ROOM]));

    expect(trace).toEqual([
      ["log", { event: "bot.room-seal-invalid", room: ROOM }],
      [
        "allow",
        EPOCH,
        SEAL.seal({
          roomId: ROOM,
          approvedBy: ENV_APPROVER,
          approvedAt: "2026-12-11T09:30:00.000Z",
        }),
      ],
      ["log", { event: "bot.room-allowed", room: ROOM, by: ENV_APPROVER }],
    ]);
    expect(registry.allowed.has(ROOM)).toBe(true);
  });
});
