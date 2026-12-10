import {
  KeysBackupRequest,
  KeysClaimRequest,
  KeysQueryRequest,
  RoomMessageRequest,
  SignatureUploadRequest,
  ToDeviceRequest,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { IDBFactory } from "fake-indexeddb";
import { serialize } from "node:v8";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KeysRequest } from "../lib/tchap-keys";
import {
  type DeviceDeps,
  type RequestQueue,
  openBotDevice,
  sendOutgoingRequests,
} from "./crypto-device";
import type { SyncCryptoChanges } from "./matrix-sync";

const IDENTITY = { userId: "@bot:matrix.test", deviceId: "BOTDEVICE" };
const PASSPHRASE = "phrase-fictive";

// Un lot où le serveur garde les 50 clés à usage unique publiées.
const SYNCED: SyncCryptoChanges = {
  toDeviceEvents: [],
  changedUserIds: [],
  leftUserIds: [],
  oneTimeKeyCounts: { signed_curve25519: 50 },
  unusedFallbackKeyTypes: ["signed_curve25519"],
};

// Chaque nouveau processus part d'un IndexedDB vide.
function restartProcess(): void {
  vi.stubGlobal("indexedDB", new IDBFactory());
}

beforeEach(restartProcess);

// Un serveur Matrix qui accepte tout : `sent` garde le genre de chaque
// requête et son corps.
function fakeServer(failures: string[] = []): DeviceDeps & {
  sent: [KeysRequest["kind"], unknown][];
  lines: unknown[];
} {
  const sent: [KeysRequest["kind"], unknown][] = [];
  const lines: unknown[] = [];
  return {
    sent,
    lines,
    async sendKeysRequest(request) {
      sent.push([request.kind, JSON.parse(request.body)]);
      if (failures.shift() === request.kind) throw new Error("Tchap en 502");
      return request.kind === "keys-upload"
        ? JSON.stringify({ one_time_key_counts: { signed_curve25519: 50 } })
        : JSON.stringify({
            device_keys: { "@bot:matrix.test": {} },
            failures: {},
          });
    },
    log: (line) => lines.push(line),
  };
}

function kinds(server: { sent: [string, unknown][] }): string[] {
  return server.sent.splice(0).map(([kind]) => kind);
}

describe("openBotDevice", () => {
  it("publie au premier lot les clés d'un appareil neuf, à sa clé d'identité", async () => {
    const server = fakeServer();
    const device = await openBotDevice(IDENTITY, PASSPHRASE, undefined, server);

    await device.receiveSync({ ...SYNCED, oneTimeKeyCounts: {} });

    expect(server.sent[0]).toMatchObject([
      "keys-upload",
      {
        device_keys: {
          user_id: "@bot:matrix.test",
          device_id: "BOTDEVICE",
          keys: { "curve25519:BOTDEVICE": device.identityKey },
        },
      },
    ]);
    expect(kinds(server)).toEqual(["keys-upload", "keys-query"]);
  });

  it("retrouve après un redémarrage la même identité, sans republier ses clés", async () => {
    const server = fakeServer();
    const first = await openBotDevice(IDENTITY, PASSPHRASE, undefined, server);
    await first.receiveSync({ ...SYNCED, oneTimeKeyCounts: {} });
    await first.receiveSync(SYNCED);
    const snapshot = await first.snapshot();
    const published = kinds(server);

    restartProcess();
    const second = await openBotDevice(
      IDENTITY,
      PASSPHRASE,
      snapshot.store,
      server,
    );
    await second.receiveSync(SYNCED);

    expect(snapshot.deviceId).toBe("BOTDEVICE");
    expect(second.identityKey).toBe(first.identityKey);
    expect([published, kinds(server)]).toEqual([
      ["keys-upload", "keys-query"],
      [],
    ]);
  });

  it("garde l'instantané chiffré : la clé d'identité n'y paraît pas, une autre phrase ne l'ouvre pas", async () => {
    const device = await openBotDevice(
      IDENTITY,
      PASSPHRASE,
      undefined,
      fakeServer(),
    );
    const { store } = await device.snapshot();
    restartProcess();

    expect(Buffer.from(store, "base64").includes(device.identityKey)).toBe(
      false,
    );
    await expect(
      openBotDevice(IDENTITY, "autre-phrase", store, fakeServer()),
    ).rejects.toThrow("An object failed to be decrypted while unpickling");
  });

  it("refuse un instantané illisible", async () => {
    const store = serialize([{ nom: "pas un instantané" }]).toString("base64");

    await expect(
      openBotDevice(IDENTITY, PASSPHRASE, store, fakeServer()),
    ).rejects.toThrow("Instantané de l'appareil illisible");
  });

  it("journalise une publication refusée et la renvoie au lot suivant", async () => {
    const server = fakeServer(["keys-upload"]);
    const device = await openBotDevice(IDENTITY, PASSPHRASE, undefined, server);

    await device.receiveSync({ ...SYNCED, oneTimeKeyCounts: {} });
    await device.receiveSync({ ...SYNCED, oneTimeKeyCounts: {} });

    expect(server.lines).toEqual([
      {
        event: "bot.crypto-request-failed",
        request: "keys-upload",
        error: "Tchap en 502",
      },
    ]);
    expect(kinds(server)).toEqual(["keys-upload", "keys-query", "keys-upload"]);
  });
});

describe("openBotDevice, lot après lot", () => {
  it("redemande les appareils d'un compte que le serveur dit changés, et rien sinon", async () => {
    const server = fakeServer();
    const device = await openBotDevice(IDENTITY, PASSPHRASE, undefined, server);
    await device.receiveSync({ ...SYNCED, oneTimeKeyCounts: {} });
    await device.receiveSync(SYNCED);
    kinds(server);

    await device.receiveSync({
      ...SYNCED,
      leftUserIds: ["@alice:matrix.test"],
    });
    const unchanged = kinds(server);
    await device.receiveSync({
      ...SYNCED,
      changedUserIds: ["@bot:matrix.test"],
      unusedFallbackKeyTypes: undefined,
    });

    expect([unchanged, server.sent]).toEqual([
      [],
      [["keys-query", { device_keys: { "@bot:matrix.test": [] } }]],
    ]);
  });
});

describe("sendOutgoingRequests", () => {
  it("envoie chaque requête à sa route, marque chacune envoyée et journalise celles qu'il ne sait pas envoyer", async () => {
    const queue = {
      outgoingRequests: vi.fn<RequestQueue["outgoingRequests"]>(async () => [
        new KeysQueryRequest("q", '{"device_keys":{}}'),
        new KeysClaimRequest("c", '{"one_time_keys":{}}'),
        new SignatureUploadRequest("s", "{}"),
        new ToDeviceRequest("t", "m.room_key", "txn1", '{"messages":{}}'),
        new RoomMessageRequest(
          "r",
          "!salon:matrix.test",
          "txn2",
          "m.key.verification.ready",
          "{}",
        ),
        new KeysBackupRequest("b", "{}", "1"),
      ]),
      markRequestAsSent: vi.fn<RequestQueue["markRequestAsSent"]>(
        async () => true,
      ),
    };
    const server = fakeServer();

    await sendOutgoingRequests(queue, server);

    expect(server.sent).toEqual([
      ["keys-query", { device_keys: {} }],
      ["keys-claim", { one_time_keys: {} }],
      ["signature-upload", {}],
      ["to-device", { messages: {} }],
    ]);
    expect(queue.markRequestAsSent.mock.calls.map(([id]) => id)).toEqual([
      "q",
      "c",
      "s",
      "t",
    ]);
    expect(server.lines).toEqual([
      { event: "bot.crypto-request-skipped", request: "RoomMessageRequest" },
      { event: "bot.crypto-request-skipped", request: "KeysBackupRequest" },
    ]);
  });
});
