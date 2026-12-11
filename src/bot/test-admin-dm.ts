import { IDBFactory } from "fake-indexeddb";
import { vi } from "vitest";
import type { FakePostgres } from "../test/fake-postgres";
import { runBotJob } from "./bot-job";
import { ALICE, ALICE_DEVICE, aliceInRoom } from "./test-alice";
import { ENV, matrixRuntime, publishedKeys } from "./test-matrix-runtime";

// Alice, admin, et l'assistant dans leur conversation privée chiffrée, avec
// le vrai `OlmMachine` des deux côtés.

export const BOT = { userId: "@bot:matrix.test", deviceId: "BOTDEVICE" };
export const DM = "!prive:matrix.test";

// Alice est l'admin ; l'ancienne liste des salons n'existe plus.
export const ADMIN_ENV = {
  ...ENV,
  TCHAP_BOT_ROOM_IDS: undefined,
  TCHAP_ADMIN_IDS: ALICE,
};

// L'état gardé par le worker précédent : jeton et instantané.
export function savedState(token: string, store: string): string[][] {
  return [
    ["sync.next_batch", token],
    ["crypto.device_id", BOT.deviceId],
    ["crypto.store", store],
  ];
}

// Un premier démarrage publie les clés de l'assistant ; Alice ouvre avec
// lui une session Olm et lui envoie la clé du salon privé.
export async function adminInDm(fake: FakePostgres) {
  const first = matrixRuntime([]);
  fake.reply([]);
  await runBotJob(ADMIN_ENV, first);
  const alice = await aliceInRoom(DM, BOT, publishedKeys(first));
  const encrypted = {
    members: [ALICE, BOT.userId],
    directory: {
      [ALICE]: { [ALICE_DEVICE]: alice.published },
      [BOT.userId]: { [BOT.deviceId]: publishedKeys(first) },
    },
  };
  return { first, alice, encrypted };
}

export function newProcess(): void {
  vi.stubGlobal("indexedDB", new IDBFactory());
}
