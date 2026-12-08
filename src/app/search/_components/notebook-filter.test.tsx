import { expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { NotebookFilter } from "./notebook-filter";

it("liste les cahiers en liens et marque celui qui est affiché", async () => {
  const html = await renderToHtml(
    <NotebookFilter
      items={[
        {
          label: "Tous les cahiers",
          href: "/search?place=25462",
          current: true,
        },
        {
          label: "Cahier 1 (10 pages)",
          href: "/search?place=25462&notebook=CC_A",
          current: false,
        },
      ]}
    />,
  );

  expect(html).toContain('<nav aria-label="Filtrer par cahier">');
  expect(html).toContain(
    '<a class="fr-tag" aria-current="true" href="/search?place=25462">Tous les cahiers</a>',
  );
  expect(html).toContain(
    '<a class="fr-tag" href="/search?place=25462&amp;notebook=CC_A">Cahier 1 (10 pages)</a>',
  );
});
