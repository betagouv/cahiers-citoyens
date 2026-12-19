import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "../tchap";
import {
  parseAnalyticsPeriod,
  parseDaily,
  parseRanked,
  parseSiteAnalyticsConfig,
  readSearchAnalytics,
} from "./search-analytics";

const CONFIG = {
  apiUrl: "https://matomo.test/index.php",
  siteId: "7",
  token: "jeton",
};

describe("parseSiteAnalyticsConfig", () => {
  it("lit l'instance, le site et le jeton du site", () => {
    expect(
      parseSiteAnalyticsConfig({
        NEXT_PUBLIC_MATOMO_URL: "https://matomo.test/",
        NEXT_PUBLIC_MATOMO_SITE_ID: "7",
        MATOMO_TOKEN: " jeton ",
      }),
    ).toEqual(CONFIG);
  });

  it.each([
    [
      {
        NEXT_PUBLIC_MATOMO_URL: "https://matomo.test",
        NEXT_PUBLIC_MATOMO_SITE_ID: "7",
      },
    ],
    [{ NEXT_PUBLIC_MATOMO_URL: "https://matomo.test", MATOMO_TOKEN: "j" }],
    [{ NEXT_PUBLIC_MATOMO_SITE_ID: "7", MATOMO_TOKEN: "j" }],
  ])("rend undefined sans l'une des trois variables (%j)", (env) => {
    expect(parseSiteAnalyticsConfig(env)).toBeUndefined();
  });
});

it.each([
  ["7", 7],
  ["90", 90],
  ["12", 30],
  [undefined, 30],
])("parseAnalyticsPeriod lit %j comme %i jours", (value, expected) => {
  expect(parseAnalyticsPeriod(value)).toBe(expected);
});

describe("parseDaily", () => {
  it("range les jours dans l'ordre, un jour vide à 0", () => {
    expect(
      parseDaily(
        {
          "2026-12-02": [],
          "2026-12-01": { nb_visits: 12 },
          "2026-12-03": { nb_visits: "x" },
        },
        "nb_visits",
      ),
    ).toEqual([
      { day: "2026-12-01", value: 12 },
      { day: "2026-12-02", value: 0 },
      { day: "2026-12-03", value: 0 },
    ]);
  });

  it("rend une liste vide pour une réponse inattendue", () => {
    expect(parseDaily([], "nb_visits")).toEqual([]);
  });
});

describe("parseRanked", () => {
  it("classe du plus fréquent au moins fréquent", () => {
    expect(
      parseRanked(
        [{ label: "eau", nb_visits: 3 }, "x", { label: "école", nb_visits: 9 }],
        "nb_visits",
      ),
    ).toEqual([
      { label: "école", count: 9 },
      { label: "eau", count: 3 },
    ]);
  });

  it("rend une liste vide pour une réponse inattendue", () => {
    expect(parseRanked({}, "nb_visits")).toEqual([]);
  });
});

function matomo(reply: (method: string) => unknown) {
  const calls: Record<string, string>[] = [];
  const fetch = vi.fn<Fetch>((_url, init) => {
    const body = Object.fromEntries(new URLSearchParams(String(init.body)));
    calls.push(body);
    return Promise.resolve(Response.json(reply(String(body.method))));
  });
  return { fetch, calls };
}

describe("readSearchAnalytics", () => {
  it("lit les six rapports sur la période", async () => {
    const { fetch, calls } = matomo((method) => {
      switch (method) {
        case "VisitsSummary.get":
          return { "2026-12-01": { nb_visits: 40 } };
        case "Actions.get":
          return { "2026-12-01": { nb_searches: 12 } };
        case "Events.getAction":
          return [{ label: "Question - Avec résultat", nb_events: 5 }];
        default:
          return [{ label: method, nb_visits: 2 }];
      }
    });

    await expect(readSearchAnalytics(CONFIG, 7, fetch)).resolves.toEqual({
      status: "ready",
      analytics: {
        visits: [{ day: "2026-12-01", value: 40 }],
        searches: [{ day: "2026-12-01", value: 12 }],
        keywords: [{ label: "Actions.getSiteSearchKeywords", count: 2 }],
        noResultKeywords: [
          { label: "Actions.getSiteSearchNoResultKeywords", count: 2 },
        ],
        sources: [{ label: "Actions.getSiteSearchCategories", count: 2 }],
        events: [{ label: "Question - Avec résultat", count: 5 }],
      },
    });
    expect(calls[0]).toEqual({
      module: "API",
      format: "JSON",
      idSite: "7",
      method: "VisitsSummary.get",
      period: "day",
      date: "last7",
      token_auth: "jeton",
    });
    expect(calls[5]).toMatchObject({
      method: "Events.getAction",
      period: "range",
      date: "last7",
      filter_limit: "30",
      flat: "1",
      secondaryDimension: "eventName",
    });
  });

  it("rend l'erreur de Matomo", async () => {
    const { fetch } = matomo((method) =>
      method === "Actions.get"
        ? { result: "error", message: "Jeton invalide" }
        : [],
    );

    await expect(readSearchAnalytics(CONFIG, 30, fetch)).resolves.toEqual({
      status: "error",
      error: "Jeton invalide",
    });
  });
});
