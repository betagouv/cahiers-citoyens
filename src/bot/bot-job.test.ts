import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Fetch } from "../lib/tchap";
import { type BotRuntime, nodeRuntime, runBotJob } from "./bot-job";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

const ENV = {
  DATABASE_URL: "postgres://test/app",
  TCHAP_HOMESERVER_URL: "https://matrix.test",
  TCHAP_ACCESS_TOKEN: "jeton-fictif",
  TCHAP_BOT_ROOM_IDS: "!equipe:matrix.test",
};

const MENTION = {
  type: "m.room.message",
  event_id: "$q",
  sender: "@alice:matrix.test",
  content: {
    msgtype: "m.text",
    body: "Bonjour",
    "m.mentions": { user_ids: ["@bot:matrix.test"] },
  },
};

// Un serveur Matrix factice : whoami, un lot avec une invitation et une
// mention, puis les réponses aux appels suivants. Le signal d'arrêt arrive
// pendant la synchronisation.
function matrixRuntime(): BotRuntime & { lines: unknown[]; urls: string[] } {
  const lines: unknown[] = [];
  const urls: string[] = [];
  let stop: (() => void) | undefined;
  const fetch = vi.fn<Fetch>(async (url) => {
    urls.push(url.replace(/\?.*/, ""));
    if (url.endsWith("/whoami")) {
      return Response.json({ user_id: "@bot:matrix.test" });
    }
    if (url.includes("/sync")) {
      stop?.();
      return Response.json({
        next_batch: "s2",
        rooms: {
          join: { "!equipe:matrix.test": { timeline: { events: [MENTION] } } },
          invite: { "!equipe:matrix.test": {} },
        },
      });
    }
    return Response.json({ event_id: "$r" });
  });
  return {
    lines,
    urls,
    fetch,
    log: (line) => lines.push(line),
    onStop: (listener) => {
      stop = listener;
    },
    sleep: async () => undefined,
  };
}

beforeEach(() => {
  fake.reset();
});

describe("runBotJob", () => {
  it("répond à une mention, l'inscrit au journal, garde le jeton et ferme la base à l'arrêt", async () => {
    const runtime = matrixRuntime();
    fake.reply([["s1"]]);

    await expect(runBotJob(ENV, runtime)).resolves.toBe(0);

    expect(runtime.lines).toEqual([
      { event: "bot.started", user: "@bot:matrix.test" },
    ]);
    expect(runtime.urls).toEqual([
      "https://matrix.test/_matrix/client/v3/account/whoami",
      "https://matrix.test/_matrix/client/v3/sync",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/join",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.reaction/react-%24q",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/typing/%40bot%3Amatrix.test",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.room.message/reply-%24q",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/typing/%40bot%3Amatrix.test",
    ]);
    expect(fake.queries.map(({ sql }) => sql.split(" (")[0])).toEqual([
      'select "value" from "bot_state" where "bot_state"."key" = $1',
      'insert into "bot_audit"',
      'insert into "bot_state"',
    ]);
    expect(fake.urls).toEqual(["postgres://test/app"]);
    expect(fake.ended).toBe(true);
  });

  it("sans configuration Tchap, le journalise et sort en échec", async () => {
    const runtime = matrixRuntime();

    await expect(
      runBotJob({ ...ENV, TCHAP_BOT_ROOM_IDS: "" }, runtime),
    ).resolves.toBe(1);
    expect(runtime.lines).toEqual([{ event: "bot.unconfigured" }]);
  });

  it("sans base, le journalise et sort en échec", async () => {
    const runtime = matrixRuntime();

    await expect(
      runBotJob({ ...ENV, DATABASE_URL: undefined }, runtime),
    ).resolves.toBe(1);
    expect(runtime.lines).toEqual([
      { event: "bot.failed", error: "DATABASE_URL est obligatoire" },
    ]);
  });

  it("sort en échec si le compte est refusé au démarrage, sans le jeton", async () => {
    const runtime = matrixRuntime();
    runtime.fetch = async () => new Response(null, { status: 401 });

    await expect(runBotJob(ENV, runtime)).resolves.toBe(1);
    expect(runtime.lines).toEqual([
      { event: "bot.failed", error: "Tchap en 401" },
    ]);
    expect(fake.ended).toBe(true);
  });

  it("journalise une erreur qui n'est pas une Error", async () => {
    const runtime = matrixRuntime();
    runtime.fetch = () => Promise.reject("coupure");

    await expect(runBotJob(ENV, runtime)).resolves.toBe(1);
    expect(runtime.lines).toEqual([{ event: "bot.failed", error: "coupure" }]);
  });
});

describe("nodeRuntime", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("journalise une ligne JSON sur la sortie d'erreur", () => {
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    nodeRuntime().log({ event: "bot.unconfigured" });

    expect(error).toHaveBeenCalledWith('{"event":"bot.unconfigured"}');
  });

  it.each(["SIGTERM", "SIGINT"] as const)(
    "demande l'arrêt sur %s",
    (signal) => {
      const listener = vi.fn();

      nodeRuntime().onStop(listener);
      process.emit(signal);

      expect(listener).toHaveBeenCalledOnce();
      process.removeAllListeners("SIGTERM");
      process.removeAllListeners("SIGINT");
    },
  );

  it("attend le délai demandé, avec le fetch de Node", async () => {
    const runtime = nodeRuntime();

    await expect(runtime.sleep(1)).resolves.toBeUndefined();
    expect(runtime.fetch).toBe(fetch);
  });
});
