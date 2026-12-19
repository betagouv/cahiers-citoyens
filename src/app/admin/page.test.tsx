import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type DeliveryRow,
  type ReportRow,
  readDailyPublications,
  readOverview,
  readRecentDeliveries,
  readReports,
} from "@/lib/admin/dashboard";
import { renderToHtml } from "@/test/render";
import AdminPage, { metadata } from "./page";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/admin/dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/dashboard")>()),
  readOverview: vi.fn(),
  readDailyPublications: vi.fn(),
  readRecentDeliveries: vi.fn(),
  readReports: vi.fn(),
}));
vi.mock("./actions", () => ({ moderate: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn(() => Promise.resolve()) }));

const NOW = new Date("2026-12-10T10:00:00Z");

const delivery: DeliveryRow = {
  id: 7,
  name: "lot-07.zip",
  status: "applied",
  receivedAt: new Date("2026-12-09T10:00:00Z"),
  publishedCount: 4,
  replacedCount: 1,
  unchangedCount: 2,
  errors: [],
};

const rejected: DeliveryRow = {
  ...delivery,
  id: 8,
  name: "lot-08.zip",
  status: "rejected",
  errors: [
    {
      notebook: "CC_A",
      file: "CC_A.json",
      page: 3,
      code: "missing-field",
      message: "Champ manquant : texte",
    },
    ...Array.from({ length: 51 }, () => ({
      code: "empty-delivery" as const,
      message: "Dépôt vide",
    })),
  ],
};

const openReport: ReportRow = {
  id: "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
  notebookId: "CC_A",
  page: 3,
  municipalityName: "Vervins",
  departmentCode: "02",
  reason: "content",
  comment: "Un nom complet.",
  createdAt: new Date("2026-12-09T08:00:00Z"),
  status: "open",
  handledBy: null,
  handledAt: null,
  pageState: "visible",
};

const handled: ReportRow[] = [
  {
    ...openReport,
    id: "1b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
    comment: "",
    status: "hidden",
    handledBy: "page-admin",
    handledAt: new Date("2026-12-09T09:00:00Z"),
    pageState: "hidden",
  },
  {
    ...openReport,
    id: "2b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
    notebookId: "CC_B",
    municipalityName: null,
    status: "kept",
    handledBy: "@modo:exemple.test",
    handledAt: new Date("2026-12-09T09:30:00Z"),
    pageState: "visible",
  },
  {
    ...openReport,
    id: "3b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
    status: "kept",
    handledBy: "@modo:exemple.test",
    handledAt: new Date("2026-12-09T09:30:00Z"),
    pageState: "gone",
  },
];

function render(searchParams: Record<string, string> = {}) {
  return renderToHtml(
    <AdminPage
      params={Promise.resolve({})}
      searchParams={Promise.resolve(searchParams)}
    />,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.mocked(readOverview).mockResolvedValue({
    publishedNotebooks: 1200,
    withdrawnNotebooks: 1,
    visiblePages: 34000,
    hiddenPages: 2,
    openReports: 1,
    handledReports: 3,
    deliveries: 2,
    troubledDeliveries: 1,
  });
  vi.mocked(readDailyPublications).mockResolvedValue([
    { day: "2026-12-09", created: 4, replaced: 1 },
  ]);
  vi.mocked(readRecentDeliveries).mockResolvedValue([
    delivery,
    rejected,
    {
      ...delivery,
      id: 9,
      name: "lot-09.zip",
      errors: [
        { position: 4, code: "invalid-json", message: "JSON illisible" },
      ],
    },
  ]);
  vi.mocked(readReports).mockImplementation((_db, view) =>
    Promise.resolve(view === "open" ? [openReport] : handled),
  );
});

afterEach(() => {
  vi.useRealTimers();
});

describe("AdminPage", () => {
  it("n'est pas indexée", () => {
    expect(metadata).toEqual({
      title: "Administration",
      robots: { index: false, follow: false },
    });
  });

  it("montre les chiffres, le graphique, les dépôts et les signalements à traiter", async () => {
    const html = await render();

    expect(html).toContain("<h1>Administration</h1>");
    expect(html).toMatch(/Cahiers en ligne<\/dt><dd[^>]*>1 200<\/dd>/);
    expect(html).toMatch(/Signalements à traiter<\/dt><dd[^>]*>1<\/dd>/);
    expect(html).toContain("Publications des 30 derniers jours");
    expect(html).toContain(
      'aria-label="5 cahiers publiés sur 30 jours, au plus 5 cahiers par jour."',
    );
    expect(html).toContain(
      "<title>09/12 : 4 nouveaux cahiers, 1 cahier remplacé</title>",
    );
    expect(html).toContain("<code>lot-07.zip</code>");
    expect(html).toContain("09/12/2026 11:00");
    expect(html).toContain("Publié");
    expect(readDailyPublications).toHaveBeenCalledWith(
      "db",
      new Date("2026-11-10T10:00:00Z"),
    );
    expect(readReports).toHaveBeenCalledWith("db", "open", {
      limit: 50,
      offset: 0,
    });
    expect(readRecentDeliveries).toHaveBeenCalledWith("db", {
      limit: 20,
      offset: 0,
    });
    expect(html).toMatch(/Dépôts reçus<\/dt><dd[^>]*>2<\/dd>/);
    expect(html).toContain("<summary>52 erreurs</summary>");
    expect(html).toContain(
      "<strong>CC_A · CC_A.json · page 3 : </strong>Champ manquant : texte <code>missing-field</code>",
    );
    expect(html).toContain("… et 2 autres, dans le rapport du dépôt.");
    expect(html).toContain("<summary>1 erreur</summary>");
    expect(html).toContain("<strong>position 4 : </strong>JSON illisible");
    expect(html).toContain('src="/admin/pages/CC_A/3"');
    expect(html).not.toContain("fr-pagination");
    expect(html).toContain('href="/notebooks/CC_A#page-3"');
    expect(html).toContain("Vervins (02), page 3");
    expect(html).toContain("Ce contenu ne devrait pas être publié");
    expect(html).toContain("« Un nom complet. »");
    expect(html).toContain('name="reportId" value="0b6c1f0e');
    expect(html).toMatch(/value="hide"[^>]*>Masquer la page<\/button>/);
    expect(html).toMatch(/value="keep"[^>]*>Laisser en ligne<\/button>/);
    expect(html).toMatch(/aria-current="page"[^>]*>À traiter<\/a>/);
  });

  it("montre l'historique et l'action qui défait chaque décision", async () => {
    const html = await render({ vue: "handled" });

    expect(readReports).toHaveBeenCalledWith("db", "handled", {
      limit: 50,
      offset: 0,
    });
    expect(html).toContain("Page masquée par page admin le 09/12/2026 10:00");
    expect(html).toContain(
      "Laissée en ligne par @modo:exemple.test le 09/12/2026 10:30",
    );
    expect(html).toContain("Cahier CC_B, page 3");
    expect(html).toMatch(/value="show"[^>]*>Remettre en ligne<\/button>/);
    expect(html).toContain("Page absente du site");
    expect(html).toMatch(/aria-current="page"[^>]*>Historique<\/a>/);
  });

  it("pagine les dépôts et les signalements en gardant l'état de l'autre tableau", async () => {
    vi.mocked(readOverview).mockResolvedValue({
      publishedNotebooks: 1,
      withdrawnNotebooks: 0,
      visiblePages: 1,
      hiddenPages: 0,
      openReports: 0,
      handledReports: 120,
      deliveries: 45,
      troubledDeliveries: 0,
    });

    const html = await render({
      vue: "handled",
      signalements: "2",
      depots: "3",
    });

    expect(readRecentDeliveries).toHaveBeenCalledWith("db", {
      limit: 20,
      offset: 40,
    });
    expect(readReports).toHaveBeenCalledWith("db", "handled", {
      limit: 50,
      offset: 50,
    });
    expect(html).toContain("Dépôts reçus, page 3 sur 3");
    expect(html).toContain("Signalements : historique, page 2 sur 3");
    expect(html).toContain(
      'href="/admin?vue=handled&amp;signalements=2&amp;depots=2#depots"',
    );
    expect(html).toContain(
      'href="/admin?vue=handled&amp;signalements=3&amp;depots=3#signalements"',
    );
    expect(html).toContain('href="/admin?depots=3#signalements"');
  });

  it("dit quand il n'y a rien à montrer", async () => {
    vi.mocked(readDailyPublications).mockResolvedValue([]);
    vi.mocked(readRecentDeliveries).mockResolvedValue([]);
    vi.mocked(readReports).mockResolvedValue([]);

    const html = await render();

    expect(html).toContain(
      'aria-label="0 cahier publié sur 30 jours, au plus 0 cahier par jour."',
    );
    expect(html).toContain("Aucun dépôt.");
    expect(html).toContain("Aucun signalement.");
  });
});
