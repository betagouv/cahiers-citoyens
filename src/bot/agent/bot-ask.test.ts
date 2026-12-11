import { describe, expect, it, vi } from "vitest";
import { createBotAsk } from "./bot-ask";
import type { SqlPool } from "./query-database";

const CONFIG = {
  baseUrl: "https://albert.test/v1",
  apiKey: "cle-fictive",
  model: "modele-fictif",
  siteUrl: "https://cahiers.test",
  analytics: undefined,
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

const MATOMO_CONFIG = {
  ...CONFIG,
  analytics: {
    apiUrl: "https://stats.test/index.php",
    siteId: "7",
    token: "jeton-matomo-fictif",
  },
};

// Un faux Matomo : un rapport au catalogue, 42 visites à toute autre
// demande. Garde les méthodes appelées.
function fakeMatomo() {
  const methods: string[] = [];
  return Object.assign(
    (init: RequestInit | undefined) => {
      const method = new URLSearchParams(String(init?.body)).get("method");
      methods.push(String(method));
      return method === "API.getReportMetadata"
        ? Response.json([
            {
              category: "Visiteurs",
              name: "Visites",
              module: "VisitsSummary",
              action: "get",
            },
          ])
        : Response.json({ nb_visits: 42 });
    },
    { methods },
  );
}

describe("createBotAsk", () => {
  it("sans Albert, le dit une fois et répond « non configuré »", async () => {
    const log = vi.fn();
    const reserve = vi.fn();

    const ask = createBotAsk(undefined, { reserve }, fetch, log);

    expect(log).toHaveBeenCalledExactlyOnceWith({
      event: "bot.ask-unconfigured",
    });
    expect(await ask("Combien ?", [], undefined)).toEqual({
      status: "unconfigured",
    });
    expect(reserve).not.toHaveBeenCalled();
  });

  it("fait interroger la base par Albert, en lecture seule", async () => {
    const replies = [
      completion(
        {
          content: null,
          tool_calls: [
            {
              id: "appel-1",
              type: "function",
              function: {
                name: "query_database",
                arguments: JSON.stringify({
                  sql: "select count(*) as total from notebooks",
                }),
              },
            },
          ],
        },
        "tool_calls",
      ),
      completion({ content: "3 cahiers." }, "stop"),
    ];
    const fakeFetch = vi.fn<typeof fetch>(async () => {
      const reply = replies.shift();
      if (reply === undefined) throw new Error("appel de trop");
      return reply;
    });
    const queries: string[] = [];
    const pool: SqlPool = {
      async reserve() {
        return {
          async unsafe(query: string) {
            queries.push(query);
            return query.startsWith("select") ? [{ total: "3" }] : [];
          },
          release() {},
        };
      },
    };

    const ask = createBotAsk(CONFIG, pool, fakeFetch, vi.fn());

    expect(await ask("Combien de cahiers ?", [], "Camille")).toEqual({
      status: "answered",
      answer: "3 cahiers.",
      queries: ["select count(*) as total from notebooks"],
    });
    expect(queries).toEqual([
      "begin read only",
      "set local statement_timeout = '5s'",
      "set local timezone = 'Europe/Paris'",
      "select count(*) as total from notebooks",
      "rollback",
    ]);
    expect(String(fakeFetch.mock.calls[0][1]?.body)).toContain(
      "https://cahiers.test/notebooks/<id>#page-<n>",
    );
    expect(String(fakeFetch.mock.calls[1][1]?.body)).toContain(
      '\\"total\\":\\"3\\"',
    );
  });

  it("lit l'audience dans les rapports du catalogue de Matomo", async () => {
    const replies = [
      completion(
        {
          content: null,
          tool_calls: [
            {
              id: "appel-1",
              type: "function",
              function: {
                name: "query_analytics",
                arguments: JSON.stringify({
                  method: "VisitsSummary.get",
                  period: "day",
                  date: "yesterday",
                }),
              },
            },
          ],
        },
        "tool_calls",
      ),
      completion({ content: "**42** visites hier." }, "stop"),
      completion({ content: "Encore 42." }, "stop"),
    ];
    const matomo = fakeMatomo();
    const fakeFetch = vi.fn<typeof fetch>(async (url, init) => {
      if (String(url).startsWith("https://stats.test/")) {
        return matomo(init);
      }
      const reply = replies.shift();
      if (reply === undefined) throw new Error("appel de trop");
      return reply;
    });

    const ask = createBotAsk(
      MATOMO_CONFIG,
      { reserve: vi.fn() },
      fakeFetch,
      vi.fn(),
    );

    expect(await ask("Combien de visites hier ?", [], undefined)).toEqual({
      status: "answered",
      answer: "**42** visites hier.",
      queries: ["matomo VisitsSummary.get period=day date=yesterday"],
    });
    await ask("Et aujourd'hui ?", [], undefined);
    expect(matomo.methods).toEqual([
      "API.getReportMetadata",
      "VisitsSummary.get",
    ]);
    const albert = fakeFetch.mock.calls
      .filter(([url]) => String(url).startsWith("https://albert.test/"))
      .map(([, init]) => String(init?.body));
    expect(albert[0]).toContain("query_analytics");
    expect(albert[0]).toContain(
      "- Visiteurs :\\n  - Visites : VisitsSummary.get",
    );
    expect(albert[1]).toMatch(/nb_visits\\+":42/);
  });

  it("sans catalogue, répond sans l'outil d'audience et réessaie ensuite", async () => {
    const log = vi.fn();
    const matomo = fakeMatomo();
    let down = true;
    const fakeFetch = vi.fn<typeof fetch>(async (url, init) => {
      if (!String(url).startsWith("https://stats.test/")) {
        return completion({ content: "Je ne sais pas." }, "stop");
      }
      return down ? new Response("panne", { status: 502 }) : matomo(init);
    });
    const ask = createBotAsk(
      MATOMO_CONFIG,
      { reserve: vi.fn() },
      fakeFetch,
      log,
    );

    await ask("Combien de visites ?", [], undefined);
    down = false;
    await ask("Combien de visites ?", [], undefined);

    expect(log).toHaveBeenCalledExactlyOnceWith({
      event: "bot.analytics-unavailable",
      error: "Matomo en 502",
    });
    const albert = fakeFetch.mock.calls
      .filter(([url]) => String(url).startsWith("https://albert.test/"))
      .map(([, init]) => String(init?.body));
    expect(albert[0]).not.toContain("query_analytics");
    expect(albert[1]).toContain("query_analytics");
  });

  it("sans Matomo, ne propose pas l'outil d'audience au modèle", async () => {
    const fakeFetch = vi.fn<typeof fetch>(async () =>
      completion({ content: "Je ne sais pas." }, "stop"),
    );

    await createBotAsk(
      CONFIG,
      { reserve: vi.fn() },
      fakeFetch,
      vi.fn(),
    )("Combien de visites ?", [], undefined);

    const body = String(fakeFetch.mock.calls[0][1]?.body);
    expect(body).toContain("query_database");
    expect(body).not.toContain("query_analytics");
  });
});
