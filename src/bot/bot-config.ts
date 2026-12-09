import { type TchapAccount, parseTchapAccount } from "../lib/tchap";

export interface BotConfig {
  tchap: TchapAccount;
  // Salons où l'assistant répond. Hors de cette liste, il ignore le message.
  roomIds: ReadonlySet<string>;
  // Comptes qui pourront confirmer une action.
  moderatorIds: ReadonlySet<string>;
}

function parseIdList(value: string | undefined): ReadonlySet<string> {
  return new Set(
    (value ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id !== ""),
  );
}

// Sans compte ou sans salon, l'assistant n'est pas configuré.
export function parseBotConfig(
  env: Record<string, string | undefined>,
): BotConfig | undefined {
  const tchap = parseTchapAccount(env);
  const roomIds = parseIdList(env.TCHAP_BOT_ROOM_IDS);
  if (!tchap || roomIds.size === 0) return undefined;
  return {
    tchap,
    roomIds,
    moderatorIds: parseIdList(env.TCHAP_MODERATOR_IDS),
  };
}
