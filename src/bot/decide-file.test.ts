import { describe, expect, it } from "vitest";
import { decide } from "./decide";
import type { RoomFile } from "./matrix-sync";

const MODERATOR = "@modo:matrix.test";
const CONTEXT = {
  botUserId: "@bot:matrix.test",
  roomIds: new Set(["!equipe:matrix.test"]),
  moderatorIds: new Set([MODERATOR]),
  adminIds: new Set(["@admin:matrix.test"]),
  adminRoomIds: new Set(["!prive:matrix.test"]),
};

function file(overrides: Partial<RoomFile>): RoomFile {
  return {
    kind: "file",
    roomId: "!equipe:matrix.test",
    eventId: "$fichier",
    sender: MODERATOR,
    filename: "cahiers-novembre.zip",
    source: { kind: "plain", mxcUrl: "mxc://matrix.test/AbC123" },
    threadRootId: undefined,
    ...overrides,
  };
}

describe("decide, pour un fichier", () => {
  it.each(["cahiers-novembre.zip", "CAHIERS.ZIP"])(
    "fait de %s posté par un modérateur un dépôt, dans le fil du fichier",
    (filename) => {
      expect(decide(file({ filename }), CONTEXT)).toEqual({
        kind: "delivery",
        filename,
        source: { kind: "plain", mxcUrl: "mxc://matrix.test/AbC123" },
        roomId: "!equipe:matrix.test",
        inReplyTo: "$fichier",
        threadRootId: "$fichier",
        sender: MODERATOR,
      });
    },
  );

  it("répond dans le fil où le fichier est posté", () => {
    expect(decide(file({ threadRootId: "$racine" }), CONTEXT)).toMatchObject({
      kind: "delivery",
      inReplyTo: "$fichier",
      threadRootId: "$racine",
    });
  });

  it("répond à un membre qui n'est pas modérateur qu'il ne peut pas déposer", () => {
    expect(decide(file({ sender: "@alice:matrix.test" }), CONTEXT)).toEqual({
      kind: "reply",
      reply: "not-a-moderator-delivery",
      roomId: "!equipe:matrix.test",
      inReplyTo: "$fichier",
      threadRootId: "$fichier",
      sender: "@alice:matrix.test",
    });
  });

  it.each(["rapport.pdf", "cahiers.zip.txt", "zip"])(
    "ignore le fichier %s, qui n'est pas un ZIP",
    (filename) => {
      expect(decide(file({ filename }), CONTEXT)).toEqual({
        kind: "ignore",
        reason: "not-a-delivery",
      });
    },
  );

  it("ignore un ZIP posté dans un salon hors de la liste", () => {
    expect(decide(file({ roomId: "!autre:matrix.test" }), CONTEXT)).toEqual({
      kind: "ignore",
      reason: "room-not-allowed",
    });
  });
});
