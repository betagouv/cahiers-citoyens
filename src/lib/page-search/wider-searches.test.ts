import { expect, it } from "vitest";
import { type PageSearch, pageSearchHref } from "./search-params";
import { widerSearches } from "./wider-searches";

const SEARCH: PageSearch = {
  place: "42",
  keyword: '"impôts locaux"',
  exact: false,
  source: "reports",
  pageIndex: 4,
  perPage: 20,
};

function links(search: PageSearch, label: string, placePagesShown = false) {
  return widerSearches(search, label, placePagesShown).map((wider) => [
    wider.label,
    decodeURIComponent(pageSearchHref(wider.search)),
  ]);
}

it("retire les guillemets, puis chaque critère, depuis la première page", () => {
  expect(links(SEARCH, "Loire (42)")).toEqual([
    [
      "Chercher sans les guillemets",
      "/search?place=42&q=impôts+locaux&source=reports&per_page=20",
    ],
    [
      "Chercher dans toute la France",
      '/search?place=&q="impôts+locaux"&source=reports&per_page=20',
    ],
    [
      'Retirer le mot-clé « "impôts locaux" »',
      "/search?place=42&source=reports&per_page=20",
    ],
    [
      "Chercher dans toutes les sources",
      '/search?place=42&q="impôts+locaux"&per_page=20',
    ],
  ]);
});

it("ne propose rien qui vide la recherche, ni le mot-clé sous les pages du lieu", () => {
  const word = {
    ...SEARCH,
    keyword: "eau",
    source: "all",
    perPage: 10,
  } as const;

  expect(links({ ...word, place: "" }, "")).toEqual([]);
  expect(links(word, "Loire (42)", true)).toEqual([
    ["Chercher dans toute la France", "/search?place=&q=eau"],
  ]);
});
