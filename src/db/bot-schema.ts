import { integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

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
