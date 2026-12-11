// Les salons de l'assistant Tchap, tels que le worker et le site les
// échangent : salons autorisés, scellés par le worker, et invitations
// soumises à l'admin.

// Une invitation en attente, puis tranchée : acceptée, refusée, ou expirée
// quand elle avait disparu au moment de la décision.
export const ROOM_REQUEST_STATUSES = [
  "pending",
  "accepted",
  "refused",
  "expired",
] as const;

export type RoomRequestStatus = (typeof ROOM_REQUEST_STATUSES)[number];

export type SettledStatus = Exclude<RoomRequestStatus, "pending">;

export type RoomRequest =
  | { status: "pending"; roomId: string; inviter: string }
  | {
      status: SettledStatus;
      roomId: string;
      inviter: string;
      decidedBy: string;
    };

// Un salon autorisé et son sceau. `approvedAt` : une date ISO à la
// milliseconde, telle que le sceau la couvre.
export interface SealedRoom {
  roomId: string;
  approvedBy: string;
  approvedAt: string;
  mac: string;
}

// Ce que le worker relit au démarrage. Les sceaux restent à vérifier.
export interface SavedRooms {
  allowed: SealedRoom[];
  requests: { roomId: string; status: RoomRequestStatus }[];
}
