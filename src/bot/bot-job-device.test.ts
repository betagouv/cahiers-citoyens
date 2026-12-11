import { IDBFactory } from "fake-indexeddb";
import { beforeEach, expect, it, vi } from "vitest";
import { runBotJob } from "./bot-job";
import {
  ALICE,
  ALICE_DEVICE,
  type PublishedKeys,
  aliceInRoom,
  isPublishedKeys,
} from "./test-alice";
import { ENV, matrixRuntime } from "./test-matrix-runtime";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

// Chaque lancement part d'un processus neuf : IndexedDB vide.
function newProcess(): void {
  vi.stubGlobal("indexedDB", new IDBFactory());
}

beforeEach(() => {
  fake.reset();
  newProcess();
});

// L'instantané envoyé à `PUT /api/bot/crypto-state`.
function sentStore(runtime: ReturnType<typeof matrixRuntime>): string {
  const body = runtime.api.find(
    ({ path }) => path === "/api/bot/crypto-state",
  )?.body;
  if (
    typeof body === "object" &&
    body !== null &&
    "store" in body &&
    typeof body.store === "string"
  ) {
    return body.store;
  }
  throw new Error("aucun instantané envoyé");
}

function identityKey(runtime: ReturnType<typeof matrixRuntime>): string {
  for (const line of runtime.lines) {
    if (line.event === "bot.started") return line.identityKey;
  }
  throw new Error("aucun démarrage");
}

it("garde son appareil par l'API et le retrouve au redémarrage, sans republier ses clés", async () => {
  const first = matrixRuntime([]);
  fake.reply([]);
  await runBotJob(ENV, first);

  newProcess();
  const second = matrixRuntime([]);
  fake.reply([
    ["sync.next_batch", "s2"],
    ["crypto.device_id", "BOTDEVICE"],
    ["crypto.store", sentStore(first)],
  ]);
  await expect(runBotJob(ENV, second)).resolves.toBe(0);

  expect(identityKey(second)).toBe(identityKey(first));
  expect(second.lines).toMatchObject([
    { event: "bot.ask-unconfigured" },
    { event: "bot.started", device: "BOTDEVICE", restored: true },
  ]);
  expect([first.urls, second.urls].map((urls) => urls.slice(0, 4))).toEqual([
    [
      "https://matrix.test/_matrix/client/v3/account/whoami",
      "https://matrix.test/_matrix/client/v3/sync",
      "https://matrix.test/_matrix/client/v3/keys/upload",
      "https://matrix.test/_matrix/client/v3/keys/query",
    ],
    [
      "https://matrix.test/_matrix/client/v3/account/whoami",
      "https://matrix.test/_matrix/client/v3/sync",
      "https://matrix.test/_matrix/client/v3/keys/query",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/join",
    ],
  ]);
});

// Les clés que l'appareil a publiées par `/keys/upload`.
function publishedKeys(
  runtime: ReturnType<typeof matrixRuntime>,
): PublishedKeys {
  const upload = vi
    .mocked(runtime.fetch)
    .mock.calls.find(([url]) => url.endsWith("/keys/upload"));
  const body: unknown = JSON.parse(String(upload?.[1].body));
  if (!isPublishedKeys(body)) throw new Error("aucune clé publiée");
  return body;
}

const ROOM = "!equipe:matrix.test";

// Les corps envoyés aux adresses qui contiennent `path`.
function sentBodies(
  runtime: ReturnType<typeof matrixRuntime>,
  path: string,
): unknown[] {
  return vi
    .mocked(runtime.fetch)
    .mock.calls.filter(([url]) => url.includes(path))
    .map(([, init]): unknown => JSON.parse(String(init.body)));
}

// Les messages entre appareils envoyés par l'assistant, par type.
function sentToDevice(
  runtime: ReturnType<typeof matrixRuntime>,
): { eventType: string; body: unknown }[] {
  return vi
    .mocked(runtime.fetch)
    .mock.calls.filter(([url]) => url.includes("/sendToDevice/"))
    .map(([url, init]) => {
      const body: unknown = JSON.parse(String(init.body));
      const [type] = url.split("/sendToDevice/")[1].split("/");
      return { eventType: decodeURIComponent(type), body };
    });
}

const MENTION = {
  msgtype: "m.text",
  body: "Bonjour",
  "m.mentions": { user_ids: ["@bot:matrix.test"] },
};

it("répond à une mention dans un salon chiffré, dont la clé arrive dans le même lot, et écarte un message illisible", async () => {
  const first = matrixRuntime([]);
  fake.reply([]);
  await runBotJob(ENV, first);
  const alice = await aliceInRoom(
    ROOM,
    { userId: "@bot:matrix.test", deviceId: "BOTDEVICE" },
    publishedKeys(first),
  );

  newProcess();
  const second = matrixRuntime(
    [
      await alice.encrypt("$q", MENTION),
      { ...(await alice.encrypt("$x", MENTION)), content: { algorithm: "?" } },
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
  fake.reply([
    ["sync.next_batch", "s2"],
    ["crypto.device_id", "BOTDEVICE"],
    ["crypto.store", sentStore(first)],
  ]);
  await expect(runBotJob(ENV, second)).resolves.toBe(0);

  expect(second.urls.filter((url) => url.includes("/send/"))).toEqual([
    `https://matrix.test/_matrix/client/v3/rooms/${encodeURIComponent(ROOM)}/send/m.reaction/react-%24q`,
    `https://matrix.test/_matrix/client/v3/rooms/${encodeURIComponent(ROOM)}/send/m.room.encrypted/reply-%24q`,
  ]);
  const reply = sentBodies(second, "/send/m.room.encrypted/");
  expect(JSON.stringify(reply)).not.toContain("Bonjour");
  await expect(
    alice.read(sentToDevice(second), {
      type: "m.room.encrypted",
      event_id: "$r",
      sender: "@bot:matrix.test",
      origin_server_ts: 1_765_360_000_000,
      room_id: ROOM,
      content: reply[0],
    }),
  ).resolves.toMatchObject({
    type: "m.room.message",
    content: {
      msgtype: "m.text",
      "m.relates_to": { rel_type: "m.thread", event_id: "$q" },
    },
  });
  expect(second.lines).toContainEqual({
    event: "bot.decrypt-failed",
    room: ROOM,
    eventId: "$x",
    reason: "UnableToDecrypt",
  });
  expect(second.api.map(({ path }) => path)).toEqual([
    "/api/bot/epoch",
    "/api/bot/audit",
    "/api/bot/crypto-state",
  ]);
});

it("sans la phrase de l'instantané, ne démarre pas", async () => {
  const first = matrixRuntime([]);
  fake.reply([]);
  await runBotJob(ENV, first);

  newProcess();
  const second = matrixRuntime([]);
  fake.reply([
    ["sync.next_batch", "s2"],
    ["crypto.device_id", "BOTDEVICE"],
    ["crypto.store", sentStore(first)],
  ]);

  await expect(
    runBotJob({ ...ENV, BOT_CRYPTO_PASSPHRASE: "autre-phrase" }, second),
  ).resolves.toBe(1);
  expect(second.lines).toEqual([
    { event: "bot.ask-unconfigured" },
    {
      event: "bot.failed",
      error: "An object failed to be decrypted while unpickling",
    },
  ]);
});
