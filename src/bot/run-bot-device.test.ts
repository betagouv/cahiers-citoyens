import { describe, expect, it, vi } from "vitest";
import type { BotDeps } from "./bot-deps";
import { runBot } from "./run-bot";
import {
  BOT,
  DEVICE,
  NO_CRYPTO_CHANGES,
  ROOM,
  batch,
  fakeDeps,
} from "./test-bot-deps";

const SETTINGS = {
  roomIds: new Set([ROOM]),
  moderatorIds: new Set(["@modo:matrix.test"]),
};

const ROOM_KEY = { type: "m.room.encrypted", sender: "@alice:matrix.test" };

// Un appareil qui trace chaque lot reçu et chaque instantané pris, numérotés.
function tracedDevice(trace: unknown[]): BotDeps["openDevice"] {
  let snapshots = 0;
  return async () => ({
    identityKey: "cle-identite",
    async receiveSync(changes) {
      trace.push(["crypto", changes.toDeviceEvents]);
    },
    async snapshot() {
      snapshots += 1;
      trace.push(["snapshot", snapshots]);
      return { deviceId: DEVICE, store: `instantané-${snapshots}` };
    },
  });
}

function started(restored: boolean) {
  return {
    event: "bot.started",
    user: BOT,
    device: DEVICE,
    identityKey: "cle-identite",
    restored,
  };
}

describe("runBot et l'appareil de chiffrement", () => {
  it("passe chaque lot à l'appareil avant ses événements, premier lot compris, et garde le jeton avec l'instantané du même lot", async () => {
    const crypto = { ...NO_CRYPTO_CHANGES, toDeviceEvents: [ROOM_KEY] };
    const deps = fakeDeps(undefined, [
      batch("s1", { crypto }),
      batch("s2", { crypto, invitedRoomIds: [ROOM] }),
    ]);
    deps.openDevice = tracedDevice(deps.trace);

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(1)).toEqual([
      ["sync", undefined],
      ["crypto", [ROOM_KEY]],
      ["snapshot", 1],
      ["state", "s1"],
      ["sync", "s1"],
      ["crypto", [ROOM_KEY]],
      ["join", ROOM],
      ["snapshot", 2],
      ["state", "s2"],
    ]);
    expect(vi.mocked(deps.writeCryptoState).mock.calls[1]).toEqual([
      { token: "s2", device: { deviceId: DEVICE, store: "instantané-2" } },
    ]);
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

  it("rejoue le lot au même jeton quand l'appareil échoue, sans rien garder", async () => {
    const deps = fakeDeps("s1", [batch("s2"), batch("s2")]);
    const device = await deps.openDevice(
      { userId: BOT, deviceId: DEVICE },
      undefined,
    );
    vi.mocked(device.receiveSync).mockRejectedValueOnce(
      new Error("stockage plein"),
    );
    deps.openDevice = async () => device;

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
