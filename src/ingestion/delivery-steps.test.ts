import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "../lib/tchap";
import {
  type DeliveryStep,
  createStepAnnouncer,
  parseDeliveryRoom,
  stepText,
} from "./delivery-steps";

const NAME = "delivery-2026-11-24-0930.zip";

const TCHAP = {
  homeserverUrl: "https://matrix.test",
  accessToken: "jeton-fictif",
  roomId: "!depots:matrix.test",
};

describe("stepText", () => {
  it.each<[DeliveryStep, string]>([
    [
      { step: "received", delivery: NAME },
      `📥 Dépôt ${NAME} reçu. Vérification en cours.`,
    ],
    [
      { step: "duplicate", delivery: NAME },
      `⛔ Dépôt ${NAME} refusé : ce nom a déjà été traité. Renvoyez-le avec un nouveau lien d'envoi.`,
    ],
    [
      { step: "applying", delivery: NAME, notebooks: 12 },
      `🔎 Dépôt ${NAME} vérifié : 12 cahier(s). Mise en ligne en cours.`,
    ],
    [
      { step: "attempt-failed", delivery: NAME, attempt: 1 },
      `⚠️ Dépôt ${NAME} : la tentative 1 sur 3 a échoué de notre côté. Nouvel essai au prochain passage.`,
    ],
    [
      { step: "attempt-failed", delivery: NAME, attempt: 3 },
      `⚠️ Dépôt ${NAME} : la tentative 3 sur 3 a échoué de notre côté.`,
    ],
    [
      {
        step: "applied",
        delivery: NAME,
        counts: { published: 10, replaced: 2, unchanged: 1 },
      },
      `✅ Dépôt ${NAME} publié : 10 nouveau(x) cahier(s), 2 remplacé(s), 1 inchangé(s).`,
    ],
    [
      {
        step: "rejected",
        delivery: NAME,
        errors: [
          { code: "missing-image", message: "a" },
          { code: "invalid-json", message: "b" },
          { code: "missing-image", message: "c" },
        ],
      },
      `❌ Dépôt ${NAME} refusé : 3 erreur(s) (invalid-json, missing-image). Le rapport du dépôt les détaille.`,
    ],
    [
      { step: "abandoned", delivery: NAME, attempts: 3 },
      `🛑 Dépôt ${NAME} abandonné après 3 tentatives. L'équipe de la plateforme est prévenue.`,
    ],
  ])("%o", (step, text) => {
    expect(stepText(step)).toBe(text);
  });
});

describe("parseDeliveryRoom", () => {
  it("prend le compte de TCHAP_* et le salon TCHAP_DELIVERY_ROOM_ID", () => {
    expect(
      parseDeliveryRoom({
        TCHAP_HOMESERVER_URL: "https://matrix.test",
        TCHAP_ACCESS_TOKEN: "jeton-fictif",
        TCHAP_ROOM_ID: "!moderation:matrix.test",
        TCHAP_DELIVERY_ROOM_ID: " !depots:matrix.test ",
      }),
    ).toEqual(TCHAP);
  });

  it("n'annonce rien sans salon des dépôts", () => {
    expect(
      parseDeliveryRoom({
        TCHAP_HOMESERVER_URL: "https://matrix.test",
        TCHAP_ACCESS_TOKEN: "jeton-fictif",
        TCHAP_ROOM_ID: "!moderation:matrix.test",
      }),
    ).toBeUndefined();
  });
});

describe("createStepAnnouncer", () => {
  it("poste l'étape dans le salon, sans notifier personne, sous un identifiant propre à l'étape", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(Response.json({ event_id: "$e" })),
    );

    const announce = createStepAnnouncer({ tchap: TCHAP, fetch, log: vi.fn() });
    await announce({ step: "attempt-failed", delivery: NAME, attempt: 2 });

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      `https://matrix.test/_matrix/client/v3/rooms/!depots%3Amatrix.test/send/m.room.message/delivery-step-${NAME}-attempt-failed-2`,
    );
    expect(JSON.parse(String(init.body))).toEqual({
      msgtype: "m.text",
      body: `⚠️ Dépôt ${NAME} : la tentative 2 sur 3 a échoué de notre côté. Nouvel essai au prochain passage.`,
      "m.mentions": {},
    });
  });

  it("journalise un envoi échoué sans lever", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(new Response(null, { status: 502 })),
    );
    const log = vi.fn();

    await createStepAnnouncer({ tchap: TCHAP, fetch, log })({
      step: "received",
      delivery: NAME,
    });

    expect(log.mock.calls).toEqual([
      [
        JSON.stringify({
          event: "ingest.announce-failed",
          delivery: NAME,
          step: "received",
          error: "Tchap en 502",
        }),
      ],
    ]);
  });

  it("ne poste rien sans salon configuré", async () => {
    const fetch = vi.fn<Fetch>();

    await createStepAnnouncer({ tchap: undefined, fetch, log: vi.fn() })({
      step: "received",
      delivery: NAME,
    });

    expect(fetch).not.toHaveBeenCalled();
  });
});
