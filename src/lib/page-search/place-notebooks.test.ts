import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  labelNotebooks,
  listPlaceNotebooks,
  selectedNotebookId,
} from "./place-notebooks";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

describe("listPlaceNotebooks", () => {
  it("numérote les cahiers de la commune et compte leurs pages", async () => {
    fake.reply([
      ["CC_25462_A", 10, "Doubs", "25", "Pontarlier", "25462"],
      ["CC_25462_B", 14, "Doubs", "25", "Pontarlier", "25462"],
    ]);

    await expect(
      listPlaceNotebooks({ kind: "municipality", code: "25462" }, ""),
    ).resolves.toEqual([
      {
        id: "CC_25462_A",
        label: "Cahier 1",
        pageCount: 10,
        departmentName: "Doubs",
        departmentCode: "25",
      },
      {
        id: "CC_25462_B",
        label: "Cahier 2",
        pageCount: 14,
        departmentName: "Doubs",
        departmentCode: "25",
      },
    ]);
    const [{ sql }] = fake.queries;
    expect(sql).toContain("count(*)::int");
    expect(sql).toContain('group by "notebooks"."id"');
    expect(sql).toContain('order by "notebooks"."id" asc');
  });

  it("ne compte que les pages du mot-clé, sans renuméroter les cahiers", async () => {
    await listPlaceNotebooks(
      { kind: "municipality", code: "25462" },
      "retraite",
    );

    const [{ sql, params }] = fake.queries;
    expect(sql).toContain(
      '(count(*) filter (where "pages"."search" @@ (plainto_tsquery(\'french_folded\', $1))))::int',
    );
    expect(params[0]).toBe("retraite");
  });
});

describe("labelNotebooks", () => {
  function row(
    id: string,
    municipalityName: string | null,
    inseeCode: string | null,
  ) {
    return {
      id,
      pageCount: 1,
      departmentName: "Creuse",
      departmentCode: "23",
      municipalityName,
      inseeCode,
    };
  }

  it("numérote les cahiers d'un département commune par commune", () => {
    const labels = labelNotebooks({ kind: "departments", codes: ["23"] }, [
      row("CC_A", "Aubusson", "23008"),
      row("CC_B", "Aubusson", "23008"),
      row("CC_C", "Guéret", "23096"),
      row("CC_D", null, "23200"),
      row("CC_E", "Sans code", null),
    ]).map((notebook) => notebook.label);

    expect(labels).toEqual([
      "Aubusson, cahier 1",
      "Aubusson, cahier 2",
      "Guéret, cahier 1",
      "Cahier 1",
      "Sans code, cahier 1",
    ]);
  });

  it("numérote d'un seul tenant une commune et ses communes fusionnées", () => {
    const labels = labelNotebooks({ kind: "municipality", code: "23008" }, [
      row("CC_A", "Aubusson", "23008"),
      row("CC_B", "Ancienne", "23999"),
    ]).map((notebook) => notebook.label);

    expect(labels).toEqual(["Cahier 1", "Cahier 2"]);
  });
});

describe("selectedNotebookId", () => {
  const list = [
    {
      id: "CC_A",
      label: "Cahier 1",
      pageCount: 3,
      departmentName: null,
      departmentCode: null,
    },
  ];

  it("garde un cahier de la commune, oublie les autres", () => {
    expect(selectedNotebookId(list, "CC_A")).toBe("CC_A");
    expect(selectedNotebookId(list, "CC_Z")).toBe("");
    expect(selectedNotebookId(list, "")).toBe("");
  });
});
