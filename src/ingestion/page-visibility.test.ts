import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../db/client";
import { hidePage, showPage } from "./page-visibility";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

const db = createDatabase("postgres://test/app");
const NOW = new Date("2027-03-01T10:00:00Z");
const HIDDEN = "2027-02-01 09:00:00+00";

function statements(): string[] {
  return fake.queries.map(({ sql }) => sql.split(" ").slice(0, 3).join(" "));
}

beforeEach(() => {
  fake.reset();
});

describe("hidePage", () => {
  it("masque la page d'un cahier publié sous le verrou du cahier, puis recalcule les comptes", async () => {
    fake.reply([[null]]);

    await expect(hidePage(db, "CC_1", 3, NOW)).resolves.toBe("hidden");

    expect(statements()).toEqual([
      "begin",
      'select "pages"."hidden_at" from',
      'update "pages" set',
      "commit",
      "select refresh_search_counts()",
    ]);
    expect(fake.queries[1].sql).toContain(
      'where (("pages"."notebook_id" = $1 and "pages"."number" = $2) and "notebooks"."status" = $3) for update of "notebooks"',
    );
    expect(fake.queries[1].params).toEqual(["CC_1", 3, "published"]);
    expect(fake.queries[2]).toEqual({
      sql: 'update "pages" set "hidden_at" = $1 where ("pages"."notebook_id" = $2 and "pages"."number" = $3)',
      params: [NOW.toISOString(), "CC_1", 3],
    });
  });

  it("garde la date d'une page déjà masquée et refait le recalcul", async () => {
    fake.reply([[HIDDEN]]);

    await expect(hidePage(db, "CC_1", 3, NOW)).resolves.toBe("already-hidden");

    expect(statements()).toEqual([
      "begin",
      'select "pages"."hidden_at" from',
      "commit",
      "select refresh_search_counts()",
    ]);
  });

  it("ne trouve pas une page absente ou d'un cahier retiré", async () => {
    await expect(hidePage(db, "CC_1", 99, NOW)).resolves.toBe("not-found");

    expect(statements()).toEqual([
      "begin",
      'select "pages"."hidden_at" from',
      "commit",
    ]);
  });
});

describe("showPage", () => {
  it("remet en ligne une page masquée, puis recalcule les comptes", async () => {
    fake.reply([[HIDDEN]]);

    await expect(showPage(db, "CC_1", 3)).resolves.toBe("shown");

    expect(fake.queries[2]).toEqual({
      sql: 'update "pages" set "hidden_at" = $1 where ("pages"."notebook_id" = $2 and "pages"."number" = $3)',
      params: [null, "CC_1", 3],
    });
    expect(statements().at(-1)).toBe("select refresh_search_counts()");
  });

  it("ne change rien à une page visible", async () => {
    fake.reply([[null]]);

    await expect(showPage(db, "CC_1", 3)).resolves.toBe("already-visible");

    expect(statements()).not.toContain('update "pages" set');
    expect(statements().at(-1)).toBe("select refresh_search_counts()");
  });

  it("ne trouve pas une page inconnue", async () => {
    await expect(showPage(db, "inconnu", 1)).resolves.toBe("not-found");
  });
});
