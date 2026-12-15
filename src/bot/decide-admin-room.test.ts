import { describe, expect, it } from "vitest";
import { decide } from "./decide";
import type { RoomMessage, RoomReaction } from "./matrix-sync";

const BOT = "@bot:matrix.test";
const MODERATOR = "@modo:matrix.test";
const ADMIN = "@admin:matrix.test";
const PRIVATE = "!prive:matrix.test";
const CONTEXT = {
  botUserId: BOT,
  roomIds: new Set(["!equipe:matrix.test"]),
  moderatorIds: new Set([MODERATOR]),
  adminIds: new Set([ADMIN]),
  adminRoomIds: new Set([PRIVATE]),
};
// L'admin est aussi modérateur : il peut poser des questions.
const ADMIN_MODERATOR = {
  ...CONTEXT,
  moderatorIds: new Set([MODERATOR, ADMIN]),
};

function message(overrides: Partial<RoomMessage>): RoomMessage {
  return {
    kind: "message",
    roomId: PRIVATE,
    eventId: "$question",
    sender: ADMIN,
    body: "Combien de cahiers ?",
    formattedBody: undefined,
    mentionedUserIds: [],
    threadRootId: undefined,
    ...overrides,
  };
}

function reaction(overrides: Partial<RoomReaction>): RoomReaction {
  return {
    kind: "reaction",
    roomId: PRIVATE,
    eventId: "$reaction",
    sender: ADMIN,
    targetEventId: "$reponse",
    key: "Masquer la page",
    ...overrides,
  };
}

describe("decide, dans la conversation privée avec un admin", () => {
  it("répond à l'admin hors fil, sans qu'il mentionne l'assistant", () => {
    expect(decide(message({}), ADMIN_MODERATOR)).toEqual({
      kind: "ask",
      question: "Combien de cahiers ?",
      roomId: PRIVATE,
      inReplyTo: "$question",
      threadRootId: undefined,
      sender: ADMIN,
    });
  });

  it("répond hors fil à une commande posée hors fil", () => {
    expect(decide(message({ body: "masquer" }), ADMIN_MODERATOR)).toEqual({
      kind: "reply",
      reply: "outside-thread",
      roomId: PRIVATE,
      inReplyTo: "$question",
      threadRootId: undefined,
      sender: ADMIN,
    });
  });

  it("garde la question dans son fil, sans mention", () => {
    expect(
      decide(
        message({ body: "Et en Bretagne ?", threadRootId: "$racine" }),
        ADMIN_MODERATOR,
      ),
    ).toMatchObject({ kind: "ask", threadRootId: "$racine" });
  });

  it("garde le contrôle des modérateurs pour un admin qui ne l'est pas", () => {
    expect(decide(message({}), CONTEXT)).toMatchObject({
      kind: "reply",
      reply: "not-a-moderator-ask",
    });
    expect(decide(reaction({}), CONTEXT)).toEqual({
      kind: "ignore",
      reason: "not-a-moderator",
    });
  });

  it("lit le bouton d'une page cliqué par un admin modérateur", () => {
    expect(decide(reaction({}), ADMIN_MODERATOR)).toMatchObject({
      kind: "button",
      button: "hide",
      moderator: ADMIN,
    });
  });

  it("ignore tout autre compte dans la conversation, même modérateur et avec une mention", () => {
    for (const sender of [MODERATOR, "@alice:matrix.test"]) {
      expect(
        decide(message({ sender, mentionedUserIds: [BOT] }), ADMIN_MODERATOR),
      ).toEqual({ kind: "ignore", reason: "room-not-allowed" });
    }
  });

  it("ignore l'admin dans un autre salon hors de la liste", () => {
    expect(
      decide(
        message({ roomId: "!ailleurs:matrix.test", mentionedUserIds: [BOT] }),
        ADMIN_MODERATOR,
      ),
    ).toEqual({ kind: "ignore", reason: "room-not-allowed" });
  });

  it("répond toujours dans un fil à l'admin qui mentionne l'assistant dans un salon autorisé", () => {
    expect(
      decide(
        message({ roomId: "!equipe:matrix.test", mentionedUserIds: [BOT] }),
        ADMIN_MODERATOR,
      ),
    ).toMatchObject({ kind: "ask", threadRootId: "$question" });
  });

  it("demande toujours la mention à l'admin dans un salon autorisé", () => {
    expect(
      decide(message({ roomId: "!equipe:matrix.test" }), ADMIN_MODERATOR),
    ).toEqual({ kind: "ignore", reason: "not-mentioned" });
  });
});
