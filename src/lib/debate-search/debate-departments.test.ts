import { beforeEach, describe, expect, it, vi } from "vitest";
import { countDebateByDepartment } from "./debate-departments";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.mock("next/cache", () => ({ cacheLife: () => undefined }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

describe("countDebateByDepartment", () => {
  it("compte les contributions visibles par département", async () => {
    fake.reply([
      ["25", "4210"],
      ["971", "12"],
      [null, "3"],
    ]);

    await expect(countDebateByDepartment()).resolves.toEqual({
      "25": 4210,
      "971": 12,
    });
    const [{ sql }] = fake.queries;
    expect(sql).toContain('"debate_contributions"."hidden_at" is null');
    expect(sql).toContain(
      '"debate_contributions"."department_code" is not null',
    );
    expect(sql).toContain('group by "debate_contributions"."department_code"');
  });
});
