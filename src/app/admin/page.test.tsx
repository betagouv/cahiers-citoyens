import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  readDailyPublications,
  readOverview,
  readPending,
  readRecentDeliveries,
  readReportCounts,
  readReports,
} from "@/lib/admin/dashboard";
import {
  APPLIED,
  OPEN_REPORT,
  OVERVIEW,
  PENDING,
  REJECTED,
} from "@/test/admin-fixtures";
import { renderToHtml } from "@/test/render";
import { currentAdmin } from "./current-admin";
import AdminPage, { metadata } from "./page";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/admin/dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/dashboard")>()),
  readOverview: vi.fn(),
  readPending: vi.fn(),
  readDailyPublications: vi.fn(),
  readRecentDeliveries: vi.fn(),
  readReports: vi.fn(),
  readReportCounts: vi.fn(),
}));
vi.mock("./actions", () => ({ moderate: vi.fn() }));
vi.mock("./current-admin", () => ({ currentAdmin: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn(() => Promise.resolve()) }));

const NOW = new Date("2026-12-10T10:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.mocked(currentAdmin).mockResolvedValue({
    mode: "accounts",
    handler: "camille.dupont@exemple.gouv.fr",
  });
  vi.mocked(readOverview).mockResolvedValue(OVERVIEW);
  vi.mocked(readPending).mockResolvedValue(PENDING);
  vi.mocked(readReportCounts).mockResolvedValue({ open: 1, handled: 3 });
  vi.mocked(readDailyPublications).mockResolvedValue([
    { day: "2026-12-09", created: 4, replaced: 1 },
  ]);
  vi.mocked(readRecentDeliveries).mockResolvedValue([REJECTED, APPLIED]);
  vi.mocked(readReports).mockResolvedValue([OPEN_REPORT]);
});

afterEach(() => {
  vi.useRealTimers();
});

function render() {
  return renderToHtml(<AdminPage />);
}

describe("AdminPage", () => {
  it("n'est pas indexée", () => {
    expect(metadata).toEqual({
      title: "Administration",
      robots: { index: false, follow: false },
    });
  });

  it("accueille la personne connectée et montre la navigation", async () => {
    const html = await render();

    expect(html).toMatch(/<h1[^>]*>Bonjour Camille<\/h1>/);
    expect(html).toContain("camille.dupont@exemple.gouv.fr");
    expect(html).toContain("Double authentification active");
    expect(html).toMatch(/aria-current="page"[^>]*>.*Vue d’ensemble/);
    expect(html).toMatch(
      /href="\/admin\/signalements"[^>]*>.*Signalements<span class="fr-badge[^"]*">1<span class="fr-sr-only"> à traiter/,
    );
  });

  it("montre ce qui attend, le fonds, les publications et les derniers dépôts", async () => {
    const html = await render();

    expect(html).toContain("Le plus ancien attend depuis 2 jours.");
    expect(html).toContain(
      "Ces 7 derniers jours. 4 en tout sur 45 dépôts reçus.",
    );
    expect(html).toMatch(/09\/12 <span[^>]*>à 15 h 17<\/span>/);
    expect(html).toContain(
      "lot-07.zip · 4 nouveaux · 1 remplacé · 2 inchangés",
    );
    expect(readPending).toHaveBeenCalledWith(
      "db",
      new Date("2026-12-03T10:00:00Z"),
    );
    expect(html).toMatch(/1.200<\/span>cahiers en ligne/);
    expect(html).toContain("+4 en 30 jours");
    expect(html).toContain("28,3 par cahier");
    expect(readDailyPublications).toHaveBeenCalledWith(
      "db",
      new Date("2026-11-10T10:00:00Z"),
    );
    expect(html).toContain(
      "5 cahiers publiés sur 30 jours, au plus 5 cahiers, le 09/12.",
    );
    expect(readRecentDeliveries).toHaveBeenCalledWith("db", {
      limit: 4,
      offset: 0,
    });
    expect(html).toContain(
      "CC_A · CC_A.json · page 3 : Champ manquant : texte (et 51 autres)",
    );
    expect(html).toContain("09/12 11 h 00");
  });

  it("liste les signalements à traiter", async () => {
    const html = await render();

    expect(readReports).toHaveBeenCalledWith("db", "open", {
      limit: 5,
      offset: 0,
    });
    expect(html).toContain("<strong>Vervins (02)</strong> · cahier CC_A");
    expect(html).toContain("« Un nom complet. »");
    expect(html).toMatch(/value="hide"[^>]*>.*Masquer la page/);
  });

  it("accorde les cartes et cite une erreur sans emplacement", async () => {
    vi.mocked(readOverview).mockResolvedValue({ ...OVERVIEW, openReports: 3 });
    vi.mocked(readRecentDeliveries).mockResolvedValue([
      {
        ...REJECTED,
        errors: [
          { file: "lot-08.zip", code: "empty-delivery", message: "Dépôt vide" },
        ],
      },
    ]);

    const html = await render();

    expect(html).toContain(
      '3 <span class="fr-text--lg fr-text--bold">signalements',
    );
    expect(html).toMatch(/fr-message--error[^>]*>Dépôt vide<\/p>/);
  });

  it("garde le titre neutre sans prénom", async () => {
    vi.mocked(currentAdmin).mockResolvedValue({
      mode: "open",
      handler: "page-admin",
    });

    const html = await render();

    expect(html).toMatch(/<h1[^>]*>Administration<\/h1>/);
    expect(html).toContain("Aucun compte configuré");
  });

  it("dit quand rien n'attend", async () => {
    vi.mocked(readOverview).mockResolvedValue({
      ...OVERVIEW,
      publishedNotebooks: 0,
      openReports: 0,
    });
    vi.mocked(readPending).mockResolvedValue({
      oldestOpenReport: null,
      recentTroubled: 0,
      lastApplied: null,
    });
    vi.mocked(readReportCounts).mockResolvedValue({ open: 0, handled: 0 });
    vi.mocked(readDailyPublications).mockResolvedValue([]);
    vi.mocked(readRecentDeliveries).mockResolvedValue([]);
    vi.mocked(readReports).mockResolvedValue([]);
    vi.mocked(currentAdmin).mockResolvedValue(undefined);

    const html = await render();

    expect(html).toContain("Aucun signalement n’attend de décision.");
    expect(html).toContain(
      '0 <span class="fr-text--lg fr-text--bold">dépôt refusé',
    );
    expect(html).toContain("Aucun dépôt n’a encore été publié.");
    expect(html).toContain("aucun cahier en ligne");
    expect(html).toContain("0 cahier publié sur 30 jours.");
    expect(html).toContain("Aucun dépôt.");
    expect(html).toContain("Aucun signalement.");
    expect(html).not.toContain("fr-badge--error fr-badge--no-icon");
  });
});
