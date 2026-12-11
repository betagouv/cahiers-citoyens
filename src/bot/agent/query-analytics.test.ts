import { describe, expect, it, vi } from "vitest";
import {
  type AnalyticsReader,
  MAX_DATA_LENGTH,
  describeAnalyticsRequest,
  openAnalytics,
  parseAnalyticsConfig,
} from "./query-analytics";

const CONFIG = {
  apiUrl: "https://stats.test/index.php",
  siteId: "7",
  token: "jeton-matomo-fictif",
};

const METADATA = [
  {
    category: "Visiteurs",
    name: "Visites - Vue d'ensemble",
    module: "VisitsSummary",
    action: "get",
  },
  {
    category: "Comportement",
    name: "URL de la page",
    module: "Actions",
    action: "getPageUrls",
  },
  {
    category: "Objectifs",
    name: "Inscription",
    module: "Goals",
    action: "get",
    parameters: { idGoal: 4 },
  },
  {
    category: "Visiteurs",
    name: "Journal des visites",
    module: "Live",
    action: "getLastVisitsDetails",
  },
  {
    category: "Visiteurs",
    name: "ID utilisateur",
    module: "UserId",
    action: "getUsers",
  },
  { name: "Sans catégorie", module: "Foo", action: "get" },
  "illisible",
];

type Body = Record<string, string>;

// Un faux Matomo : le catalogue à `API.getReportMetadata`, `report(body)`
// pour le reste. Garde le corps de chaque appel.
function fakeMatomo(report: (body: Body) => Response) {
  const bodies: Body[] = [];
  const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
    const body = Object.fromEntries(new URLSearchParams(String(init?.body)));
    bodies.push(body);
    return body.method === "API.getReportMetadata"
      ? Response.json(METADATA)
      : report(body);
  });
  return { fetchMock, bodies };
}

async function openReader(
  report: (body: Body) => Response = () => Response.json({ nb_visits: 42 }),
): Promise<{ reader: AnalyticsReader } & ReturnType<typeof fakeMatomo>> {
  const matomo = fakeMatomo(report);
  const opened = await openAnalytics(CONFIG, matomo.fetchMock);
  if (opened.status !== "ready") throw new Error(opened.error);
  return { reader: opened.reader, ...matomo };
}

const TODAY = { period: "day", date: "today" } as const;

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

describe("openAnalytics", () => {
  it("lit le catalogue du site en français, sans le détail par visiteur", async () => {
    const { reader, fetchMock, bodies } = await openReader();

    expect(reader.catalogue).toEqual([
      {
        category: "Visiteurs",
        name: "Visites - Vue d'ensemble",
        method: "VisitsSummary.get",
        parameters: {},
      },
      {
        category: "Comportement",
        name: "URL de la page",
        method: "Actions.getPageUrls",
        parameters: {},
      },
      {
        category: "Objectifs",
        name: "Inscription",
        method: "Goals.get",
        parameters: { idGoal: "4" },
      },
    ]);
    expect(fetchMock.mock.calls[0][0]).toBe("https://stats.test/index.php");
    expect(fetchMock.mock.calls[0][1]?.method).toBe("POST");
    expect(bodies[0]).toEqual({
      module: "API",
      format: "JSON",
      idSite: "7",
      method: "API.getReportMetadata",
      language: "fr",
      token_auth: "jeton-matomo-fictif",
    });
  });

  it("rend l'erreur de Matomo, envoyée en 200", async () => {
    expect(
      await openAnalytics(
        CONFIG,
        vi.fn<typeof fetch>(async () =>
          Response.json({ result: "error", message: "Jeton invalide" }),
        ),
      ),
    ).toEqual({ status: "error", error: "Jeton invalide" });
  });

  it("refuse un catalogue qui n'est pas une liste", async () => {
    expect(
      await openAnalytics(
        CONFIG,
        vi.fn<typeof fetch>(async () => Response.json({})),
      ),
    ).toEqual({ status: "error", error: "Catalogue de Matomo illisible" });
  });

  it("rend le seul statut HTTP d'un refus", async () => {
    expect(
      await openAnalytics(
        CONFIG,
        vi.fn<typeof fetch>(async () => new Response("non", { status: 403 })),
      ),
    ).toEqual({ status: "error", error: "Matomo en 403" });
  });

  it("rend l'erreur d'un Matomo injoignable", async () => {
    expect(
      await openAnalytics(
        CONFIG,
        vi.fn<typeof fetch>(async () => {
          throw new Error("connexion refusée");
        }),
      ),
    ).toEqual({ status: "error", error: "connexion refusée" });
  });
});

describe("AnalyticsReader.run", () => {
  it("demande un rapport du catalogue, jeton dans le corps, et rend le JSON", async () => {
    const { reader, bodies } = await openReader();

    expect(
      await reader.run({
        method: "Goals.get",
        period: "range",
        date: "2026-12-01,2026-12-10",
        segment: "deviceType==smartphone",
        params: { idGoal: "4" },
      }),
    ).toEqual({ status: "data", data: '{"nb_visits":42}', truncated: false });
    expect(bodies[1]).toEqual({
      module: "API",
      format: "JSON",
      idSite: "7",
      method: "Goals.get",
      period: "range",
      date: "2026-12-01,2026-12-10",
      filter_limit: "30",
      segment: "deviceType==smartphone",
      idGoal: "4",
      token_auth: "jeton-matomo-fictif",
    });
  });

  it("permet les lectures transverses hors catalogue", async () => {
    const { reader } = await openReader();

    for (const method of [
      "API.get",
      "Live.getCounters",
      "Annotations.getAll",
    ]) {
      expect(await reader.run({ method, ...TODAY })).toMatchObject({
        status: "data",
      });
    }
  });

  it("refuse un rapport hors catalogue ou exclu, sans appeler Matomo", async () => {
    const { reader, fetchMock } = await openReader();

    for (const method of [
      "UsersManager.getUsers",
      "Live.getLastVisitsDetails",
      "UserId.getUsers",
      "API.getProcessedReport",
      "Annotations.add",
    ]) {
      expect(await reader.run({ method, ...TODAY })).toEqual({
        status: "error",
        error: `Rapport non disponible : ${method}. Choisis un rapport du catalogue.`,
      });
    }
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("soumet le rapport visé par API.getRowEvolution à la même règle", async () => {
    const { reader } = await openReader();

    expect(
      await reader.run({
        method: "API.getRowEvolution",
        ...TODAY,
        params: { apiModule: "UserId", apiAction: "getUsers" },
      }),
    ).toEqual({
      status: "error",
      error:
        "Rapport non disponible : UserId.getUsers. Choisis un rapport du catalogue.",
    });
    expect(
      await reader.run({
        method: "API.getRowEvolution",
        ...TODAY,
        params: { apiModule: "Actions", apiAction: "getPageUrls" },
      }),
    ).toMatchObject({ status: "data" });
  });

  it("refuse qu'un paramètre remplace le site ou le jeton", async () => {
    const { reader, fetchMock } = await openReader();

    expect(
      await reader.run({
        method: "VisitsSummary.get",
        ...TODAY,
        params: { idSite: "1" },
      }),
    ).toEqual({ status: "error", error: "Paramètre réservé : idSite" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("rend l'erreur de Matomo au modèle", async () => {
    const { reader } = await openReader(() =>
      Response.json({ result: "error", message: "Période invalide" }),
    );

    expect(await reader.run({ method: "VisitsSummary.get", ...TODAY })).toEqual(
      { status: "error", error: "Période invalide" },
    );
  });

  it("coupe un rapport trop long et le signale", async () => {
    const rows = Array.from({ length: 500 }, (_, n) => ({
      label: `/notebooks/${n}`,
      nb_visits: n,
    }));
    const { reader } = await openReader(() => Response.json(rows));

    const result = await reader.run({
      method: "Actions.getPageUrls",
      ...TODAY,
    });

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
