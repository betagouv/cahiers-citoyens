import { describe, expect, it } from "vitest";
import { UNSUPPORTED_VERSION } from "./file-source";
import { parseSyncResponse } from "./matrix-sync";
import { encryptLikeElement } from "./test-encrypted-file";

function fileEvent(content: Record<string, unknown>) {
  return {
    type: "m.room.message",
    event_id: "$1",
    sender: "@alice:matrix.test",
    content,
  };
}

function withEvents(events: unknown[]) {
  return {
    next_batch: "s2",
    rooms: { join: { "!equipe:matrix.test": { timeline: { events } } } },
  };
}

describe("parseSyncResponse, pour un fichier", () => {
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
      { ...zip, filename: 3, body: undefined },
      {
        ...zip,
        "m.relates_to": { rel_type: "m.replace", event_id: "$0" },
      },
    ];

    expect(parseSyncResponse(withEvents(files.map(fileEvent))).events).toEqual([
      {
        kind: "file",
        roomId: "!equipe:matrix.test",
        eventId: "$1",
        sender: "@alice:matrix.test",
        filename: "cahiers-novembre.zip",
        source: { kind: "plain", mxcUrl: "mxc://matrix.test/AbC123" },
        threadRootId: undefined,
      },
      {
        kind: "file",
        roomId: "!equipe:matrix.test",
        eventId: "$1",
        sender: "@alice:matrix.test",
        filename: "sans-nom.zip",
        source: { kind: "plain", mxcUrl: "mxc://matrix.test/DeF456" },
        threadRootId: "$racine",
      },
    ]);
  });

  it("lit un fichier chiffré par son `file`, et refuse un `file` invalide", () => {
    const { file } = encryptLikeElement(
      new Uint8Array(),
      "mxc://matrix.test/chiffre",
    );
    const zip = { msgtype: "m.file", body: "cahiers.zip" };

    const { events } = parseSyncResponse(
      withEvents(
        [
          { ...zip, file },
          { ...zip, file: { ...file, v: "v1" } },
        ].map(fileEvent),
      ),
    );

    expect(events).toMatchObject([
      {
        kind: "file",
        source: { kind: "encrypted", mxcUrl: "mxc://matrix.test/chiffre" },
      },
      {
        kind: "file",
        source: { kind: "rejected", reason: UNSUPPORTED_VERSION },
      },
    ]);
  });
});
