import { expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { HitList } from "./hit-list";

it("ramène à la première page un écran au-delà du dernier", async () => {
  const html = await renderToHtml(
    <HitList
      hits={[]}
      total={30}
      pageIndex={9}
      keywordOf={() => ""}
      pageHref={(page) => `/search?in=eau&page=${page}`}
    />,
  );

  expect(html).toContain("Cette page de résultats n’existe pas.");
  expect(html).toMatch(
    /href="\/search\?in=eau&amp;page=1"[^>]*>Revenir à la première page/,
  );
});
