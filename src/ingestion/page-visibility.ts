import { and, eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { notebooks, pages } from "../db/schema";
import { refreshSearchCounts } from "./search-counts";

export const HIDE_PAGE_RESULTS = [
  "hidden",
  "already-hidden",
  "not-found",
] as const;
export const SHOW_PAGE_RESULTS = [
  "shown",
  "already-visible",
  "not-found",
] as const;

export type HidePageResult = (typeof HIDE_PAGE_RESULTS)[number];
export type ShowPageResult = (typeof SHOW_PAGE_RESULTS)[number];

type VisibilityChange = "changed" | "unchanged" | "not-found";

const HIDE_RESULTS: Record<VisibilityChange, HidePageResult> = {
  changed: "hidden",
  unchanged: "already-hidden",
  "not-found": "not-found",
};

const SHOW_RESULTS: Record<VisibilityChange, ShowPageResult> = {
  changed: "shown",
  unchanged: "already-visible",
  "not-found": "not-found",
};

// Le verrou porte sur la ligne du cahier, comme le retrait et l'application
// d'un dépôt : un dépôt qui remplace les pages attend la fin du masquage, et
// relit `hidden_at` après lui.
async function setHiddenAt(
  db: Database,
  notebookId: string,
  page: number,
  hiddenAt: Date | null,
): Promise<VisibilityChange> {
  const change = await db.transaction(async (tx) => {
    const target = and(
      eq(pages.notebookId, notebookId),
      eq(pages.number, page),
    );
    const [row] = await tx
      .select({ hiddenAt: pages.hiddenAt })
      .from(pages)
      .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
      .where(and(target, eq(notebooks.status, "published")))
      .for("update", { of: notebooks });
    if (row === undefined) return "not-found";
    if ((row.hiddenAt === null) === (hiddenAt === null)) return "unchanged";
    await tx.update(pages).set({ hiddenAt }).where(target);
    return "changed";
  });
  // Relancé après un arrêt entre le commit et le recalcul, il le refait.
  if (change !== "not-found") await refreshSearchCounts(db);
  return change;
}

// Masque une page d'un cahier publié : elle quitte le site et la recherche,
// le reste du cahier ne bouge pas. Une page déjà masquée garde sa date.
export async function hidePage(
  db: Database,
  notebookId: string,
  page: number,
  now: Date,
): Promise<HidePageResult> {
  return HIDE_RESULTS[await setHiddenAt(db, notebookId, page, now)];
}

export async function showPage(
  db: Database,
  notebookId: string,
  page: number,
): Promise<ShowPageResult> {
  return SHOW_RESULTS[await setHiddenAt(db, notebookId, page, null)];
}
