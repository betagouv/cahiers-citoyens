import { parseAdminAccess } from "@/lib/admin/admin-auth";
import { getAdminAuth } from "@/lib/admin/auth";

// Les échanges de la page de connexion avec Better Auth. Sans comptes
// configurés, la route n'existe pas.
async function handle(request: Request): Promise<Response> {
  const access = parseAdminAccess(process.env);
  if (access.mode !== "accounts") {
    return new Response("Introuvable", { status: 404 });
  }
  return getAdminAuth(access.config).handler(request);
}

export { handle as GET, handle as POST };
