import { type NextRequest, NextResponse } from "next/server";
import { isAdminEnabled } from "@/lib/admin/admin-access";
import { notebookExists, notebookIdFromPath } from "@/lib/notebooks";

function notFound(request: NextRequest) {
  return NextResponse.rewrite(new URL("/_not-found", request.url));
}

// Avec Cache Components, le build précalcule l'enveloppe statique de
// `/notebooks/[id]` (gabarit, en-tête) et le serveur l'envoie dès la requête :
// le statut 200 part avant que la page ne lise la base, et le `notFound()` de
// la page ne peut plus le changer. L'existence du cahier se vérifie donc ici,
// avant tout rendu. Un id inconnu est réécrit vers la page 404 de
// l'application, servie avec le statut 404. De même pour `/admin` sur un
// serveur où elle est fermée.
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/admin")) {
    return isAdminEnabled(process.env)
      ? NextResponse.next()
      : notFound(request);
  }
  const id = notebookIdFromPath(request.nextUrl.pathname);
  if (id === undefined || (await notebookExists(id)))
    return NextResponse.next();
  return notFound(request);
}

export const config = {
  matcher: ["/notebooks/:id", "/admin", "/admin/:path*"],
};
