import { expect, it } from "vitest";
import { activeFilters } from "./active-filters";
import { type PageSearch, pageSearchHref } from "./search-params";

const EMPTY: PageSearch = {
  place: "",
  keyword: "",
  exact: false,
  source: "all",
  pageIndex: 1,
  perPage: 10,
};

// Chaque critère, et le lien vers la recherche sans lui.
function hrefs(search: PageSearch, placeLabel: string) {
  return activeFilters(search, placeLabel).map(
    ({ name, value, remaining }) => ({
      name,
      value,
      removeHref: pageSearchHref(remaining),
    }),
  );
}

it("donne chaque critère et la même recherche sans lui, page 1", () => {
  const filters = hrefs(
    {
      ...EMPTY,
      place: "42",
      keyword: "hopitall",
      exact: true,
      source: "reports",
      pageIndex: 3,
      perPage: 20,
    },
    "Loire (42)",
  );

  expect(filters).toEqual([
    {
      name: "lieu",
      value: "Loire (42)",
      removeHref:
        "/search?place=&q=hopitall&exact=1&source=reports&per_page=20",
    },
    {
      name: "mot-clé",
      value: "« hopitall »",
      removeHref: "/search?place=42&source=reports&per_page=20",
    },
    {
      name: "source",
      value: "Comptes rendus de réunions locales",
      removeHref: "/search?place=42&q=hopitall&exact=1&per_page=20",
    },
  ]);
});

it("ne donne rien pour une recherche vide", () => {
  expect(activeFilters(EMPTY, "")).toEqual([]);
});
