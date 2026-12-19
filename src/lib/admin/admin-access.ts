// La page `/admin` n'a pas encore de connexion : elle n'existe que sur un
// serveur lancé avec `ADMIN_PAGE_ENABLED=true`. Ailleurs, elle répond 404 et
// ses actions ne font rien.
export function isAdminEnabled(
  env: Record<string, string | undefined>,
): boolean {
  return env.ADMIN_PAGE_ENABLED === "true";
}
