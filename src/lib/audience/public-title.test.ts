import { expect, it } from "vitest";
import { debateTitle } from "@/lib/debate-search/debate-titles";
import { searchTitle } from "@/lib/page-search/results-summary";
import { publicTitle } from "./public-title";

it.each([
  ["/search?place=42&q=gaston", "Recherche par mot-clé"],
  ["/search?place=42", "Recherche par lieu"],
  ["/search?q=gaston", "Recherche par question"],
  ["/search?in=gaston", "Recherche par thème"],
])("titre %s sans lire le document", (path, title) => {
  expect(
    publicTitle(`https://site.example${path}`, "« gaston » à Loire (42)"),
  ).toBe(title);
});

it("garde le titre des autres pages", () => {
  expect(
    publicTitle(
      "https://site.example/notebooks/CC_A?q=gaston",
      "Charolles : cahier citoyen | Cahiers citoyens",
    ),
  ).toBe("Charolles : cahier citoyen | Cahiers citoyens");
});

it.each([
  searchTitle("gaston", "Loire (42)", 1),
  searchTitle("gaston", undefined, 2),
  debateTitle("gaston", "Loire (42)", {}, 1),
])("écarte « %s », resté de la recherche précédente", (stale) => {
  expect(publicTitle("https://site.example/faq", stale)).toBe("");
});
