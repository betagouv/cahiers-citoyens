import { type NextRequest, NextResponse } from "next/server";
import { publicUrl } from "../public-url";
import {
  SESSION_COOKIE,
  parseAdminAccess,
  readSession,
} from "@/lib/admin/admin-auth";
import { logoutUrl } from "@/lib/admin/proconnect";

// Ferme la session du site, puis celle de ProConnect, qui renvoie à
// l'accueil.
export async function GET(request: NextRequest) {
  const access = parseAdminAccess(process.env);
  const home = publicUrl(request, "/");
  const session =
    access.mode === "proconnect"
      ? readSession(
          access.config,
          request.cookies.get(SESSION_COOKIE)?.value,
          Date.now(),
        )
      : undefined;
  let target = home;
  if (access.mode === "proconnect" && session !== undefined) {
    try {
      target = await logoutUrl(
        access.config,
        session.idToken,
        home.toString(),
        {},
      );
    } catch {
      target = home;
    }
  }
  const response = NextResponse.redirect(target);
  response.cookies.delete({ name: SESSION_COOKIE, path: "/" });
  return response;
}
