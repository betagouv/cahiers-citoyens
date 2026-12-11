import { describe, expect, it, vi } from "vitest";
import {
  MAX_DATA_LENGTH,
  describeAnalyticsRequest,
  parseAnalyticsConfig,
  runAnalyticsQuery,
} from "./query-analytics";

const CONFIG = {
  apiUrl: "https://stats.test/index.php",
  siteId: "7",
  token: "jeton-matomo-fictif",
};

function fakeFetch(reply: () => Response) {
  return vi.fn<typeof fetch>(async () => reply());
}

function sentBody(fetchMock: ReturnType<typeof fakeFetch>) {
  const [url, init] = fetchMock.mock.calls[0];
  return {
    url,
    init,
    body: Object.fromEntries(new URLSearchParams(String(init?.body))),
  };
}

describe("parseAnalyticsConfig", () => {
  it("n'existe pas s'il manque une des trois variables", () => {
    expect(
      parseAnalyticsConfig({
        BOT_MATOMO_URL: "https://stats.test",
        BOT_MATOMO_SITE_ID: "7",
        BOT_MATOMO_TOKEN: " ",
      }),
    ).toBeUndefined();
  });

  it("vise index.php sous l'adresse donnée", () => {
    expect(
      parseAnalyticsConfig({
        BOT_MATOMO_URL: "https://stats.test//",
        BOT_MATOMO_SITE_ID: "7",
        BOT_MATOMO_TOKEN: "jeton-matomo-fictif",
      }),
    ).toEqual(CONFIG);
  });
});

describe("runAnalyticsQuery", () => {
  it("envoie le jeton dans le corps du POST et rend le JSON", async () => {
    const fetchMock = fakeFetch(() => Response.json({ nb_visits: 42 }));

    const result = await runAnalyticsQuery(
      CONFIG,
      {
        method: "VisitsSummary.get",
        period: "range",
        date: "2026-12-01,2026-12-10",
        segment: "deviceType==smartphone",
        params: { flat: "1" },
      },
      fetchMock,
    );

    expect(result).toEqual({
      status: "data",
      data: '{"nb_visits":42}',
      truncated: false,
    });
    const { url, init, body } = sentBody(fetchMock);
    expect(url).toBe("https://stats.test/index.php");
    expect(init?.method).toBe("POST");
    expect(body).toEqual({
      module: "API",
      method: "VisitsSummary.get",
      format: "JSON",
      idSite: "7",
      period: "range",
      date: "2026-12-01,2026-12-10",
      filter_limit: "30",
      segment: "deviceType==smartphone",
      flat: "1",
      token_auth: "jeton-matomo-fictif",
    });
  });

  it("refuse une méthode hors des rapports agrégés, sans appeler Matomo", async () => {
    const fetchMock = fakeFetch(() => Response.json({}));

    for (const method of [
      "UsersManager.getUsers",
      "Live.getLastVisitsDetails",
      "API.getBulkRequest",
      "Annotations.add",
    ]) {
      expect(
        await runAnalyticsQuery(
          CONFIG,
          { method, period: "day", date: "today" },
          fetchMock,
        ),
      ).toEqual({
        status: "error",
        error: `Méthode non autorisée : ${method}. Seuls les rapports agrégés se lisent.`,
      });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuse qu'un paramètre remplace le site ou le jeton", async () => {
    const fetchMock = fakeFetch(() => Response.json({}));

    expect(
      await runAnalyticsQuery(
        CONFIG,
        {
          method: "VisitsSummary.get",
          period: "day",
          date: "today",
          params: { idSite: "1" },
        },
        fetchMock,
      ),
    ).toEqual({ status: "error", error: "Paramètre réservé : idSite" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rend l'erreur de Matomo, envoyée en 200, au modèle", async () => {
    const fetchMock = fakeFetch(() =>
      Response.json({ result: "error", message: "Période invalide" }),
    );

    expect(
      await runAnalyticsQuery(
        CONFIG,
        { method: "VisitsSummary.get", period: "day", date: "hier" },
        fetchMock,
      ),
    ).toEqual({ status: "error", error: "Période invalide" });
  });

  it("rend le seul statut HTTP d'un refus", async () => {
    expect(
      await runAnalyticsQuery(
        CONFIG,
        { method: "VisitsSummary.get", period: "day", date: "today" },
        fakeFetch(() => new Response("non", { status: 403 })),
      ),
    ).toEqual({ status: "error", error: "Matomo en 403" });
  });

  it("rend l'erreur d'un Matomo injoignable", async () => {
    expect(
      await runAnalyticsQuery(
        CONFIG,
        { method: "VisitsSummary.get", period: "day", date: "today" },
        vi.fn<typeof fetch>(async () => {
          throw new Error("connexion refusée");
        }),
      ),
    ).toEqual({ status: "error", error: "connexion refusée" });
  });

  it("coupe un rapport trop long et le signale", async () => {
    const rows = Array.from({ length: 500 }, (_, n) => ({
      label: `/notebooks/${n}`,
      nb_visits: n,
    }));

    const result = await runAnalyticsQuery(
      CONFIG,
      { method: "Actions.getPageUrls", period: "month", date: "today" },
      fakeFetch(() => Response.json(rows)),
    );

    expect(result).toMatchObject({ status: "data", truncated: true });
    expect(result.status === "data" && result.data.length).toBe(
      MAX_DATA_LENGTH,
    );
  });
});

describe("describeAnalyticsRequest", () => {
  it("résume la demande pour le journal, sans jeton", () => {
    expect(
      describeAnalyticsRequest({
        method: "Actions.getPageUrls",
        period: "week",
        date: "last4",
        segment: "deviceType==smartphone",
        params: { flat: "1" },
      }),
    ).toBe(
      "matomo Actions.getPageUrls period=week date=last4 flat=1 segment=deviceType==smartphone",
    );
  });
});
