import { describe, expect, it } from "vitest";
import { scrubEnv } from "./bot-env";

describe("scrubEnv", () => {
  it("garde les variables de l'assistant et du système, efface les autres", () => {
    const env: Record<string, string | undefined> = {
      TCHAP_ACCESS_TOKEN: "jeton-fictif",
      BOT_API_TOKEN: "jeton-api-fictif",
      ALBERT_API_KEY: "cle-fictive",
      DATABASE_READONLY_URL: "postgres://lecteur@base.test/cahiers",
      PATH: "/usr/bin",
      LC_ALL: "fr_FR.UTF-8",
      NODE_ENV: "production",
      DATABASE_URL: "postgres://ecrivain@base.test/cahiers",
      SCALINGO_POSTGRESQL_URL: "postgres://ecrivain@base.test/cahiers",
      S3_SECRET_ACCESS_KEY: "secret-fictif",
      DELIVERY_NOTIFY_TOKEN: "jeton-fictif",
    };

    expect(scrubEnv(env)).toEqual([
      "DATABASE_URL",
      "SCALINGO_POSTGRESQL_URL",
      "S3_SECRET_ACCESS_KEY",
      "DELIVERY_NOTIFY_TOKEN",
    ]);
    expect(Object.keys(env)).toEqual([
      "TCHAP_ACCESS_TOKEN",
      "BOT_API_TOKEN",
      "ALBERT_API_KEY",
      "DATABASE_READONLY_URL",
      "PATH",
      "LC_ALL",
      "NODE_ENV",
    ]);
  });
});
