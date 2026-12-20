import { sql } from "drizzle-orm";
import { getSearchDatabase } from "@/db/client";

// Un code postal que plusieurs communes partagent, et leurs noms par ordre
// alphabétique.
export interface SharedPostalCode {
  postalCode: string;
  municipalities: string[];
}

// Parmi `postalCodes`, ceux de plusieurs communes : une contribution qui ne
// porte que l'un d'eux ne dit pas de quelle commune elle vient.
export async function findSharedPostalCodes(
  postalCodes: readonly string[],
): Promise<SharedPostalCode[]> {
  if (postalCodes.length === 0) return [];
  const list = sql.join(
    postalCodes.map((code) => sql`${code}`),
    sql`, `,
  );
  const rows = await getSearchDatabase().execute<{
    postal_code: string;
    municipalities: string[];
  }>(sql`
    select code as postal_code, array_agg(name order by name) as municipalities
    from municipalities, unnest(postal_codes) as code
    where code in (${list})
    group by code
    having count(*) > 1`);
  return rows.map((row) => ({
    postalCode: row.postal_code,
    municipalities: row.municipalities,
  }));
}
