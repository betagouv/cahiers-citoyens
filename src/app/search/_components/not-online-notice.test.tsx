import { expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { NotOnlineNotice } from "./not-online-notice";

it("dit que rien n'est encore en ligne, pas que rien n'a été écrit", async () => {
  const html = await renderToHtml(<NotOnlineNotice />);

  expect(html).toContain(
    "Les cahiers de ce territoire ne sont pas encore en ligne. Aujourd’hui, environ 5\u00a0% du corpus est publié.",
  );
  expect(html).toMatch(/href="\/publication"[^>]*>En savoir plus</);
});
