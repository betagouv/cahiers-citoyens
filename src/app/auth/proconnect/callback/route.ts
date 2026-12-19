import { type NextRequest, NextResponse } from "next/server";
import { isHttps, publicUrl } from "../public-url";
import {
  LOGIN_COOKIE,
  SESSION_COOKIE,
  SESSION_HOURS,
  parseAdminAccess,
  sealToken,
} from "@/lib/admin/admin-auth";
import { finishLogin } from "@/lib/admin/proconnect";

function refused(request: NextRequest, reason: string): NextResponse {
  return NextResponse.redirect(
    publicUrl(request, `/auth/proconnect/refus?motif=${reason}`),
  );
}

export async function GET(request: NextRequest) {
  const access = parseAdminAccess(process.env);
  if (access.mode !== "proconnect") {
    return NextResponse.redirect(publicUrl(request, "/admin"));
  }
  let outcome;
  try {
    outcome = await finishLogin(
      access.config,
      // `openid-client` en tire le `redirect_uri` de l'échange : le même
      // qu'à l'aller.
      publicUrl(
        request,
        `${request.nextUrl.pathname}${request.nextUrl.search}`,
      ),
      request.cookies.get(LOGIN_COOKIE)?.value,
      Date.now(),
      {},
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin.login-failed",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return refused(request, "erreur");
  }
  if (outcome.status !== "signed-in") {
    if (outcome.status === "refused") {
      console.error(
        JSON.stringify({ event: "admin.login-refused", email: outcome.email }),
      );
    }
    return refused(
      request,
      outcome.status === "refused" ? "adresse" : "erreur",
    );
  }
  const response = NextResponse.redirect(publicUrl(request, outcome.returnTo));
  response.cookies.delete({ name: LOGIN_COOKIE, path: "/auth/proconnect" });
  response.cookies.set(
    SESSION_COOKIE,
    sealToken(access.config.sessionSecret, SESSION_COOKIE, outcome.session),
    {
      httpOnly: true,
      secure: isHttps(request),
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_HOURS * 3600,
    },
  );
  return response;
}
