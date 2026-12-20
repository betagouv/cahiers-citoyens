import { redirect } from "next/navigation";
import { afterEach, expect, it, vi } from "vitest";
import { BASE_URL, SECRET } from "@/test/admin-auth";
import { renderToHtml } from "@/test/render";
import SignInPage, { metadata } from "./page";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("redirection");
  }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(redirect).mockClear();
});

function render(retour?: string | string[]) {
  return renderToHtml(
    <SignInPage
      params={Promise.resolve({})}
      searchParams={Promise.resolve(retour === undefined ? {} : { retour })}
    />,
  );
}

it("n'est pas indexée", () => {
  expect(metadata.robots).toEqual({ index: false, follow: false });
});

it.each([[["/admin/recherches", "/admin"]], ["/admin/recherches"]])(
  "demande l'adresse et le mot de passe (retour %j)",
  async (retour) => {
    vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
    vi.stubEnv("BETTER_AUTH_URL", BASE_URL);

    const html = await render(retour);

    expect(html).toContain("Connexion à l’administration");
    expect(html).toContain('name="email"');
    expect(html).toContain('type="password"');
    expect(redirect).not.toHaveBeenCalled();
  },
);

it("renvoie vers l'admin quand la page est ouverte", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);

  await render("/admin/recherches");

  expect(redirect).toHaveBeenCalledWith("/admin");
  vi.mocked(console.error).mockRestore();
});
