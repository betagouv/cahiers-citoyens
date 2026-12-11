import { sql } from "drizzle-orm";
import {
  check,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { ROOM_REQUEST_STATUSES } from "../lib/bot-api/room-request";
import { sqlInList } from "./sql-in-list";

// Clé et valeur de l'assistant Tchap : le jeton `next_batch` de `/sync`, pour
// reprendre après un redémarrage sans relire l'historique, et l'instantané
// chiffré de son appareil, écrit avec le jeton (`crypto-state-store.ts`).
export const botState = pgTable("bot_state", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Chaque demande traitée par l'assistant Tchap, sans le texte du message,
// sauf la question posée sur la base (outil `ask`, tronquée).
export const botAudit = pgTable("bot_audit", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  matrixUser: text("matrix_user").notNull(),
  room: text("room").notNull(),
  tool: text("tool").notNull(),
  params: jsonb("params").$type<Record<string, string>>().notNull(),
  outcome: text("outcome").notNull(),
  confirmedBy: text("confirmed_by"),
});

// Les salons où l'assistant agit. `mac` scelle la ligne avec une clé que seul
// le worker détient (`src/bot/room-seal.ts`) : une ligne écrite par le site
// ou directement en base, sans ce sceau, est ignorée.
export const botRooms = pgTable("bot_rooms", {
  roomId: text("room_id").primaryKey(),
  // L'admin qui a accepté l'invitation, ou `TCHAP_BOT_ROOM_IDS` pour un
  // salon repris de cette variable.
  approvedBy: text("approved_by").notNull(),
  approvedAt: timestamp("approved_at", { withTimezone: true }).notNull(),
  mac: text("mac").notNull(),
});

// L'invitation de l'assistant dans un salon hors liste, soumise à l'admin.
// Une ligne par salon : une nouvelle invitation remplace la précédente.
export const botRoomRequests = pgTable(
  "bot_room_requests",
  {
    roomId: text("room_id").primaryKey(),
    inviter: text("inviter").notNull(),
    status: text("status", { enum: ROOM_REQUEST_STATUSES }).notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "bot_room_requests_status_check",
      sql`${table.status} in ${sqlInList(ROOM_REQUEST_STATUSES)}`,
    ),
    // Une demande tranchée porte son admin et sa date ; une demande en
    // attente n'en a pas.
    check(
      "bot_room_requests_decision_check",
      sql`(${table.status} = 'pending') = (${table.decidedBy} is null) and (${table.decidedBy} is null) = (${table.decidedAt} is null)`,
    ),
  ],
);
