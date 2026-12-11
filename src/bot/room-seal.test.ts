import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createRoomSeal } from "./room-seal";

const APPROVAL = {
  roomId: "!equipe:matrix.test",
  approvedBy: "@admin:matrix.test",
  approvedAt: "2026-12-01T09:00:00.000Z",
};

// Un sceau calculé une fois : changer la dérivation ou l'encodage rendrait
// invalides les lignes déjà en base.
const FROZEN_MAC = "ONww8uKkUYIEndG/vmKyGYTRsQQ499g7poDYKM+cDwM=";

describe("createRoomSeal", () => {
  const seal = createRoomSeal("phrase-fictive");

  it("scelle un salon et vérifie son sceau", () => {
    const sealed = seal.seal(APPROVAL);

    expect(sealed).toEqual({ ...APPROVAL, mac: FROZEN_MAC });
    expect(seal.verify(sealed)).toBe(true);
  });

  it.each([
    { roomId: "!autre:matrix.test" },
    { approvedBy: "@intrus:matrix.test" },
    { approvedAt: "2026-12-01T09:00:00.001Z" },
  ])("refuse un sceau recopié sur une autre ligne (%j)", (change) => {
    expect(seal.verify({ ...seal.seal(APPROVAL), ...change })).toBe(false);
  });

  it("ne confond pas deux découpages des mêmes caractères", () => {
    const sealed = seal.seal({ ...APPROVAL, roomId: "!a", approvedBy: "b" });

    expect(seal.verify({ ...sealed, roomId: "!", approvedBy: "ab" })).toBe(
      false,
    );
  });

  it.each(["", "pas-du-base64", FROZEN_MAC.slice(4), "A".repeat(43) + "="])(
    "refuse un sceau forgé (%j)",
    (mac) => {
      expect(seal.verify({ ...APPROVAL, mac })).toBe(false);
    },
  );

  it("refuse le sceau d'une autre phrase", () => {
    const other = createRoomSeal("autre-phrase").seal(APPROVAL);

    expect(seal.verify(other)).toBe(false);
  });

  it("dérive sa clé : un HMAC avec la phrase elle-même ne passe pas", () => {
    const naive = createHmac("sha256", "phrase-fictive")
      .update(
        JSON.stringify([
          "cahiers-citoyens/bot/allowed-room-seal/v1",
          APPROVAL.roomId,
          APPROVAL.approvedBy,
          APPROVAL.approvedAt,
        ]),
      )
      .digest("base64");

    expect(seal.verify({ ...APPROVAL, mac: naive })).toBe(false);
  });
});
