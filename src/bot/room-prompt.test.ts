import { describe, expect, it } from "vitest";
import { decisionOf, parseRoomPrompt, promptContent } from "./room-prompt";

const BOT = "@bot:matrix.test";

const FACTS = {
  roomId: "!nord:matrix.test",
  inviter: "@alice:matrix.test",
  inviterName: "Alice Martin",
  name: "Équipe Nord",
  memberCount: 4,
  encrypted: true,
};

describe("promptContent", () => {
  it("présente le salon à l'admin et y porte la demande", () => {
    expect(promptContent(FACTS)).toEqual({
      msgtype: "m.text",
      body: [
        "On m’invite dans un salon. Je le rejoins ?",
        "",
        "Salon : « Équipe Nord »",
        "Invité par : Alice Martin (@alice:matrix.test)",
        "Membres : 4",
        "Chiffré : oui",
        "",
        "✅ pour accepter, ❌ pour refuser.",
      ].join("\n"),
      "fr.gouv.cahiers-citoyens.room-request": {
        room_id: "!nord:matrix.test",
        inviter: "@alice:matrix.test",
        name: "Équipe Nord",
      },
    });
  });

  it("dit ce qu'il ne sait pas", () => {
    const content = promptContent({
      ...FACTS,
      inviterName: undefined,
      name: undefined,
      memberCount: undefined,
      encrypted: false,
    });

    expect(content.body).toContain(
      "Salon : sans nom (!nord:matrix.test)\nInvité par : @alice:matrix.test\nMembres : inconnu\nChiffré : non",
    );
    expect(content["fr.gouv.cahiers-citoyens.room-request"]).toEqual({
      room_id: "!nord:matrix.test",
      inviter: "@alice:matrix.test",
    });
  });
});

describe("parseRoomPrompt", () => {
  const event = {
    eventId: "$demande",
    sender: BOT,
    content: { ...promptContent(FACTS) },
  };

  it("relit la demande sur le message de l'assistant", () => {
    expect(parseRoomPrompt(event, BOT)).toEqual({
      eventId: "$demande",
      roomId: "!nord:matrix.test",
      inviter: "@alice:matrix.test",
      name: "Équipe Nord",
    });
  });

  it("ignore le même contenu posté par un autre compte", () => {
    expect(
      parseRoomPrompt({ ...event, sender: "@alice:matrix.test" }, BOT),
    ).toBeUndefined();
  });

  it.each([
    undefined,
    "!nord:matrix.test",
    { room_id: "", inviter: "@a:m" },
    { room_id: "!nord:matrix.test" },
  ])("ignore une demande mal formée (%j)", (request) => {
    expect(
      parseRoomPrompt(
        {
          ...event,
          content: { "fr.gouv.cahiers-citoyens.room-request": request },
        },
        BOT,
      ),
    ).toBeUndefined();
  });

  it("relit une demande sans nom de salon", () => {
    expect(
      parseRoomPrompt(
        {
          ...event,
          content: {
            "fr.gouv.cahiers-citoyens.room-request": {
              room_id: "!x:matrix.test",
              inviter: "@a:matrix.test",
              name: 3,
            },
          },
        },
        BOT,
      ),
    ).toMatchObject({ roomId: "!x:matrix.test", name: undefined });
  });
});

describe("decisionOf", () => {
  it.each([
    ["✅", "accept"],
    ["❌", "refuse"],
    [" ✅️", "accept"],
    ["👍", undefined],
    ["✔️", undefined],
  ])("lit « %s »", (key, decision) => {
    expect(decisionOf(key)).toBe(decision);
  });
});
