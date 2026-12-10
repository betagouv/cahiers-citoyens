import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  botJson,
  botNoContent,
  handleBotCall,
  handleBotRequest,
} from "./bot-route";

const TOKEN = "jeton-api-fictif-0123456789";

function post(body: string, authorization?: string): Request {
  const headers = authorization ? { authorization } : undefined;
  return new Request("http://localhost/api/bot/test", {
    method: "POST",
    headers,
    body,
  });
}

function parseName(body: unknown): string | undefined {
  return typeof body === "object" && body !== null && "name" in body
    ? String(body.name)
    : undefined;
}

const act = vi.fn(async (name: string) => botJson({ name }));

beforeEach(() => {
  vi.stubEnv("BOT_API_TOKEN", TOKEN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  act.mockClear();
});

describe("handleBotRequest", () => {
  it("passe le corps validé à l'action", async () => {
    const response = await handleBotRequest(
      post('{"name":"CC_A"}', `Bearer ${TOKEN}`),
      parseName,
      act,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ name: "CC_A" });
  });

  it("répond 503 sans corps quand aucun jeton n'est configuré", async () => {
    vi.stubEnv("BOT_API_TOKEN", "");

    const response = await handleBotRequest(
      post('{"name":"CC_A"}', "Bearer "),
      parseName,
      act,
    );

    expect(response.status).toBe(503);
    await expect(response.text()).resolves.toBe("");
    expect(act).not.toHaveBeenCalled();
  });

  it("répond 401 sans corps pour un jeton absent ou faux", async () => {
    for (const request of [
      post('{"name":"CC_A"}'),
      post('{"name":"CC_A"}', "Bearer faux"),
    ]) {
      const response = await handleBotRequest(request, parseName, act);
      expect(response.status).toBe(401);
      await expect(response.text()).resolves.toBe("");
    }
    expect(act).not.toHaveBeenCalled();
  });

  it.each(["pas du json", '{"autre":1}'])(
    "répond 400 pour un corps invalide (%s)",
    async (body) => {
      const response = await handleBotRequest(
        post(body, `Bearer ${TOKEN}`),
        parseName,
        act,
      );

      expect(response.status).toBe(400);
      expect(act).not.toHaveBeenCalled();
    },
  );
});

describe("handleBotCall", () => {
  it("lance l'action sans lire le corps", async () => {
    const response = await handleBotCall(
      post("pas du json", `Bearer ${TOKEN}`),
      async () => botJson({ name: "sans corps" }),
    );

    await expect(response.json()).resolves.toEqual({ name: "sans corps" });
  });

  it("répond 401 sans lancer l'action pour un jeton faux", async () => {
    const call = vi.fn(async () => botNoContent());

    const response = await handleBotCall(post("{}", "Bearer faux"), call);

    expect(response.status).toBe(401);
    expect(call).not.toHaveBeenCalled();
  });
});

describe("botNoContent", () => {
  it("répond 204 sans corps", async () => {
    const response = botNoContent();

    expect(response.status).toBe(204);
    await expect(response.text()).resolves.toBe("");
  });
});
