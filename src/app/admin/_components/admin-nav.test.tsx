import { expect, it, vi } from "vitest";
import { renderToHtml } from "@/test/render";
import { currentAdmin } from "../current-admin";
import { AdminNav } from "./admin-nav";

vi.mock("../current-admin", () => ({ currentAdmin: vi.fn() }));

it("montre l'adresse connectée et la déconnexion", async () => {
  vi.mocked(currentAdmin).mockResolvedValue({
    mode: "proconnect",
    handler: "camille@exemple.gouv.fr",
  });

  const html = await renderToHtml(<AdminNav current="/admin/recherches" />);

  expect(html).toContain("Connecté avec camille@exemple.gouv.fr");
  expect(html).toContain('href="/auth/proconnect/deconnexion"');
  expect(html).toMatch(/aria-current="page"[^>]*>Recherches<\/a>/);
});

it.each([[{ mode: "open", handler: "page-admin" } as const], [undefined]])(
  "ne montre pas de session pour %j",
  async (admin) => {
    vi.mocked(currentAdmin).mockResolvedValue(admin);

    const html = await renderToHtml(<AdminNav current="/admin" />);

    expect(html).not.toContain("Se déconnecter");
    expect(html).toMatch(/aria-current="page"[^>]*>Tableau de bord<\/a>/);
  },
);
