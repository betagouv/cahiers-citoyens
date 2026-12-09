import { errorMessage } from "../respond";
import { truncate } from "../truncate";

export const MAX_ROWS = 50;
export const MAX_CELL_LENGTH = 300;
export const STATEMENT_TIMEOUT = "5s";

type Row = Record<string, unknown>;

// Une connexion réservée, le temps d'une transaction. `postgres` en fournit
// une par `sql.reserve()`.
export interface SqlSession {
  unsafe(query: string): PromiseLike<readonly Row[]>;
  release(): void;
}

export interface SqlPool {
  reserve(): Promise<SqlSession>;
}

// Ce que voit le modèle : des lignes, ou l'erreur de Postgres pour qu'il
// corrige sa requête.
export type QueryResult =
  | {
      status: "rows";
      rowCount: number;
      rows: Row[];
      // Plus de `MAX_ROWS` lignes : seules les premières sont rendues.
      truncatedRows: boolean;
      // Au moins une cellule coupée à `MAX_CELL_LENGTH` caractères.
      truncatedCells: boolean;
    }
  | { status: "error"; error: string };

export const MULTIPLE_STATEMENTS_ERROR =
  "Une seule instruction SQL par appel, sans « ; » au milieu.";

// Les instants arrivent en `Date` : le modèle les reçoit déjà à l'heure de
// Paris, « 2026-12-09 17:31 », pour qu'il n'ait aucun fuseau à convertir.
const PARIS_TIME = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris",
  dateStyle: "short",
  timeStyle: "short",
});

function cellText(value: unknown): unknown {
  if (value instanceof Date) return PARIS_TIME.format(value);
  if (typeof value !== "object" || value === null) return value;
  return JSON.stringify(value);
}

export function shapeRows(rows: readonly Row[]): QueryResult {
  let truncatedCells = false;
  const shaped = rows.slice(0, MAX_ROWS).map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([column, value]) => {
        const cell = cellText(value);
        if (typeof cell !== "string" || cell.length <= MAX_CELL_LENGTH) {
          return [column, cell];
        }
        truncatedCells = true;
        return [column, truncate(cell, MAX_CELL_LENGTH)];
      }),
    ),
  );
  return {
    status: "rows",
    rowCount: rows.length,
    rows: shaped,
    truncatedRows: rows.length > MAX_ROWS,
    truncatedCells,
  };
}

// Le `;` final, que les modèles ajoutent souvent, est retiré. Un `;` au milieu
// pourrait clore la transaction en lecture seule : la requête est refusée.
function singleStatement(query: string): string | undefined {
  const statement = query.trim().replace(/[;\s]+$/, "");
  return statement.includes(";") ? undefined : statement;
}

// Le vrai garde-fou est l'utilisateur Postgres en lecture seule. La
// transaction `READ ONLY`, le délai maximal et l'annulation finale s'y
// ajoutent.
export async function runReadOnlyQuery(
  pool: SqlPool,
  query: string,
): Promise<QueryResult> {
  const statement = singleStatement(query);
  if (statement === undefined) {
    return { status: "error", error: MULTIPLE_STATEMENTS_ERROR };
  }
  const session = await pool.reserve();
  try {
    await session.unsafe("begin read only");
    await session.unsafe(
      `set local statement_timeout = '${STATEMENT_TIMEOUT}'`,
    );
    // Pour `to_char` et les dates rendues en texte.
    await session.unsafe("set local timezone = 'Europe/Paris'");
    return shapeRows(await session.unsafe(statement));
  } catch (error) {
    return { status: "error", error: errorMessage(error) };
  } finally {
    try {
      await session.unsafe("rollback");
    } finally {
      session.release();
    }
  }
}
