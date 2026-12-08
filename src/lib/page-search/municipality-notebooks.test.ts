import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  listMunicipalityNotebooks,
  selectedNotebookId,
} from "./municipality-notebooks";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

describe("listMunicipalityNotebooks", () => {
  it("numérote les cahiers de la commune et compte leurs pages", async () => {
    fake.reply([
      ["CC_25462_A", 10, "Doubs", "25"],
      ["CC_25462_B", 14, "Doubs", "25"],
    ]);

    await expect(
      listMunicipalityNotebooks({ kind: "municipality", code: "25462" }, ""),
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
    await listMunicipalityNotebooks(
      { kind: "municipality", code: "25462" },
      "retraite",
    );

    const [{ sql, params }] = fake.queries;
    expect(sql).toContain(
      '(count(*) filter (where "pages"."words" @@ plainto_tsquery(\'simple\', $1)))::int',
    );
    expect(params[0]).toBe("retraite");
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
