import { generateText } from "ai";
import { describe, expect, it, vi } from "vitest";
import { ALBERT_BASE_URL } from "../../lib/albert";
import { createAskModel, parseAskConfig } from "./ask-config";

describe("parseAskConfig", () => {
  it("n'existe pas sans clé d'API", () => {
    expect(parseAskConfig({ ALBERT_API_KEY: " " })).toBeUndefined();
  });

  it("prend Albert et gpt-oss-120b par défaut, quel que soit le modèle du site", () => {
    expect(
      parseAskConfig({
        ALBERT_API_KEY: "cle-fictive",
        ALBERT_CHAT_MODEL: "modele-du-site",
      }),
    ).toStrictEqual({
      baseUrl: ALBERT_BASE_URL,
      apiKey: "cle-fictive",
      model: "gpt-oss-120b",
      siteUrl: undefined,
      analytics: undefined,
    });
  });

  it("prend BOT_CHAT_MODEL et ALBERT_BASE_URL s'ils sont donnés", () => {
    expect(
      parseAskConfig({
        ALBERT_API_KEY: "cle-fictive",
        ALBERT_BASE_URL: "https://albert.test/v1",
        ALBERT_CHAT_MODEL: "modele-du-site",
        BOT_CHAT_MODEL: "modele-de-l-assistant",
        BOT_API_URL: "https://cahiers.test/ ",
        BOT_MATOMO_URL: "https://stats.test/",
        BOT_MATOMO_SITE_ID: "7",
        BOT_MATOMO_TOKEN: "jeton-matomo-fictif",
      }),
    ).toEqual({
      baseUrl: "https://albert.test/v1",
      apiKey: "cle-fictive",
      model: "modele-de-l-assistant",
      siteUrl: "https://cahiers.test",
      analytics: {
        apiUrl: "https://stats.test/index.php",
        siteId: "7",
        token: "jeton-matomo-fictif",
      },
    });
  });
});

describe("createAskModel", () => {
  it("appelle le chat d'Albert avec la clé et le modèle", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        id: "r1",
        created: 0,
        model: "modele-fictif",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: "Bonjour" },
            finish_reason: "stop",
          },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }),
    );
    const model = createAskModel(
      {
        baseUrl: "https://albert.test/v1/",
        apiKey: "cle-fictive",
        model: "modele-fictif",
        siteUrl: undefined,
        analytics: undefined,
      },
      fetch,
    );

    const { text } = await generateText({ model, prompt: "Salut" });

    expect(text).toBe("Bonjour");
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://albert.test/v1/chat/completions");
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer cle-fictive",
    );
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: "modele-fictif",
    });
  });
});
