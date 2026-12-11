import { beforeEach, describe, expect, it, vi } from "vitest";
import { RESULTS_PAGE_SIZE } from "./list-pages";
import { findThemePages } from "./theme-pages";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

describe("findThemePages", () => {
  it("compte et liste les pages publiées d'un thème, sans les pages exclues", async () => {
    fake.reply([[42]], [["nb-1", 3, "Nontron", "24", "le ⟦médecin⟧ de garde"]]);

    await expect(
      findThemePages(
        { include: ["santé", "médecin"], exclude: ["gendarmerie"] },
        2,
      ),
    ).resolves.toEqual({
      total: 42,
      hits: [
        {
          notebookId: "nb-1",
          number: 3,
          municipalityName: "Nontron",
          departmentCode: "24",
          excerpt: "le ⟦médecin⟧ de garde",
        },
      ],
    });
    const [count, list] = fake.queries;
    expect(count.sql).toContain(
      "\"pages\".\"words\" @@ (plainto_tsquery('simple', $2) || plainto_tsquery('simple', $3)) and not (\"pages\".\"words\" @@ (regexp_replace(plainto_tsquery('simple', $4)::text, '''( |$)', ''':*\\1', 'g')::tsquery))",
    );
    expect(count.params).toEqual([
      "published",
      "santé",
      "médecin",
      "gendarmerie",
    ]);
    expect(list.sql).toContain('ts_headline(\'simple\', "pages"."text"');
    expect(list.sql).toContain(
      'order by ts_rank("pages"."words", plainto_tsquery',
    );
    expect(list.sql).toContain(
      'desc, "pages"."notebook_id" asc, "pages"."number" asc',
    );
    expect(list.params).toContain("santé");
    expect(list.params).toContain("gendarmerie");
    expect(list.params.slice(-2)).toEqual([
      RESULTS_PAGE_SIZE,
      RESULTS_PAGE_SIZE,
    ]);
  });

  it("n'ajoute aucune exclusion quand la demande n'en contient pas", async () => {
    fake.reply([[0]], []);

    await findThemePages({ include: ["santé"], exclude: [] }, 1);

    const [count] = fake.queries;
    expect(count.sql).toContain(
      '"pages"."words" @@ (plainto_tsquery(\'simple\', $2))',
    );
    expect(count.sql).not.toContain("and not");
    expect(count.params).toEqual(["published", "santé"]);
  });

  it("n'interroge pas la base sans mot cherché", async () => {
    await expect(
      findThemePages({ include: [], exclude: ["police"] }, 1),
    ).resolves.toEqual({ total: 0, hits: [] });
    expect(fake.queries).toEqual([]);
  });
});
