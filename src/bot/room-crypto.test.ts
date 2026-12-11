import {
  DeviceId,
  HistoryVisibility,
  OlmMachine,
  RoomSettings,
  UserId,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { describe, expect, it } from "vitest";
import type { RoomMember } from "../lib/tchap-room";
import {
  createRoomCrypto,
  encryptionSettings,
  parseEncrypted,
  recipients,
} from "./room-crypto";
import { MEGOLM } from "./room-state";
import { publishKeys } from "./test-alice";
import {
  BOT,
  ENCRYPTED_ROOM,
  MEMBERS,
  REPLY,
  ROOM,
  fakeServer,
  sent,
  setUp,
} from "./test-room-server";

describe("createRoomCrypto", () => {
  it("chiffre pour Alice une réponse dans un fil d'un salon que le serveur dit chiffré, relation lisible du serveur", async () => {
    const { doli, alice, published } = await setUp();
    const server = fakeServer({ alice, published }, { [ROOM]: ENCRYPTED_ROOM });
    const rooms = createRoomCrypto(doli, server);

    const event = await sent(await rooms.resolve(ROOM), "$r");

    expect(event.content).toMatchObject({
      algorithm: MEGOLM,
      "m.relates_to": REPLY["m.relates_to"],
    });
    expect(JSON.stringify(event.content)).not.toContain("Bonjour Alice");
    await expect(alice.read(server.toDevice, event)).resolves.toMatchObject({
      type: "m.room.message",
      sender: BOT.userId,
      content: REPLY,
    });
    expect(server.trace).toEqual([
      ["state", ROOM, "m.room.encryption"],
      ["state", ROOM, "m.room.history_visibility"],
      ["members", ROOM],
      "keys-query",
      "keys-claim",
      "to-device",
    ]);
    expect(server.lines).toEqual([]);
  });

  it("garde la session pour le message suivant, mais relit les membres à chaque envoi", async () => {
    const { doli, alice, published } = await setUp();
    const server = fakeServer({ alice, published }, { [ROOM]: ENCRYPTED_ROOM });
    const rooms = createRoomCrypto(doli, server);
    const first = await sent(await rooms.resolve(ROOM), "$r1");
    server.trace.splice(0);

    const second = await sent(await rooms.resolve(ROOM), "$r2");

    expect(server.trace).toEqual([["members", ROOM]]);
    expect(second.content).toMatchObject({
      session_id: first.content.session_id,
    });
    await expect(alice.read(server.toDevice, second)).resolves.toMatchObject({
      content: REPLY,
    });
  });

  it("change de session quand un membre est parti", async () => {
    const { doli, alice, published } = await setUp();
    const bob = await OlmMachine.initialize(
      new UserId("@bob:matrix.test"),
      new DeviceId("BOBDEVICE"),
    );
    const members: RoomMember[] = [
      ...MEMBERS,
      { userId: "@bob:matrix.test", membership: "join" },
    ];
    const server = fakeServer(
      { alice, published },
      { [ROOM]: ENCRYPTED_ROOM },
      members,
      { "@bob:matrix.test": { BOBDEVICE: await publishKeys(bob) } },
    );
    const rooms = createRoomCrypto(doli, server);
    const first = await sent(await rooms.resolve(ROOM), "$r1");

    members.pop();
    const second = await sent(await rooms.resolve(ROOM), "$r2");

    expect(second.content.session_id).not.toBe(first.content.session_id);
    await expect(alice.read(server.toDevice, second)).resolves.toMatchObject({
      content: REPLY,
    });
  });

  it("écarte au premier envoi de ce processus la session sortante relue de l'instantané", async () => {
    const { doli, alice, published } = await setUp();
    const server = fakeServer({ alice, published }, { [ROOM]: ENCRYPTED_ROOM });
    const before = await sent(
      await createRoomCrypto(doli, server).resolve(ROOM),
      "$r1",
    );

    const after = await sent(
      await createRoomCrypto(doli, server).resolve(ROOM),
      "$r2",
    );

    expect(after.content.session_id).not.toBe(before.content.session_id);
  });

  it("apprend le chiffrement par `/sync`, sans lire l'état du salon", async () => {
    const { doli, alice, published } = await setUp();
    const server = fakeServer({ alice, published }, {});
    const rooms = createRoomCrypto(doli, server);

    await rooms.learn({
      [ROOM]: {
        encryption: {
          algorithm: MEGOLM,
          rotationPeriodMs: 604_800_000,
          rotationPeriodMessages: 100,
        },
        historyVisibility: "joined",
      },
    });
    const event = await sent(await rooms.resolve(ROOM), "$r");

    expect(server.trace).toEqual([
      ["members", ROOM],
      "keys-query",
      "keys-claim",
      "to-device",
    ]);
    await expect(alice.read(server.toDevice, event)).resolves.toMatchObject({
      content: REPLY,
    });
  });
});

describe("recipients", () => {
  const members: RoomMember[] = [
    { userId: "@a:matrix.test", membership: "join" },
    { userId: "@b:matrix.test", membership: "invite" },
  ];

  it("compte les invités, sauf quand l'historique ne s'ouvre qu'aux présents", () => {
    expect(recipients(members, "shared")).toEqual([
      "@a:matrix.test",
      "@b:matrix.test",
    ]);
    expect(recipients(members, "joined")).toEqual(["@a:matrix.test"]);
  });
});

describe("encryptionSettings", () => {
  it("reprend la visibilité de l'historique et les périodes de rotation du salon, en microsecondes", () => {
    const room = new RoomSettings();
    room.sessionRotationPeriodMs = 3_600_000;
    room.sessionRotationPeriodMessages = 50;

    const settings = encryptionSettings(room, "invited");

    expect([
      settings.historyVisibility,
      settings.rotationPeriod,
      settings.rotationPeriodMessages,
    ]).toEqual([HistoryVisibility.Invited, BigInt(3_600_000_000), BigInt(50)]);
  });

  it("garde les périodes par défaut quand le salon n'en donne pas", () => {
    const defaults = encryptionSettings(new RoomSettings(), "world_readable");

    expect(defaults.historyVisibility).toBe(HistoryVisibility.WorldReadable);
    expect(defaults.rotationPeriodMessages).toBe(BigInt(100));
  });
});

describe("parseEncrypted", () => {
  it("refuse un contenu qui n'est pas un objet", () => {
    expect(() => parseEncrypted("[]")).toThrow(
      /^Chiffrement : contenu invalide$/,
    );
  });
});
