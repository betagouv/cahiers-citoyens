import { describe, expect, it } from "vitest";
import { parseBotConfig } from "./bot-config";

const ENV = {
  TCHAP_HOMESERVER_URL: "https://matrix.test",
  TCHAP_ACCESS_TOKEN: "jeton-fictif",
  TCHAP_BOT_ROOM_IDS: " !a:matrix.test, ,!b:matrix.test ",
  TCHAP_MODERATOR_IDS: "@alice:matrix.test,@bob:matrix.test",
};

describe("parseBotConfig", () => {
  it("lit le compte, les salons et les modérateurs, sans TCHAP_ROOM_ID", () => {
    expect(parseBotConfig(ENV)).toEqual({
      tchap: {
        homeserverUrl: "https://matrix.test",
        accessToken: "jeton-fictif",
      },
      roomIds: new Set(["!a:matrix.test", "!b:matrix.test"]),
      moderatorIds: new Set(["@alice:matrix.test", "@bob:matrix.test"]),
    });
  });

  it("accepte une liste de modérateurs vide ou absente", () => {
    expect(
      parseBotConfig({ ...ENV, TCHAP_MODERATOR_IDS: undefined })?.moderatorIds,
    ).toEqual(new Set());
  });

  it.each([undefined, "", " , "])(
    "renvoie undefined sans salon (%j)",
    (rooms) => {
      expect(
        parseBotConfig({ ...ENV, TCHAP_BOT_ROOM_IDS: rooms }),
      ).toBeUndefined();
    },
  );

  it("renvoie undefined sans compte", () => {
    expect(
      parseBotConfig({ ...ENV, TCHAP_ACCESS_TOKEN: undefined }),
    ).toBeUndefined();
  });
});
