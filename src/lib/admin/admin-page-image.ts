import { and, eq } from "drizzle-orm";
import type { Database } from "../../db/client";
import { pages } from "../../db/schema";
import type { PageImage } from "../page-image";

const PAGE_NUMBER = /^[1-9]\d{0,8}$/;

// L'image de la page telle qu'en base, masquée ou non, pour juger un
// signalement. Rien pour un numéro de page mal formé.
export async function getAdminPageImage(
  db: Database,
  notebookId: string,
  page: string,
): Promise<PageImage | undefined> {
  if (!PAGE_NUMBER.test(page)) return undefined;
  const [row] = await db
    .select({ key: pages.imageKey, contentType: pages.imageContentType })
    .from(pages)
    .where(
      and(eq(pages.notebookId, notebookId), eq(pages.number, Number(page))),
    );
  return row;
}
