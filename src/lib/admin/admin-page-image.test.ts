import { beforeEach, expect, it, vi } from "vitest";
import { createDatabase } from "../../db/client";
import { getAdminPageImage } from "./admin-page-image";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

const db = createDatabase("postgres://test/app");

beforeEach(() => fake.reset());

it("lit l'image de la page, masquée ou non", async () => {
  fake.reply([["notebooks/CC_A/v2/3.png", "image/png"]]);

  await expect(getAdminPageImage(db, "CC_A", "3")).resolves.toEqual({
    key: "notebooks/CC_A/v2/3.png",
    contentType: "image/png",
  });
  expect(fake.queries).toEqual([
    {
      sql: 'select "image_key", "image_content_type" from "pages" where ("pages"."notebook_id" = $1 and "pages"."number" = $2)',
      params: ["CC_A", 3],
    },
  ]);
});

it("rend undefined pour une page absente", async () => {
  fake.reply([]);

  await expect(getAdminPageImage(db, "CC_A", "9")).resolves.toBeUndefined();
});

it.each(["0", "abc", "3.5", "1234567890"])(
  "refuse le numéro de page %j sans lire la base",
  async (page) => {
    await expect(getAdminPageImage(db, "CC_A", page)).resolves.toBeUndefined();
    expect(fake.queries).toEqual([]);
  },
);
