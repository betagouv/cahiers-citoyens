import { describe, expect, it } from "vitest";
import { parseBotConfig } from "./bot-config";

const ENV = {
  TCHAP_HOMESERVER_URL: "https://matrix.test",
  TCHAP_ACCESS_TOKEN: "jeton-fictif",
  TCHAP_BOT_ROOM_IDS: " !a:matrix.test, ,!b:matrix.test ",
  TCHAP_MODERATOR_IDS: "@alice:matrix.test,@bob:matrix.test",
  TCHAP_ADMIN_IDS: "@admin:matrix.test",
  DATABASE_READONLY_URL: " postgres://lecteur@base.test/app ",
  BOT_API_URL: "https://site.test",
  BOT_API_TOKEN: "jeton-api-fictif",
  BOT_CRYPTO_PASSPHRASE: "phrase-fictive",
};

describe("parseBotConfig", () => {
  it("lit le compte, les salons, les modérateurs, les admins, la base en lecture et l'API, sans TCHAP_ROOM_ID ni DATABASE_URL", () => {
    expect(parseBotConfig(ENV)).toEqual({
      config: {
        tchap: {
          homeserverUrl: "https://matrix.test",
          accessToken: "jeton-fictif",
        },
        envRoomIds: new Set(["!a:matrix.test", "!b:matrix.test"]),
        moderatorIds: new Set(["@alice:matrix.test", "@bob:matrix.test"]),
        adminIds: new Set(["@admin:matrix.test"]),
        readonlyDatabaseUrl: "postgres://lecteur@base.test/app",
        api: { baseUrl: "https://site.test", token: "jeton-api-fictif" },
        cryptoPassphrase: "phrase-fictive",
        ask: undefined,
      },
    });
  });

  it("lit Albert pour les questions quand sa clé est là", () => {
    const parsed = parseBotConfig({ ...ENV, ALBERT_API_KEY: "cle-fictive" });

    expect("config" in parsed && parsed.config.ask?.apiKey).toBe("cle-fictive");
  });

  it("accepte une liste de modérateurs vide ou absente", () => {
    const parsed = parseBotConfig({ ...ENV, TCHAP_MODERATOR_IDS: undefined });

    expect("config" in parsed && parsed.config.moderatorIds).toEqual(new Set());
  });

  it.each([undefined, "", " , "])(
    "démarre sans TCHAP_BOT_ROOM_IDS ni TCHAP_ADMIN_IDS (%j)",
    (ids) => {
      const parsed = parseBotConfig({
        ...ENV,
        TCHAP_BOT_ROOM_IDS: ids,
        TCHAP_ADMIN_IDS: ids,
      });

      expect("config" in parsed && parsed.config).toMatchObject({
        envRoomIds: new Set(),
        adminIds: new Set(),
      });
    },
  );

  it("nomme toutes les variables absentes ou vides, sans valeur", () => {
    expect(
      parseBotConfig({
        TCHAP_ACCESS_TOKEN: "jeton-fictif",
        TCHAP_BOT_ROOM_IDS: "!a:matrix.test",
        BOT_API_URL: " ",
        DATABASE_URL: "postgres://ecrivain@base.test/app",
      }),
    ).toEqual({
      missing: [
        "TCHAP_HOMESERVER_URL",
        "DATABASE_READONLY_URL",
        "BOT_API_URL",
        "BOT_API_TOKEN",
        "BOT_CRYPTO_PASSPHRASE",
      ],
    });
  });
});
