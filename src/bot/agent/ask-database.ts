import { type LanguageModel, generateText, isStepCount, tool } from "ai";
import { z } from "zod";
import { errorMessage } from "../respond";
import { QUERY_TOOL, askInstructions } from "./instructions";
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
  onQuery?(sql: string, result: QueryResult): void;
  // Adresse du site, pour lier les pages citées.
  siteUrl?: string;
}

// Ne lève jamais : un échec du modèle ou de la base devient `failed`, avec
// les requêtes déjà lancées, pour le journal.
export async function askDatabase(
  question: string,
  { model, runQuery, onQuery, siteUrl }: AskDatabaseDeps,
  history: readonly ConversationTurn[] = [],
  firstName?: string,
): Promise<AskOutcome> {
  const queries: string[] = [];
  const queryDatabase = tool({
    description:
      "Lance une requête SQL SELECT sur la base PostgreSQL des cahiers citoyens, en lecture seule, et renvoie les lignes en JSON.",
    inputSchema: z.object({
      sql: z.string().describe("Une seule instruction SELECT PostgreSQL."),
    }),
    async execute({ sql }) {
      queries.push(sql);
      const result = await runQuery(sql);
      onQuery?.(sql, result);
      return result;
    },
  });
  try {
    const { text } = await generateText({
      model,
      instructions: askInstructions(siteUrl, firstName),
      messages: [
        ...history.map(({ role, text }) => ({ role, content: text })),
        { role: "user", content: question },
      ],
      tools: { [QUERY_TOOL]: queryDatabase },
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
