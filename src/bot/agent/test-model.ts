import { MockLanguageModelV4 } from "ai/test";
import { QUERY_TOOL } from "./instructions";

type GenerateResult = Extract<
  NonNullable<
    ConstructorParameters<typeof MockLanguageModelV4>[0]
  >["doGenerate"],
  readonly unknown[]
>[number];

const USAGE = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

// Un tour du modèle : une requête à lancer, ou la réponse finale.
export type ModelTurn = { sql: string } | { text: string };

function generateResult(turn: ModelTurn, index: number): GenerateResult {
  if ("sql" in turn) {
    return {
      content: [
        {
          type: "tool-call",
          toolCallId: `appel-${index}`,
          toolName: QUERY_TOOL,
          input: JSON.stringify({ sql: turn.sql }),
        },
      ],
      finishReason: { unified: "tool-calls", raw: undefined },
      usage: USAGE,
      warnings: [],
    };
  }
  return {
    content: [{ type: "text", text: turn.text }],
    finishReason: { unified: "stop", raw: undefined },
    usage: USAGE,
    warnings: [],
  };
}

// Un faux modèle qui joue les tours dans l'ordre, un par appel.
export function scriptedModel(turns: ModelTurn[]): MockLanguageModelV4 {
  return new MockLanguageModelV4({ doGenerate: turns.map(generateResult) });
}
