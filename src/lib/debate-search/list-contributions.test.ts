import { beforeEach, describe, expect, it, vi } from "vitest";
import { countContributions, listContributions } from "./list-contributions";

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
  null,
];

// La condition que le compte et la liste partagent.
const REPORTS =
  '"debate_contributions"."form_id" in (select id from "debate_forms" where kind = \'local_meeting_report\')';

describe("countContributions", () => {
  it("compte les contributions visibles d'un département qui contiennent le mot", async () => {
    fake.reply([[4]]);

    await expect(
      countContributions(
        { kind: "departments", codes: ["25"] },
        "médecin",
        "contributions",
      ),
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

    await countContributions(
      { kind: "municipality", code: "25462" },
      "",
      "reports",
    );

    const { sql, params } = query(0);
    expect(sql).toContain(
      '"debate_contributions"."postal_code" in (select unnest(postal_codes) from municipalities where insee_code = $1 or insee_code = (select current_code from municipality_code_history where old_code = $2))',
    );
    expect(sql).not.toContain("plainto_tsquery");
    expect(params).toEqual(["25462", "25462"]);
  });

  it("cherche dans toute la France sans lieu", async () => {
    fake.reply([[8307]]);

    await countContributions(undefined, "médecin", "contributions");

    expect(query(0).params).toEqual(["médecin"]);
  });

  it("garde les comptes rendus, ou toutes les autres contributions", async () => {
    fake.reply([[1]], [[2]]);

    await countContributions(undefined, "", "reports");
    await countContributions(undefined, "", "contributions");

    expect(query(0).sql).toContain(REPORTS);
    expect(query(0).sql).not.toContain(`not ${REPORTS}`);
    expect(query(1).sql).toContain(`not ${REPORTS}`);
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
      { offset: 20, limit: 10 },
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
      meetingDate: null,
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
    expect(list.params.slice(-2)).toEqual([10, 20]);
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
        "2019-02-25",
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
        null,
      ],
    ]);

    const hits = await listContributions(undefined, "", {
      offset: 0,
      limit: 3,
    });

    expect(hits.map(({ meetingDate }) => meetingDate)).toEqual([
      "2019-02-25",
      null,
    ]);
    expect(hits.map(({ themes }) => themes)).toEqual([
      ["ecological_transition", "taxes_and_public_spending"],
      [],
    ]);
    expect(hits.map(({ answers }) => answers)).toEqual([[], []]);
    expect(query(0).params.at(-1)).toBe(3);
  });

  it("filtre par source comme le compte", async () => {
    fake.reply([]);

    await listContributions(undefined, "", {
      source: "reports",
      offset: 50,
      limit: 50,
    });

    expect(query(0).sql).toContain(REPORTS);
    expect(query(0).params.slice(-2)).toEqual([50, 50]);
  });

  it("ne lit pas les réponses d'une page vide", async () => {
    fake.reply([]);

    await expect(
      listContributions(undefined, "x", { offset: 990, limit: 10 }),
    ).resolves.toEqual([]);
    expect(fake.queries).toHaveLength(1);
  });
});
