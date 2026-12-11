import type { Fetch } from "../../lib/tchap";
import type { BotDeps, BotEvent } from "../bot-deps";
import { askDatabase } from "./ask-database";
import { type AskConfig, createAskModel } from "./ask-config";
import { runAnalyticsQuery } from "./query-analytics";
import { type SqlPool, runReadOnlyQuery } from "./query-database";

// Les questions de l'assistant : Albert, la base en lecture seule et, s'il
// est configuré, Matomo. Sans Albert, le dit une fois au démarrage ; les
// boutons marchent sans lui.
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
  const { analytics } = config;
  return (question, history, firstName) =>
    askDatabase(
      question,
      {
        model,
        runQuery: (sql) => runReadOnlyQuery(pool, sql),
        runAnalytics:
          analytics &&
          ((request) => runAnalyticsQuery(analytics, request, fetch)),
        siteUrl: config.siteUrl,
      },
      history,
      firstName,
    );
}
