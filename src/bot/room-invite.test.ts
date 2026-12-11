import { describe, expect, it } from "vitest";
import { parseInvites } from "./room-invite";

describe("parseInvites", () => {
  it("lit qui invite, le nom du salon et son chiffrement dans l'état montré à l'invité", () => {
    expect(
      parseInvites({
        "!nord:matrix.test": {
          invite_state: {
            events: [
              {
                type: "m.room.name",
                state_key: "",
                content: { name: "Équipe Nord" },
              },
              {
                type: "m.room.encryption",
                state_key: "",
                content: { algorithm: "m.megolm.v1.aes-sha2" },
              },
              {
                type: "m.room.member",
                state_key: "@alice:matrix.test",
                sender: "@alice:matrix.test",
                content: { membership: "join" },
              },
              {
                type: "m.room.member",
                state_key: "@bot:matrix.test",
                sender: "@alice:matrix.test",
                content: { membership: "invite" },
              },
            ],
          },
        },
      }),
    ).toEqual([
      {
        roomId: "!nord:matrix.test",
        inviter: "@alice:matrix.test",
        name: "Équipe Nord",
        encrypted: true,
      },
    ]);
  });

  it.each([
    {},
    { invite_state: [] },
    { invite_state: { events: "?" } },
    {
      invite_state: {
        events: [
          "?",
          { type: "m.room.name", content: { name: " " } },
          { type: "m.room.member", content: { membership: "invite" } },
          { type: "m.room.member", sender: "@a:m", content: "?" },
        ],
      },
    },
  ])("rend une invitation sans détail quand l'état manque (%j)", (room) => {
    expect(parseInvites({ "!x:matrix.test": room })).toEqual([
      {
        roomId: "!x:matrix.test",
        inviter: undefined,
        name: undefined,
        encrypted: false,
      },
    ]);
  });

  it("ne lit rien hors d'un objet", () => {
    expect(parseInvites(undefined)).toEqual([]);
    expect(parseInvites([])).toEqual([]);
  });
});
