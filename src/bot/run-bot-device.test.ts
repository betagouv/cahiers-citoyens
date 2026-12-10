import { describe, expect, it, vi } from "vitest";
import type { BotDeps } from "./bot-deps";
import { runBot } from "./run-bot";
import {
  BOT,
  DEVICE,
  EPOCH,
  ROOM,
  batch,
  fakeDeps,
  fakeDevice,
} from "./test-bot-deps";

const SETTINGS = {
  roomIds: new Set([ROOM]),
  moderatorIds: new Set(["@modo:matrix.test"]),
};

// Un appareil qui trace chaque instantané pris, numérotés.
function tracedDevice(deps: BotDeps & { trace: unknown[] }) {
  let snapshots = 0;
  return async () => ({
    device: {
      ...fakeDevice(),
      async snapshot() {
        snapshots += 1;
        deps.trace.push(["snapshot", snapshots]);
        return { deviceId: DEVICE, store: `instantané-${snapshots}` };
      },
    },
    reads: deps,
    writes: deps,
  });
}

function started(restored: boolean) {
  return {
    event: "bot.started",
    user: BOT,
    device: DEVICE,
    identityKey: "cle-identite",
    restored,
    epoch: EPOCH,
  };
}

describe("runBot et l'appareil de chiffrement", () => {
  it("prend sa génération avant de relire l'état, puis garde chaque jeton avec l'instantané du même lot, sous cette génération", async () => {
    const deps = fakeDeps(undefined, [
      batch("s1"),
      batch("s2", { invitedRoomIds: [ROOM] }),
    ]);
    deps.claimEpoch = async () => {
      deps.trace.push(["claim"]);
      return EPOCH;
    };
    deps.readCryptoState = async () => {
      deps.trace.push(["read"]);
      return { token: undefined, device: undefined };
    };
    deps.openDevice = tracedDevice(deps);

    await runBot(SETTINGS, deps);

    expect(deps.trace).toEqual([
      ["claim"],
      ["read"],
      ["log", started(false)],
      ["sync", undefined],
      ["snapshot", 1],
      ["state", "s1"],
      ["sync", "s1"],
      ["join", ROOM],
      ["snapshot", 2],
      ["state", "s2"],
    ]);
    expect(vi.mocked(deps.writeCryptoState).mock.calls[1]).toEqual([
      {
        epoch: EPOCH,
        token: "s2",
        device: { deviceId: DEVICE, store: "instantané-2" },
      },
    ]);
  });

  it("lit les lots par l'appareil ouvert, qui les déchiffre", async () => {
    const deps = fakeDeps("s1", [batch("s2")]);
    const opened = vi.fn(async () => batch("s2"));
    const reads = { ...deps, sync: opened };
    deps.openDevice = async () => ({
      device: fakeDevice(),
      reads,
      writes: deps,
    });
    deps.shouldStop = () => opened.mock.calls.length > 0;

    await runBot(SETTINGS, deps);

    expect(opened).toHaveBeenCalledWith("s1");
    expect(deps.sync).not.toHaveBeenCalled();
  });

  it("rouvre l'appareil sur son instantané et reprend au jeton gardé", async () => {
    const deps = fakeDeps("s1", [batch("s2")]);
    deps.readCryptoState = async () => ({
      token: "s1",
      device: { deviceId: DEVICE, store: "instantané-s1" },
    });

    await runBot(SETTINGS, deps);

    expect(deps.openDevice).toHaveBeenCalledWith(
      { userId: BOT, deviceId: DEVICE },
      "instantané-s1",
    );
    expect(deps.trace.slice(0, 2)).toEqual([
      ["log", started(true)],
      ["sync", "s1"],
    ]);
  });

  it("repart d'un stockage vide quand le jeton d'accès désigne un autre appareil, et le journalise", async () => {
    const deps = fakeDeps("s1", [batch("s2")]);
    deps.readCryptoState = async () => ({
      token: "s1",
      device: { deviceId: "ANCIEN", store: "instantané-ancien" },
    });

    await runBot(SETTINGS, deps);

    expect(deps.openDevice).toHaveBeenCalledWith(
      { userId: BOT, deviceId: DEVICE },
      undefined,
    );
    expect(deps.trace.slice(0, 3)).toEqual([
      [
        "log",
        { event: "bot.device-changed", previous: "ANCIEN", current: DEVICE },
      ],
      ["log", started(false)],
      ["sync", "s1"],
    ]);
  });

  it("rejoue le lot au même jeton quand l'instantané échoue, sans rien garder", async () => {
    const deps = fakeDeps("s1", [batch("s2"), batch("s2")]);
    const device = fakeDevice();
    vi.mocked(device.snapshot).mockRejectedValueOnce(
      new Error("stockage plein"),
    );
    deps.openDevice = async () => ({ device, reads: deps, writes: deps });

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(1)).toEqual([
      ["sync", "s1"],
      ["log", { event: "bot.cycle-failed", error: "stockage plein" }],
      ["sleep", 5_000],
      ["sync", "s1"],
      ["state", "s2"],
    ]);
  });
});

// Le signal d'arrêt arrive après `sleeps` attentes.
function stopAfterSleeps(
  deps: BotDeps & { trace: unknown[] },
  sleeps: number,
): void {
  deps.shouldStop = () =>
    deps.trace.filter((entry) => Array.isArray(entry) && entry[0] === "sleep")
      .length >= sleeps;
}

describe("runBot quand un worker plus récent a pris la main", () => {
  it("cesse au premier état refusé de lire et d'écrire, puis attend le signal d'arrêt", async () => {
    const deps = fakeDeps("s1", [batch("s2"), batch("s3"), batch("s4")]);
    vi.mocked(deps.writeCryptoState)
      .mockResolvedValueOnce("written")
      .mockResolvedValueOnce("superseded");
    stopAfterSleeps(deps, 2);

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(1)).toEqual([
      ["sync", "s1"],
      ["sync", "s2"],
      ["log", { event: "bot.superseded", epoch: EPOCH }],
      ["sleep", 5_000],
      ["sleep", 5_000],
    ]);
  });

  it("cesse dès le premier lot d'un tout premier démarrage", async () => {
    const deps = fakeDeps(undefined, [batch("s1"), batch("s2")]);
    vi.mocked(deps.writeCryptoState).mockResolvedValueOnce("superseded");
    stopAfterSleeps(deps, 1);

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(1)).toEqual([
      ["sync", undefined],
      ["log", { event: "bot.superseded", epoch: EPOCH }],
      ["sleep", 5_000],
    ]);
  });
});
