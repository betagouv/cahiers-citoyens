import { connection } from "next/server";
import {
  listOnlineMunicipalities,
  municipalitiesCsv,
} from "@/lib/online-municipalities";

// Le lien « Télécharger la liste (CSV) » de la page Publication : toutes les
// communes en ligne, dans l'ordre du tableau.
export async function GET() {
  await connection();
  try {
    const csv = municipalitiesCsv(await listOnlineMunicipalities());
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="communes-cahiers-en-ligne.csv"',
      },
    });
  } catch (error) {
    console.error("Publication : CSV des communes illisible", error);
    return new Response("Liste momentanément indisponible", { status: 503 });
  }
}
