import { cookies } from "next/headers";
import {
  SESSION_COOKIE,
  parseAdminAccess,
  readSession,
} from "@/lib/admin/admin-auth";
import { ADMIN_HANDLER } from "@/lib/admin/moderate-report";

// Qui agit sur la page admin. Sans ProConnect configuré : `page-admin`.
// `undefined` : personne d'autorisé, ou une configuration incomplète.
export type CurrentAdmin =
  | { mode: "open"; handler: typeof ADMIN_HANDLER }
  | { mode: "proconnect"; handler: string };

export async function currentAdmin(): Promise<CurrentAdmin | undefined> {
  const access = parseAdminAccess(process.env);
  if (access.mode === "open") return { mode: "open", handler: ADMIN_HANDLER };
  if (access.mode === "misconfigured") return undefined;
  const session = readSession(
    access.config,
    (await cookies()).get(SESSION_COOKIE)?.value,
    Date.now(),
  );
  return session && { mode: "proconnect", handler: session.email };
}
