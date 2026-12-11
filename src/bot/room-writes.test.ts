import { describe, expect, it, vi } from "vitest";
import type { RoomTarget } from "./room-crypto";
import { type PutRoomEvent, roomWrites } from "./room-writes";

const ROOM = "!equipe:matrix.test";
const MESSAGE = { msgtype: "m.text" as const, body: "Bonjour" };

function fakePut() {
  return vi.fn<PutRoomEvent>(async (_roomId, _type, _content, txnId) => {
    return `$${txnId}`;
  });
}

const ENCRYPTED: RoomTarget = {
  kind: "encrypted",
  encrypt: async (eventType, content) => ({
    algorithm: "m.megolm.v1.aes-sha2",
    ciphertext: JSON.stringify({ eventType, content }),
  }),
};

describe("roomWrites", () => {
  it("poste tel quel un message dans un salon en clair", async () => {
    const put = fakePut();
    const writes = roomWrites(
      { resolveRoom: async () => ({ kind: "plaintext" }) },
      put,
    );

    await expect(writes.send(ROOM, MESSAGE, "reply-$q")).resolves.toBe(
      "$reply-$q",
    );
    expect(put.mock.calls).toEqual([
      [ROOM, "m.room.message", MESSAGE, "reply-$q"],
    ]);
  });

  it("poste chiffré un message dans un salon chiffré, au même identifiant de transaction", async () => {
    const put = fakePut();
    const writes = roomWrites({ resolveRoom: async () => ENCRYPTED }, put);

    await writes.send(ROOM, MESSAGE, "reply-$q");

    expect(put.mock.calls).toEqual([
      [
        ROOM,
        "m.room.encrypted",
        {
          algorithm: "m.megolm.v1.aes-sha2",
          ciphertext: JSON.stringify({
            eventType: "m.room.message",
            content: MESSAGE,
          }),
        },
        "reply-$q",
      ],
    ]);
  });

  it("n'envoie rien quand le salon ne se résout pas", async () => {
    const put = fakePut();
    const writes = roomWrites(
      {
        resolveRoom: async () => {
          throw new Error("Tchap : chiffrement du salon non pris en charge");
        },
      },
      put,
    );

    await expect(writes.send(ROOM, MESSAGE, "reply-$q")).rejects.toThrow(
      /^Tchap : chiffrement du salon non pris en charge$/,
    );
    expect(put).not.toHaveBeenCalled();
  });

  it("pose une réaction en clair, même dans un salon chiffré", async () => {
    const put = fakePut();
    const resolveRoom = vi.fn(async () => ENCRYPTED);
    const writes = roomWrites({ resolveRoom }, put);

    await writes.react(ROOM, "$q", "👀", "react-$q");

    expect(put.mock.calls).toEqual([
      [
        ROOM,
        "m.reaction",
        {
          "m.relates_to": {
            rel_type: "m.annotation",
            event_id: "$q",
            key: "👀",
          },
        },
        "react-$q",
      ],
    ]);
    expect(resolveRoom).not.toHaveBeenCalled();
  });
});
