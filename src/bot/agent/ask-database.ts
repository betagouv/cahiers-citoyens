import { type LanguageModel, generateText, isStepCount, tool } from "ai";
import { z } from "zod";
import { errorMessage } from "../respond";
import { ANALYTICS_TOOL, QUERY_TOOL, askInstructions } from "./instructions";
import {
  type AnalyticsRequest,
  type AnalyticsResult,
  PERIODS,
  describeAnalyticsRequest,
} from "./query-analytics";
import type { QueryResult } from "./query-database";

// Appels au modèle au plus, requêtes comprises. Le dernier se fait sans
// outil : le modèle doit alors répondre avec ce qu'il a.
export const MAX_STEPS = 6;
const TIMEOUT_MS = 120_000;

export const EMPTY_ANSWER_ERROR = "Le modèle n’a rien répondu";

export type AskOutcome =
  | { status: "answered"; answer: string; queries: string[] }
  | { status: "failed"; error: string; queries: string[] };

// Un message déjà échangé dans le fil de la question.
export interface ConversationTurn {
  role: "user" | "assistant";
  text: string;
}

export interface AskDatabaseDeps {
  model: LanguageModel;
  runQuery(sql: string): Promise<QueryResult>;
  // Matomo. Sans lui, le modèle n'a pas l'outil d'audience.
  runAnalytics?(request: AnalyticsRequest): Promise<AnalyticsResult>;
  // Chaque appel d'outil : le SQL, ou la demande à Matomo, et son résultat.
  onCall?(call: string, result: QueryResult | AnalyticsResult): void;
  // Adresse du site, pour lier les pages citées.
  siteUrl?: string;
}

// Note l'appel avant de le lancer, pour que le journal le garde même s'il
// lève, puis passe son résultat à `onCall`.
type Logged = <R extends QueryResult | AnalyticsResult>(
  call: string,
  run: () => Promise<R>,
) => Promise<R>;

function queryDatabaseTool(
  runQuery: AskDatabaseDeps["runQuery"],
  logged: Logged,
) {
  return tool({
    description:
      "Lance une requête SQL SELECT sur la base PostgreSQL des cahiers citoyens, en lecture seule, et renvoie les lignes en JSON.",
    inputSchema: z.object({
      sql: z.string().describe("Une seule instruction SELECT PostgreSQL."),
    }),
    execute: ({ sql }) => logged(sql, () => runQuery(sql)),
  });
}

function queryAnalyticsTool(
  runAnalytics: NonNullable<AskDatabaseDeps["runAnalytics"]>,
  logged: Logged,
) {
  return tool({
    description:
      "Lit un rapport de la mesure d’audience du site public (Matomo, API Reporting) et le renvoie en JSON.",
    inputSchema: z.object({
      method: z
        .string()
        .describe("Méthode de l’API Reporting, par exemple VisitsSummary.get."),
      period: z.enum(PERIODS),
      date: z
        .string()
        .describe(
          "today, yesterday, lastN, previousN, AAAA-MM-JJ, ou AAAA-MM-JJ,AAAA-MM-JJ avec period=range.",
        ),
      segment: z.string().optional(),
      params: z
        .record(z.string(), z.string())
        .optional()
        .describe(
          "Paramètres propres à la méthode : flat, filter_limit, pageUrl…",
        ),
    }),
    execute: (request) =>
      logged(describeAnalyticsRequest(request), () => runAnalytics(request)),
  });
}

// Ne lève jamais : un échec du modèle ou de la base devient `failed`, avec
// les requêtes déjà lancées, pour le journal.
export async function askDatabase(
  question: string,
  { model, runQuery, runAnalytics, onCall, siteUrl }: AskDatabaseDeps,
  history: readonly ConversationTurn[] = [],
  firstName?: string,
): Promise<AskOutcome> {
  const queries: string[] = [];
  async function logged<R extends QueryResult | AnalyticsResult>(
    call: string,
    run: () => Promise<R>,
  ): Promise<R> {
    queries.push(call);
    const result = await run();
    onCall?.(call, result);
    return result;
  }
  const queryAnalytics =
    runAnalytics && queryAnalyticsTool(runAnalytics, logged);
  try {
    const { text } = await generateText({
      model,
      instructions: askInstructions(siteUrl, firstName, !!queryAnalytics),
      messages: [
        ...history.map(({ role, text }) => ({ role, content: text })),
        { role: "user", content: question },
      ],
      tools: {
        [QUERY_TOOL]: queryDatabaseTool(runQuery, logged),
        ...(queryAnalytics && { [ANALYTICS_TOOL]: queryAnalytics }),
      },
      stopWhen: isStepCount(MAX_STEPS),
      prepareStep: ({ stepNumber }) =>
        stepNumber === MAX_STEPS - 1 ? { toolChoice: "none" } : {},
      temperature: 0,
      timeout: TIMEOUT_MS,
    });
    const answer = text.trim();
    return answer === ""
      ? { status: "failed", error: EMPTY_ANSWER_ERROR, queries }
      : { status: "answered", answer, queries };
  } catch (error) {
    return { status: "failed", error: errorMessage(error), queries };
  }
}
