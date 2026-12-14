import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseImportDebateOptions, runImportDebate } from "./run-import-debate";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../src/test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

const env = { DATABASE_URL: "postgres://test/app" };

const ONLINE_HEADER =
  '"id","reference","title","createdAt","publishedAt","updatedAt","trashed","trashedStatus","authorId","authorType","authorZipCode","QUXVlc3Rpb246MTY5 - Question fictive ?"';

const REPORT_HEADER = [
  "Création",
  "Dernière modification",
  "Anonyme",
  "Brouillon",
  "Titre",
  "Etiez vous",
  "Combien de participants etaient presents",
  "La reunion est elle referencee sur la plateforme",
  "Renseignez le lien de votre reunion sur la plateforme",
  "Indiquez le lieu et la date de votre reunion",
  "Sur quel s theme s votre reunion a t elle porte",
  "Comment la reunion sest elle passee",
  "Quels ont ete les constats ou les diagnostics exprimes sur les themes du debat",
  "Quelles sont les propositions qui ont emerge des discussions",
  "Des avis divers voire opposes se sont ils exprimes",
  "Supports",
  "Photographies",
  "Video",
  "Documents",
  "Code postal",
  "Code département",
  "Département",
  "Région",
  "Ville",
  "Motif de modération",
].join(",");

function onlineRow(id: string, trashed: string): string {
  return `"${id}","1-1","Titre","2019-02-14 10:00:00","2019-02-14 10:00:00","","${trashed}","","auteur","Citoyen / Citoyenne","25300","Une réponse."`;
}

const REPORT_ROW = `2019-02-13 17:28:24,2019-02-13 17:28:24,Non,Non,Réunion,organisateur de la réunion,20,Non,,07/03/2019,Transition écologique,,,Une proposition.,,,,,,25300,25,Doubs,Bourgogne-Franche-Comté,Commune-Fictive,`;

let directory: string;

beforeEach(async () => {
  fake.reset();
  directory = await mkdtemp(join(tmpdir(), "import-debate-"));
  for (const id of [
    "democratie-et-citoyennete",
    "la-fiscalite-et-les-depenses-publiques",
    "la-transition-ecologique",
  ]) {
    await writeFile(join(directory, `${id}.csv`), `${ONLINE_HEADER}\n`);
  }
  await writeFile(
    join(directory, "organisation-de-letat-et-des-services-publics.csv"),
    [ONLINE_HEADER, onlineRow("c1", "false"), onlineRow("c2", "true")].join(
      "\n",
    ),
  );
  await writeFile(
    join(directory, "cr-ril.csv"),
    `${REPORT_HEADER}\n${REPORT_ROW}\n`,
  );
});

afterEach(async () => {
  await rm(directory, { recursive: true });
});

describe("parseImportDebateOptions", () => {
  it("lit le dossier et l'adresse de la base", () => {
    expect(parseImportDebateOptions(["/export"], env)).toEqual({
      databaseUrl: "postgres://test/app",
      directory: "/export",
    });
  });

  it("exige un seul dossier", () => {
    expect(() => parseImportDebateOptions([], env)).toThrow(
      "usage : import-debate <dossier de l'export>",
    );
  });
});

describe("runImportDebate", () => {
  it("importe chaque fichier et résume ce qu'il a écrit et écarté", async () => {
    fake.reply([["25"]]);
    const log = vi.fn<(message: string) => void>();

    await runImportDebate([directory], env, log);

    expect(log.mock.calls.map(([message]) => message)).toEqual([
      "democratie-et-citoyennete : 0 importées, 0 écartées",
      "la-fiscalite-et-les-depenses-publiques : 0 importées, 0 écartées",
      "la-transition-ecologique : 0 importées, 0 écartées",
      "organisation-de-letat-et-des-services-publics : 1 importées, 1 écartées",
      "cr-ril : 1 importées, 0 écartées",
      "Comptes des mots recalculés",
    ]);
    const inserts = fake.queries
      .map(({ sql }) => /^insert into "(\w+)"/.exec(sql)?.[1])
      .filter((table) => table !== undefined);
    expect(inserts.filter((table) => table === "debate_forms")).toHaveLength(5);
    expect(inserts.slice(-7)).toEqual([
      "debate_contributions",
      "debate_answers",
      "debate_forms",
      "debate_questions",
      "debate_contributions",
      "debate_answers",
      "debate_meeting_reports",
    ]);
    expect(fake.queries.slice(-3).map(({ sql }) => sql)).toEqual([
      "refresh materialized view debate_word_counts",
      "refresh materialized view debate_stem_counts",
      "refresh materialized view place_contribution_counts",
    ]);
    expect(fake.ended).toBe(true);
  });

  it("écrit par lots de 1 000 contributions", async () => {
    const rows = Array.from({ length: 1001 }, (_, index) =>
      onlineRow(`c${index}`, "false"),
    );
    await writeFile(
      join(directory, "democratie-et-citoyennete.csv"),
      [ONLINE_HEADER, ...rows].join("\n"),
    );
    fake.reply([["25"]]);

    await runImportDebate([directory], env, vi.fn());

    const batches = fake.queries.filter(({ sql }) =>
      sql.startsWith('insert into "debate_contributions"'),
    );
    expect(batches).toHaveLength(4);
  });

  it("refuse de commencer sans référentiel géographique", async () => {
    await expect(runImportDebate([directory], env, vi.fn())).rejects.toThrow(
      "departments est vide : lancer d'abord db:seed",
    );
    expect(fake.ended).toBe(true);
  });
});
