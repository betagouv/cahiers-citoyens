import { createHmac } from "node:crypto";
import { memoryAdapter } from "better-auth/adapters/memory";
import { addAccount } from "@/lib/admin/admin-accounts";
import { createAdminAuth } from "@/lib/admin/auth";

export const BASE_URL = "https://cahiers.test";
export const SECRET = "s".repeat(32);

// Un Better Auth complet, sur une base en mémoire.
export function memoryAuth() {
  return createAdminAuth(
    { secret: SECRET, baseUrl: BASE_URL },
    memoryAdapter({
      authUsers: [],
      authSessions: [],
      authAccounts: [],
      authVerifications: [],
      authTwoFactors: [],
      authRateLimits: [],
    }),
  );
}

// Le code qu'afficherait l'application d'authentification (RFC 6238).
export function totpCode(uri: string, now = Date.now()): string {
  const secret = String(new URL(uri).searchParams.get("secret"));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const digest = createHmac("sha1", base32(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0xf;
  return String(
    (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000,
  ).padStart(6, "0");
}

function base32(value: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...value.replace(/=+$/, "")]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, "0"))
    .join("");
  return Buffer.from(
    Array.from({ length: Math.floor(bits.length / 8) }, (_, index) =>
      parseInt(bits.slice(index * 8, index * 8 + 8), 2),
    ),
  );
}

export const EMAIL = "camille@exemple.gouv.fr";

// Les cookies d'un navigateur : ceux reçus remplacent les précédents, ceux
// expirés disparaissent.
export function cookiesAfter(response: Response, previous = ""): string {
  const jar = new Map(
    previous
      .split("; ")
      .filter((pair) => pair !== "")
      .map((pair) => split(pair)),
  );
  for (const line of response.headers.getSetCookie()) {
    const [name, value] = split(line.slice(0, line.indexOf(";")));
    jar.set(name, value);
    if (/Max-Age=0/i.test(line)) jar.delete(name);
  }
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

function split(pair: string): [string, string] {
  const equals = pair.indexOf("=");
  return [pair.slice(0, equals), pair.slice(equals + 1)];
}

type Auth = ReturnType<typeof memoryAuth>;

// Une requête du navigateur à `/api/auth`, depuis le site.
export function callAuth(
  auth: Auth,
  path: string,
  body: object,
  cookie = "",
): Promise<Response> {
  return auth.handler(
    new Request(`${BASE_URL}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: BASE_URL,
        cookie,
      },
      body: JSON.stringify(body),
    }),
  );
}

// Les cookies d'un nouveau compte connecté, avec ou sans double
// authentification activée.
export async function signedInCookie(
  auth: Auth,
  twoFactorEnabled: boolean,
  email = `${crypto.randomUUID()}@exemple.gouv.fr`,
): Promise<string> {
  const created = await addAccount(auth, email);
  const response = await callAuth(auth, "/sign-in/email", {
    email,
    password: String(Reflect.get(created, "password")),
  });
  const context = await auth.$context;
  await context.internalAdapter.updateUserByEmail(email, { twoFactorEnabled });
  return cookiesAfter(response);
}
