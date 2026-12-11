import { describe, expect, it } from "vitest";
import { createRoomCrypto } from "./room-crypto";
import {
  ENCRYPTED_CONFIG,
  ENCRYPTED_ROOM,
  PLAIN,
  REPLY,
  ROOM,
  encryptedTarget,
  fakeServer,
  setUp,
} from "./test-room-server";

// Ce que l'appareil sait du chiffrement de chaque salon, et ce qu'il refuse.
describe("createRoomCrypto, salon par salon", () => {
  it("laisse en clair un salon sans `m.room.encryption`, lu une fois par processus", async () => {
    const { doli, alice, published } = await setUp();
    const server = fakeServer({ alice, published }, {});
    const rooms = createRoomCrypto(doli, server);
    await rooms.learn({ [PLAIN]: { historyVisibility: "shared" } });

    await expect(rooms.resolve(PLAIN)).resolves.toEqual({ kind: "plaintext" });
    const again = await rooms.resolve(PLAIN);
    expect(() => encryptedTarget(again)).toThrow(/^salon en clair$/);
    expect(server.trace).toEqual([["state", PLAIN, "m.room.encryption"]]);
  });

  it("chiffre un salon devenu chiffré après avoir été lu en clair", async () => {
    const { doli, alice, published } = await setUp();
    const server = fakeServer({ alice, published }, {});
    const rooms = createRoomCrypto(doli, server);
    await rooms.resolve(ROOM);

    await rooms.learn({ [ROOM]: { encryption: ENCRYPTED_CONFIG } });

    await expect(rooms.resolve(ROOM)).resolves.toMatchObject({
      kind: "encrypted",
    });
  });

  it("ne repasse jamais un salon chiffré en clair, et écarte un réglage qui changerait son chiffrement", async () => {
    const { doli, alice, published } = await setUp();
    const server = fakeServer({ alice, published }, {});
    const rooms = createRoomCrypto(doli, server);
    await rooms.learn({ [ROOM]: { encryption: ENCRYPTED_CONFIG } });

    await rooms.learn({ [ROOM]: { encryption: ENCRYPTED_CONFIG } });
    await rooms.learn({
      [ROOM]: {
        encryption: { ...ENCRYPTED_CONFIG, rotationPeriodMessages: 1000 },
      },
    });
    await rooms.learn({
      [ROOM]: { encryption: { ...ENCRYPTED_CONFIG, algorithm: undefined } },
    });

    await expect(rooms.resolve(ROOM)).resolves.toMatchObject({
      kind: "encrypted",
    });
    expect(server.lines).toEqual([
      {
        event: "bot.encryption-change-ignored",
        room: ROOM,
        reason:
          "the new settings would cause a downgrade of encryption security",
      },
    ]);
  });

  it("n'envoie rien dans un salon chiffré par un algorithme inconnu", async () => {
    const { doli, alice, published } = await setUp();
    const server = fakeServer(
      { alice, published },
      {
        [ROOM]: { "m.room.encryption": { algorithm: "m.inconnu" } },
      },
    );
    const rooms = createRoomCrypto(doli, server);
    await rooms.learn({
      [PLAIN]: { encryption: { ...ENCRYPTED_CONFIG, algorithm: "m.inconnu" } },
    });

    await expect(rooms.resolve(ROOM)).rejects.toThrow(
      /^Tchap : chiffrement du salon non pris en charge$/,
    );
    await expect(rooms.resolve(PLAIN)).rejects.toThrow(
      /^Tchap : chiffrement du salon non pris en charge$/,
    );
  });

  it("n'envoie pas le message quand le partage de la clé échoue", async () => {
    const { doli, alice, published } = await setUp();
    const server = fakeServer({ alice, published }, { [ROOM]: ENCRYPTED_ROOM });
    const { sendKeysRequest } = server;
    server.sendKeysRequest = async (request) => {
      if (request.kind === "to-device") throw new Error("Tchap en 502");
      return sendKeysRequest(request);
    };
    const target = encryptedTarget(
      await createRoomCrypto(doli, server).resolve(ROOM),
    );

    await expect(target.encrypt("m.room.message", REPLY)).rejects.toThrow(
      /^Tchap en 502$/,
    );
  });
});
