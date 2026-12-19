import type { Fetch } from "../../lib/tchap";
import type { BotDeps, BotEvent } from "../bot-deps";
import { askDatabase } from "./ask-database";
import { type AskConfig, createAskModel } from "./ask-config";
import type { AnalyticsConfig } from "../../lib/matomo-api";
import { type AnalyticsReader, openAnalytics } from "./query-analytics";
import { type SqlPool, runReadOnlyQuery } from "./query-database";

// Le catalogue de Matomo est lu à la première question puis gardé jusqu'au
// redémarrage. Un échec est journalisé, la question part sans l'outil
// d'audience et la lecture est retentée à la suivante.
function analyticsOpener(
  config: AnalyticsConfig | undefined,
  fetch: Fetch,
  log: (line: BotEvent) => void,
): () => Promise<AnalyticsReader | undefined> {
  let reader: AnalyticsReader | undefined;
  return async () => {
    if (config === undefined || reader !== undefined) return reader;
    const opened = await openAnalytics(config, fetch);
    if (opened.status === "ready") {
      reader = opened.reader;
      return reader;
    }
    log({ event: "bot.analytics-unavailable", error: opened.error });
    return undefined;
  };
}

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
  const analytics = analyticsOpener(config.analytics, fetch, log);
  return async (question, history, firstName) =>
    askDatabase(
      question,
      {
        model,
        runQuery: (sql) => runReadOnlyQuery(pool, sql),
        analytics: await analytics(),
        siteUrl: config.siteUrl,
      },
      history,
      firstName,
    );
}
