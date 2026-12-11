import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { createDatabase } from "../../db/client";
import type { Theme } from "../search/theme";
import { matchesTheme } from "./theme-pages";

// Interroge un vrai Postgres (aucune table requise) : lancé seulement si
// TEST_DATABASE_URL est défini, par exemple la base locale de développement.
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(url === undefined)("matchesTheme (Postgres)", () => {
  const db = createDatabase(url ?? "");
  afterAll(async () => {
    await db.$client.end();
  });

  async function matches(page: string, theme: Theme) {
    const [row] = await db.execute<{ matches: boolean }>(
      sql`select ${matchesTheme(sql`to_tsvector('french', ${page})`, theme)} as matches`,
    );
    return row.matches;
  }

  const health = { include: ["santé", "médecins", "hôpital"], exclude: [] };

  it("trouve une page qui contient un seul des mots, à sa racine près", async () => {
    await expect(matches("Le médecin est parti.", health)).resolves.toBe(true);
    await expect(matches("Les hôpitaux ferment.", health)).resolves.toBe(true);
    await expect(matches("Le car ne passe plus.", health)).resolves.toBe(false);
  });

  it("retire toute la page dès qu'elle contient un mot exclu", async () => {
    const security = {
      include: ["sécurité", "police"],
      exclude: ["gendarmerie", "gendarme", "gendarmes"],
    };

    await expect(
      matches("La sécurité du bourg laisse à désirer.", security),
    ).resolves.toBe(true);
    await expect(
      matches("La sécurité, la police et les gendarmes.", security),
    ).resolves.toBe(false);
    await expect(
      matches("Plus de sécurité, rouvrir la gendarmerie.", security),
    ).resolves.toBe(false);
  });

  it("ne garde rien pour des mots cherchés vides de sens, malgré une exclusion", async () => {
    await expect(
      matches("Le car ne passe plus.", { include: ["le"], exclude: ["car"] }),
    ).resolves.toBe(false);
    await expect(
      matches("Le bus ne passe plus.", { include: ["le"], exclude: ["car"] }),
    ).resolves.toBe(false);
  });

  it("ignore une exclusion vide de sens", async () => {
    await expect(
      matches("Le médecin est parti.", { ...health, exclude: ["le"] }),
    ).resolves.toBe(true);
  });
});
