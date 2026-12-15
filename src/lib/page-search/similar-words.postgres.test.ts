import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDatabase } from "@/db/client";
import { findSimilarWords } from "./similar-words";

// Interroge un vrai Postgres migré, en lecture seule : lancé seulement si
// TEST_DATABASE_URL est défini, par exemple la base locale de développement.
// Aucun résultat ne dépend de son contenu.
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(url === undefined)("findSimilarWords (Postgres)", () => {
  beforeAll(() => {
    vi.stubEnv("DATABASE_URL", url);
  });
  afterAll(async () => {
    await getDatabase().$client.end();
  });

  it("ne rend que des mots d'une autre racine, comptés une fois par forme", async () => {
    const rows = await findSimilarWords(["educaton", "retrite"]);

    const forms = rows.map(({ typed, word }) => `${typed} ${word}`);
    expect(new Set(forms).size).toBe(forms.length);
    for (const { typed, typedCount, stem, count } of rows) {
      expect(["educaton", "retrite"]).toContain(typed);
      expect(stem).not.toBe(typed);
      expect(typedCount).toBeGreaterThanOrEqual(0);
      expect(count).toBeGreaterThan(0);
    }
  });

  it("rend au pool des connexions au seuil d'origine", async () => {
    await Promise.all(
      Array.from({ length: 12 }, () => findSimilarWords(["educaton"])),
    );

    const thresholds = await Promise.all(
      Array.from({ length: 12 }, () =>
        getDatabase().execute<{ threshold: number }>(
          sql`select show_limit() as threshold`,
        ),
      ),
    );
    for (const [{ threshold }] of thresholds) {
      expect(threshold).toBeCloseTo(0.3);
    }
  });

  it("a un index de trigrammes partiel sur chaque vue des mots", async () => {
    const rows = await getDatabase().execute<{ definition: string }>(sql`
      select indexdef as definition from pg_indexes
      where indexname in ('word_page_counts_search_word_trgm_idx', 'debate_word_counts_search_word_trgm_idx')`);

    expect(rows).toHaveLength(2);
    for (const { definition } of rows) {
      expect(definition).toMatch(
        /USING gin \(search_word gin_trgm_ops\) WHERE \(scope = 'FR'::text\)/,
      );
    }
  });
});
