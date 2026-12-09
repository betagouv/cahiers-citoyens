import { describe, expect, it } from "vitest";
import type { RoomMessage } from "./matrix-sync";
import { mentionText } from "./mention-text";

const BOT = "@bot:matrix.test";

function message(overrides: Partial<RoomMessage>): RoomMessage {
  return {
    kind: "message",
    roomId: "!equipe:matrix.test",
    eventId: "$q",
    sender: "@modo:matrix.test",
    body: "",
    formattedBody: undefined,
    mentionedUserIds: [BOT],
    threadRootId: undefined,
    ...overrides,
  };
}

describe("mentionText", () => {
  it("retire le nom affiché d'un lien vers l'assistant", () => {
    expect(
      mentionText(
        message({
          body: "Assistant cahiers : combien de cahiers ?",
          formattedBody:
            '<a href="https://matrix.to/#/%40bot%3Amatrix.test"><b>Assistant cahiers</b></a> : combien de cahiers ?',
        }),
        BOT,
      ),
    ).toBe("combien de cahiers ?");
  });

  it("retire l'identifiant tapé dans le texte", () => {
    expect(
      mentionText(message({ body: `${BOT},  combien\nde pages ?` }), BOT),
    ).toBe("combien de pages ?");
  });

  it("garde les liens vers les autres comptes", () => {
    expect(
      mentionText(
        message({
          body: "Bot: Alice a-t-elle masqué ?",
          formattedBody: `<a href="https://matrix.to/#/${BOT}">Bot</a>: <a href="https://matrix.to/#/@alice:matrix.test">Alice</a> a-t-elle masqué ?`,
        }),
        BOT,
      ),
    ).toBe("Alice a-t-elle masqué ?");
  });

  it("ne garde rien d'une mention seule", () => {
    expect(
      mentionText(
        message({
          body: "@Bot",
          formattedBody: `<a href="https://matrix.to/#/${BOT}"></a><a href="https://matrix.to/#/${BOT}">Bot</a>`,
        }),
        BOT,
      ),
    ).toBe("");
  });
});
