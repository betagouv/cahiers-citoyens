import { describe, expect, it } from "vitest";
import type { OnlineDepartment } from "./departments";
import {
  areaHref,
  areaHrefByCode,
  latestAreas,
  publishedAreas,
} from "./published-areas";

function online(
  code: string,
  name: string,
  notebookCount = 1,
  lastPublishedMonth = "2027-03",
): OnlineDepartment {
  return { code, name, notebookCount, lastPublishedMonth };
}

const DEPARTMENTS = [
  online("972", "Martinique", 2, "2027-04"),
  online("25", "Doubs", 199),
  online("971", "Guadeloupe", 3),
  online("04", "Alpes-de-Haute-Provence", 86, "2027-04"),
  online("93", "Seine-Saint-Denis"),
];

describe("publishedAreas", () => {
  it("regroupe l'outre-mer, additionne ses cahiers et range les zones par nom", () => {
    expect(publishedAreas(DEPARTMENTS)).toEqual([
      {
        name: "Alpes-de-Haute-Provence",
        label: "Alpes-de-Haute-Provence (04)",
        codes: ["04"],
        notebookCount: 86,
        lastPublishedMonth: "2027-04",
      },
      {
        name: "Doubs",
        label: "Doubs (25)",
        codes: ["25"],
        notebookCount: 199,
        lastPublishedMonth: "2027-03",
      },
      {
        name: "Outre-mer",
        label: "Outre-mer",
        codes: ["971", "972"],
        notebookCount: 5,
        lastPublishedMonth: "2027-04",
      },
      {
        name: "Seine-Saint-Denis",
        label: "Seine-Saint-Denis (93)",
        codes: ["93"],
        notebookCount: 1,
        lastPublishedMonth: "2027-03",
      },
    ]);
  });

  it("n'ajoute pas d'outre-mer sans département d'outre-mer en ligne", () => {
    expect(
      publishedAreas([online("04", "Alpes-de-Haute-Provence")]).map(
        (area) => area.name,
      ),
    ).toEqual(["Alpes-de-Haute-Provence"]);
  });

  it("ne donne aucune zone sans cahier publié", () => {
    expect(publishedAreas([])).toEqual([]);
  });
});

describe("latestAreas", () => {
  it("garde les zones mises en ligne le mois de la dernière publication", () => {
    const latest = latestAreas(publishedAreas(DEPARTMENTS));
    expect(latest?.month).toBe("2027-04");
    expect(latest?.areas.map((area) => area.name)).toEqual([
      "Alpes-de-Haute-Provence",
      "Outre-mer",
    ]);
  });

  it("date l'outre-mer de sa dernière mise en ligne", () => {
    const [overseas] = publishedAreas([
      online("971", "Guadeloupe", 1, "2027-01"),
      online("974", "La Réunion", 1, "2027-05"),
      online("972", "Martinique", 1, "2027-02"),
    ]);
    expect(overseas.lastPublishedMonth).toBe("2027-05");
  });

  it("ne donne rien sans zone en ligne", () => {
    expect(latestAreas([])).toBeUndefined();
  });
});

describe("areaHref", () => {
  it("mène à la recherche filtrée sur les codes de la zone", () => {
    expect(areaHref({ codes: ["971", "974"] })).toBe("/search?place=971,974");
  });
});

describe("areaHrefByCode", () => {
  it("envoie chaque département vers la recherche de sa zone", () => {
    const hrefs = areaHrefByCode(publishedAreas(DEPARTMENTS));
    expect(hrefs.get("25")).toBe("/search?place=25");
    expect(hrefs.get("972")).toBe("/search?place=971,972");
    expect(hrefs.has("75")).toBe(false);
  });
});
