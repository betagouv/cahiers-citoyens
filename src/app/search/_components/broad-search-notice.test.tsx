import { expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { BroadSearchNotice } from "./broad-search-notice";

it("ne s'affiche que pour une recherche trop large", async () => {
  const broad = await renderToHtml(
    <BroadSearchNotice total={204_794} keyword="impôt" hasPlace={false} />,
  );
  const precise = await renderToHtml(
    <BroadSearchNotice total={12} keyword="impôt" hasPlace={false} />,
  );

  expect(broad).toContain(
    "résultats. Affinez avec un lieu ou une expression entre guillemets.</p>",
  );
  expect(precise).toBe("");
});
