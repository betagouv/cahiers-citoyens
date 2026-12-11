import { afterEach, describe, expect, it, vi } from "vitest";
import {
  USAGE,
  type AskCliRuntime,
  nodeAskRuntime,
  runAskCli,
} from "./ask-command";

const postgresCalls = vi.hoisted((): unknown[][] => []);
vi.mock("postgres", () => ({
  default: (...args: unknown[]) => {
    postgresCalls.push(args);
    return "client";
  },
}));

const ENV = {
  ALBERT_API_KEY: "cle-fictive",
  ALBERT_BASE_URL: "https://albert.test/v1",
  DATABASE_READONLY_URL: "postgres://lecteur@base.test/app",
  // Jamais lue par la commande.
  DATABASE_URL: "postgres://ecrivain@base.test/app",
};

function completion(message: Record<string, unknown>, finishReason: string) {
  return Response.json({
    id: "r",
    created: 0,
    model: "modele-fictif",
    choices: [
      {
        index: 0,
        message: { role: "assistant", ...message },
        finish_reason: finishReason,
      },
    ],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  });
}

function toolCall(id: string, sql: string) {
  return {
    id,
    type: "function",
    function: { name: "query_database", arguments: JSON.stringify({ sql }) },
  };
}

const MATOMO_ENV = {
  ...ENV,
  BOT_MATOMO_URL: "https://stats.test",
  BOT_MATOMO_SITE_ID: "7",
  BOT_MATOMO_TOKEN: "jeton-matomo-fictif",
};

function analyticsCall(id: string, method: string) {
  return {
    id,
    type: "function",
    function: {
      name: "query_analytics",
      arguments: JSON.stringify({ method, period: "day", date: "today" }),
    },
  };
}

// Albert répond dans l'ordre de `replies` ; la base rend 60 lignes à
// `select`, une erreur à `select nope`.
function fakeRuntime(replies: Response[]) {
  const out: string[] = [];
  const err: string[] = [];
  const urls: string[] = [];
  const state = { ended: false };
  const runtime: AskCliRuntime = {
    connect(url) {
      urls.push(url);
      return {
        async reserve() {
          return {
            async unsafe(query: string) {
              if (query === "select nope") throw new Error("colonne inconnue");
              return query.startsWith("select")
                ? Array.from({ length: 60 }, (_, n) => ({ n }))
                : [];
            },
            release() {},
          };
        },
        async end() {
          state.ended = true;
        },
      };
    },
    async fetch() {
      const reply = replies.shift();
      if (reply === undefined) return new Response("vide", { status: 400 });
      return reply;
    },
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  };
  return { runtime, out, err, urls, state };
}

describe("runAskCli", () => {
  it("affiche chaque requête, son nombre de lignes, puis la réponse", async () => {
    const fake = fakeRuntime([
      completion(
        {
          content: null,
          tool_calls: [
            toolCall("a1", "select nope"),
            toolCall("a2", "select n from t"),
          ],
        },
        "tool_calls",
      ),
      completion({ content: "60 lignes." }, "stop"),
    ]);

    await expect(
      runAskCli(["combien", "de lignes ?"], ENV, fake.runtime),
    ).resolves.toBe(0);

    expect(fake.out).toEqual([
      "-- Requête 1\nselect nope\n-- erreur : colonne inconnue\n",
      "-- Requête 2\nselect n from t\n-- 60 ligne(s) (50 rendues)\n",
      "60 lignes.",
    ]);
    expect(fake.err).toEqual([]);
    expect(fake.urls).toEqual(["postgres://lecteur@base.test/app"]);
    expect(fake.state.ended).toBe(true);
  });

  it("affiche une requête sans lignes coupées", async () => {
    const fake = fakeRuntime([
      completion(
        { content: null, tool_calls: [toolCall("a1", "select 1 from t")] },
        "tool_calls",
      ),
      completion({ content: "Fait." }, "stop"),
    ]);
    fake.runtime.connect = (url) => ({
      async reserve() {
        return { unsafe: async () => [{ n: 1 }], release() {} };
      },
      async end() {
        fake.urls.push(url);
      },
    });

    await runAskCli(["?"], ENV, fake.runtime);

    expect(fake.out[0]).toBe("-- Requête 1\nselect 1 from t\n-- 1 ligne(s)\n");
  });

  it("affiche chaque demande à Matomo et la taille de son rapport", async () => {
    const fake = fakeRuntime([
      completion(
        {
          content: null,
          tool_calls: [
            analyticsCall("a1", "VisitsSummary.get"),
            analyticsCall("a2", "Actions.getPageUrls"),
          ],
        },
        "tool_calls",
      ),
      completion({ content: "42 visites." }, "stop"),
    ]);
    const albert = fake.runtime.fetch;
    fake.runtime.fetch = async (url, init) => {
      if (!url.startsWith("https://stats.test/")) return albert(url, init);
      const method = new URLSearchParams(String(init.body)).get("method");
      if (method === "API.getReportMetadata") {
        return Response.json(
          [
            ["Visites", "VisitsSummary", "get"],
            ["URL de la page", "Actions", "getPageUrls"],
          ].map(([name, module, action]) => ({
            category: "Visiteurs",
            name,
            module,
            action,
          })),
        );
      }
      return Response.json(
        method === "VisitsSummary.get" ? { nb_visits: 42 } : "x".repeat(9000),
      );
    };

    await runAskCli(["combien de visites ?"], MATOMO_ENV, fake.runtime);

    expect(fake.out).toEqual([
      "-- Requête 1\nmatomo VisitsSummary.get period=day date=today\n-- 16 caractères\n",
      "-- Requête 2\nmatomo Actions.getPageUrls period=day date=today\n-- 8000 caractères (coupé)\n",
      "42 visites.",
    ]);
  });

  it("le dit et répond sans l'audience quand Matomo est indisponible", async () => {
    const fake = fakeRuntime([
      completion({ content: "Je ne sais pas." }, "stop"),
    ]);
    const albert = fake.runtime.fetch;
    fake.runtime.fetch = async (url, init) =>
      url.startsWith("https://stats.test/")
        ? new Response("panne", { status: 502 })
        : albert(url, init);

    await expect(
      runAskCli(["combien de visites ?"], MATOMO_ENV, fake.runtime),
    ).resolves.toBe(0);

    expect(fake.err).toEqual(["Matomo indisponible : Matomo en 502"]);
    expect(fake.out).toEqual(["Je ne sais pas."]);
  });

  it("sort en échec quand Albert échoue, et ferme la base", async () => {
    const fake = fakeRuntime([]);

    await expect(runAskCli(["question"], ENV, fake.runtime)).resolves.toBe(1);

    expect(fake.err).toHaveLength(1);
    expect(fake.err[0]).toMatch(/^Échec : /);
    expect(fake.state.ended).toBe(true);
  });

  it.each<
    [string, string[], Record<string, string | undefined>, number, string]
  >([
    ["sans question", [" "], ENV, 2, USAGE],
    [
      "sans clé d'Albert",
      ["question"],
      { ...ENV, ALBERT_API_KEY: undefined },
      1,
      "ALBERT_API_KEY est obligatoire",
    ],
    [
      "sans base en lecture seule, même avec DATABASE_URL",
      ["question"],
      { ...ENV, DATABASE_READONLY_URL: undefined },
      1,
      "DATABASE_READONLY_URL est obligatoire",
    ],
  ])("refuse de partir %s", async (_case, args, env, code, message) => {
    const fake = fakeRuntime([]);

    await expect(runAskCli(args, env, fake.runtime)).resolves.toBe(code);

    expect(fake.err).toEqual([message]);
    expect(fake.urls).toEqual([]);
  });
});

describe("nodeAskRuntime", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("ouvre une seule connexion et écrit sur les sorties standard", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const runtime = nodeAskRuntime();

    expect(runtime.connect("postgres://lecteur@base.test/app")).toBe("client");
    runtime.out("réponse");
    runtime.err("erreur");

    expect(postgresCalls).toEqual([
      ["postgres://lecteur@base.test/app", { max: 1 }],
    ]);
    expect(log).toHaveBeenCalledWith("réponse");
    expect(error).toHaveBeenCalledWith("erreur");
    expect(runtime.fetch).toBe(fetch);
  });
});
