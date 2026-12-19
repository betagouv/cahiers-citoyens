import { type NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  parseAdminAccess,
  readSession,
} from "@/lib/admin/admin-auth";
import { notebookExists, notebookIdFromPath } from "@/lib/notebooks";

// `/admin` et ses routes : ouvertes sans `PROCONNECT_*`, sinon réservées à
// une session ProConnect d'une adresse autorisée. Une page demandée sans
// session part se connecter ; une action (POST) ou une image répond 401.
function guardAdmin(request: NextRequest): NextResponse {
  const access = parseAdminAccess(process.env);
  if (access.mode === "open") return NextResponse.next();
  if (access.mode === "misconfigured") {
    console.error(
      JSON.stringify({ event: "admin.misconfigured", missing: access.missing }),
    );
    return new NextResponse("Administration mal configurée", { status: 503 });
  }
  const session = readSession(
    access.config,
    request.cookies.get(SESSION_COOKIE)?.value,
    Date.now(),
  );
  if (session !== undefined) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  if (request.method !== "GET" || pathname.startsWith("/admin/pages/")) {
    return new NextResponse("Connexion requise", { status: 401 });
  }
  const login = new URL("/auth/proconnect/connexion", request.url);
  login.searchParams.set("retour", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

// Avec Cache Components, le build précalcule l'enveloppe statique de
// `/notebooks/[id]` (gabarit, en-tête) et le serveur l'envoie dès la requête :
// le statut 200 part avant que la page ne lise la base, et le `notFound()` de
// la page ne peut plus le changer. L'existence du cahier se vérifie donc ici,
// avant tout rendu. Un id inconnu est réécrit vers la page 404 de
// l'application, servie avec le statut 404.
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/admin")) {
    return guardAdmin(request);
  }
  const id = notebookIdFromPath(request.nextUrl.pathname);
  if (id === undefined || (await notebookExists(id)))
    return NextResponse.next();
  return NextResponse.rewrite(new URL("/_not-found", request.url));
}

export const config = {
  matcher: ["/notebooks/:id", "/admin", "/admin/:path*"],
};
