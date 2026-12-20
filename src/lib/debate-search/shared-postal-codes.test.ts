import { beforeEach, expect, it, vi } from "vitest";
import { findSharedPostalCodes } from "./shared-postal-codes";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

it("donne les communes de chaque code postal partagé", async () => {
  fake.reply([
    { postal_code: "25870", municipalities: ["Geneuille", "Palise"] },
  ]);

  await expect(findSharedPostalCodes(["25870", "25000"])).resolves.toEqual([
    { postalCode: "25870", municipalities: ["Geneuille", "Palise"] },
  ]);
  const [{ sql, params }] = fake.queries;
  expect(sql.replace(/\s+/g, " ")).toContain(
    "where code in ($1, $2) group by code having count(*) > 1",
  );
  expect(params).toEqual(["25870", "25000"]);
});

it("ne demande rien sans code postal", async () => {
  await expect(findSharedPostalCodes([])).resolves.toEqual([]);
  expect(fake.queries).toEqual([]);
});
