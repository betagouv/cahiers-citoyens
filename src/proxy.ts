import { type NextRequest, NextResponse } from "next/server";
import {
  SIGN_IN_PATH,
  TWO_FACTOR_PATH,
  parseAdminAccess,
} from "@/lib/admin/admin-auth";
import { readAdminSession } from "@/lib/admin/admin-session";
import { getAdminAuth } from "@/lib/admin/auth";
import { notebookExists, notebookIdFromPath } from "@/lib/notebooks";

// `/admin` et ses routes : ouvertes sans `BETTER_AUTH_*`, sinon réservées à
// un compte connecté avec sa double authentification. Une page demandée sans
// session part se connecter, ou activer la double authentification au premier
// passage ; une action (POST) ou une image répond 401. Les pages de connexion
// restent ouvertes : elles mènent elles-mêmes où il faut.
async function guardAdmin(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const access = parseAdminAccess(process.env);
  if (access.mode === "open") return NextResponse.next();
  if (access.mode === "misconfigured") {
    console.error(
      JSON.stringify({ event: "admin.misconfigured", missing: access.missing }),
    );
    return new NextResponse("Administration mal configurée", { status: 503 });
  }
  if (pathname === SIGN_IN_PATH || pathname.startsWith(`${SIGN_IN_PATH}/`)) {
    return NextResponse.next();
  }
  const session = await readAdminSession(
    getAdminAuth(access.config),
    request.headers,
  );
  if (session.status === "signed-in") return NextResponse.next();
  if (request.method !== "GET" || pathname.startsWith("/admin/pages/")) {
    return new NextResponse("Connexion requise", { status: 401 });
  }
  const next = new URL(
    session.status === "signed-out" ? SIGN_IN_PATH : TWO_FACTOR_PATH,
    access.config.baseUrl,
  );
  next.searchParams.set("retour", `${pathname}${search}`);
  return NextResponse.redirect(next);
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
