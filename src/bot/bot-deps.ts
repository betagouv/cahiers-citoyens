import type {
  HidePageResult,
  ShowPageResult,
} from "../ingestion/page-visibility";
import type { ReportStatusChange } from "../lib/page-report/report-store";
import type { TchapOutgoingContent } from "../lib/tchap";
import type { FetchedEvent } from "../lib/tchap-account";
import type { AskOutcome, ConversationTurn } from "./agent/ask-database";
import type { AuditRow } from "../lib/bot-api/audit-store";
import type { DeliveryOffer, DeliveryReport } from "./delivery-transfer";
import type { SyncBatch } from "./matrix-sync";

// Étape d'un dépôt envoyé dans Tchap.
export type DeliveryStep =
  "download" | "offer" | "upload" | "notify" | "report";

export type BotEvent =
  | { event: "bot.started"; user: string }
  | { event: "bot.cycle-failed"; error: string }
  | { event: "bot.join-failed"; error: string }
  | { event: "bot.reply-failed"; error: string }
  | { event: "bot.typing-failed"; error: string }
  | { event: "bot.react-failed"; error: string }
  | { event: "bot.lookup-failed"; error: string }
  | { event: "bot.action-failed"; error: string }
  | { event: "bot.report-status-failed"; error: string }
  | { event: "bot.edit-failed"; error: string }
  | { event: "bot.ask-failed"; error: string }
  | { event: "bot.ask-unconfigured" }
  | { event: "bot.delivery-failed"; step: DeliveryStep; error: string };

// `handledAt` : la date inscrite en base, que reprend le message modifié.
export type ReportStatusResult =
  { result: "updated"; handledAt: Date } | { result: "not-found" };

// Sans accès au modèle, une question reçoit `unconfigured`.
export type BotAskOutcome = AskOutcome | { status: "unconfigured" };

export interface BotDeps {
  whoAmI(): Promise<string>;
  sync(since: string | undefined): Promise<SyncBatch>;
  join(roomId: string): Promise<void>;
  typing(roomId: string, userId: string, on: boolean): Promise<void>;
  react(
    roomId: string,
    eventId: string,
    key: string,
    txnId: string,
  ): Promise<void>;
  send(
    roomId: string,
    content: TchapOutgoingContent,
    txnId: string,
  ): Promise<string>;
  fetchEvent(roomId: string, eventId: string): Promise<FetchedEvent>;
  hidePage(notebookId: string, page: number): Promise<HidePageResult>;
  showPage(notebookId: string, page: number): Promise<ShowPageResult>;
  setReportStatus(change: ReportStatusChange): Promise<ReportStatusResult>;
  // Nom affiché d'un compte Matrix.
  displayName(userId: string): Promise<string>;
  // Les dernières réponses d'un fil, sans sa racine, de la plus ancienne à la
  // plus récente.
  fetchThread(roomId: string, rootId: string): Promise<FetchedEvent[]>;
  // `firstName` : le prénom de qui pose la question, s'il est connu.
  ask(
    question: string,
    history: readonly ConversationTurn[],
    firstName: string | undefined,
  ): Promise<BotAskOutcome>;
  readSyncToken(): Promise<string | undefined>;
  writeSyncToken(token: string): Promise<void>;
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
