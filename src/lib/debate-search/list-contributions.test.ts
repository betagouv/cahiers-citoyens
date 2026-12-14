import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEBATE_PAGE_SIZE,
  countContributions,
  listContributions,
} from "./list-contributions";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

function query(index: number) {
  const { sql, params } = fake.queries[index];
  return { sql: sql.replace(/\s+/g, " "), params };
}

const contribution = [
  "c1",
  "4-00001",
  "online_contribution",
  "state_and_public_services",
  null,
  "citizen",
  "25300",
  "25",
  "Doubs",
  "2019-02-14 10:00:00",
];

describe("countContributions", () => {
  it("compte les contributions visibles d'un département qui contiennent le mot", async () => {
    fake.reply([[4]]);

    await expect(
      countContributions({ kind: "departments", codes: ["25"] }, "médecin"),
    ).resolves.toBe(4);
    const { sql, params } = query(0);
    expect(sql).toContain('"debate_contributions"."hidden_at" is null');
    expect(sql).toContain('"debate_contributions"."department_code" in ($1)');
    expect(sql).toContain(
      '"debate_contributions"."search" @@ (plainto_tsquery(\'french_folded\', $2))',
    );
    expect(params).toEqual(["25", "médecin"]);
  });

  it("cherche une commune par ses codes postaux, ancienne commune comprise", async () => {
    fake.reply([[1]]);

    await countContributions({ kind: "municipality", code: "25462" }, "");

    const { sql, params } = query(0);
    expect(sql).toContain(
      '"debate_contributions"."postal_code" in (select unnest(postal_codes) from municipalities where insee_code = $1 or insee_code = (select current_code from municipality_code_history where old_code = $2))',
    );
    expect(sql).not.toContain("plainto_tsquery");
    expect(params).toEqual(["25462", "25462"]);
  });

  it("cherche dans toute la France sans lieu", async () => {
    fake.reply([[8307]]);

    await countContributions(undefined, "médecin");

    expect(query(0).params).toEqual(["médecin"]);
  });
});

describe("listContributions", () => {
  it("renvoie la page de contributions avec leurs réponses dans l'ordre", async () => {
    fake.reply(
      [contribution],
      [
        ["c1", "Que pensez-vous ?", "Plus de médecins.", "{}"],
        ["c1", "Faut-il ?", null, "{Non}"],
      ],
    );

    const hits = await listContributions(
      { kind: "departments", codes: ["25"] },
      "médecin",
      3,
    );

    const [{ createdAt, ...hit }] = hits;
    expect(createdAt).toBeInstanceOf(Date);
    expect(hits).toHaveLength(1);
    expect(hit).toEqual({
      id: "c1",
      reference: "4-00001",
      formKind: "online_contribution",
      themes: ["state_and_public_services"],
      authorType: "citizen",
      postalCode: "25300",
      departmentCode: "25",
      departmentName: "Doubs",
      answers: [
        {
          question: "Que pensez-vous ?",
          text: "Plus de médecins.",
          choices: [],
        },
        { question: "Faut-il ?", text: null, choices: ["Non"] },
      ],
    });
    const list = query(0);
    expect(list.sql).toContain(
      'order by "debate_contributions"."created_at" asc, "debate_contributions"."id" asc',
    );
    expect(list.params.slice(-2)).toEqual([DEBATE_PAGE_SIZE, 20]);
    const answers = query(1);
    expect(answers.sql).toContain('order by "debate_questions"."position" asc');
    expect(answers.params).toEqual(["c1"]);
  });

  it("prend les thèmes du compte rendu d'une réunion", async () => {
    fake.reply([
      [
        "c2",
        null,
        "local_meeting_report",
        null,
        "{ecological_transition,taxes_and_public_spending}",
        null,
        null,
        null,
        null,
        "2019-03-01 18:00:00",
      ],
      [
        "c3",
        null,
        "local_meeting_report",
        null,
        null,
        null,
        null,
        null,
        null,
        "2019-03-02 18:00:00",
      ],
    ]);

    const hits = await listContributions(undefined, "", 1, 3);

    expect(hits.map(({ themes }) => themes)).toEqual([
      ["ecological_transition", "taxes_and_public_spending"],
      [],
    ]);
    expect(hits.map(({ answers }) => answers)).toEqual([[], []]);
    expect(query(0).params.at(-1)).toBe(3);
  });

  it("ne lit pas les réponses d'une page vide", async () => {
    fake.reply([]);

    await expect(listContributions(undefined, "x", 99)).resolves.toEqual([]);
    expect(fake.queries).toHaveLength(1);
  });
});
