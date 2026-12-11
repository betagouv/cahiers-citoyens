import { describe, expect, it } from "vitest";
import { decide } from "./decide";
import type { RoomMessage, RoomReaction } from "./matrix-sync";

const BOT = "@bot:matrix.test";
const MODERATOR = "@modo:matrix.test";
const CONTEXT = {
  botUserId: BOT,
  roomIds: new Set(["!equipe:matrix.test"]),
  moderatorIds: new Set([MODERATOR]),
  adminIds: new Set(["@admin:matrix.test"]),
  adminRoomIds: new Set(["!prive:matrix.test"]),
};

function message(overrides: Partial<RoomMessage>): RoomMessage {
  return {
    kind: "message",
    roomId: "!equipe:matrix.test",
    eventId: "$question",
    sender: "@alice:matrix.test",
    body: BOT,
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
    targetEventId: "$signalement",
    key: "Masquer la page",
    ...overrides,
  };
}

const REPLY = {
  kind: "reply",
  roomId: "!equipe:matrix.test",
  inReplyTo: "$question",
  threadRootId: "$question",
  sender: "@alice:matrix.test",
  reply: "help",
};

describe("decide, pour un message", () => {
  it.each<[string, Partial<RoomMessage>]>([
    ["par m.mentions", { mentionedUserIds: [BOT] }],
    ["par l'identifiant dans le texte", { body: ` ${BOT} : ` }],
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
  ])(
    "transmet la commande « %s » d'un modérateur dans un fil",
    (body, command) => {
      expect(
        decide(
          message({
            body,
            sender: MODERATOR,
            mentionedUserIds: [BOT],
            threadRootId: "$racine",
          }),
          CONTEXT,
        ),
      ).toEqual({
        kind: "command",
        command,
        roomId: "!equipe:matrix.test",
        inReplyTo: "$question",
        threadRootId: "$racine",
        sender: MODERATOR,
      });
    },
  );

  it("répond à la commande d'un membre qu'elle est réservée aux modérateurs", () => {
    expect(
      decide(
        message({
          body: "masque",
          mentionedUserIds: [BOT],
          threadRootId: "$racine",
        }),
        CONTEXT,
      ),
    ).toEqual({
      ...REPLY,
      threadRootId: "$racine",
      reply: "not-a-moderator",
    });
  });

  it("renvoie une commande hors fil vers le fil d'un signalement", () => {
    expect(
      decide(message({ body: "masque", mentionedUserIds: [BOT] }), CONTEXT),
    ).toEqual({
      ...REPLY,
      reply: "outside-thread",
    });
  });

  it.each([
    ["hors fil", undefined, "$question"],
    ["dans un fil", "$racine", "$racine"],
  ])(
    "transmet la question d'un modérateur %s",
    (_case, threadRootId, expectedRoot) => {
      expect(
        decide(
          message({
            body: `${BOT} quelles communes ont le plus de pages masquées ?`,
            sender: MODERATOR,
            mentionedUserIds: [BOT],
            threadRootId,
          }),
          CONTEXT,
        ),
      ).toEqual({
        kind: "ask",
        question: "quelles communes ont le plus de pages masquées ?",
        roomId: "!equipe:matrix.test",
        inReplyTo: "$question",
        threadRootId: expectedRoot,
        sender: MODERATOR,
      });
    },
  );

  it("réserve les questions aux modérateurs", () => {
    expect(
      decide(
        message({
          body: `${BOT} combien de cahiers ?`,
          mentionedUserIds: [BOT],
        }),
        CONTEXT,
      ),
    ).toEqual({
      ...REPLY,
      reply: "not-a-moderator-ask",
    });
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

  it("lit le message d'un modérateur dans un fil, sans mention, comme une relance", () => {
    expect(
      decide(
        message({
          sender: MODERATOR,
          body: " tu peux détailler ? ",
          threadRootId: "$racine",
        }),
        CONTEXT,
      ),
    ).toEqual({
      kind: "follow-up",
      question: "tu peux détailler ?",
      roomId: "!equipe:matrix.test",
      inReplyTo: "$question",
      threadRootId: "$racine",
      sender: MODERATOR,
    });
  });

  it.each<[string, Partial<RoomMessage>]>([
    ["d'un membre", { threadRootId: "$racine" }],
    ["hors fil", { sender: MODERATOR }],
    ["vide", { sender: MODERATOR, body: " ", threadRootId: "$racine" }],
  ])("ignore un message sans mention %s", (_case, overrides) => {
    expect(
      decide(message({ body: "tu peux détailler ?", ...overrides }), CONTEXT),
    ).toEqual({ kind: "ignore", reason: "not-mentioned" });
  });
});

describe("decide, pour une réaction", () => {
  it.each([
    ["Masquer la page", "hide"],
    ["Remettre en ligne", "show"],
    [" Masquer la page\uFE0F ", "hide"],
  ])("lit « %s » d'un modérateur comme un bouton", (key, button) => {
    expect(decide(reaction({ key }), CONTEXT)).toEqual({
      kind: "button",
      button,
      roomId: "!equipe:matrix.test",
      reactionEventId: "$reaction",
      targetEventId: "$signalement",
      moderator: MODERATOR,
    });
  });

  it("ignore le bouton cliqué par un membre qui n'est pas modérateur", () => {
    expect(decide(reaction({ sender: "@alice:matrix.test" }), CONTEXT)).toEqual(
      { kind: "ignore", reason: "not-a-moderator" },
    );
  });

  it.each(["👍", "✅", "masquer la page", "Masquer"])(
    "ignore la réaction « %s » d'un modérateur",
    (key) => {
      expect(decide(reaction({ key }), CONTEXT)).toEqual({
        kind: "ignore",
        reason: "not-a-button",
      });
    },
  );

  it("ignore ses propres boutons et les salons hors de la liste", () => {
    expect(decide(reaction({ sender: BOT }), CONTEXT)).toEqual({
      kind: "ignore",
      reason: "own-event",
    });
    expect(decide(reaction({ roomId: "!autre:matrix.test" }), CONTEXT)).toEqual(
      { kind: "ignore", reason: "room-not-allowed" },
    );
  });
});

describe("decide, pour la décision d'un admin", () => {
  const ADMIN = "@admin:matrix.test";

  it.each([
    ["✅", "accept"],
    ["❌", "refuse"],
    [" ✅\uFE0F ", "accept"],
  ])(
    "lit « %s » d'un admin comme une décision, dans tout salon",
    (key, decision) => {
      expect(
        decide(
          reaction({ key, sender: ADMIN, roomId: "!prive:matrix.test" }),
          CONTEXT,
        ),
      ).toEqual({
        kind: "room-decision",
        decision,
        roomId: "!prive:matrix.test",
        reactionEventId: "$reaction",
        promptEventId: "$signalement",
        admin: ADMIN,
      });
    },
  );

  it("ignore ✅ d'un modérateur ou d'un membre qui n'est pas admin", () => {
    for (const sender of [MODERATOR, "@alice:matrix.test"]) {
      expect(
        decide(
          reaction({ key: "✅", sender, roomId: "!prive:matrix.test" }),
          CONTEXT,
        ),
      ).toEqual({ kind: "ignore", reason: "room-not-allowed" });
    }
  });

  it("ignore ses propres boutons ✅ et ❌", () => {
    expect(decide(reaction({ key: "✅", sender: BOT }), CONTEXT)).toEqual({
      kind: "ignore",
      reason: "own-event",
    });
  });
});
