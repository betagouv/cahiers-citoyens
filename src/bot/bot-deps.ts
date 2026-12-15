import type {
  HidePageResult,
  ShowPageResult,
} from "../ingestion/page-visibility";
import type { ReportStatusChange } from "../lib/page-report/report-store";
import type { TchapOutgoingContent } from "../lib/tchap";
import type {
  FetchedEvent,
  MembershipResult,
  TchapIdentity,
} from "../lib/tchap-account";
import type { DirectRooms } from "../lib/tchap-direct";
import type { RoomMember } from "../lib/tchap-room";
import type { AskOutcome, ConversationTurn } from "./agent/ask-database";
import type { AuditRow } from "../lib/bot-api/audit-store";
import type {
  CryptoState,
  SavedCryptoState,
} from "../lib/bot-api/crypto-state-store";
import type { FencedWriteResult } from "../lib/bot-api/epoch-fence";
import type {
  RoomRequest,
  SavedRooms,
  SealedRoom,
} from "../lib/bot-api/room-request";
import type { BotDevice } from "./crypto-device";
import type { KeysRequest } from "../lib/tchap-keys";
import type { DeliveryOffer, DeliveryReport } from "./delivery-transfer";
import type { SyncBatch } from "./matrix-sync";

// Étape d'un dépôt envoyé dans Tchap.
export type DeliveryStep =
  "download" | "decrypt" | "offer" | "upload" | "notify" | "report";

export type BotEvent =
  // `restored` : l'appareil a retrouvé son stockage, donc ses clés.
  | {
      event: "bot.started";
      user: string;
      device: string;
      identityKey: string;
      restored: boolean;
      // La génération prise au démarrage (`/api/bot/epoch`).
      epoch: number;
    }
  // Le jeton désigne un autre appareil que l'instantané : les clés de
  // l'ancien sont perdues, il reste à le supprimer dans Tchap.
  | { event: "bot.device-changed"; previous: string; current: string }
  | {
      event: "bot.crypto-request-failed";
      request: KeysRequest["kind"];
      error: string;
    }
  | { event: "bot.crypto-request-skipped"; request: string }
  // Un événement chiffré illisible, écarté : jamais son contenu.
  | {
      event: "bot.decrypt-failed";
      room: string;
      eventId: string;
      reason: string;
    }
  // Un `m.room.encryption` qui affaiblirait le chiffrement du salon, écarté.
  | { event: "bot.encryption-change-ignored"; room: string; reason: string }
  // Une génération plus récente écrit l'état : ce worker s'arrête.
  | { event: "bot.superseded"; epoch: number }
  | { event: "bot.cycle-failed"; error: string }
  // Au démarrage, une table du site manque encore (migration pas encore
  // passée) : l'assistant réessaie dans `retryInMs`.
  | { event: "bot.waiting-for-schema"; relation: string; retryInMs: number }
  | { event: "bot.join-failed"; error: string }
  // Une ligne de `bot_rooms` dont le sceau ne se vérifie pas : ignorée.
  | { event: "bot.room-seal-invalid"; room: string }
  // `by` : l'admin, ou `TCHAP_BOT_ROOM_IDS` pour un salon repris de la variable.
  | { event: "bot.room-allowed"; room: string; by: string }
  | { event: "bot.room-removed"; room: string }
  // La demande d'un salon n'a pas pu partir vers un admin.
  | { event: "bot.room-request-failed"; room: string; error: string }
  // Rejoindre ou refuser après la décision de l'admin a échoué.
  | { event: "bot.room-decision-failed"; room: string; error: string }
  | { event: "bot.reply-failed"; error: string }
  | { event: "bot.typing-failed"; error: string }
  | { event: "bot.react-failed"; error: string }
  | { event: "bot.lookup-failed"; error: string }
  | { event: "bot.action-failed"; error: string }
  | { event: "bot.report-status-failed"; error: string }
  | { event: "bot.edit-failed"; error: string }
  | { event: "bot.ask-failed"; error: string }
  | { event: "bot.ask-unconfigured" }
  | { event: "bot.analytics-unavailable"; error: string }
  | { event: "bot.delivery-failed"; step: DeliveryStep; error: string };

// `handledAt` : la date inscrite en base, que reprend le message modifié.
export type ReportStatusResult =
  { result: "updated"; handledAt: Date } | { result: "not-found" };

// Sans accès au modèle, une question reçoit `unconfigured`.
export type BotAskOutcome = AskOutcome | { status: "unconfigured" };

// Les lectures d'événements Matrix, liées à l'appareil ouvert : un événement
// chiffré en sort en clair, un événement illisible en est écarté.
export interface MatrixReads {
  sync(since: string | undefined): Promise<SyncBatch>;
  fetchEvent(roomId: string, eventId: string): Promise<FetchedEvent>;
  // Les dernières réponses d'un fil, sans sa racine, de la plus ancienne à la
  // plus récente.
  fetchThread(roomId: string, rootId: string): Promise<FetchedEvent[]>;
  // Les derniers messages du salon, fils compris, de la plus ancienne à la
  // plus récente.
  fetchRecent(roomId: string): Promise<FetchedEvent[]>;
}

// Les écritures dans les salons, liées à l'appareil ouvert : dans un salon
// chiffré, un message part chiffré. Un même `txnId` n'envoie qu'une fois.
export interface RoomWrites {
  send(
    roomId: string,
    content: TchapOutgoingContent,
    txnId: string,
  ): Promise<string>;
  react(
    roomId: string,
    eventId: string,
    key: string,
    txnId: string,
  ): Promise<void>;
}

export interface OpenedDevice {
  device: BotDevice;
  reads: MatrixReads;
  writes: RoomWrites;
}

// L'environnement de l'assistant avant l'ouverture de son appareil.
export interface StartDeps {
  whoAmI(): Promise<TchapIdentity>;
  // Prend la main sur l'écriture de l'état : chaque appel rend une génération
  // plus grande, et l'API refuse ensuite les écritures des précédentes.
  claimEpoch(): Promise<number>;
  // `store` : l'instantané de ce même appareil, absent pour un appareil neuf.
  openDevice(
    identity: TchapIdentity,
    store: string | undefined,
  ): Promise<OpenedDevice>;
  join(roomId: string): Promise<MembershipResult>;
  leave(roomId: string): Promise<MembershipResult>;
  // Membres d'un salon où l'assistant n'est qu'invité, quand le serveur le dit.
  memberCount(roomId: string): Promise<number | undefined>;
  // Salons où l'assistant est : membres présents et invités, état.
  members(roomId: string): Promise<RoomMember[]>;
  stateContent(
    roomId: string,
    eventType: string,
  ): Promise<Record<string, unknown> | undefined>;
  // La liste `m.direct` du compte `userId`, celui de l'assistant.
  directRooms(userId: string): Promise<DirectRooms>;
  saveDirectRooms(userId: string, rooms: DirectRooms): Promise<void>;
  createDirectRoom(inviteeId: string): Promise<string>;
  typing(roomId: string, userId: string, on: boolean): Promise<void>;
  hidePage(notebookId: string, page: number): Promise<HidePageResult>;
  showPage(notebookId: string, page: number): Promise<ShowPageResult>;
  setReportStatus(change: ReportStatusChange): Promise<ReportStatusResult>;
  // Nom affiché d'un compte Matrix.
  displayName(userId: string): Promise<string>;
  // `firstName` : le prénom de qui pose la question, s'il est connu.
  ask(
    question: string,
    history: readonly ConversationTurn[],
    firstName: string | undefined,
  ): Promise<BotAskOutcome>;
  // Matomo est configuré : l'aide annonce les questions d'audience.
  answersAnalytics: boolean;
  readCryptoState(): Promise<SavedCryptoState>;
  writeCryptoState(state: CryptoState): Promise<FencedWriteResult>;
  // Salons autorisés et invitations, relus au démarrage puis écrits sous la
  // génération du worker.
  readRooms(): Promise<SavedRooms>;
  writeAllowedRoom(epoch: number, room: SealedRoom): Promise<FencedWriteResult>;
  removeAllowedRoom(epoch: number, roomId: string): Promise<FencedWriteResult>;
  writeRoomRequest(
    epoch: number,
    request: RoomRequest,
  ): Promise<FencedWriteResult>;
  recordAudit(row: AuditRow): Promise<void>;
  // Un fichier posté dans un salon, par son adresse `mxc://`.
  downloadMedia(mxcUrl: string): Promise<Uint8Array<ArrayBuffer>>;
  offerDelivery(): Promise<DeliveryOffer>;
  uploadDelivery(
    uploadUrl: string,
    bytes: Uint8Array<ArrayBuffer>,
  ): Promise<void>;
  // Lance l'ingestion sans attendre le cron.
  notifyDelivery(): Promise<void>;
  // `undefined` tant que le rapport n'est pas écrit.
  fetchDeliveryReport(reportUrl: string): Promise<DeliveryReport | undefined>;
  // Millisecondes depuis l'époque Unix.
  now(): number;
  sleep(ms: number): Promise<void>;
  log(line: BotEvent): void;
  shouldStop(): boolean;
}

// Ce que reçoivent les traitements, une fois l'appareil ouvert.
export interface BotDeps extends StartDeps, MatrixReads, RoomWrites {}
