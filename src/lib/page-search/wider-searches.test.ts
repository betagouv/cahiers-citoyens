import { expect, it } from "vitest";
import { type PageSearch, pageSearchHref } from "./search-params";
import { widerSearches } from "./wider-searches";

const SEARCH: PageSearch = {
  place: "42",
  keyword: '"impôts locaux"',
  exact: false,
  source: "debate",
  theme: "ecological_transition",
  format: "local_meeting_report",
  pageIndex: 4,
  notebookId: "",
  display: "single",
};

function links(search: PageSearch, label: string, placePagesShown = false) {
  return widerSearches(search, label, placePagesShown).map((wider) => [
    wider.label,
    decodeURIComponent(pageSearchHref(wider.search)),
  ]);
}

it("retire les guillemets, puis chaque critère, depuis la première page", () => {
  const filters = "theme=transition-ecologique&format=compte-rendu-de-reunion";
  expect(links(SEARCH, "Loire (42)")).toEqual([
    [
      "Chercher sans les guillemets",
      `/search?place=42&q=impôts+locaux&source=debate&${filters}`,
    ],
    [
      "Chercher dans toute la France",
      `/search?place=&q="impôts+locaux"&source=debate&${filters}`,
    ],
    [
      'Retirer le mot-clé « "impôts locaux" »',
      `/search?place=42&source=debate&${filters}`,
    ],
    [
      "Chercher dans toutes les sources",
      `/search?place=42&q="impôts+locaux"&${filters}`,
    ],
    [
      "Chercher dans tous les thèmes",
      '/search?place=42&q="impôts+locaux"&source=debate&format=compte-rendu-de-reunion',
    ],
    [
      "Chercher dans tous les formats",
      '/search?place=42&q="impôts+locaux"&source=debate&theme=transition-ecologique',
    ],
  ]);
});

it("ne propose rien qui vide la recherche, ni le mot-clé sous les pages du lieu", () => {
  const word = {
    ...SEARCH,
    keyword: "eau",
    source: "all",
    theme: undefined,
    format: undefined,
  } as const;

  expect(links({ ...word, place: "" }, "")).toEqual([]);
  expect(links(word, "Loire (42)", true)).toEqual([
    ["Chercher dans toute la France", "/search?place=&q=eau"],
  ]);
});
