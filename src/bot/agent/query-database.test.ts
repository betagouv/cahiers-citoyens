import { describe, expect, it } from "vitest";
import {
  MAX_ROWS,
  MULTIPLE_STATEMENTS_ERROR,
  type SqlPool,
  runReadOnlyQuery,
  shapeRows,
} from "./query-database";

// Une base factice : chaque requête est tracée, `answer` décide de sa réponse.
function fakePool(
  answer: (query: string) => Record<string, unknown>[] | Error,
): SqlPool & { trace: string[] } {
  const trace: string[] = [];
  return {
    trace,
    async reserve() {
      trace.push("reserve");
      return {
        async unsafe(query: string) {
          trace.push(query);
          const result = answer(query);
          if (result instanceof Error) throw result;
          return result;
        },
        release() {
          trace.push("release");
        },
      };
    },
  };
}

const TRANSACTION = [
  "begin read only",
  "set local statement_timeout = '5s'",
  "set local timezone = 'Europe/Paris'",
];

describe("runReadOnlyQuery", () => {
  it("lance la requête dans une transaction en lecture seule, puis l'annule", async () => {
    const pool = fakePool((query) =>
      query.startsWith("select") ? [{ total: "12" }] : [],
    );

    const result = await runReadOnlyQuery(
      pool,
      " select count(*) as total from notebooks ;\n",
    );

    expect(result).toEqual({
      status: "rows",
      rowCount: 1,
      rows: [{ total: "12" }],
      truncatedRows: false,
      truncatedCells: false,
    });
    expect(pool.trace).toEqual([
      "reserve",
      ...TRANSACTION,
      "select count(*) as total from notebooks",
      "rollback",
      "release",
    ]);
  });

  it("rend l'erreur de Postgres au modèle sans la lever", async () => {
    const pool = fakePool((query) =>
      query === "select nope" ? new Error('column "nope" does not exist') : [],
    );

    expect(await runReadOnlyQuery(pool, "select nope")).toEqual({
      status: "error",
      error: 'column "nope" does not exist',
    });
    expect(pool.trace.slice(-2)).toEqual(["rollback", "release"]);
  });

  it("refuse plusieurs instructions sans toucher à la base", async () => {
    const pool = fakePool(() => []);

    expect(await runReadOnlyQuery(pool, "commit; delete from pages")).toEqual({
      status: "error",
      error: MULTIPLE_STATEMENTS_ERROR,
    });
    expect(pool.trace).toEqual([]);
  });

  it("rend la connexion même si l'annulation échoue", async () => {
    const pool = fakePool((query) =>
      query === "rollback" ? new Error("connexion perdue") : [],
    );

    await expect(runReadOnlyQuery(pool, "select 1")).rejects.toThrow(
      "connexion perdue",
    );
    expect(pool.trace.at(-1)).toBe("release");
  });
});

describe("shapeRows", () => {
  it(`ne rend que les ${MAX_ROWS} premières lignes`, () => {
    const rows = Array.from({ length: MAX_ROWS + 2 }, (_, index) => ({
      index,
    }));

    const result = shapeRows(rows);

    expect(result).toMatchObject({
      rowCount: MAX_ROWS + 2,
      truncatedRows: true,
      truncatedCells: false,
    });
    expect(result.status === "rows" && result.rows.length).toBe(MAX_ROWS);
  });

  it("coupe les longs textes, sérialise les objets et donne les instants à l’heure de Paris", () => {
    const at = new Date("2026-01-02T03:04:05Z");

    expect(
      shapeRows([
        {
          text: "a".repeat(301),
          short: "b",
          at,
          count: 3,
          empty: null,
          params: { tool: "ask" },
        },
      ]),
    ).toEqual({
      status: "rows",
      rowCount: 1,
      rows: [
        {
          text: `${"a".repeat(299)}…`,
          short: "b",
          at: "2026-01-02 04:04",
          count: 3,
          empty: null,
          params: '{"tool":"ask"}',
        },
      ],
      truncatedRows: false,
      truncatedCells: true,
    });
  });
});
