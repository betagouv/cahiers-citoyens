import { beforeEach, expect, it, vi } from "vitest";
import { runBotJob } from "./bot-job";
import { ALICE } from "./test-alice";
import {
  ADMIN_ENV,
  BOT,
  DM,
  adminInDm,
  newProcess,
  savedState,
} from "./test-admin-dm";
import {
  matrixRuntime,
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
  newProcess();
});

const SEND = `https://matrix.test/_matrix/client/v3/rooms/${encodeURIComponent(DM)}/send`;
const RECENT = `https://matrix.test/_matrix/client/v3/rooms/${encodeURIComponent(DM)}/messages`;

it("répond, chiffré et hors fil, à l'admin qui lui écrit sans mention dans le salon privé, et ignore un autre compte", async () => {
  const { first, alice, encrypted } = await adminInDm(fake);
  const question = await alice.encrypt("$q", {
    msgtype: "m.text",
    body: "Combien de cahiers ?",
  });
  const intruder = {
    type: "m.room.message",
    event_id: "$intrus",
    sender: "@carol:matrix.test",
    origin_server_ts: 1_765_360_000_000,
    room_id: DM,
    content: {
      msgtype: "m.text",
      body: "Combien de cahiers ?",
      "m.mentions": { user_ids: [BOT.userId] },
    },
  };

  newProcess();
  const runtime = matrixRuntime([], [], encrypted, {
    sync: {
      next_batch: "s3",
      to_device: { events: alice.roomKeyEvents },
      rooms: { join: { [DM]: { timeline: { events: [question, intruder] } } } },
    },
    routes: (url) => {
      if (url.endsWith("/account_data/m.direct")) {
        return Response.json({ [ALICE]: [DM] });
      }
      return url.startsWith(RECENT)
        ? Response.json({ chunk: [question] })
        : undefined;
    },
  });
  fake.reply(savedState("s2", sentStore(first)));
  await expect(
    runBotJob({ ...ADMIN_ENV, TCHAP_MODERATOR_IDS: ALICE }, runtime),
  ).resolves.toBe(0);

  expect(runtime.urls.filter((url) => url === RECENT)).toHaveLength(1);
  expect(runtime.urls.filter((url) => url.includes("/send/"))).toEqual([
    `${SEND}/m.reaction/react-%24q`,
    `${SEND}/m.room.encrypted/reply-%24q`,
  ]);
  const [reply] = sentBodies(runtime, "/send/m.room.encrypted/");
  expect(JSON.stringify(reply)).not.toContain("répondre");
  await expect(
    alice.read(sentToDevice(runtime), {
      ...question,
      event_id: "$reponse",
      sender: BOT.userId,
      content: reply,
    }),
  ).resolves.toMatchObject({
    content: {
      body: "Je ne peux pas encore répondre aux questions.\n\nL’accès au modèle de langue n’est pas configuré.",
    },
  });
  expect(reply).not.toHaveProperty("m.relates_to");
  expect(runtime.api.map(({ path }) => path)).toEqual([
    "/api/bot/epoch",
    "/api/bot/audit",
    "/api/bot/crypto-state",
  ]);
});
