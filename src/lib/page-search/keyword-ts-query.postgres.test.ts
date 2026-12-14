import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { createDatabase } from "../../db/client";
import { parseKeywordQuery } from "./keyword-query";
import { keywordTsQuery } from "./keyword-ts-query";

// Interroge un vrai Postgres où la migration 0017 a créé `french_folded` et
// `keyword_stem` (aucune table requise) : lancé seulement si
// TEST_DATABASE_URL est défini, par exemple la base locale de développement.
const url = process.env.TEST_DATABASE_URL;

const PAGES = [
  "L'éducation des enfants avant tout.",
  "EDUCATION POPULAIRE",
  "Une education gratuite.",
  "Les personnes âgées sont isolées.",
  "Une personne âgée vit seule.",
  "Mon père est âgé.",
  "Les personnes handicapées attendent.",
  "Des personnes, et des aides âgées de dix ans.",
];

describe.skipIf(url === undefined)("keywordTsQuery (Postgres)", () => {
  const db = createDatabase(url ?? "");
  afterAll(async () => {
    await db.$client.end();
  });

  async function found(keyword: string): Promise<string[]> {
    const query = keywordTsQuery(parseKeywordQuery(keyword));
    const rows = await db.execute<{ text: string }>(sql`
      select text from unnest(array[${sql.join(
        PAGES.map((page) => sql`${page}`),
        sql`, `,
      )}]::text[]) as text
      where to_tsvector('french_folded', text) @@ ${query}`);
    return rows.map(({ text }) => text);
  }

  it("ignore accents et casse (CA-01)", async () => {
    const expected = [PAGES[0], PAGES[1], PAGES[2]];
    await expect(found("éducation")).resolves.toEqual(expected);
    await expect(found("education")).resolves.toEqual(expected);
    await expect(found("EDUCATION")).resolves.toEqual(expected);
  });

  it("rapproche singulier, pluriel, masculin et féminin (CA-02)", async () => {
    await expect(found("âgée")).resolves.toEqual([
      PAGES[3],
      PAGES[4],
      PAGES[5],
      PAGES[7],
    ]);
  });

  it("exige tous les mots hors guillemets, mots vides ignorés (CA-04)", async () => {
    await expect(found("les personnes âgées")).resolves.toEqual([
      PAGES[3],
      PAGES[4],
      PAGES[7],
    ]);
  });

  it("cherche l'expression entre guillemets, mots à la suite (CA-05)", async () => {
    const expected = [PAGES[3], PAGES[4]];
    await expect(found('"personnes âgées"')).resolves.toEqual(expected);
    await expect(found("« personnes âgées »")).resolves.toEqual(expected);
    await expect(found("“personnes âgées")).resolves.toEqual(expected);
  });

  it("garde une saisie faite de mots vides", async () => {
    await expect(found("les")).resolves.toEqual([PAGES[3], PAGES[6]]);
  });

  it("donne à `keyword_stem` la racine que la recherche indexe", async () => {
    const [row] = await db.execute<{ stems: string[]; indexed: string[] }>(sql`
      select
        array[keyword_stem('âgées'), keyword_stem('éducation'), keyword_stem('hôpitaux'), keyword_stem('œuvre')] as stems,
        array(select lexeme from unnest(to_tsvector('french_folded', 'âgées éducation hôpitaux œuvre'))) as indexed`);
    expect(row.stems).toEqual(["age", "educ", "hopital", "oeuvr"]);
    expect([...row.indexed].sort()).toEqual([...row.stems].sort());
    const [stop] = await db.execute<{ stem: string | null }>(
      sql`select keyword_stem('de') as stem`,
    );
    expect(stop.stem).toBeNull();
  });
});
