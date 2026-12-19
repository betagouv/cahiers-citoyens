import { expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import RefusalPage, { metadata } from "./page";

function render(motif?: string) {
  return renderToHtml(
    <RefusalPage
      params={Promise.resolve({})}
      searchParams={Promise.resolve(motif === undefined ? {} : { motif })}
    />,
  );
}

it("n'est pas indexée", () => {
  expect(metadata.robots).toEqual({ index: false, follow: false });
});

it("dit qu'une adresse n'est pas autorisée", async () => {
  const html = await render("adresse");

  expect(html).toContain("Adresse non autorisée");
  expect(html).toContain('href="/auth/proconnect/connexion"');
});

it("dit qu'une connexion n'a pas abouti", async () => {
  const html = await render("erreur");

  expect(html).toContain("La connexion n’a pas abouti");
});
