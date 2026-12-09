import { and, eq, isNotNull, sql } from "drizzle-orm";
import type { Transaction } from "../db/client";
import {
  chunks,
  lines,
  notebookVersions,
  notebooks,
  pages,
} from "../db/schema";
import { batches } from "./batches";
import { type PreviousPage, keepHiddenPages } from "./hidden-pages";
import { notebookRows } from "./notebook-rows";
import type { WriteChange } from "./plan";

function readHiddenPages(tx: Transaction, id: string): Promise<PreviousPage[]> {
  return tx
    .select({
      number: pages.number,
      text: pages.text,
      hiddenAt: pages.hiddenAt,
    })
    .from(pages)
    .where(and(eq(pages.notebookId, id), isNotNull(pages.hiddenAt)));
}

// Écrit la nouvelle version d'un cahier dans la transaction du dépôt. La
// version doit exister avant que `notebooks.online_version` la désigne (clé
// étrangère) : la ligne du cahier est créée d'abord si besoin, puis mise à
// jour. Supprimer les pages supprime leurs lignes et leurs chunks ; les
// chunks sans page viennent de l’ancien `scripts/load.ts`. Les pages masquées
// de la version remplacée le restent si leur texte n'a pas changé
// (`keepHiddenPages`) ; renvoie les numéros de celles remises en ligne.
export async function writeNotebookVersion(
  tx: Transaction,
  change: WriteChange,
  deliveryId: number,
): Promise<number[]> {
  const id = change.verified.notebook.id;
  const rows = notebookRows(change, deliveryId);
  await tx.insert(notebooks).values({ id }).onConflictDoNothing();
  await tx.insert(notebookVersions).values(rows.version);
  await tx
    .update(notebooks)
    .set({ ...rows.notebook, importedAt: sql`now()` })
    .where(eq(notebooks.id, id));
  const kept = keepHiddenPages(await readHiddenPages(tx, id), rows.pages);
  await tx.delete(chunks).where(eq(chunks.notebookId, id));
  await tx.delete(pages).where(eq(pages.notebookId, id));
  for (const batch of batches(kept.pages)) {
    await tx.insert(pages).values(batch);
  }
  for (const batch of batches(rows.lines)) {
    await tx.insert(lines).values(batch);
  }
  for (const batch of batches(rows.chunks)) {
    await tx.insert(chunks).values(batch);
  }
  return kept.unhidden;
}
