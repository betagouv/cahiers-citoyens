import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

export interface ConnectionLimits {
  // Au-delà, Postgres annule la requête (`statement_timeout`).
  statementTimeoutMs: number;
  // Attente la plus longue d'une connexion à la base.
  connectTimeoutSeconds: number;
  // Une connexion inutilisée se ferme après ce temps.
  idleTimeoutSeconds: number;
}

export function createDatabase(url: string, limits?: ConnectionLimits) {
  if (limits === undefined) return drizzle(postgres(url));
  return drizzle(
    postgres(url, {
      connect_timeout: limits.connectTimeoutSeconds,
      idle_timeout: limits.idleTimeoutSeconds,
      connection: { statement_timeout: limits.statementTimeoutMs },
    }),
  );
}

export type Database = ReturnType<typeof createDatabase>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

// Mesuré en local : 0,6 s au plus pour un mot très courant dans toute la
// France, 4 s à froid. Passé ce délai, la page propose de réessayer.
export const SEARCH_LIMITS: ConnectionLimits = {
  statementTimeoutMs: 10_000,
  connectTimeoutSeconds: 10,
  idleTimeoutSeconds: 60,
};

let database: Database | undefined;
let searchDatabase: Database | undefined;

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL est obligatoire");
  return url;
}

// Ouverte à la première requête, jamais au build : `next build` tourne sans base.
export function getDatabase(): Database {
  database ??= createDatabase(databaseUrl());
  return database;
}

// La base pour la recherche publique par lieu et mot-clé (page de résultats,
// suggestions, comptes, export) : ses propres connexions, au délai borné. Les
// migrations, les imports et le worker ouvrent les leurs, sans délai.
export function getSearchDatabase(): Database {
  searchDatabase ??= createDatabase(databaseUrl(), SEARCH_LIMITS);
  return searchDatabase;
}
