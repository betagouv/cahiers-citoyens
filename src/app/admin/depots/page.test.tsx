import { beforeEach, describe, expect, it, vi } from "vitest";
import { readOverview, readRecentDeliveries } from "@/lib/admin/dashboard";
import { APPLIED, OVERVIEW, REJECTED } from "@/test/admin-fixtures";
import { renderToHtml } from "@/test/render";
import Page, { metadata } from "./page";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/admin/dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/dashboard")>()),
  readOverview: vi.fn(),
  readRecentDeliveries: vi.fn(),
  readReportCounts: vi.fn(() => Promise.resolve({ open: 0, handled: 0 })),
}));
vi.mock("../current-admin", () => ({ currentAdmin: vi.fn() }));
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
  vi.mocked(readOverview).mockResolvedValue(OVERVIEW);
  vi.mocked(readRecentDeliveries).mockResolvedValue([
    APPLIED,
    REJECTED,
    {
      ...APPLIED,
      id: 9,
      name: "lot-09.zip",
      errors: [
        { position: 4, code: "invalid-json", message: "JSON illisible" },
      ],
    },
  ]);
});

describe("page des dépôts", () => {
  it("n'est pas indexée", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("liste les dépôts et le détail de leurs erreurs", async () => {
    const html = await render();

    expect(html).toMatch(/<h1[^>]*>Dépôts<\/h1>/);
    expect(html).toContain("45 dépôts reçus, dont 4 refusés ou en échec.");
    expect(readRecentDeliveries).toHaveBeenCalledWith("db", {
      limit: 20,
      offset: 0,
    });
    expect(html).toContain("<code>lot-07.zip</code>");
    expect(html).toContain("09/12/2026 11:00");
    expect(html).toContain("<summary>52 erreurs</summary>");
    expect(html).toContain(
      "<strong>CC_A · CC_A.json · page 3 : </strong>Champ manquant : texte <code>missing-field</code>",
    );
    expect(html).toContain("… et 2 autres, dans le rapport du dépôt.");
    expect(html).toContain("<summary>1 erreur</summary>");
    expect(html).toContain("<strong>position 4 : </strong>JSON illisible");
  });

  it("pagine", async () => {
    const html = await render({ page: "3" });

    expect(readRecentDeliveries).toHaveBeenCalledWith("db", {
      limit: 20,
      offset: 40,
    });
    expect(html).toContain("Dépôts reçus, page 3 sur 3");
    expect(html).toContain('href="/admin/depots?page=2"');
    expect(html).toContain('href="/admin/depots"');
  });

  it("dit quand il n'y a aucun dépôt", async () => {
    vi.mocked(readRecentDeliveries).mockResolvedValue([]);

    expect(await render()).toContain("Aucun dépôt.");
  });
});
