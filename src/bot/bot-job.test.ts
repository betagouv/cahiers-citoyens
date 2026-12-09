import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Fetch } from "../lib/tchap";
import { type BotRuntime, nodeRuntime, runBotJob } from "./bot-job";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

const ENV = {
  // Présente sur l'app du site, jamais lue par l'assistant.
  DATABASE_URL: "postgres://ecrivain@test/app",
  DATABASE_READONLY_URL: "postgres://lecteur@test/app",
  BOT_API_URL: "https://site.test",
  BOT_API_TOKEN: "jeton-api-fictif",
  TCHAP_HOMESERVER_URL: "https://matrix.test",
  TCHAP_ACCESS_TOKEN: "jeton-fictif",
  TCHAP_BOT_ROOM_IDS: "!equipe:matrix.test",
  TCHAP_MODERATOR_IDS: "@modo:matrix.test",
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

function click(eventId: string, targetId: string, key: string) {
  return {
    type: "m.reaction",
    event_id: eventId,
    sender: "@modo:matrix.test",
    content: {
      "m.relates_to": {
        rel_type: "m.annotation",
        event_id: targetId,
        key,
      },
    },
  };
}

function reportEvent(eventId: string) {
  return {
    event_id: eventId,
    sender: "@bot:matrix.test",
    content: {
      msgtype: "m.text",
      body: "…",
      "fr.gouv.cahiers-citoyens.report": { notebook_id: "CC_A", page: 3 },
    },
  };
}

interface ApiCall {
  method: string | undefined;
  path: string;
  authorization: string | null;
  body: unknown;
}

// Les routes `/api/bot/*` du site : un masquage réussit, une remise en ligne
// ne trouve pas la page, les autres écritures répondent 204.
function siteApi(url: string, init: RequestInit, calls: ApiCall[]): Response {
  const { pathname } = new URL(url);
  calls.push({
    method: init.method,
    path: pathname,
    authorization: new Headers(init.headers).get("authorization"),
    body: JSON.parse(String(init.body)),
  });
  if (pathname === "/api/bot/pages/hide") {
    return Response.json({ result: "hidden" });
  }
  if (pathname === "/api/bot/pages/show") {
    return Response.json({ result: "not-found" });
  }
  return new Response(null, { status: 204 });
}

// Un serveur Matrix factice : whoami, un lot avec une invitation et les
// événements donnés, puis les réponses aux appels suivants. Le signal d'arrêt
// arrive pendant la synchronisation.
function matrixRuntime(
  events: unknown[] = [MENTION],
): BotRuntime & { lines: unknown[]; urls: string[]; api: ApiCall[] } {
  const lines: unknown[] = [];
  const urls: string[] = [];
  const api: ApiCall[] = [];
  let stop: (() => void) | undefined;
  const fetch = vi.fn<Fetch>(async (url, init) => {
    if (url.startsWith(ENV.BOT_API_URL)) return siteApi(url, init, api);
    urls.push(url.replace(/\?.*/, ""));
    if (url.endsWith("/whoami")) {
      return Response.json({ user_id: "@bot:matrix.test" });
    }
    if (url.includes("/sync")) {
      stop?.();
      return Response.json({
        next_batch: "s2",
        rooms: {
          join: { "!equipe:matrix.test": { timeline: { events } } },
          invite: { "!equipe:matrix.test": {} },
        },
      });
    }
    if (url.includes("/relations/")) return Response.json({ chunk: [] });
    const fetched = /\/event\/%24(\w+)$/.exec(url)?.[1];
    if (fetched !== undefined) return Response.json(reportEvent(`$${fetched}`));
    return Response.json({ event_id: "$r" });
  });
  return {
    lines,
    urls,
    api,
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
  it("répond à une mention, lit le jeton en lecture seule, écrit par l'API et ferme la base à l'arrêt", async () => {
    const runtime = matrixRuntime();
    fake.reply([["s1"]]);

    await expect(runBotJob(ENV, runtime)).resolves.toBe(0);

    expect(runtime.lines).toEqual([
      { event: "bot.ask-unconfigured" },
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
    expect(fake.queries.map(({ sql }) => sql)).toEqual([
      'select "value" from "bot_state" where "bot_state"."key" = $1',
    ]);
    expect(fake.urls).toEqual(["postgres://lecteur@test/app"]);
    expect(
      runtime.api.map(({ method, path, authorization }) => [
        method,
        path,
        authorization,
      ]),
    ).toEqual([
      ["POST", "/api/bot/audit", "Bearer jeton-api-fictif"],
      ["PUT", "/api/bot/sync-token", "Bearer jeton-api-fictif"],
    ]);
    expect(runtime.api.map(({ body }) => body)).toEqual([
      expect.objectContaining({ tool: "mention" }),
      { value: "s2" },
    ]);
    expect(fake.ended).toBe(true);
  });

  it("relit le fil d'un message de modérateur sans mention, et se tait dans un signalement", async () => {
    const runtime = matrixRuntime([
      {
        type: "m.room.message",
        event_id: "$f",
        sender: "@modo:matrix.test",
        content: {
          msgtype: "m.text",
          body: "tu peux détailler ?",
          "m.relates_to": { rel_type: "m.thread", event_id: "$signalement" },
        },
      },
    ]);
    fake.reply([["s1"]]);

    await expect(runBotJob(ENV, runtime)).resolves.toBe(0);

    expect(runtime.urls.slice(3)).toEqual([
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/event/%24signalement",
      "https://matrix.test/_matrix/client/v1/rooms/!equipe%3Amatrix.test/relations/%24signalement/m.thread",
    ]);
  });

  it("applique par l'API du site les boutons cliqués par un modérateur", async () => {
    const runtime = matrixRuntime([
      click("$c1", "$signalement", "Masquer la page"),
      click("$c2", "$reponse", "Remettre en ligne"),
    ]);
    fake.reply([["s1"]]);

    await expect(runBotJob(ENV, runtime)).resolves.toBe(0);

    expect(runtime.urls.filter((url) => url.includes("/send/"))).toEqual([
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.room.message/button-%24c1",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.reaction/button-react-%24c1",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.room.message/button-%24c2",
    ]);
    expect(
      runtime.api.map(({ method, path, body }) => [method, path, body]),
    ).toEqual([
      ["POST", "/api/bot/pages/hide", { notebookId: "CC_A", page: 3 }],
      [
        "POST",
        "/api/bot/audit",
        expect.objectContaining({ tool: "hide_page" }),
      ],
      ["POST", "/api/bot/pages/show", { notebookId: "CC_A", page: 3 }],
      [
        "POST",
        "/api/bot/audit",
        expect.objectContaining({ tool: "show_page" }),
      ],
      ["PUT", "/api/bot/sync-token", { value: "s2" }],
    ]);
    expect(fake.queries).toHaveLength(1);
  });

  it("sans configuration, nomme les variables absentes et sort en échec", async () => {
    const runtime = matrixRuntime();

    await expect(
      runBotJob(
        { ...ENV, TCHAP_BOT_ROOM_IDS: "", BOT_API_TOKEN: undefined },
        runtime,
      ),
    ).resolves.toBe(1);
    expect(runtime.lines).toEqual([
      {
        event: "bot.unconfigured",
        missing: ["TCHAP_BOT_ROOM_IDS", "BOT_API_TOKEN"],
      },
    ]);
    expect(fake.urls).toEqual([]);
  });

  it.each([
    [
      { DATABASE_READONLY_URL: "mysql://lecteur@test/app" },
      "DATABASE_READONLY_URL doit être une URL postgres (reçu : mysql:)",
    ],
    [{ BOT_API_URL: "site.test" }, "BOT_API_URL doit être une URL http(s)"],
  ])(
    "refuse une adresse invalide sans la recopier (%j)",
    async (override, error) => {
      const runtime = matrixRuntime();

      await expect(runBotJob({ ...ENV, ...override }, runtime)).resolves.toBe(
        1,
      );
      expect(runtime.lines).toEqual([{ event: "bot.failed", error }]);
      expect(fake.urls).toEqual([]);
    },
  );

  it("sort en échec si le compte est refusé au démarrage, sans le jeton", async () => {
    const runtime = matrixRuntime();
    runtime.fetch = async () => new Response(null, { status: 401 });

    await expect(runBotJob(ENV, runtime)).resolves.toBe(1);
    expect(runtime.lines).toEqual([
      { event: "bot.ask-unconfigured" },
      { event: "bot.failed", error: "Tchap en 401" },
    ]);
    expect(fake.ended).toBe(true);
  });

  it("journalise une erreur qui n'est pas une Error", async () => {
    const runtime = matrixRuntime();
    runtime.fetch = () => Promise.reject("coupure");

    await expect(runBotJob(ENV, runtime)).resolves.toBe(1);
    expect(runtime.lines).toEqual([
      { event: "bot.ask-unconfigured" },
      { event: "bot.failed", error: "coupure" },
    ]);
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

    nodeRuntime().log({ event: "bot.unconfigured", missing: ["BOT_API_URL"] });

    expect(error).toHaveBeenCalledWith(
      '{"event":"bot.unconfigured","missing":["BOT_API_URL"]}',
    );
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
