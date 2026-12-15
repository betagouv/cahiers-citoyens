// Client `postgres` factice pour les tests : remplace le module `postgres`
// via `vi.mock`, enregistre chaque requête SQL produite par Drizzle et
// renvoie les lignes mises en file par `reply`, dans l'ordre des requêtes.
// Une ligne est un tableau de valeurs, dans l'ordre des colonnes du `select`,
// ou un objet indexé par nom de colonne pour `db.execute(sql…)`.

export interface RecordedQuery {
  sql: string;
  params: unknown[];
}

export interface FakeClient {
  options: { parsers: object; serializers: object };
  unsafe(
    sql: string,
    params: unknown[],
  ): Promise<unknown[]> & { values(): Promise<unknown[]> };
  begin<T>(transaction: (client: FakeClient) => Promise<T>): Promise<T>;
  end(): Promise<void>;
}

export interface FakePostgres {
  connect(url: string, options?: object): FakeClient;
  reply(...rowSets: unknown[][]): void;
  // La requête suivante échoue avec `error`, comme l'erreur du pilote.
  fail(error: unknown): void;
  reset(): void;
  readonly urls: string[];
  // Les réglages de chaque connexion, `undefined` sans réglage.
  readonly options: (object | undefined)[];
  readonly queries: RecordedQuery[];
  readonly ended: boolean;
}

export function createFakePostgres(): FakePostgres {
  const urls: string[] = [];
  const options: (object | undefined)[] = [];
  const queries: RecordedQuery[] = [];
  const replies: (unknown[] | { error: unknown })[] = [];
  let ended = false;

  const client: FakeClient = {
    options: { parsers: {}, serializers: {} },
    unsafe(sql, params) {
      queries.push({ sql, params });
      const next = replies.shift() ?? [];
      const rows = Array.isArray(next)
        ? Promise.resolve(next)
        : Promise.reject(next.error);
      // Drizzle n'attend que l'une des deux promesses : l'autre ne doit pas
      // compter comme un rejet non traité.
      rows.catch(() => undefined);
      return Object.assign(rows, { values: () => rows });
    },
    async begin(transaction) {
      queries.push({ sql: "begin", params: [] });
      const result = await transaction(client);
      queries.push({ sql: "commit", params: [] });
      return result;
    },
    async end() {
      ended = true;
    },
  };

  return {
    connect(url, connectionOptions) {
      urls.push(url);
      options.push(connectionOptions);
      return client;
    },
    reply(...rowSets) {
      replies.push(...rowSets);
    },
    fail(error) {
      replies.push({ error });
    },
    reset() {
      urls.length = 0;
      options.length = 0;
      queries.length = 0;
      replies.length = 0;
      ended = false;
    },
    urls,
    options,
    queries,
    get ended() {
      return ended;
    },
  };
}
