import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "../lib/tchap";
import { parseSyncResponse, syncOnce } from "./matrix-sync";

const ACCOUNT = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
};

function textEvent(content: Record<string, unknown>) {
  return {
    type: "m.room.message",
    event_id: "$1",
    sender: "@alice:matrix.test",
    content: { msgtype: "m.text", body: "Bonjour", ...content },
  };
}

function withEvents(events: unknown[]) {
  return {
    next_batch: "s2",
    rooms: { join: { "!equipe:matrix.test": { timeline: { events } } } },
  };
}

describe("parseSyncResponse", () => {
  it("lit les messages texte des salons rejoints et les invitations", () => {
    expect(
      parseSyncResponse({
        next_batch: "s2",
        rooms: {
          join: {
            "!equipe:matrix.test": {
              timeline: {
                events: [
                  textEvent({
                    format: "org.matrix.custom.html",
                    formatted_body: "<b>Bonjour</b>",
                    "m.mentions": { user_ids: ["@bot:matrix.test"] },
                  }),
                ],
              },
            },
            "!vide:matrix.test": {},
          },
          invite: { "!nouveau:matrix.test": {} },
        },
      }),
    ).toEqual({
      nextBatch: "s2",
      events: [
        {
          kind: "message",
          roomId: "!equipe:matrix.test",
          eventId: "$1",
          sender: "@alice:matrix.test",
          body: "Bonjour",
          formattedBody: "<b>Bonjour</b>",
          mentionedUserIds: ["@bot:matrix.test"],
          threadRootId: undefined,
        },
      ],
      invitedRoomIds: ["!nouveau:matrix.test"],
    });
  });

  it("accepte une réponse sans salon", () => {
    expect(parseSyncResponse({ next_batch: "s1" })).toEqual({
      nextBatch: "s1",
      events: [],
      invitedRoomIds: [],
    });
    expect(
      parseSyncResponse({ next_batch: "s1", rooms: { join: [] } }).events,
    ).toEqual([]);
  });

  it("ignore les mentions mal formées sans écarter le message", () => {
    const mentions = [
      undefined,
      { user_ids: "@bot:matrix.test" },
      { user_ids: ["@bot:matrix.test", 1] },
    ];

    expect(
      parseSyncResponse(
        withEvents(mentions.map((value) => textEvent({ "m.mentions": value }))),
      ).events.map(
        (event) => event.kind === "message" && event.mentionedUserIds,
      ),
    ).toEqual([[], [], []]);
  });

  it("lit la racine du fil d'un message posté dans un fil", () => {
    const relations = [
      {
        rel_type: "m.thread",
        event_id: "$racine",
        is_falling_back: true,
        "m.in_reply_to": { event_id: "$0" },
      },
      { rel_type: "m.thread", event_id: 7 },
      { "m.in_reply_to": { event_id: "$0" } },
      "fil",
    ];

    expect(
      parseSyncResponse(
        withEvents(
          relations.map((relation) => textEvent({ "m.relates_to": relation })),
        ),
      ).events.map((event) => event.kind === "message" && event.threadRootId),
    ).toEqual(["$racine", undefined, undefined, undefined]);
  });

  it("écarte les événements mal formés ou hors sujet sans lever", () => {
    const skipped = [
      null,
      "texte",
      { ...textEvent({}), type: "m.room.member" },
      { ...textEvent({}), event_id: 1 },
      { ...textEvent({}), sender: undefined },
      { ...textEvent({}), content: "Bonjour" },
      textEvent({ msgtype: "m.notice" }),
      textEvent({ body: 42 }),
      textEvent({
        body: "* Bonjour",
        "m.relates_to": { rel_type: "m.replace", event_id: "$0" },
      }),
    ];
    const reply = textEvent({
      "m.relates_to": { "m.in_reply_to": { event_id: "$0" } },
    });

    const { events } = parseSyncResponse(withEvents([...skipped, reply]));

    expect(events.map(({ eventId }) => eventId)).toEqual(["$1"]);
  });

  it("lit les fichiers postés, par leur nom ou à défaut leur texte", () => {
    const zip = {
      msgtype: "m.file",
      body: "Dépôt de novembre",
      filename: "cahiers-novembre.zip",
      url: "mxc://matrix.test/AbC123",
      info: { mimetype: "application/zip", size: 2048 },
    };
    const files = [
      zip,
      {
        msgtype: "m.file",
        body: "sans-nom.zip",
        url: "mxc://matrix.test/DeF456",
        "m.relates_to": { rel_type: "m.thread", event_id: "$racine" },
      },
      { ...zip, url: undefined, file: { url: "mxc://matrix.test/chiffré" } },
      { ...zip, filename: 3, body: undefined },
      {
        ...zip,
        "m.relates_to": { rel_type: "m.replace", event_id: "$0" },
      },
    ];

    expect(
      parseSyncResponse(
        withEvents(files.map((content) => ({ ...textEvent({}), content }))),
      ).events,
    ).toEqual([
      {
        kind: "file",
        roomId: "!equipe:matrix.test",
        eventId: "$1",
        sender: "@alice:matrix.test",
        filename: "cahiers-novembre.zip",
        mxcUrl: "mxc://matrix.test/AbC123",
        threadRootId: undefined,
      },
      {
        kind: "file",
        roomId: "!equipe:matrix.test",
        eventId: "$1",
        sender: "@alice:matrix.test",
        filename: "sans-nom.zip",
        mxcUrl: "mxc://matrix.test/DeF456",
        threadRootId: "$racine",
      },
    ]);
  });

  it("lit les réactions, dans l'ordre de la chronologie", () => {
    const reaction = {
      type: "m.reaction",
      event_id: "$r",
      sender: "@modo:matrix.test",
      content: {
        "m.relates_to": {
          rel_type: "m.annotation",
          event_id: "$apercu",
          key: "✅️",
        },
      },
    };

    expect(
      parseSyncResponse(withEvents([reaction, textEvent({})])).events,
    ).toEqual([
      {
        kind: "reaction",
        roomId: "!equipe:matrix.test",
        eventId: "$r",
        sender: "@modo:matrix.test",
        targetEventId: "$apercu",
        key: "✅️",
      },
      expect.objectContaining({ kind: "message", eventId: "$1" }),
    ]);
  });

  it("écarte les réactions mal formées sans lever", () => {
    const relation = {
      rel_type: "m.annotation",
      event_id: "$apercu",
      key: "✅",
    };
    function reaction(overrides: Record<string, unknown>) {
      return {
        type: "m.reaction",
        event_id: "$r",
        sender: "@modo:matrix.test",
        content: { "m.relates_to": relation },
        ...overrides,
      };
    }
    const skipped = [
      reaction({ event_id: 1 }),
      reaction({ sender: null }),
      reaction({ content: "✅" }),
      reaction({ content: {} }),
      reaction({
        content: { "m.relates_to": { ...relation, rel_type: "m.reference" } },
      }),
      reaction({ content: { "m.relates_to": { ...relation, event_id: 2 } } }),
      reaction({ content: { "m.relates_to": { ...relation, key: 3 } } }),
    ];

    expect(parseSyncResponse(withEvents(skipped)).events).toEqual([]);
  });

  it("écarte un salon dont la chronologie est mal formée", () => {
    expect(
      parseSyncResponse({
        next_batch: "s2",
        rooms: {
          join: {
            "!a:matrix.test": { timeline: { events: "rien" } },
            "!b:matrix.test": null,
          },
        },
      }).events,
    ).toEqual([]);
  });

  it.each([
    ["sans next_batch", { rooms: {} }],
    ["avec un next_batch non textuel", { next_batch: 2 }],
    ["avec un corps null", null],
  ])("lève sur une réponse %s", (_case, json) => {
    expect(() => parseSyncResponse(json)).toThrow(
      "Tchap : réponse de synchronisation invalide",
    );
  });
});

describe("syncOnce", () => {
  it("reprend après le jeton, en attente longue", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(Response.json({ next_batch: "s3" })),
    );

    await expect(
      syncOnce(ACCOUNT, "s2", { fetch, timeoutMs: 30_000 }),
    ).resolves.toEqual({ nextBatch: "s3", events: [], invitedRoomIds: [] });

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v3/sync?timeout=30000&since=s2",
    );
    expect(init).toMatchObject({
      method: "GET",
      headers: { authorization: "Bearer jeton-fictif" },
    });
    expect(timeout).toHaveBeenCalledWith(45_000);
    timeout.mockRestore();
  });

  it("sans jeton, répond tout de suite et sans historique", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(Response.json({ next_batch: "s1" })),
    );

    await syncOnce(ACCOUNT, undefined, { fetch, timeoutMs: 30_000 });

    const [[url]] = fetch.mock.calls;
    const query = new URL(url).searchParams;
    expect(Object.fromEntries(query)).toEqual({
      timeout: "0",
      filter: '{"room":{"timeline":{"limit":0}}}',
    });
    expect(timeout).toHaveBeenCalledWith(15_000);
    timeout.mockRestore();
  });

  it("lève sur une réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(new Response(null, { status: 502 })),
    );

    await expect(
      syncOnce(ACCOUNT, "s2", { fetch, timeoutMs: 30_000 }),
    ).rejects.toThrow(/^Tchap en 502$/);
  });
});
