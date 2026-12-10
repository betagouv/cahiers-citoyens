import { describe, expect, it } from "vitest";
import { type PendingDelivery, handleDelivery } from "./handle-delivery";
import { threadReply } from "./page-action";
import { BOT, NOW, ROOM, fakeDeps } from "./test-bot-deps";

const MODERATOR = "@modo:matrix.test";

const DELIVERY = {
  kind: "delivery",
  filename: "cahiers-novembre.zip",
  mxcUrl: "mxc://matrix.test/AbC123",
  roomId: ROOM,
  inReplyTo: "$z",
  threadRootId: "$z",
  sender: MODERATOR,
} as const;

function reply(text: string) {
  return [
    "send",
    ROOM,
    { ...threadReply(text, "$z", "$z"), "m.mentions": {} },
    "delivery-$z",
  ];
}

function audit(params: Record<string, string>, outcome: string) {
  return [
    "audit",
    {
      matrixUser: MODERATOR,
      room: ROOM,
      tool: "delivery",
      params: { eventId: "$z", filename: "cahiers-novembre.zip", ...params },
      outcome,
    },
  ];
}

describe("handleDelivery", () => {
  it("télécharge le ZIP, le dépose, lance l'ingestion et répond dans le fil", async () => {
    const deps = fakeDeps("s1", []);
    const pending: PendingDelivery[] = [];

    await handleDelivery(DELIVERY, BOT, pending, deps);

    expect(deps.trace).toEqual([
      ["react", ROOM, "$z", "👀", "react-$z"],
      ["typing", ROOM, BOT, true],
      ["download", "mxc://matrix.test/AbC123"],
      ["offer"],
      ["upload", "https://s3.example.test/put", "PK"],
      ["notify"],
      reply(
        "Dépôt reçu : cahiers-novembre.zip est enregistré sous delivery-2026-12-10-0931.zip. Je publie le rapport ici dès qu’il est prêt (quelques minutes).",
      ),
      audit({ delivery: "delivery-2026-12-10-0931.zip" }, "received"),
      ["typing", ROOM, BOT, false],
    ]);
    expect(pending).toEqual([
      {
        roomId: ROOM,
        eventId: "$z",
        threadRootId: "$z",
        sender: MODERATOR,
        filename: "cahiers-novembre.zip",
        delivery: "delivery-2026-12-10-0931.zip",
        reportUrl: "https://s3.example.test/get",
        deadline: NOW + 75 * 60 * 1000,
      },
    ]);
  });

  it("ne redépose pas un fichier déjà en attente de son rapport", async () => {
    const deps = fakeDeps("s1", []);
    const pending: PendingDelivery[] = [];

    await handleDelivery(DELIVERY, BOT, pending, deps);
    deps.trace.length = 0;
    await handleDelivery(DELIVERY, BOT, pending, deps);

    expect(deps.trace).toEqual([]);
    expect(pending).toHaveLength(1);
  });

  it("demande de renvoyer le fichier quand le dépôt de la minute est pris", async () => {
    const deps = fakeDeps("s1", []);
    deps.offerDelivery = async () => ({ kind: "taken" });
    const pending: PendingDelivery[] = [];

    await handleDelivery(DELIVERY, BOT, pending, deps);

    expect(deps.trace.slice(3)).toEqual([
      [
        "log",
        {
          event: "bot.delivery-failed",
          step: "offer",
          error: "dépôt de la minute déjà pris",
        },
      ],
      reply(
        "Un dépôt vient déjà d’être reçu cette minute. Renvoyez le fichier dans une minute.",
      ),
      audit({}, "taken"),
      ["typing", ROOM, BOT, false],
    ]);
    expect(pending).toEqual([]);
  });

  it("dit que l'envoi a échoué, sans l'URL signée, et n'attend aucun rapport", async () => {
    const deps = fakeDeps("s1", []);
    deps.uploadDelivery = async () => {
      throw new Error("Stockage en 403");
    };
    const pending: PendingDelivery[] = [];

    await handleDelivery(DELIVERY, BOT, pending, deps);

    expect(deps.trace.slice(4)).toEqual([
      [
        "log",
        {
          event: "bot.delivery-failed",
          step: "upload",
          error: "Stockage en 403",
        },
      ],
      reply(
        "Je n’ai pas pu déposer ce fichier : l’envoi vers le stockage a échoué.",
      ),
      audit({ error: "Stockage en 403" }, "failed"),
      ["typing", ROOM, BOT, false],
    ]);
    expect(pending).toEqual([]);
  });

  it("dit que Tchap ne donne pas le fichier, sans demander de lien", async () => {
    const deps = fakeDeps("s1", []);
    deps.downloadMedia = async () => {
      throw new Error("Tchap en 404");
    };

    await handleDelivery(DELIVERY, BOT, [], deps);

    expect(deps.trace.slice(2)).toEqual([
      [
        "log",
        {
          event: "bot.delivery-failed",
          step: "download",
          error: "Tchap en 404",
        },
      ],
      reply(
        "Je n’ai pas pu déposer ce fichier : je n’arrive pas à le télécharger depuis Tchap.",
      ),
      audit({ error: "Tchap en 404" }, "failed"),
      ["typing", ROOM, BOT, false],
    ]);
  });

  it("garde le dépôt reçu quand la notification échoue : le cron le traitera", async () => {
    const deps = fakeDeps("s1", []);
    deps.notifyDelivery = async () => {
      throw new Error("API du site en 503");
    };
    const pending: PendingDelivery[] = [];

    await handleDelivery(DELIVERY, BOT, pending, deps);

    expect(deps.trace).toContainEqual([
      "log",
      {
        event: "bot.delivery-failed",
        step: "notify",
        error: "API du site en 503",
      },
    ]);
    expect(deps.trace).toContainEqual(
      audit({ delivery: "delivery-2026-12-10-0931.zip" }, "received"),
    );
    expect(pending.map(({ delivery }) => delivery)).toEqual([
      "delivery-2026-12-10-0931.zip",
    ]);
  });
});
