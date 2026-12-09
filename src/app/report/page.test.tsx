import { afterEach, describe, expect, it, vi } from "vitest";
import { getNotebook } from "@/lib/notebooks";
import { renderToHtml } from "@/test/render";
import ReportPage, { metadata } from "./page";

vi.mock("@/lib/notebooks", () => ({
  getNotebook: vi.fn((id: string) =>
    Promise.resolve(
      id === "CC_A"
        ? {
            id,
            municipalityName: "Vervins",
            departmentCode: "02",
            pages: [{ number: 3 }],
          }
        : undefined,
    ),
  ),
}));
vi.mock("./actions", () => ({ reportPage: vi.fn() }));

function render(searchParams: Record<string, string>) {
  return renderToHtml(
    <ReportPage
      params={Promise.resolve({})}
      searchParams={Promise.resolve(searchParams)}
    />,
  );
}

afterEach(() => {
  vi.mocked(getNotebook).mockClear();
});

describe("ReportPage", () => {
  it("montre le formulaire pour une page d'un cahier publié", async () => {
    const html = await render({ notebook: "CC_A", page: "3" });

    expect(metadata).toEqual({ title: "Signaler une page" });
    expect(html).toContain("<h1>Signaler une page</h1>");
    expect(html).toMatch(
      /href="\/notebooks\/CC_A#page-3"[^>]*>Vervins \(02\) : cahier citoyen, page 3<\/a>/,
    );
    expect(html).toContain('name="notebook" value="CC_A"');
    expect(html).toContain('name="page" value="3"');
    expect(html).toContain(
      "La transcription ne correspond pas à la page manuscrite",
    );
    expect(html).toMatch(/<textarea[^>]*name="comment"/);
    expect(html).toContain("Envoyer le signalement");
    expect(html).not.toContain("Page provisoire");
  });

  it.each([
    [{}],
    [{ notebook: "CC_A" }],
    [{ notebook: "CC_A", page: "zéro" }],
    [{ notebook: "CC_Z", page: "3" }],
    [{ notebook: "CC_A", page: "4" }],
  ])("explique comment signaler pour %j", async (searchParams) => {
    const html = await render(searchParams);

    expect(html).toContain("<h1>Signaler une page</h1>");
    expect(html).toContain("utilisez le bouton « Signaler » sous la page");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("Page provisoire");
  });
});
