import { count, isNotNull, isNull, and } from "drizzle-orm";
import { cacheLife } from "next/cache";
import { getDatabase } from "@/db/client";
import { debateContributions } from "@/db/schema";

// Contributions du Grand Débat par code de département.
export type DebateCounts = Readonly<Record<string, number>>;

// Le nombre de contributions visibles de chaque département. L'export du
// Grand Débat ne change plus : le cache se recalcule au plus une fois par heure,
// pour qu'une contribution masquée finisse par sortir du compte.
export async function countDebateByDepartment(): Promise<DebateCounts> {
  "use cache";
  cacheLife("hours");
  const rows = await getDatabase()
    .select({
      code: debateContributions.departmentCode,
      total: count(),
    })
    .from(debateContributions)
    .where(
      and(
        isNull(debateContributions.hiddenAt),
        isNotNull(debateContributions.departmentCode),
      ),
    )
    .groupBy(debateContributions.departmentCode);
  return Object.fromEntries(
    rows.flatMap(({ code, total }) => (code === null ? [] : [[code, total]])),
  );
}
