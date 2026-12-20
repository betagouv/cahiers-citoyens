import { headers } from "next/headers";
import { parseAdminAccess } from "@/lib/admin/admin-auth";
import { readAdminSession } from "@/lib/admin/admin-session";
import { getAdminAuth } from "@/lib/admin/auth";
import { ADMIN_HANDLER } from "@/lib/admin/moderate-report";

// Qui agit sur la page admin. Sans comptes configurés : `page-admin`.
// `undefined` : personne de connecté avec la double authentification, ou une
// configuration incomplète.
export type CurrentAdmin =
  | { mode: "open"; handler: typeof ADMIN_HANDLER }
  | { mode: "accounts"; handler: string };

export async function currentAdmin(): Promise<CurrentAdmin | undefined> {
  const access = parseAdminAccess(process.env);
  if (access.mode === "open") return { mode: "open", handler: ADMIN_HANDLER };
  if (access.mode === "misconfigured") return undefined;
  const session = await readAdminSession(
    getAdminAuth(access.config),
    await headers(),
  );
  return session.status === "signed-in"
    ? { mode: "accounts", handler: session.email }
    : undefined;
}
