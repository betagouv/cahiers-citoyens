import * as oidc from "openid-client";
import {
  type AdminSession,
  LOGIN_COOKIE,
  type ProConnectConfig,
  SESSION_HOURS,
  openToken,
  sealToken,
} from "./admin-auth";

// ProConnect signe le jeton d'identité et la réponse userinfo (JWT) : l'alg
// est celui réglé pour le client dans l'espace partenaire.
const SIGNING_ALG = "RS256";
const SCOPE = "openid email given_name usual_name";
export const LOGIN_MINUTES = 10;

let discovered:
  { issuer: string; promise: Promise<oidc.Configuration> } | undefined;

// Vide en production ; un faux ProConnect (`customFetch`) dans les tests.
export type OidcOptions = oidc.DiscoveryRequestOptions;

// Lue une fois par processus ; un échec sera retenté à la connexion suivante.
function discover(
  config: ProConnectConfig,
  options: OidcOptions,
): Promise<oidc.Configuration> {
  if (discovered?.issuer !== config.issuer) {
    const promise = oidc.discovery(
      new URL(config.issuer),
      config.clientId,
      {
        id_token_signed_response_alg: SIGNING_ALG,
        userinfo_signed_response_alg: SIGNING_ALG,
      },
      oidc.ClientSecretPost(config.clientSecret),
      options,
    );
    discovered = { issuer: config.issuer, promise };
    promise.catch(() => {
      discovered = undefined;
    });
  }
  return discovered.promise;
}

interface PendingLogin {
  state: string;
  nonce: string;
  verifier: string;
  returnTo: string;
  expiresAt: number;
}

// L'adresse de ProConnect où envoyer le navigateur, et le cookie qui garde
// de quoi vérifier son retour.
export async function startLogin(
  config: ProConnectConfig,
  redirectUri: string,
  returnTo: string,
  now: number,
  options: OidcOptions,
): Promise<{ url: URL; cookie: string }> {
  const oidcConfig = await discover(config, options);
  const login: PendingLogin = {
    state: oidc.randomState(),
    nonce: oidc.randomNonce(),
    verifier: oidc.randomPKCECodeVerifier(),
    returnTo,
    expiresAt: now + LOGIN_MINUTES * 60_000,
  };
  const url = oidc.buildAuthorizationUrl(oidcConfig, {
    redirect_uri: redirectUri,
    scope: SCOPE,
    state: login.state,
    nonce: login.nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(login.verifier),
    code_challenge_method: "S256",
  });
  return { url, cookie: sealToken(config.sessionSecret, LOGIN_COOKIE, login) };
}

function isPendingLogin(value: unknown): value is PendingLogin {
  if (typeof value !== "object" || value === null) return false;
  const login: Partial<Record<keyof PendingLogin, unknown>> = value;
  return (
    typeof login.state === "string" &&
    typeof login.nonce === "string" &&
    typeof login.verifier === "string" &&
    typeof login.returnTo === "string" &&
    typeof login.expiresAt === "number"
  );
}

export type LoginOutcome =
  | { status: "signed-in"; session: AdminSession; returnTo: string }
  | { status: "refused"; email: string }
  | { status: "invalid" };

// Le retour de ProConnect : échange du code, vérification du jeton
// d'identité (nonce, signature, émetteur), puis lecture de l'adresse.
export async function finishLogin(
  config: ProConnectConfig,
  callbackUrl: URL,
  loginCookie: string | undefined,
  now: number,
  options: OidcOptions,
): Promise<LoginOutcome> {
  const login = openToken(config.sessionSecret, LOGIN_COOKIE, loginCookie);
  if (!isPendingLogin(login) || login.expiresAt <= now) {
    return { status: "invalid" };
  }
  const oidcConfig = await discover(config, options);
  const tokens = await oidc.authorizationCodeGrant(oidcConfig, callbackUrl, {
    expectedState: login.state,
    expectedNonce: login.nonce,
    pkceCodeVerifier: login.verifier,
    idTokenExpected: true,
  });
  // `idTokenExpected` : sans jeton d'identité valide (signature, émetteur,
  // nonce), l'échange a déjà levé.
  const info = await oidc.fetchUserInfo(
    oidcConfig,
    tokens.access_token,
    String(tokens.claims()?.sub),
  );
  const email = typeof info.email === "string" ? info.email.toLowerCase() : "";
  if (!config.allowedEmails.has(email)) return { status: "refused", email };
  return {
    status: "signed-in",
    session: {
      email,
      idToken: String(tokens.id_token),
      expiresAt: now + SESSION_HOURS * 3_600_000,
    },
    returnTo: login.returnTo,
  };
}

// La déconnexion chez ProConnect, qui renvoie ensuite à `afterLogout`.
export async function logoutUrl(
  config: ProConnectConfig,
  idToken: string,
  afterLogout: string,
  options: OidcOptions,
): Promise<URL> {
  return oidc.buildEndSessionUrl(await discover(config, options), {
    id_token_hint: idToken,
    state: oidc.randomState(),
    post_logout_redirect_uri: afterLogout,
  });
}
