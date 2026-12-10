import { describe, expect, it, vi } from "vitest";
import { EMPTY_ANSWER_ERROR, MAX_STEPS, askDatabase } from "./ask-database";
import type { QueryResult } from "./query-database";
import { scriptedModel } from "./test-model";

const ROWS: QueryResult = {
  status: "rows",
  rowCount: 1,
  rows: [{ total: "12" }],
  truncatedRows: false,
  truncatedCells: false,
};

describe("askDatabase", () => {
  it("lance les requêtes du modèle et rend sa réponse", async () => {
    const model = scriptedModel([
      { sql: "select count(*) as total from notebooks" },
      { text: " 12 cahiers sont publiés. \n" },
    ]);
    const runQuery = vi.fn(async () => ROWS);
    const onQuery = vi.fn();

    const outcome = await askDatabase("Combien de cahiers ?", {
      model,
      runQuery,
      onQuery,
    });

    expect(outcome).toEqual({
      status: "answered",
      answer: "12 cahiers sont publiés.",
      queries: ["select count(*) as total from notebooks"],
    });
    expect(runQuery).toHaveBeenCalledWith(
      "select count(*) as total from notebooks",
    );
    expect(onQuery).toHaveBeenCalledWith(
      "select count(*) as total from notebooks",
      ROWS,
    );
    const [first, second] = model.doGenerateCalls;
    expect(first.prompt[0]).toMatchObject({ role: "system" });
    expect(JSON.stringify(first.prompt)).toContain("Combien de cahiers ?");
    expect(JSON.stringify(second.prompt)).toContain('"total":"12"');
  });

  it("passe l'historique du fil avant la question", async () => {
    const model = scriptedModel([{ text: "Le premier et le second." }]);

    await askDatabase("Lesquels ?", { model, runQuery: async () => ROWS }, [
      { role: "user", text: "Combien de cahiers en ligne ?" },
      { role: "assistant", text: "Il y a 2 cahiers en ligne." },
    ]);

    const [{ prompt }] = model.doGenerateCalls;
    expect(prompt.slice(1)).toEqual([
      {
        role: "user",
        content: [{ type: "text", text: "Combien de cahiers en ligne ?" }],
      },
      {
        role: "assistant",
        content: [{ type: "text", text: "Il y a 2 cahiers en ligne." }],
      },
      { role: "user", content: [{ type: "text", text: "Lesquels ?" }] },
    ]);
  });

  it("donne au modèle le prénom de qui pose la question, et lui seul", async () => {
    const model = scriptedModel([{ text: "12 cahiers." }]);

    await askDatabase(
      "Combien ?",
      { model, runQuery: async () => ROWS },
      [],
      "Camille",
    );

    const [{ prompt }] = model.doGenerateCalls;
    expect(JSON.stringify(prompt[0])).toContain("Tu parles à Camille.");
    expect(prompt.slice(1)).toEqual([
      { role: "user", content: [{ type: "text", text: "Combien ?" }] },
    ]);
  });

  it("force une réponse sans outil au dernier appel", async () => {
    const model = scriptedModel([
      ...Array.from({ length: MAX_STEPS - 1 }, (_, index) => ({
        sql: `select ${index}`,
      })),
      { text: "Je ne sais pas." },
    ]);

    const outcome = await askDatabase("?", {
      model,
      runQuery: async () => ROWS,
    });

    expect(outcome).toMatchObject({
      status: "answered",
      answer: "Je ne sais pas.",
    });
    expect(outcome.queries).toHaveLength(MAX_STEPS - 1);
    expect(model.doGenerateCalls.map((call) => call.toolChoice?.type)).toEqual([
      ...Array.from({ length: MAX_STEPS - 1 }, () => "auto"),
      "none",
    ]);
  });

  it("échoue sur une réponse vide", async () => {
    expect(
      await askDatabase("?", {
        model: scriptedModel([{ text: "  " }]),
        runQuery: async () => ROWS,
      }),
    ).toEqual({ status: "failed", error: EMPTY_ANSWER_ERROR, queries: [] });
  });

  it("échoue sans lever quand le modèle est injoignable", async () => {
    const model = scriptedModel([]);
    model.doGenerate = async () => {
      throw new Error("Albert injoignable");
    };

    expect(
      await askDatabase("?", { model, runQuery: async () => ROWS }),
    ).toEqual({ status: "failed", error: "Albert injoignable", queries: [] });
  });
});
