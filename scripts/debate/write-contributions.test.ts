import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../src/db/client";
import type { ParsedContribution } from "../../src/debate/parsed-contribution";
import { writeContributions, writeForm } from "./write-contributions";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../src/test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

beforeEach(() => {
  fake.reset();
});

function statements(): string[] {
  return fake.queries.map(({ sql }) => sql.split(" ").slice(0, 3).join(" "));
}

const db = createDatabase("postgres://test/app");

const contribution: ParsedContribution = {
  id: "contribution-fictive",
  formId: "la-transition-ecologique",
  reference: "3-1",
  title: null,
  authorId: null,
  authorType: "citizen",
  postalCode: "25300",
  departmentCode: "25",
  createdAt: "2019-02-14 10:00:00",
  publishedAt: null,
  updatedAt: null,
  answers: [
    { questionId: "q-ouverte", text: "Le médecin part.", choices: [] },
    { questionId: "q-fermee", text: null, choices: ["Oui"] },
  ],
  meetingReport: null,
};

describe("writeForm", () => {
  const form = {
    id: "la-transition-ecologique",
    kind: "online_contribution",
    theme: "ecological_transition",
    title: "La transition écologique",
  } as const;

  it("écrit le formulaire puis ses questions, mis à jour s'ils existent", async () => {
    await writeForm(db, form, [
      { id: "q-ouverte", formId: form.id, position: 1, title: "Q ?" },
    ]);
    expect(statements()).toEqual([
      "begin",
      'insert into "debate_forms"',
      'insert into "debate_questions"',
      "commit",
    ]);
    expect(fake.queries[1].sql).toContain("on conflict");
    expect(fake.queries[2].sql).toContain('"title" = excluded.title');
  });

  it("n'écrit aucune question pour un formulaire sans question", async () => {
    await writeForm(db, form, []);
    expect(statements()).toEqual([
      "begin",
      'insert into "debate_forms"',
      "commit",
    ]);
  });
});

describe("writeContributions", () => {
  it("n'ouvre pas de transaction pour un lot vide", async () => {
    await writeContributions(db, []);
    expect(fake.queries).toEqual([]);
  });

  it("écrit contributions et réponses, sans toucher aux existantes", async () => {
    await writeContributions(db, [contribution]);
    expect(statements()).toEqual([
      "begin",
      'insert into "debate_contributions"',
      'insert into "debate_answers"',
      "commit",
    ]);
    const [, insert, answers] = fake.queries;
    expect(insert.sql).toContain("at time zone 'Europe/Paris'");
    expect(insert.sql).toContain("to_tsvector('simple', $");
    expect(insert.sql).toContain("to_tsvector('french_folded', $");
    expect(insert.params).toContain("Le médecin part.");
    expect(insert.sql).toContain("on conflict do nothing");
    expect(answers.sql).toContain("on conflict do nothing");
  });

  it("écrit le compte rendu d'une réunion, sans mots ni dates vides", async () => {
    await writeContributions(db, [
      {
        ...contribution,
        updatedAt: "2019-02-15 10:00:00",
        answers: [],
        meetingReport: {
          authorRole: "organizer",
          participantCount: 20,
          meetingDate: "2019-03-07",
          themes: ["ecological_transition"],
          municipalityName: null,
          eventUrl: null,
          photos: null,
          video: null,
          documents: null,
        },
      },
    ]);
    expect(statements()).toEqual([
      "begin",
      'insert into "debate_contributions"',
      'insert into "debate_meeting_reports"',
      "commit",
    ]);
    expect(fake.queries[1].sql).not.toContain("to_tsvector");
  });
});
