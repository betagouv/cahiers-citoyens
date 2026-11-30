import { asc, count, eq, sql } from "drizzle-orm";
import { cacheLife } from "next/cache";
import { getDatabase } from "../db/client";
import { departments, notebooks } from "../db/schema";
import type { OnlineDepartment } from "./departments";

// Les départements qui ont au moins un cahier publié, avec leur nom du
// référentiel, leur nombre de cahiers et le mois de leur dernière mise en
// ligne. Les dépôts arrivent par un job dans un autre processus, qui ne peut
// pas invalider ce cache : le profil `minutes` le recalcule en arrière-plan au
// plus une fois par minute.
export async function listOnlineDepartments(): Promise<OnlineDepartment[]> {
  "use cache";
  cacheLife("minutes");
  return getDatabase()
    .select({
      code: departments.code,
      name: departments.name,
      notebookCount: count(notebooks.id),
      lastPublishedMonth: sql<string>`to_char(max(${notebooks.importedAt}) at time zone 'Europe/Paris', 'YYYY-MM')`,
    })
    .from(notebooks)
    .innerJoin(departments, eq(departments.code, notebooks.departmentCode))
    .where(eq(notebooks.status, "published"))
    .groupBy(departments.code, departments.name)
    .orderBy(asc(departments.code));
}

// Le nombre de départements du référentiel : « 34 départements sur 101 ».
export async function countDepartments(): Promise<number> {
  "use cache";
  cacheLife("hours");
  // `count()` sans `group by` renvoie toujours une ligne.
  const [{ total }] = await getDatabase()
    .select({ total: count() })
    .from(departments);
  return total;
}
