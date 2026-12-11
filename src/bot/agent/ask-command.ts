import postgres from "postgres";
import { parseDatabaseUrl } from "../../ingestion/database-url";
import type { Fetch } from "../../lib/tchap";
import { errorMessage } from "../respond";
import { askDatabase } from "./ask-database";
import { createAskModel, parseAskConfig } from "./ask-config";
import { type AnalyticsResult, openAnalytics } from "./query-analytics";
import {
  type QueryResult,
  type SqlPool,
  runReadOnlyQuery,
} from "./query-database";

export const USAGE =
  'Usage : bun --env-file=<fichier> src/bot/agent/ask-cli.ts "question"';

export interface AskCliRuntime {
  connect(url: string): SqlPool & { end(): Promise<void> };
  fetch: Fetch;
  out(line: string): void;
  err(line: string): void;
}

export function nodeAskRuntime(): AskCliRuntime {
  return {
    connect: (url) => postgres(url, { max: 1 }),
    fetch,
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

function resultLine(result: QueryResult | AnalyticsResult): string {
  if (result.status === "error") return `-- erreur : ${result.error}`;
  if (result.status === "data") {
    return `-- ${result.data.length} caractères${result.truncated ? " (coupé)" : ""}`;
  }
  const shown = result.truncatedRows ? ` (${result.rows.length} rendues)` : "";
  return `-- ${result.rowCount} ligne(s)${shown}`;
}

// La question posée comme dans Tchap, sur la base en lecture seule
// (DATABASE_READONLY_URL) et Matomo s'il est configuré, avec chaque requête
// lancée puis la réponse.
// Renvoie le code de sortie.
export async function runAskCli(
  args: readonly string[],
  env: Record<string, string | undefined>,
  runtime: AskCliRuntime,
): Promise<number> {
  const question = args.join(" ").trim();
  if (question === "") {
    runtime.err(USAGE);
    return 2;
  }
  const config = parseAskConfig(env);
  if (config === undefined) {
    runtime.err("ALBERT_API_KEY est obligatoire");
    return 1;
  }
  let url: string;
  try {
    url = parseDatabaseUrl(env.DATABASE_READONLY_URL, "DATABASE_READONLY_URL");
  } catch (error) {
    runtime.err(errorMessage(error));
    return 1;
  }
  const analytics =
    config.analytics && (await openAnalytics(config.analytics, runtime.fetch));
  if (analytics?.status === "error") {
    runtime.err(`Matomo indisponible : ${analytics.error}`);
  }
  const pool = runtime.connect(url);
  try {
    let count = 0;
    const outcome = await askDatabase(question, {
      model: createAskModel(config, runtime.fetch),
      runQuery: (sql) => runReadOnlyQuery(pool, sql),
      analytics: analytics?.status === "ready" ? analytics.reader : undefined,
      siteUrl: config.siteUrl,
      onCall(call, result) {
        count += 1;
        runtime.out(`-- Requête ${count}\n${call}\n${resultLine(result)}\n`);
      },
    });
    if (outcome.status === "failed") {
      runtime.err(`Échec : ${outcome.error}`);
      return 1;
    }
    runtime.out(outcome.answer);
    return 0;
  } finally {
    await pool.end();
  }
}
