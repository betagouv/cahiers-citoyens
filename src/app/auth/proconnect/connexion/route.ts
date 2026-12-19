import { type NextRequest, NextResponse } from "next/server";
import { isHttps, publicUrl } from "../public-url";
import {
  LOGIN_COOKIE,
  parseAdminAccess,
  safeReturnPath,
} from "@/lib/admin/admin-auth";
import { LOGIN_MINUTES, startLogin } from "@/lib/admin/proconnect";

// Envoie vers ProConnect, puis revient sur `/auth/proconnect/callback`.
export async function GET(request: NextRequest) {
  const access = parseAdminAccess(process.env);
  if (access.mode !== "proconnect") {
    return NextResponse.redirect(publicUrl(request, "/admin"));
  }
  const { url, cookie } = await startLogin(
    access.config,
    publicUrl(request, "/auth/proconnect/callback").toString(),
    safeReturnPath(request.nextUrl.searchParams.get("retour")),
    Date.now(),
    {},
  );
  const response = NextResponse.redirect(url);
  response.cookies.set(LOGIN_COOKIE, cookie, {
    httpOnly: true,
    secure: isHttps(request),
    sameSite: "lax",
    path: "/auth/proconnect",
    maxAge: LOGIN_MINUTES * 60,
  });
  return response;
}
