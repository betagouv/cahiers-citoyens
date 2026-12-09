import { describe, expect, it } from "vitest";
import { HELP_REPLY, OUTSIDE_THREAD_REPLY, decide } from "./decide";
import type { RoomMessage, RoomReaction } from "./matrix-sync";

const BOT = "@bot:matrix.test";
const MODERATOR = "@modo:matrix.test";
const CONTEXT = {
  botUserId: BOT,
  roomIds: new Set(["!equipe:matrix.test"]),
  moderatorIds: new Set([MODERATOR]),
};

function message(overrides: Partial<RoomMessage>): RoomMessage {
  return {
    kind: "message",
    roomId: "!equipe:matrix.test",
    eventId: "$question",
    sender: "@alice:matrix.test",
    body: "Bonjour",
    formattedBody: undefined,
    mentionedUserIds: [],
    threadRootId: undefined,
    ...overrides,
  };
}

function reaction(overrides: Partial<RoomReaction>): RoomReaction {
  return {
    kind: "reaction",
    roomId: "!equipe:matrix.test",
    eventId: "$reaction",
    sender: MODERATOR,
    targetEventId: "$apercu",
    key: "✅",
    ...overrides,
  };
}

const REPLY = {
  kind: "reply",
  roomId: "!equipe:matrix.test",
  inReplyTo: "$question",
  threadRootId: "$question",
  sender: "@alice:matrix.test",
  text: "Bonjour, je suis l’assistant des cahiers citoyens. Pour masquer une page signalée, ou la remettre en ligne, mentionnez-moi avec « masque » ou « démasque » dans le fil du signalement.",
};

describe("decide, pour un message", () => {
  it.each<[string, Partial<RoomMessage>]>([
    ["par m.mentions", { mentionedUserIds: [BOT] }],
    ["par l'identifiant dans le texte", { body: `${BOT} es-tu là ?` }],
    [
      "par un lien matrix.to",
      { formattedBody: `<a href="https://matrix.to/#/${BOT}">Bot</a>` },
    ],
    [
      "par un lien matrix.to encodé",
      {
        formattedBody:
          '<a href="https://matrix.to/#/%40bot%3Amatrix.test">Bot</a>',
      },
    ],
  ])("donne l'aide à une mention %s sans commande", (_case, overrides) => {
    expect(decide(message(overrides), CONTEXT)).toEqual(REPLY);
    expect(HELP_REPLY).toBe(REPLY.text);
  });

  it("dans un fil, répond dans le même fil", () => {
    expect(
      decide(
        message({ mentionedUserIds: [BOT], threadRootId: "$racine" }),
        CONTEXT,
      ),
    ).toEqual({ ...REPLY, threadRootId: "$racine" });
  });

  it.each([
    ["masque", "hide"],
    ["Démasque", "show"],
  ])("propose l'action « %s » demandée dans un fil", (body, command) => {
    expect(
      decide(
        message({ body, mentionedUserIds: [BOT], threadRootId: "$racine" }),
        CONTEXT,
      ),
    ).toEqual({
      kind: "preview",
      command,
      roomId: "!equipe:matrix.test",
      inReplyTo: "$question",
      threadRootId: "$racine",
      sender: "@alice:matrix.test",
    });
  });

  it("renvoie une commande hors fil vers le fil d'un signalement", () => {
    expect(
      decide(message({ body: "masque", mentionedUserIds: [BOT] }), CONTEXT),
    ).toEqual({
      ...REPLY,
      text: "Utilisez cette commande dans le fil d’un signalement.",
    });
    expect(OUTSIDE_THREAD_REPLY).toBe(
      "Utilisez cette commande dans le fil d’un signalement.",
    );
  });

  it("ignore ses propres messages, même s'ils le mentionnent", () => {
    expect(
      decide(message({ sender: BOT, mentionedUserIds: [BOT] }), CONTEXT),
    ).toEqual({ kind: "ignore", reason: "own-event" });
  });

  it("ignore un salon hors de la liste", () => {
    expect(
      decide(
        message({ roomId: "!autre:matrix.test", mentionedUserIds: [BOT] }),
        CONTEXT,
      ),
    ).toEqual({ kind: "ignore", reason: "room-not-allowed" });
  });

  it("ignore un message qui ne le mentionne pas, même avec une commande", () => {
    expect(
      decide(
        message({
          body: "masque",
          mentionedUserIds: ["@bob:matrix.test"],
          formattedBody: '<a href="https://matrix.to/#/@bob:matrix.test">B</a>',
        }),
        CONTEXT,
      ),
    ).toEqual({ kind: "ignore", reason: "not-mentioned" });
  });
});

describe("decide, pour une réaction", () => {
  it.each(["✅", "✅️", "✔️", "✔", "☑️"])(
    "lit %s d'un modérateur comme une confirmation",
    (key) => {
      expect(decide(reaction({ key }), CONTEXT)).toEqual({
        kind: "confirm",
        roomId: "!equipe:matrix.test",
        reactionEventId: "$reaction",
        previewEventId: "$apercu",
        confirmedBy: MODERATOR,
      });
    },
  );

  it("ignore ✅ d'un membre qui n'est pas modérateur", () => {
    expect(decide(reaction({ sender: "@alice:matrix.test" }), CONTEXT)).toEqual(
      { kind: "ignore", reason: "not-a-moderator" },
    );
  });

  it("ignore une autre réaction d'un modérateur", () => {
    expect(decide(reaction({ key: "👍" }), CONTEXT)).toEqual({
      kind: "ignore",
      reason: "not-a-confirmation",
    });
  });

  it("ignore ses propres réactions et les salons hors de la liste", () => {
    expect(decide(reaction({ sender: BOT, key: "👀" }), CONTEXT)).toEqual({
      kind: "ignore",
      reason: "own-event",
    });
    expect(decide(reaction({ roomId: "!autre:matrix.test" }), CONTEXT)).toEqual(
      { kind: "ignore", reason: "room-not-allowed" },
    );
  });
});
