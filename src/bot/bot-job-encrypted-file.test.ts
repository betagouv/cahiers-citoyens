import { IDBFactory } from "fake-indexeddb";
import { beforeEach, expect, it, vi } from "vitest";
import type { Fetch } from "../lib/tchap";
import { runBotJob } from "./bot-job";
import { HASH_MISMATCH } from "./file-source";
import { ALICE, ALICE_DEVICE, aliceInRoom } from "./test-alice";
import { type ElementFile, encryptLikeElement } from "./test-encrypted-file";
import {
  ENV,
  matrixRuntime,
  publishedKeys,
  sentBodies,
  sentStore,
  sentToDevice,
} from "./test-matrix-runtime";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

beforeEach(() => {
  fake.reset();
  vi.stubGlobal("indexedDB", new IDBFactory());
});

const ROOM = "!equipe:matrix.test";
const ZIP = new TextEncoder().encode("PK\u0003\u0004 cahiers de novembre");

function zipMessage(file: ElementFile) {
  return { msgtype: "m.file", body: "cahiers.zip", file };
}

// Alice, modératrice, poste dans un salon chiffré un ZIP chiffré comme
// Element, puis un second dont le chiffré servi par le serveur est altéré.
it("dépose le ZIP chiffré d'un modérateur en clair, et refuse un chiffré altéré", async () => {
  const first = matrixRuntime([]);
  fake.reply([]);
  await runBotJob(ENV, first);
  const alice = await aliceInRoom(
    ROOM,
    { userId: "@bot:matrix.test", deviceId: "BOTDEVICE" },
    publishedKeys(first),
  );
  const good = encryptLikeElement(ZIP, "mxc://matrix.test/bon");
  const tampered = encryptLikeElement(ZIP, "mxc://matrix.test/altere");
  tampered.ciphertext[0] ^= 1;

  vi.stubGlobal("indexedDB", new IDBFactory());
  const second = matrixRuntime(
    [
      await alice.encrypt("$z", zipMessage(good.file)),
      await alice.encrypt("$t", zipMessage(tampered.file)),
    ],
    alice.roomKeyEvents,
    {
      members: [ALICE, "@bot:matrix.test"],
      directory: {
        [ALICE]: { [ALICE_DEVICE]: alice.published },
        "@bot:matrix.test": { BOTDEVICE: publishedKeys(first) },
      },
    },
  );
  const serve = second.fetch;
  const uploaded: unknown[] = [];
  second.fetch = vi.fn<Fetch>(async (url, init) => {
    if (url.endsWith("/media/download/matrix.test/bon")) {
      return new Response(good.ciphertext);
    }
    if (url.endsWith("/media/download/matrix.test/altere")) {
      return new Response(tampered.ciphertext);
    }
    if (url.includes("/put/incoming/")) uploaded.push(init.body);
    return serve(url, init);
  });
  fake.reply([
    ["sync.next_batch", "s2"],
    ["crypto.device_id", "BOTDEVICE"],
    ["crypto.store", sentStore(first)],
  ]);

  await expect(
    runBotJob({ ...ENV, TCHAP_MODERATOR_IDS: ALICE }, second),
  ).resolves.toBe(0);

  expect(uploaded).toEqual([new Uint8Array(ZIP)]);
  expect(second.lines).toContainEqual({
    event: "bot.delivery-failed",
    step: "decrypt",
    error: HASH_MISMATCH,
  });
  expect(second.api.map(({ path, body }) => [path, body])).toEqual([
    ["/api/bot/epoch", {}],
    ["/api/bot/rooms/allowed", expect.objectContaining({ roomId: ROOM })],
    ["/api/bot/deliveries", {}],
    ["/api/bot/deliveries/notify", {}],
    ["/api/bot/audit", expect.objectContaining({ outcome: "received" })],
    ["/api/bot/audit", expect.objectContaining({ outcome: "failed" })],
    ["/api/bot/crypto-state", expect.objectContaining({ token: "s2" })],
    ["/api/bot/audit", expect.objectContaining({ outcome: "applied" })],
    ["/api/bot/crypto-state", expect.objectContaining({ token: "s2" })],
  ]);

  const replies = await Promise.all(
    sentBodies(second, "/send/m.room.encrypted/").map((content, index) =>
      alice.read(sentToDevice(second), {
        type: "m.room.encrypted",
        event_id: `$r${index}`,
        sender: "@bot:matrix.test",
        origin_server_ts: 1_765_360_000_000,
        room_id: ROOM,
        content,
      }),
    ),
  );
  const [received, refused, report] = replies.map((reply) =>
    JSON.stringify(reply),
  );
  expect(replies).toHaveLength(3);
  expect(received).toContain("dépôt bien reçu");
  expect(refused).toContain("Je n’arrive pas à le déchiffrer.");
  expect(report).toContain("est publié");

  const written = JSON.stringify([second.lines, second.api]);
  for (const { file } of [good, tampered]) {
    expect(written).not.toContain(file.key.k);
  }
});
