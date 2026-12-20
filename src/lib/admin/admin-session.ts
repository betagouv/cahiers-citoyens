import type { AdminAuth } from "./auth";

// Où en est la personne : pas connectée, connectée mais sans double
// authentification activée (premier passage), ou connectée pour de bon.
export type AdminSession =
  | { status: "signed-out" }
  | { status: "needs-two-factor"; email: string }
  | { status: "signed-in"; email: string };

export async function readAdminSession(
  auth: AdminAuth,
  headers: Headers,
): Promise<AdminSession> {
  const session = await auth.api.getSession({ headers });
  if (session === null) return { status: "signed-out" };
  const { email, twoFactorEnabled } = session.user;
  return twoFactorEnabled === true
    ? { status: "signed-in", email }
    : { status: "needs-two-factor", email };
}
