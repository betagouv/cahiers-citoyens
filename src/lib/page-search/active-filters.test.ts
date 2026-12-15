import { expect, it } from "vitest";
import { activeFilters } from "./active-filters";
import { type PageSearch, pageSearchHref } from "./search-params";

const EMPTY: PageSearch = {
  place: "",
  keyword: "",
  exact: false,
  source: "all",
  pageIndex: 1,
  notebookId: "",
  display: "single",
  filtersRemoved: false,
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
      source: "debate",
      theme: "state_and_public_services",
      format: "online_contribution",
      pageIndex: 3,
    },
    "Loire (42)",
  );

  const theme = "theme=etat-et-services-publics";
  const format = "format=contribution-libre";
  expect(filters).toEqual([
    {
      name: "lieu",
      value: "Loire (42)",
      removeHref: `/search?place=&q=hopitall&exact=1&source=debate&${theme}&${format}`,
    },
    {
      name: "mot-clé",
      value: "« hopitall »",
      removeHref: `/search?place=42&source=debate&${theme}&${format}`,
    },
    {
      name: "source",
      value: "Grand Débat",
      removeHref: `/search?place=42&q=hopitall&exact=1&${theme}&${format}`,
    },
    {
      name: "thème",
      value: "L’organisation de l’État et des services publics",
      removeHref: `/search?place=42&q=hopitall&exact=1&source=debate&${format}`,
    },
    {
      name: "format",
      value: "Contribution libre",
      removeHref: `/search?place=42&q=hopitall&exact=1&source=debate&${theme}`,
    },
  ]);
});

it("retire le cahier choisi avec son lieu", () => {
  const [place, source] = hrefs(
    { ...EMPTY, place: "25462", source: "notebooks", notebookId: "CC_A" },
    "Pontarlier (25)",
  );

  expect(place.removeHref).toBe("/search?place=&source=notebooks");
  expect(source.value).toBe("Cahiers citoyens");
  expect(source.removeHref).toBe("/search?place=25462&notebook=CC_A");
});

it("ne donne rien pour une recherche vide", () => {
  expect(activeFilters(EMPTY, "")).toEqual([]);
});
