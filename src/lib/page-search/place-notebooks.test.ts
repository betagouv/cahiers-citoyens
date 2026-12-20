import { beforeEach, describe, expect, it, vi } from "vitest";
import { labelNotebooks, listPlaceNotebooks } from "./place-notebooks";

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
  it("numérote les cahiers de la commune qui ont des pages", async () => {
    fake.reply([
      ["CC_25462_A", "Pontarlier", "25462"],
      ["CC_25462_B", "Pontarlier", "25462"],
    ]);

    await expect(
      listPlaceNotebooks({ kind: "municipality", code: "25462" }),
    ).resolves.toEqual([
      { id: "CC_25462_A", label: "Cahier 1" },
      { id: "CC_25462_B", label: "Cahier 2" },
    ]);
    const [{ sql }] = fake.queries;
    expect(sql).toContain('inner join "pages"');
    expect(sql).toContain('group by "notebooks"."id"');
    expect(sql).toContain('order by "notebooks"."id" asc');
  });
});

describe("labelNotebooks", () => {
  function row(
    id: string,
    municipalityName: string | null,
    inseeCode: string | null,
  ) {
    return { id, municipalityName, inseeCode };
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
