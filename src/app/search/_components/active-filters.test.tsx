import { expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { ActiveFilters } from "./active-filters";

const EAU = {
  place: "42",
  keyword: "eau",
  exact: false,
  source: "all",
  pageIndex: 1,
  notebookId: "",
  display: "single",
} as const;

it("montre chaque critère en lien de retrait au nom explicite", async () => {
  const html = await renderToHtml(
    <ActiveFilters
      filters={[
        {
          name: "lieu",
          value: "Loire (42)",
          remaining: { ...EAU, place: "" },
        },
        {
          name: "mot-clé",
          value: "« eau »",
          remaining: { ...EAU, keyword: "" },
        },
      ]}
    />,
  );

  expect(html).toContain("Filtres actifs :");
  expect(html.match(/<li/g)).toHaveLength(2);
  expect(html).toMatch(
    /<a[^>]*fr-tag--dismiss[^>]*aria-label="Retirer le filtre lieu : Loire \(42\)"[^>]*href="\/search\?place=&amp;q=eau"[^>]*><span[^>]*>Loire \(42\)<\/span><\/a>/,
  );
  expect(html).toContain('aria-label="Retirer le filtre mot-clé : « eau »"');
});

it("ne montre rien sans critère", async () => {
  expect(await renderToHtml(<ActiveFilters filters={[]} />)).toBe("");
});
