import { expect, it } from "vitest";
import { cleanRequest } from "./clean-request";

it("nettoie toutes les adresses et garde le reste", () => {
  const request = new URLSearchParams({
    download: "https://site.example/search/export?place=42&q=gaston",
    link: "https://ailleurs.example/odile?q=gaston",
    idsite: "7",
    url: "https://site.example/search?place=42&q=gaston",
    urlref: "https://moteur.example/?q=gaston",
    search: "eau potable",
  });

  const cleaned = new URLSearchParams(
    cleanRequest(request.toString(), "https://site.example"),
  );

  expect(Object.fromEntries(cleaned)).toEqual({
    download: "https://site.example/search/export?place=42",
    link: "https://ailleurs.example/",
    idsite: "7",
    url: "https://site.example/search?place=42",
    urlref: "https://moteur.example/",
    search: "eau potable",
  });
});

it("n'ajoute pas d'adresse absente", () => {
  expect(cleanRequest("e_c=Recherche&rec=1", "https://site.example")).toBe(
    "e_c=Recherche&rec=1",
  );
});
