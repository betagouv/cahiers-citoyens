import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  type ProConnectConfig,
  SESSION_COOKIE,
  openToken,
  parseAdminAccess,
  readSession,
  safeReturnPath,
  sealToken,
} from "./admin-auth";

const SECRET = "s".repeat(32);
const ENV = {
  PROCONNECT_ISSUER: "https://proconnect.test/api/v2",
  PROCONNECT_CLIENT_ID: "client",
  PROCONNECT_CLIENT_SECRET: "secret",
  ADMIN_SESSION_SECRET: SECRET,
  ADMIN_EMAILS: "Camille@Exemple.gouv.fr, dominique@exemple.gouv.fr",
};
const CONFIG: ProConnectConfig = {
  issuer: ENV.PROCONNECT_ISSUER,
  clientId: "client",
  clientSecret: "secret",
  sessionSecret: SECRET,
  allowedEmails: new Set([
    "camille@exemple.gouv.fr",
    "dominique@exemple.gouv.fr",
  ]),
};

describe("parseAdminAccess", () => {
  it("laisse la page ouverte sans aucune variable", () => {
    expect(parseAdminAccess({})).toEqual({ mode: "open" });
  });

  it("lit la configuration complète, adresses en minuscules", () => {
    expect(parseAdminAccess(ENV)).toEqual({
      mode: "proconnect",
      config: CONFIG,
    });
  });

  it.each([
    [{ ...ENV, PROCONNECT_CLIENT_SECRET: "" }, ["PROCONNECT_CLIENT_SECRET"]],
    [{ ...ENV, ADMIN_SESSION_SECRET: "court" }, ["ADMIN_SESSION_SECRET"]],
    [{ ...ENV, ADMIN_EMAILS: " , " }, ["ADMIN_EMAILS"]],
    [
      { ADMIN_EMAILS: "a@b.fr" },
      [
        "PROCONNECT_ISSUER",
        "PROCONNECT_CLIENT_ID",
        "PROCONNECT_CLIENT_SECRET",
        "ADMIN_SESSION_SECRET",
      ],
    ],
  ])("ferme la page sur une configuration incomplète (%#)", (env, missing) => {
    expect(parseAdminAccess(env)).toEqual({ mode: "misconfigured", missing });
  });
});

describe("sealToken et openToken", () => {
  const token = sealToken(SECRET, "usage", { a: 1 });

  it("rend le contenu d'un jeton intact", () => {
    expect(openToken(SECRET, "usage", token)).toEqual({ a: 1 });
  });

  it.each([
    ["un autre secret", "t".repeat(32), "usage", token],
    ["un autre usage", SECRET, "autre", token],
    ["une signature changée", SECRET, "usage", `${token}x`],
    ["des données changées", SECRET, "usage", `e30${token}`],
    ["un jeton mal formé", SECRET, "usage", "abc"],
    ["un troisième morceau", SECRET, "usage", `${token}.x`],
    ["pas de jeton", SECRET, "usage", undefined],
  ])("refuse %s", (_name, secret, purpose, value) => {
    expect(openToken(secret, purpose, value)).toBeUndefined();
  });

  it("refuse un contenu signé qui n'est pas du JSON", () => {
    const data = Buffer.from("pas du json").toString("base64url");
    const signature = createHmac("sha256", SECRET)
      .update(`usage.${data}`)
      .digest("base64url");
    expect(openToken(SECRET, "usage", `${data}.${signature}`)).toBeUndefined();
  });
});

describe("readSession", () => {
  const session = {
    email: "camille@exemple.gouv.fr",
    idToken: "jeton-id",
    expiresAt: 2_000,
  };

  it("rend la session valide", () => {
    const cookie = sealToken(SECRET, SESSION_COOKIE, session);
    expect(readSession(CONFIG, cookie, 1_000)).toEqual(session);
  });

  it.each([
    ["expirée", session, 2_000],
    [
      "d'une adresse retirée",
      { ...session, email: "x@exemple.gouv.fr" },
      1_000,
    ],
    ["incomplète", { email: session.email }, 1_000],
    ["qui n'est pas un objet", [1], 1_000],
  ])("refuse une session %s", (_name, payload, now) => {
    const cookie = sealToken(SECRET, SESSION_COOKIE, payload);
    expect(readSession(CONFIG, cookie, now)).toBeUndefined();
  });
});

it.each([
  [null, "/admin"],
  [undefined, "/admin"],
  ["/admin", "/admin"],
  ["/admin?vue=handled", "/admin?vue=handled"],
  ["/admin/recherches", "/admin/recherches"],
  ["https://ailleurs.test/admin", "/admin"],
  ["//ailleurs.test", "/admin"],
  ["/administrateur", "/admin"],
])("safeReturnPath(%j) vaut %j", (value, expected) => {
  expect(safeReturnPath(value)).toBe(expected);
});
