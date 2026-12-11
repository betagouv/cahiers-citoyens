import type { RoomWrites } from "./bot-deps";
import type { BotDevice } from "./crypto-device";

// Poste un événement tel quel ; renvoie son identifiant.
export type PutRoomEvent = (
  roomId: string,
  eventType: string,
  content: object,
  txnId: string,
) => Promise<string>;

// Le seul chemin par lequel l'assistant écrit dans un salon. Le salon est
// résolu à chaque envoi : dans un salon chiffré, un message part chiffré, et
// un salon au chiffrement inconnu ne reçoit rien.
export function roomWrites(
  device: Pick<BotDevice, "resolveRoom">,
  put: PutRoomEvent,
): RoomWrites {
  return {
    async send(roomId, content, txnId) {
      const target = await device.resolveRoom(roomId);
      switch (target.kind) {
        case "plaintext":
          return put(roomId, "m.room.message", content, txnId);
        case "encrypted":
          return put(
            roomId,
            "m.room.encrypted",
            await target.encrypt("m.room.message", content),
            txnId,
          );
      }
    },
    // Une réaction part en clair, même dans un salon chiffré, comme chez
    // Element : sa relation reste lisible du serveur de toute façon, et la
    // chiffrer empêcherait le serveur de regrouper les réactions.
    async react(roomId, eventId, key, txnId) {
      await put(
        roomId,
        "m.reaction",
        {
          "m.relates_to": { rel_type: "m.annotation", event_id: eventId, key },
        },
        txnId,
      );
    },
  };
}
