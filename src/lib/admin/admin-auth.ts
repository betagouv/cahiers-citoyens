// La connexion à la page admin. Sans aucune variable `BETTER_AUTH_*`, la page
// reste ouverte ; dès qu'une est posée, il les faut toutes, sinon la page se
// ferme plutôt que de s'ouvrir par erreur.
export interface AdminAuthConfig {
  // Signe les cookies et chiffre les secrets TOTP : 32 caractères au moins.
  secret: string;
  // L'adresse publique du site : Better Auth n'accepte que les requêtes qui
  // en viennent.
  baseUrl: string;
}

export type AdminAccess =
  | { mode: "open" }
  | { mode: "accounts"; config: AdminAuthConfig }
  | { mode: "misconfigured"; missing: string[] };

const MIN_SECRET_LENGTH = 32;

function isWebUrl(value: string): boolean {
  return URL.canParse(value) && /^https?:$/.test(new URL(value).protocol);
}

export function parseAdminAccess(
  env: Record<string, string | undefined>,
): AdminAccess {
  const secret = env.BETTER_AUTH_SECRET?.trim() ?? "";
  const baseUrl = env.BETTER_AUTH_URL?.trim() ?? "";
  if (secret === "" && baseUrl === "") return { mode: "open" };
  const missing = [
    ...(secret.length < MIN_SECRET_LENGTH ? ["BETTER_AUTH_SECRET"] : []),
    ...(isWebUrl(baseUrl) ? [] : ["BETTER_AUTH_URL"]),
  ];
  if (missing.length > 0) return { mode: "misconfigured", missing };
  return { mode: "accounts", config: { secret, baseUrl } };
}

export const SIGN_IN_PATH = "/admin/connexion";
export const TWO_FACTOR_PATH = "/admin/connexion/double-authentification";

// Une adresse de retour interne à l'admin, jamais une autre origine.
export function safeReturnPath(value: string | null | undefined): string {
  if (value === null || value === undefined) return "/admin";
  return value === "/admin" || /^\/admin[/?#]/.test(value) ? value : "/admin";
}
