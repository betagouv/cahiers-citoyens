import { IDBFactory } from "fake-indexeddb";
import { beforeEach, expect, it, vi } from "vitest";
import { runBotJob } from "./bot-job";
import { parseSealedRoom } from "../lib/bot-api/contract";
import { promptContent } from "./room-prompt";
import { createRoomSeal } from "./room-seal";
import { ALICE, ALICE_DEVICE, aliceInRoom } from "./test-alice";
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

function newProcess(): void {
  vi.stubGlobal("indexedDB", new IDBFactory());
}

beforeEach(() => {
  fake.reset();
  newProcess();
});

const BOT = { userId: "@bot:matrix.test", deviceId: "BOTDEVICE" };
const DM = "!prive:matrix.test";
const NORD = "!nord:matrix.test";

// Alice est l'admin ; l'ancienne liste des salons n'existe plus.
const ADMIN_ENV = {
  ...ENV,
  TCHAP_BOT_ROOM_IDS: undefined,
  TCHAP_ADMIN_IDS: ALICE,
};

// L'état gardé par le worker précédent : jeton et instantané.
function savedState(token: string, store: string): string[][] {
  return [
    ["sync.next_batch", token],
    ["crypto.device_id", BOT.deviceId],
    ["crypto.store", store],
  ];
}

const INVITE = {
  invite_state: {
    events: [
      { type: "m.room.name", state_key: "", content: { name: "Équipe Nord" } },
      {
        type: "m.room.encryption",
        state_key: "",
        content: { algorithm: "m.megolm.v1.aes-sha2" },
      },
      {
        type: "m.room.member",
        state_key: BOT.userId,
        sender: "@carol:matrix.test",
        content: { membership: "invite" },
      },
    ],
  },
};

// Le serveur ne connaît encore aucune conversation privée de l'assistant :
// il en crée une avec Alice.
function directRoutes(url: string, init: RequestInit): Response | undefined {
  if (url.endsWith("/account_data/m.direct")) {
    return init.method === "GET"
      ? Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 })
      : Response.json({});
  }
  if (url.endsWith("/createRoom")) return Response.json({ room_id: DM });
  if (url.includes("/room_summary/")) {
    return Response.json({ num_joined_members: 3 });
  }
  return undefined;
}

// Un premier démarrage publie les clés de l'assistant ; Alice ouvre avec
// lui une session Olm et lui envoie la clé du salon privé.
async function adminInDm() {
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

function adminClick(key: string) {
  return {
    type: "m.reaction",
    event_id: "$clic",
    sender: ALICE,
    content: {
      "m.relates_to": {
        rel_type: "m.annotation",
        event_id: "$demande",
        key,
      },
    },
  };
}

it("demande en privé et chiffré à l'admin, puis rejoint après son ✅, même après un redémarrage entre les deux", async () => {
  const { first, alice, encrypted } = await adminInDm();

  newProcess();
  const invited = matrixRuntime([], [], encrypted, {
    sync: {
      next_batch: "s3",
      to_device: { events: alice.roomKeyEvents },
      rooms: { invite: { [NORD]: INVITE } },
    },
    routes: directRoutes,
  });
  fake.reply(savedState("s2", sentStore(first)));
  await expect(runBotJob(ADMIN_ENV, invited)).resolves.toBe(0);

  const [prompt] = sentBodies(invited, "/send/m.room.encrypted/");
  const promptEvent = {
    type: "m.room.encrypted",
    event_id: "$demande",
    sender: BOT.userId,
    origin_server_ts: 1_765_360_000_000,
    room_id: DM,
    content: prompt,
  };
  await expect(
    alice.read(sentToDevice(invited), promptEvent),
  ).resolves.toMatchObject({
    type: "m.room.message",
    content: promptContent({
      roomId: NORD,
      inviter: "@carol:matrix.test",
      inviterName: "Camille Martin",
      name: "Équipe Nord",
      memberCount: 3,
      encrypted: true,
    }),
  });
  expect(JSON.stringify(prompt)).not.toContain("Équipe Nord");
  expect(sentBodies(invited, "/createRoom")).toMatchObject([
    { is_direct: true, invite: [ALICE] },
  ]);
  expect(
    vi
      .mocked(invited.fetch)
      .mock.calls.filter(
        ([url, init]) => url.endsWith("/m.direct") && init.method === "PUT",
      )
      .map(([, init]) => init.body),
  ).toEqual([JSON.stringify({ [ALICE]: [DM] })]);
  expect(invited.urls).not.toContain(
    `https://matrix.test/_matrix/client/v3/rooms/${encodeURIComponent(NORD)}/join`,
  );
  expect(invited.api.map(({ path, body }) => [path, body])).toEqual([
    ["/api/bot/epoch", {}],
    [
      "/api/bot/rooms/requests",
      {
        epoch: 1,
        status: "pending",
        roomId: NORD,
        inviter: "@carol:matrix.test",
      },
    ],
    ["/api/bot/crypto-state", expect.objectContaining({ token: "s3" })],
  ]);

  newProcess();
  const decided = matrixRuntime([], [], encrypted, {
    sync: {
      next_batch: "s4",
      rooms: {
        join: {
          [DM]: { timeline: { events: [adminClick("✅")] } },
        },
      },
    },
    routes: (url) =>
      url.endsWith("/event/%24demande")
        ? Response.json(promptEvent)
        : undefined,
  });
  fake.reply(savedState("s3", sentStore(invited)), [], [[NORD, "pending"]]);
  await expect(runBotJob(ADMIN_ENV, decided)).resolves.toBe(0);

  expect(decided.urls).toContain(
    `https://matrix.test/_matrix/client/v3/rooms/${encodeURIComponent(NORD)}/join`,
  );
  const [allowed, accepted] = decided.api.slice(1, 3);
  expect(allowed).toMatchObject({
    method: "PUT",
    path: "/api/bot/rooms/allowed",
    body: { epoch: 1, roomId: NORD, approvedBy: ALICE },
  });
  const sealed = parseSealedRoom(allowed.body)?.value;
  expect(
    sealed !== undefined &&
      createRoomSeal(ENV.BOT_CRYPTO_PASSPHRASE).verify(sealed),
  ).toBe(true);
  expect(accepted).toMatchObject({
    path: "/api/bot/rooms/requests",
    body: { status: "accepted", roomId: NORD, decidedBy: ALICE },
  });
  const [confirmation] = sentBodies(decided, "/send/m.room.encrypted/");
  await expect(
    alice.read(sentToDevice(decided), {
      ...promptEvent,
      event_id: "$confirmation",
      content: confirmation,
    }),
  ).resolves.toMatchObject({
    content: {
      body: "C’est fait : j’ai rejoint le salon « Équipe Nord ».",
      "m.relates_to": { rel_type: "m.thread", event_id: "$demande" },
    },
  });
});

it("❌ : refuse l'invitation, et une nouvelle demande part dans le salon privé que donne m.direct", async () => {
  const { first, alice, encrypted } = await adminInDm();
  const prompt = {
    type: "m.room.message",
    event_id: "$demande",
    sender: BOT.userId,
    room_id: DM,
    content: promptContent({
      roomId: NORD,
      inviter: "@carol:matrix.test",
      inviterName: undefined,
      name: "Équipe Nord",
      memberCount: 3,
      encrypted: true,
    }),
  };

  newProcess();
  const runtime = matrixRuntime([], [], encrypted, {
    sync: {
      next_batch: "s3",
      to_device: { events: alice.roomKeyEvents },
      rooms: {
        join: { [DM]: { timeline: { events: [adminClick("❌")] } } },
        invite: { "!sud:matrix.test": INVITE },
      },
    },
    routes: (url) => {
      if (url.endsWith("/event/%24demande")) return Response.json(prompt);
      return url.endsWith("/account_data/m.direct")
        ? Response.json({ [ALICE]: [DM] })
        : undefined;
    },
  });
  fake.reply(savedState("s2", sentStore(first)), [], [[NORD, "pending"]]);
  await expect(runBotJob(ADMIN_ENV, runtime)).resolves.toBe(0);

  expect(runtime.urls).toContain(
    `https://matrix.test/_matrix/client/v3/rooms/${encodeURIComponent(NORD)}/leave`,
  );
  expect(runtime.urls.some((url) => url.endsWith("/createRoom"))).toBe(false);
  expect(runtime.api.map(({ path, body }) => [path, body])).toEqual([
    ["/api/bot/epoch", {}],
    [
      "/api/bot/rooms/requests",
      expect.objectContaining({
        status: "pending",
        roomId: "!sud:matrix.test",
      }),
    ],
    [
      "/api/bot/rooms/requests",
      expect.objectContaining({ status: "refused", roomId: NORD }),
    ],
    ["/api/bot/crypto-state", expect.objectContaining({ token: "s3" })],
  ]);
  const confirmation = sentBodies(runtime, "/send/m.room.encrypted/").at(-1);
  await expect(
    alice.read(sentToDevice(runtime), {
      ...prompt,
      type: "m.room.encrypted",
      event_id: "$confirmation",
      origin_server_ts: 1_765_360_000_000,
      content: confirmation,
    }),
  ).resolves.toMatchObject({
    content: {
      body: "C’est noté : j’ai refusé l’invitation dans le salon « Équipe Nord ».",
    },
  });
});
