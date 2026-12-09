import { describe, expect, it } from "vitest";
import { SKELETON_REPLY, decide } from "./decide";
import type { RoomMessage } from "./matrix-sync";

const BOT = "@bot:matrix.test";
const CONTEXT = { botUserId: BOT, roomIds: new Set(["!equipe:matrix.test"]) };

function message(overrides: Partial<RoomMessage>): RoomMessage {
  return {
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

const REPLY = {
  kind: "reply",
  roomId: "!equipe:matrix.test",
  inReplyTo: "$question",
  threadRootId: "$question",
  text: "Bonjour, je suis l’assistant des cahiers citoyens. Je ne sais encore rien faire : les questions et les retraits arrivent bientôt.",
};

describe("decide", () => {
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
  ])("répond à une mention %s", (_case, overrides) => {
    expect(decide(message(overrides), CONTEXT)).toEqual(REPLY);
    expect(SKELETON_REPLY).toBe(REPLY.text);
  });

  it("dans un fil, répond dans le même fil", () => {
    expect(
      decide(
        message({ mentionedUserIds: [BOT], threadRootId: "$racine" }),
        CONTEXT,
      ),
    ).toEqual({ ...REPLY, threadRootId: "$racine" });
  });

  it("ignore ses propres messages, même s'ils le mentionnent", () => {
    expect(
      decide(message({ sender: BOT, mentionedUserIds: [BOT] }), CONTEXT),
    ).toEqual({ kind: "ignore", reason: "own-message" });
  });

  it("ignore un salon hors de la liste", () => {
    expect(
      decide(
        message({ roomId: "!autre:matrix.test", mentionedUserIds: [BOT] }),
        CONTEXT,
      ),
    ).toEqual({ kind: "ignore", reason: "room-not-allowed" });
  });

  it("ignore un message qui ne le mentionne pas", () => {
    expect(
      decide(
        message({
          mentionedUserIds: ["@bob:matrix.test"],
          formattedBody: '<a href="https://matrix.to/#/@bob:matrix.test">B</a>',
        }),
        CONTEXT,
      ),
    ).toEqual({ kind: "ignore", reason: "not-mentioned" });
  });
});
