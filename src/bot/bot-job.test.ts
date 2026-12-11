import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nodeRuntime, runBotJob } from "./bot-job";
import { ENV, REPORT_ID, click, matrixRuntime } from "./test-matrix-runtime";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

// Chaque lancement part d'un processus neuf : IndexedDB vide.
beforeEach(() => {
  fake.reset();
  vi.stubGlobal("indexedDB", new IDBFactory());
});

const STATE_QUERY =
  'select "key", "value" from "bot_state" where "bot_state"."key" in ($1, $2, $3)';

describe("runBotJob", () => {
  it("répond à une mention, lit le jeton en lecture seule, écrit par l'API et ferme la base à l'arrêt", async () => {
    const runtime = matrixRuntime();
    fake.reply([["sync.next_batch", "s1"]]);

    await expect(runBotJob(ENV, runtime)).resolves.toBe(0);

    expect(runtime.lines).toMatchObject([
      { event: "bot.ask-unconfigured" },
      {
        event: "bot.started",
        user: "@bot:matrix.test",
        device: "BOTDEVICE",
        restored: false,
      },
    ]);
    expect(runtime.urls).toEqual([
      "https://matrix.test/_matrix/client/v3/account/whoami",
      "https://matrix.test/_matrix/client/v3/sync",
      "https://matrix.test/_matrix/client/v3/keys/upload",
      "https://matrix.test/_matrix/client/v3/keys/query",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/join",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.reaction/react-%24q",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/typing/%40bot%3Amatrix.test",
      "https://matrix.test/_matrix/client/v3/profile/%40alice%3Amatrix.test/displayname",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/state/m.room.encryption/",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.room.message/reply-%24q",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/typing/%40bot%3Amatrix.test",
    ]);
    expect(fake.queries.map(({ sql }) => sql)).toEqual([STATE_QUERY]);
    expect(fake.urls).toEqual(["postgres://lecteur@test/app"]);
    expect(
      runtime.api.map(({ method, path, authorization }) => [
        method,
        path,
        authorization,
      ]),
    ).toEqual([
      ["POST", "/api/bot/epoch", "Bearer jeton-api-fictif"],
      ["POST", "/api/bot/audit", "Bearer jeton-api-fictif"],
      ["PUT", "/api/bot/crypto-state", "Bearer jeton-api-fictif"],
    ]);
    expect(runtime.api.map(({ body }) => body)).toMatchObject([
      {},
      { tool: "mention" },
      { epoch: 1, token: "s2", deviceId: "BOTDEVICE" },
    ]);
    expect(fake.ended).toBe(true);
  });

  it("répond à un modérateur sans mention dans un fil où l'assistant a écrit", async () => {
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
    fake.reply([["sync.next_batch", "s1"]]);

    await expect(runBotJob(ENV, runtime)).resolves.toBe(0);

    expect(runtime.urls.slice(5)).toEqual([
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/event/%24signalement",
      "https://matrix.test/_matrix/client/v1/rooms/!equipe%3Amatrix.test/relations/%24signalement/m.thread",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.reaction/react-%24f",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/typing/%40bot%3Amatrix.test",
      "https://matrix.test/_matrix/client/v3/profile/%40modo%3Amatrix.test/displayname",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/state/m.room.encryption/",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.room.message/reply-%24f",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/typing/%40bot%3Amatrix.test",
    ]);
  });

  it("applique par l'API du site les boutons cliqués par un modérateur", async () => {
    const runtime = matrixRuntime([
      click("$c1", "$signalement", "Masquer la page"),
      click("$c2", "$reponse", "Remettre en ligne"),
    ]);
    fake.reply([["sync.next_batch", "s1"]]);

    await expect(runBotJob(ENV, runtime)).resolves.toBe(0);

    expect(runtime.urls.filter((url) => url.includes("/send/"))).toEqual([
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.room.message/button-%24c1",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.reaction/button-react-%24c1",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.room.message/button-%24c2",
    ]);
    expect(
      runtime.api.map(({ method, path, body }) => [method, path, body]),
    ).toEqual([
      ["POST", "/api/bot/epoch", {}],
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
      [
        "PUT",
        "/api/bot/crypto-state",
        expect.objectContaining({ token: "s2" }),
      ],
    ]);
    expect(fake.queries).toHaveLength(1);
  });

  it("inscrit par l'API la page laissée en ligne, puis l'affiche sur le signalement", async () => {
    const runtime = matrixRuntime([
      click("$c1", "$enbase", "Laisser en ligne"),
    ]);
    fake.reply([["sync.next_batch", "s1"]]);

    await expect(runBotJob(ENV, runtime)).resolves.toBe(0);

    expect(
      runtime.api.map(({ method, path, body }) => [method, path, body]),
    ).toEqual([
      ["POST", "/api/bot/epoch", {}],
      [
        "POST",
        "/api/bot/audit",
        expect.objectContaining({ tool: "keep_page" }),
      ],
      [
        "POST",
        "/api/bot/reports/status",
        { reportId: REPORT_ID, status: "kept", handledBy: "@modo:matrix.test" },
      ],
      [
        "POST",
        "/api/bot/audit",
        expect.objectContaining({ tool: "report_status", outcome: "updated" }),
      ],
      [
        "PUT",
        "/api/bot/crypto-state",
        expect.objectContaining({ token: "s2" }),
      ],
    ]);
    expect(runtime.urls).toContain(
      "https://matrix.test/_matrix/client/v3/profile/%40modo%3Amatrix.test/displayname",
    );
    expect(runtime.urls.filter((url) => url.includes("/send/"))).toContain(
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.room.message/button-edit-%24c1",
    );
  });

  it("dépose le ZIP d'un modérateur par les URL signées, puis poste son rapport", async () => {
    const runtime = matrixRuntime([
      {
        type: "m.room.message",
        event_id: "$z",
        sender: "@modo:matrix.test",
        content: {
          msgtype: "m.file",
          body: "cahiers.zip",
          url: "mxc://matrix.test/AbC123",
        },
      },
    ]);
    fake.reply([["sync.next_batch", "s1"]]);

    await expect(runBotJob(ENV, runtime)).resolves.toBe(0);

    expect(runtime.urls).toContain(
      "https://matrix.test/_matrix/client/v1/media/download/matrix.test/AbC123",
    );
    expect(runtime.stored).toEqual([
      "PUT https://s3.example.test/put/incoming/delivery-2026-12-10-0931.zip",
      "GET https://s3.example.test/get/reports/delivery-2026-12-10-0931.json",
    ]);
    expect(
      runtime.api.map(({ method, path, body }) => [method, path, body]),
    ).toEqual([
      ["POST", "/api/bot/epoch", {}],
      ["POST", "/api/bot/deliveries", {}],
      ["POST", "/api/bot/deliveries/notify", {}],
      [
        "POST",
        "/api/bot/audit",
        expect.objectContaining({ tool: "delivery", outcome: "received" }),
      ],
      [
        "PUT",
        "/api/bot/crypto-state",
        expect.objectContaining({ token: "s2" }),
      ],
      [
        "POST",
        "/api/bot/audit",
        expect.objectContaining({ tool: "delivery", outcome: "applied" }),
      ],
      [
        "PUT",
        "/api/bot/crypto-state",
        expect.objectContaining({ token: "s2" }),
      ],
    ]);
    expect(runtime.urls.filter((url) => url.includes("/send/"))).toEqual([
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.reaction/react-%24z",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.room.message/delivery-%24z",
      "https://matrix.test/_matrix/client/v3/rooms/!equipe%3Amatrix.test/send/m.room.message/delivery-report-%24z",
    ]);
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
