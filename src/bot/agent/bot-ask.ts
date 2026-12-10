import type { Fetch } from "../../lib/tchap";
import type { BotDeps, BotEvent } from "../bot-deps";
import { askDatabase } from "./ask-database";
import { type AskConfig, createAskModel } from "./ask-config";
import { type SqlPool, runReadOnlyQuery } from "./query-database";

// Les questions de l'assistant : Albert, et la base en lecture seule. Sans
// Albert, le dit une fois au démarrage ; les boutons marchent sans lui.
export function createBotAsk(
  config: AskConfig | undefined,
  pool: SqlPool,
  fetch: Fetch,
  log: (line: BotEvent) => void,
): BotDeps["ask"] {
  if (config === undefined) {
    log({ event: "bot.ask-unconfigured" });
    return async () => ({ status: "unconfigured" });
  }
  const model = createAskModel(config, fetch);
  return (question, history, firstName) =>
    askDatabase(
      question,
      {
        model,
        runQuery: (sql) => runReadOnlyQuery(pool, sql),
        siteUrl: config.siteUrl,
      },
      history,
      firstName,
    );
}
