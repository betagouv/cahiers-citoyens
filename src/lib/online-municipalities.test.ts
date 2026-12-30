import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type OnlineMunicipality,
  listOnlineMunicipalities,
  municipalitiesCsv,
  municipalitiesPage,
} from "./online-municipalities";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.mock("next/cache", () => ({ cacheLife: () => undefined }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

function municipality(name: string, n: number): OnlineMunicipality {
  return {
    inseeCode: String(25000 + n),
    name,
    departmentCode: "25",
    departmentName: "Doubs",
    notebookCount: n,
  };
}

describe("listOnlineMunicipalities", () => {
  it("compte les cahiers publiés par commune, triés par département puis par nom", async () => {
    fake.reply([
      ["25462", "Pontarlier", "25", "Doubs", "9"],
      ["04070", "Digne-les-Bains", "04", "Alpes-de-Haute-Provence", "6"],
      ["25056", "Besançon", "25", "Doubs", "18"],
      ["25048", "Baume-les-Dames", "25", "Doubs", "6"],
      ["25002", "Besançon", "25", "Doubs", "1"],
      ["25003", null, "25", "Doubs", "1"],
    ]);

    const rows = await listOnlineMunicipalities();

    expect(rows.map((row) => row.name)).toEqual([
      "Digne-les-Bains",
      "Baume-les-Dames",
      "Besançon",
      "Besançon",
      "Pontarlier",
    ]);
    expect(rows.slice(2, 4).map((row) => row.inseeCode)).toEqual([
      "25002",
      "25056",
    ]);
    expect(rows[0]).toEqual({
      inseeCode: "04070",
      name: "Digne-les-Bains",
      departmentCode: "04",
      departmentName: "Alpes-de-Haute-Provence",
      notebookCount: 6,
    });
    const [{ sql, params }] = fake.queries;
    expect(sql).toContain('"notebooks"."insee_code" is not null');
    expect(sql).toContain('group by "notebooks"."insee_code"');
    expect(params).toEqual(["published"]);
  });
});

describe("municipalitiesPage", () => {
  const all = Array.from({ length: 23 }, (_, i) =>
    municipality(`Commune ${i}`, i + 1),
  );

  it("découpe par 10", () => {
    const { rows, page, pageCount } = municipalitiesPage(all, 3);
    expect(pageCount).toBe(3);
    expect(page).toBe(3);
    expect(rows.map((row) => row.name)).toEqual([
      "Commune 20",
      "Commune 21",
      "Commune 22",
    ]);
  });

  it("ramène une page trop loin à la dernière", () => {
    expect(municipalitiesPage(all, 99).page).toBe(3);
  });

  it("garde une page sans commune", () => {
    expect(municipalitiesPage([], 2)).toEqual({
      rows: [],
      page: 1,
      pageCount: 1,
    });
  });
});

describe("municipalitiesCsv", () => {
  it("écrit une ligne par commune, séparées par des points-virgules", () => {
    expect(
      municipalitiesCsv([
        municipality("Besançon", 18),
        municipality('La "Cluse"; et Mijoux', 2),
      ]),
    ).toBe(
      "\uFEFFCommune;Code INSEE;Département;Code département;Cahiers en ligne\r\n" +
        "Besançon;25018;Doubs;25;18\r\n" +
        '"La ""Cluse""; et Mijoux";25002;Doubs;25;2\r\n',
    );
  });
});
