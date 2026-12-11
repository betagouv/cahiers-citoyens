import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import type { SealedRoom } from "../lib/bot-api/room-request";

// Le sceau d'un salon autorisé : un HMAC-SHA256 que seul le worker sait
// calculer. Sa clé dérive de `BOT_CRYPTO_PASSPHRASE`, qui n'existe que dans
// l'app de l'assistant : ni le site ni la base ne peuvent sceller une ligne.
// Le libellé propre à cet usage rend la clé indépendante de tout autre
// usage de la phrase, dont le chiffrement de l'instantané.
const KEY_INFO = "cahiers-citoyens/bot/allowed-room-seal/v1";

export type RoomApproval = Omit<SealedRoom, "mac">;

export interface RoomSeal {
  seal(approval: RoomApproval): SealedRoom;
  // Comparaison à temps constant.
  verify(room: SealedRoom): boolean;
}

// Un tableau JSON de chaînes : une seule écriture possible, et aucun champ ne
// peut déborder sur le suivant.
function canonical({ roomId, approvedBy, approvedAt }: RoomApproval): string {
  return JSON.stringify([KEY_INFO, roomId, approvedBy, approvedAt]);
}

export function createRoomSeal(passphrase: string): RoomSeal {
  const key = Buffer.from(
    hkdfSync("sha256", passphrase, Buffer.alloc(0), KEY_INFO, 32),
  );
  function mac(approval: RoomApproval): Buffer {
    return createHmac("sha256", key).update(canonical(approval)).digest();
  }
  return {
    seal: (approval) => ({
      ...approval,
      mac: mac(approval).toString("base64"),
    }),
    verify(room) {
      const expected = mac(room);
      const given = Buffer.from(room.mac, "base64");
      return (
        given.length === expected.length && timingSafeEqual(given, expected)
      );
    },
  };
}
