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
      sql`select ${matchesTheme(sql`to_tsvector('simple', ${page})`, theme)} as matches`,
    );
    return row.matches;
  }

  const health = {
    include: ["santé", "médecin", "médecins", "traitement", "hôpitaux"],
    exclude: [],
  };

  it("trouve une page qui contient un des mots, tel qu'écrit", async () => {
    await expect(matches("Le médecin est parti.", health)).resolves.toBe(true);
    await expect(matches("Les hôpitaux ferment.", health)).resolves.toBe(true);
    await expect(matches("Le car ne passe plus.", health)).resolves.toBe(false);
  });

  it("ne confond pas deux mots de même racine française", async () => {
    await expect(
      matches("Refuser les traités de libre-échange.", health),
    ).resolves.toBe(false);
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

  it("écarte aussi les mots qui commencent par un mot exclu", async () => {
    const security = { include: ["sécurité"], exclude: ["gendarme"] };

    await expect(
      matches("La sécurité, garder les gendarmeries.", security),
    ).resolves.toBe(false);
    await expect(
      matches("La sécurité, et le garde champêtre.", {
        include: ["sécurité"],
        exclude: ["ordre public"],
      }),
    ).resolves.toBe(true);
  });
});
