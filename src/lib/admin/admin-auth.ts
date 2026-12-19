import { createHmac, timingSafeEqual } from "node:crypto";

// La connexion à la page admin. Sans aucune variable `PROCONNECT_*`, la page
// reste ouverte ; dès qu'une est posée, il les faut toutes, sinon la page se
// ferme plutôt que de s'ouvrir par erreur.
export interface ProConnectConfig {
  issuer: string;
  clientId: string;
  clientSecret: string;
  // Signe les cookies de session : 32 caractères au moins.
  sessionSecret: string;
  // Adresses autorisées, en minuscules.
  allowedEmails: ReadonlySet<string>;
}

export type AdminAccess =
  | { mode: "open" }
  | { mode: "proconnect"; config: ProConnectConfig }
  | { mode: "misconfigured"; missing: string[] };

const VARIABLES = [
  "PROCONNECT_ISSUER",
  "PROCONNECT_CLIENT_ID",
  "PROCONNECT_CLIENT_SECRET",
  "ADMIN_SESSION_SECRET",
  "ADMIN_EMAILS",
] as const;

const MIN_SECRET_LENGTH = 32;

function parseEmails(value: string): Set<string> {
  return new Set(
    value
      .split(/[\s,;]+/)
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email !== ""),
  );
}

export function parseAdminAccess(
  env: Record<string, string | undefined>,
): AdminAccess {
  const values = VARIABLES.map(
    (name) => [name, env[name]?.trim() ?? ""] as const,
  );
  if (values.every(([, value]) => value === "")) return { mode: "open" };
  const read = Object.fromEntries(values);
  const missing = values
    .filter(([name, value]) =>
      name === "ADMIN_SESSION_SECRET"
        ? value.length < MIN_SECRET_LENGTH
        : value === "",
    )
    .map(([name]) => name);
  const allowedEmails = parseEmails(read.ADMIN_EMAILS);
  if (allowedEmails.size === 0 && !missing.includes("ADMIN_EMAILS")) {
    missing.push("ADMIN_EMAILS");
  }
  if (missing.length > 0) return { mode: "misconfigured", missing };
  return {
    mode: "proconnect",
    config: {
      issuer: read.PROCONNECT_ISSUER,
      clientId: read.PROCONNECT_CLIENT_ID,
      clientSecret: read.PROCONNECT_CLIENT_SECRET,
      sessionSecret: read.ADMIN_SESSION_SECRET,
      allowedEmails,
    },
  };
}

// Un jeton `<données en base64url>.<HMAC-SHA256>` : le serveur relit ce
// qu'il a écrit, sans base. `purpose` empêche de servir le cookie de
// connexion en cours comme cookie de session, et l'inverse.
export function sealToken(
  secret: string,
  purpose: string,
  payload: object,
): string {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${sign(secret, purpose, data)}`;
}

function sign(secret: string, purpose: string, data: string): string {
  return createHmac("sha256", secret)
    .update(`${purpose}.${data}`)
    .digest("base64url");
}

// Le contenu d'un jeton intact, sinon `undefined`.
export function openToken(
  secret: string,
  purpose: string,
  token: string | undefined,
): unknown {
  const [data, signature, extra] = token?.split(".") ?? [];
  if (data === undefined || signature === undefined || extra !== undefined) {
    return undefined;
  }
  const expected = Buffer.from(sign(secret, purpose, data));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return undefined;
  }
  try {
    const payload: unknown = JSON.parse(
      Buffer.from(data, "base64url").toString(),
    );
    return payload;
  } catch {
    return undefined;
  }
}

export const SESSION_COOKIE = "admin_session";
export const LOGIN_COOKIE = "admin_login";
export const SESSION_HOURS = 8;

export interface AdminSession {
  email: string;
  // Pour la déconnexion chez ProConnect.
  idToken: string;
  // Millisecondes depuis l'époque.
  expiresAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// La session du cookie, si elle est intacte, pas expirée, et d'une adresse
// toujours autorisée : retirer une adresse d'`ADMIN_EMAILS` coupe l'accès.
export function readSession(
  config: ProConnectConfig,
  cookie: string | undefined,
  now: number,
): AdminSession | undefined {
  const payload = openToken(config.sessionSecret, SESSION_COOKIE, cookie);
  if (!isRecord(payload)) return undefined;
  const { email, idToken, expiresAt } = payload;
  if (
    typeof email !== "string" ||
    typeof idToken !== "string" ||
    typeof expiresAt !== "number" ||
    expiresAt <= now ||
    !config.allowedEmails.has(email)
  ) {
    return undefined;
  }
  return { email, idToken, expiresAt };
}

// Une adresse de retour interne à l'admin, jamais une autre origine.
export function safeReturnPath(value: string | null | undefined): string {
  if (value === null || value === undefined) return "/admin";
  return value === "/admin" || /^\/admin[/?#]/.test(value) ? value : "/admin";
}
