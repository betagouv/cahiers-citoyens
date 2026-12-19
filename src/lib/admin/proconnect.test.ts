import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { type CustomFetchOptions, customFetch } from "openid-client";
import { beforeEach, describe, expect, it } from "vitest";
import {
  LOGIN_COOKIE,
  type ProConnectConfig,
  openToken,
  sealToken,
} from "./admin-auth";
import { finishLogin, logoutUrl, startLogin } from "./proconnect";

const SECRET = "s".repeat(32);
const CALLBACK = "https://site.test/auth/proconnect/callback";
const { publicKey, privateKey } = await generateKeyPair("RS256");
const JWK = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" };

let issuerCount = 0;

// Un faux ProConnect : découverte, clés, jeton et userinfo signés. Un
// émetteur différent par test, la découverte étant gardée par émetteur.
function fakeProConnect({
  email = "Camille@Exemple.gouv.fr",
  nonce = "",
  discoveryFails = 0,
  withIdToken = true,
}: {
  email?: string | null;
  nonce?: string;
  discoveryFails?: number;
  withIdToken?: boolean;
} = {}) {
  issuerCount += 1;
  const issuer = `https://proconnect${issuerCount}.test/api/v2`;
  const requests: string[] = [];
  let failures = discoveryFails;
  function sign(claims: Record<string, unknown>) {
    return new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: "k1" })
      .setIssuer(issuer)
      .setAudience("client")
      .setIssuedAt()
      .setExpirationTime("5m")
      .setSubject("u1")
      .sign(privateKey);
  }
  async function fetch(url: string, options: CustomFetchOptions) {
    const { pathname } = new URL(url);
    requests.push(`${options.method} ${pathname}`);
    switch (pathname) {
      case "/api/v2/.well-known/openid-configuration":
        if (failures > 0) {
          failures -= 1;
          return new Response("indisponible", { status: 503 });
        }
        return Response.json({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          userinfo_endpoint: `${issuer}/userinfo`,
          jwks_uri: `${issuer}/jwks`,
          end_session_endpoint: `${issuer}/session/end`,
        });
      case "/api/v2/jwks":
        return Response.json({ keys: [JWK] });
      case "/api/v2/token":
        return Response.json({
          access_token: "acces",
          token_type: "Bearer",
          expires_in: 60,
          ...(withIdToken && { id_token: await sign({ nonce }) }),
        });
      default:
        return new Response(await sign({ email }), {
          headers: { "content-type": "application/jwt" },
        });
    }
  }
  const config: ProConnectConfig = {
    issuer,
    clientId: "client",
    clientSecret: "secret",
    sessionSecret: SECRET,
    allowedEmails: new Set(["camille@exemple.gouv.fr"]),
  };
  return { config, fetch, requests };
}

const NOW = Date.now();

async function begin(provider: ReturnType<typeof fakeProConnect>) {
  return startLogin(provider.config, CALLBACK, "/admin?vue=handled", NOW, {
    [customFetch]: provider.fetch,
  });
}

function pending(cookie: string): Record<string, unknown> {
  const login = openToken(SECRET, LOGIN_COOKIE, cookie);
  if (typeof login !== "object" || login === null) throw new Error("cookie");
  return { ...login };
}

describe("startLogin", () => {
  it("envoie vers ProConnect avec state, nonce et PKCE, gardés dans un cookie signé", async () => {
    const provider = fakeProConnect();

    const { url, cookie } = await begin(provider);

    const login = pending(cookie);
    expect(url.origin + url.pathname).toBe(
      `${provider.config.issuer}/authorize`,
    );
    expect(url.searchParams.get("client_id")).toBe("client");
    expect(url.searchParams.get("redirect_uri")).toBe(CALLBACK);
    expect(url.searchParams.get("scope")).toBe(
      "openid email given_name usual_name",
    );
    expect(url.searchParams.get("state")).toBe(login.state);
    expect(url.searchParams.get("nonce")).toBe(login.nonce);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(login).toMatchObject({
      returnTo: "/admin?vue=handled",
      expiresAt: NOW + 600_000,
    });
  });

  it("ne relit la découverte qu'une fois, et la retente après un échec", async () => {
    const provider = fakeProConnect({ discoveryFails: 1 });

    await expect(begin(provider)).rejects.toThrow();
    await begin(provider);
    await begin(provider);

    expect(provider.requests).toEqual([
      "GET /api/v2/.well-known/openid-configuration",
      "GET /api/v2/.well-known/openid-configuration",
    ]);
  });
});

// Le retour de ProConnect sur l'adresse de rappel, pour ce cookie.
async function signIn(
  email: string | null | undefined,
  tamper: (login: Record<string, unknown>) => Record<string, unknown> = (l) =>
    l,
  withIdToken = true,
) {
  const { cookie } = await begin(fakeProConnect());
  const login = pending(cookie);
  const provider = fakeProConnect({
    email,
    nonce: String(login.nonce),
    withIdToken,
  });
  const callback = new URL(`${CALLBACK}?code=c&state=${String(login.state)}`);
  return finishLogin(
    provider.config,
    callback,
    sealToken(SECRET, LOGIN_COOKIE, tamper(login)),
    NOW,
    { [customFetch]: provider.fetch },
  );
}

describe("finishLogin", () => {
  it("ouvre une session pour une adresse autorisée", async () => {
    const outcome = await signIn(undefined);

    expect(outcome).toMatchObject({
      status: "signed-in",
      session: {
        email: "camille@exemple.gouv.fr",
        expiresAt: NOW + 8 * 3_600_000,
      },
      returnTo: "/admin?vue=handled",
    });
  });

  it("refuse une adresse non autorisée", async () => {
    await expect(signIn("autre@exemple.gouv.fr")).resolves.toEqual({
      status: "refused",
      email: "autre@exemple.gouv.fr",
    });
  });

  it("refuse une réponse userinfo sans adresse", async () => {
    await expect(signIn(null)).resolves.toEqual({
      status: "refused",
      email: "",
    });
  });

  it("refuse une réponse sans jeton d'identité", async () => {
    await expect(signIn(undefined, (login) => login, false)).rejects.toThrow(
      "invalid response",
    );
  });

  it("refuse un jeton d'identité dont le nonce ne correspond pas", async () => {
    await expect(
      signIn(undefined, (login) => ({ ...login, nonce: "autre" })),
    ).rejects.toThrow();
  });

  it.each([
    ["sans cookie", undefined],
    ["un cookie expiré", { expiresAt: NOW }],
    ["un cookie incomplet", { state: 1 }],
  ])("refuse un retour %s, sans appeler ProConnect", async (_name, change) => {
    const provider = fakeProConnect();
    const { cookie } = await begin(provider);
    const sealed =
      change === undefined
        ? undefined
        : sealToken(SECRET, LOGIN_COOKIE, { ...pending(cookie), ...change });

    await expect(
      finishLogin(provider.config, new URL(`${CALLBACK}?code=c`), sealed, NOW, {
        [customFetch]: provider.fetch,
      }),
    ).resolves.toEqual({ status: "invalid" });
    expect(provider.requests).toHaveLength(1);
  });

  it("refuse un cookie qui n'est pas un objet", async () => {
    const provider = fakeProConnect();

    await expect(
      finishLogin(
        provider.config,
        new URL(CALLBACK),
        sealToken(SECRET, LOGIN_COOKIE, ["x"]),
        NOW,
        { [customFetch]: provider.fetch },
      ),
    ).resolves.toEqual({ status: "invalid" });
  });
});

describe("logoutUrl", () => {
  let provider: ReturnType<typeof fakeProConnect>;
  beforeEach(() => {
    provider = fakeProConnect();
  });

  it("renvoie à la déconnexion de ProConnect", async () => {
    const url = await logoutUrl(
      provider.config,
      "jeton-id",
      "https://site.test/",
      {
        [customFetch]: provider.fetch,
      },
    );

    expect(url.origin + url.pathname).toBe(
      `${provider.config.issuer}/session/end`,
    );
    expect(url.searchParams.get("id_token_hint")).toBe("jeton-id");
    expect(url.searchParams.get("post_logout_redirect_uri")).toBe(
      "https://site.test/",
    );
    expect(url.searchParams.get("state")).not.toBeNull();
  });
});
