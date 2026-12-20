import { beforeEach, describe, expect, it, vi } from "vitest";
import { readReportCounts, readReports } from "@/lib/admin/dashboard";
import { HANDLED_REPORTS, OPEN_REPORT } from "@/test/admin-fixtures";
import { renderToHtml } from "@/test/render";
import Page, { metadata } from "./page";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/admin/dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/dashboard")>()),
  readReports: vi.fn(),
  readReportCounts: vi.fn(),
}));
vi.mock("../actions", () => ({ moderate: vi.fn() }));
vi.mock("../current-admin", () => ({ currentAdmin: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/server", () => ({ connection: vi.fn(() => Promise.resolve()) }));

function render(searchParams: Record<string, string> = {}) {
  return renderToHtml(
    <Page
      params={Promise.resolve({})}
      searchParams={Promise.resolve(searchParams)}
    />,
  );
}

beforeEach(() => {
  vi.mocked(readReportCounts).mockResolvedValue({ open: 1, handled: 3 });
  vi.mocked(readReports).mockImplementation((_db, view) =>
    Promise.resolve(view === "open" ? [OPEN_REPORT] : HANDLED_REPORTS),
  );
});

describe("page des signalements", () => {
  it("n'est pas indexée", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("montre les signalements à traiter et les deux vues", async () => {
    const html = await render();

    expect(html).toMatch(/<h1[^>]*>Signalements<\/h1>/);
    expect(html).toMatch(/aria-current="page"[^>]*>.*Signalements/);
    expect(readReports).toHaveBeenCalledWith("db", "open", {
      limit: 20,
      offset: 0,
    });
    expect(html).toMatch(/checked=""[^>]*\/><label[^>]*>À traiter · 1</);
    expect(html).toContain("Historique · 3");
    expect(html).toMatch(/value="keep"[^>]*>.*Laisser en ligne/);
    expect(html).not.toContain("fr-pagination");
  });

  it("montre l'historique et l'action qui défait chaque décision", async () => {
    const html = await render({ vue: "handled" });

    expect(html).toMatch(/checked=""[^>]*\/><label[^>]*>Historique · 3</);
    expect(html).toContain("Page masquée par page admin le 09/12/2026 10:00");
    expect(html).toContain(
      "Laissée en ligne par @modo:exemple.test le 09/12/2026 10:30",
    );
    expect(html).toContain("<strong>Cahier CC_B</strong>");
    expect(html).toMatch(/value="show"[^>]*>.*Remettre en ligne/);
    expect(html).toContain("Page absente du site");
    expect(html).toContain(">Page absente</div>");
  });

  it("pagine en gardant la vue", async () => {
    vi.mocked(readReportCounts).mockResolvedValue({ open: 0, handled: 45 });

    const html = await render({ vue: "handled", page: "2" });

    expect(readReports).toHaveBeenCalledWith("db", "handled", {
      limit: 20,
      offset: 20,
    });
    expect(html).toContain("Historique, page 2 sur 3");
    expect(html).toContain('href="/admin/signalements?vue=handled&amp;page=3"');
    expect(html).toContain('href="/admin/signalements?vue=handled"');
  });
});
