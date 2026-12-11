import type { TchapAccount } from "../lib/tchap";
import { type AskConfig, parseAskConfig } from "./agent/ask-config";
import type { BotApiConfig } from "./bot-api";

export interface BotConfig {
  tchap: TchapAccount;
  // Ancienne liste des salons de l'assistant, facultative : au démarrage, ses
  // salons entrent en base, seule liste que l'assistant lit ensuite.
  envRoomIds: ReadonlySet<string>;
  // Comptes qui pourront confirmer une action.
  moderatorIds: ReadonlySet<string>;
  // Comptes qui acceptent ou refusent les invitations dans un salon hors
  // liste. Jamais en base : c'est la racine de confiance. Vide, une telle
  // invitation est ignorée.
  adminIds: ReadonlySet<string>;
  // Utilisateur Postgres en lecture seule. L'assistant n'écrit jamais en base :
  // ses écritures passent par l'API du site. Il ne lit pas `DATABASE_URL`.
  readonlyDatabaseUrl: string;
  api: BotApiConfig;
  // Chiffre le stockage de l'appareil, donc l'instantané gardé en base. Elle
  // n'existe que dans l'app de l'assistant : ni le site ni la base ne lisent
  // ses clés. La changer rend l'instantané illisible.
  cryptoPassphrase: string;
  // Albert, pour les questions sur la base. Facultatif : sans lui, les
  // boutons marchent et une question reçoit « non configuré ».
  ask: AskConfig | undefined;
}

const REQUIRED_VARIABLES = [
  "TCHAP_HOMESERVER_URL",
  "TCHAP_ACCESS_TOKEN",
  "DATABASE_READONLY_URL",
  "BOT_API_URL",
  "BOT_API_TOKEN",
  "BOT_CRYPTO_PASSPHRASE",
] as const;

export type BotVariable = (typeof REQUIRED_VARIABLES)[number];

// Sans l'une des variables obligatoires, `missing` les nomme toutes, sans
// leurs valeurs.
export type BotConfigResult =
  { config: BotConfig } | { missing: readonly BotVariable[] };

function parseIdList(value: string | undefined): ReadonlySet<string> {
  return new Set(
    (value ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id !== ""),
  );
}

export function parseBotConfig(
  env: Record<string, string | undefined>,
): BotConfigResult {
  function read(name: BotVariable): string {
    return env[name]?.trim() ?? "";
  }
  const missing = REQUIRED_VARIABLES.filter((name) => read(name) === "");
  if (missing.length > 0) return { missing };
  return {
    config: {
      tchap: {
        homeserverUrl: read("TCHAP_HOMESERVER_URL"),
        accessToken: read("TCHAP_ACCESS_TOKEN"),
      },
      envRoomIds: parseIdList(env.TCHAP_BOT_ROOM_IDS),
      moderatorIds: parseIdList(env.TCHAP_MODERATOR_IDS),
      adminIds: parseIdList(env.TCHAP_ADMIN_IDS),
      readonlyDatabaseUrl: read("DATABASE_READONLY_URL"),
      api: { baseUrl: read("BOT_API_URL"), token: read("BOT_API_TOKEN") },
      cryptoPassphrase: read("BOT_CRYPTO_PASSPHRASE"),
      ask: parseAskConfig(env),
    },
  };
}
