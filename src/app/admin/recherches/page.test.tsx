import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSearchAnalytics } from "@/lib/admin/search-analytics";
import { renderToHtml } from "@/test/render";
import SearchesPage, { metadata } from "./page";

vi.mock("next/server", () => ({ connection: vi.fn(() => Promise.resolve()) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/admin/dashboard", () => ({
  readReportCounts: vi.fn(() => Promise.resolve({ open: 0, handled: 0 })),
}));
vi.mock("../current-admin", () => ({ currentAdmin: vi.fn() }));
vi.mock("@/lib/admin/search-analytics", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/search-analytics")>()),
  readSearchAnalytics: vi.fn(),
}));

function render(searchParams: Record<string, string> = {}) {
  return renderToHtml(
    <SearchesPage
      params={Promise.resolve({})}
      searchParams={Promise.resolve(searchParams)}
    />,
  );
}

function stubMatomo() {
  vi.stubEnv("NEXT_PUBLIC_MATOMO_URL", "https://matomo.test");
  vi.stubEnv("NEXT_PUBLIC_MATOMO_SITE_ID", "7");
  vi.stubEnv("MATOMO_TOKEN", "jeton");
}

beforeEach(() => {
  vi.mocked(readSearchAnalytics).mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("/admin/recherches", () => {
  it("n'est pas indexée", () => {
    expect(metadata).toEqual({
      title: "Recherches - Administration",
      robots: { index: false, follow: false },
    });
  });

  it("dit quoi poser sans accès à Matomo", async () => {
    vi.stubEnv("MATOMO_TOKEN", "");

    const html = await render();

    expect(html).toContain("Statistiques indisponibles");
    expect(html).toContain("MATOMO_TOKEN");
    expect(readSearchAnalytics).not.toHaveBeenCalled();
  });

  it("montre les chiffres, les graphiques et les classements", async () => {
    stubMatomo();
    vi.mocked(readSearchAnalytics).mockResolvedValue({
      status: "ready",
      analytics: {
        visits: [
          { day: "2026-12-01", value: 40 },
          { day: "2026-12-02", value: 60 },
        ],
        searches: [
          { day: "2026-12-01", value: 1 },
          { day: "2026-12-02", value: 19 },
        ],
        keywords: [
          { label: "eau", count: 9 },
          { label: "école", count: 3 },
        ],
        noResultKeywords: [{ label: "(mot rare ou inconnu)", count: 5 }],
        sources: [],
        events: [{ label: "Question - Avec résultat", count: 4 }],
      },
    });

    const html = await render({ periode: "7" });

    expect(readSearchAnalytics).toHaveBeenCalledWith(
      {
        apiUrl: "https://matomo.test/index.php",
        siteId: "7",
        token: "jeton",
      },
      7,
      fetch,
    );
    expect(html).toMatch(/Visites<\/dt><dd[^>]*>100<\/dd>/);
    expect(html).toMatch(/Recherches par mot-clé<\/dt><dd[^>]*>20<\/dd>/);
    expect(html).toMatch(/Recherches sans résultat<\/dt><dd[^>]*>25 %<\/dd>/);
    expect(html).toContain(
      "100 visites sur 2 jours, au plus 60 visites par jour.",
    );
    expect(html).toContain('y="[[1,19]]" name="[&quot;recherches&quot;]"');
    expect(html).toContain(
      "20 recherches sur 2 jours, au plus 19 recherches par jour.",
    );
    expect(html).toContain("(mot rare ou inconnu)");
    expect(html).toContain("Aucune source.");
    expect(html).toMatch(/checked=""[^>]*\/><label[^>]*>7 jours</);
    expect(html).toMatch(/aria-current="page"[^>]*>Recherches<\/a>/);
  });

  it("dit que Matomo ne répond pas", async () => {
    stubMatomo();
    vi.mocked(readSearchAnalytics).mockResolvedValue({
      status: "error",
      error: "Matomo en 502",
    });

    const html = await render();

    expect(readSearchAnalytics).toHaveBeenCalledWith(
      expect.anything(),
      30,
      fetch,
    );
    expect(html).toContain("Matomo ne répond pas");
    expect(html).toContain("Détail : Matomo en 502");
  });

  it("compte 0 % sans recherche", async () => {
    stubMatomo();
    vi.mocked(readSearchAnalytics).mockResolvedValue({
      status: "ready",
      analytics: {
        visits: [],
        searches: [],
        keywords: [],
        noResultKeywords: [],
        sources: [],
        events: [],
      },
    });

    const html = await render();

    expect(html).toMatch(/Recherches sans résultat<\/dt><dd[^>]*>0<\/dd>/);
    expect(html).toContain("Aucune recherche par mot-clé.");
    expect(html).toContain("0 visite sur 0 jours, au plus 0 visite par jour.");
  });
});
