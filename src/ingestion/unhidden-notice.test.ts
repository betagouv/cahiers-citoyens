import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "../lib/tchap";
import { createUnhiddenNotifier } from "./unhidden-notice";

const TCHAP = {
  homeserverUrl: "https://matrix.test",
  accessToken: "jeton-fictif",
  roomId: "!moderation:matrix.test",
};

const PAGES = [
  { notebookId: "CC_A", page: 3 },
  { notebookId: "CC_B", page: 1 },
];

function button(eventId: string) {
  return {
    "m.relates_to": {
      rel_type: "m.annotation",
      event_id: eventId,
      key: "Masquer la page",
    },
  };
}

describe("createUnhiddenNotifier", () => {
  it("poste un message par page remise en ligne, avec son bouton, dans le salon de modération", async () => {
    let sent = 0;
    const fetch = vi.fn<Fetch>(() => {
      sent += 1;
      return Promise.resolve(Response.json({ event_id: `$avis-${sent}` }));
    });
    const log = vi.fn();

    await createUnhiddenNotifier({ tchap: TCHAP, fetch, log })(PAGES);

    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls).toEqual([
      expect.stringMatching(
        /^https:\/\/matrix\.test\/_matrix\/client\/v3\/rooms\/!moderation%3Amatrix\.test\/send\/m\.room\.message\/[0-9a-f-]{36}$/,
      ),
      `${urls[0].replace("m.room.message", "m.reaction")}-button`,
      expect.stringMatching(/send\/m\.room\.message\//),
      `${urls[2].replace("m.room.message", "m.reaction")}-button`,
    ]);
    expect(
      fetch.mock.calls.map(([, init]): unknown =>
        JSON.parse(String(init.body)),
      ),
    ).toEqual([
      {
        msgtype: "m.text",
        body: "Cahier CC_A, page 3 : une nouvelle version au texte modifié est arrivée, la page masquée est de nouveau en ligne. Vérifiez-la, et pour la masquer de nouveau, cliquez sur « Masquer la page » sous ce message.",
        "fr.gouv.cahiers-citoyens.report": { notebook_id: "CC_A", page: 3 },
      },
      button("$avis-1"),
      {
        msgtype: "m.text",
        body: "Cahier CC_B, page 1 : une nouvelle version au texte modifié est arrivée, la page masquée est de nouveau en ligne. Vérifiez-la, et pour la masquer de nouveau, cliquez sur « Masquer la page » sous ce message.",
        "fr.gouv.cahiers-citoyens.report": { notebook_id: "CC_B", page: 1 },
      },
      button("$avis-3"),
    ]);
    expect(log).not.toHaveBeenCalled();
  });

  it("journalise un bouton échoué et passe à la page suivante", async () => {
    const fetch = vi
      .fn<Fetch>()
      .mockResolvedValueOnce(Response.json({ event_id: "$avis" }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockImplementation(() =>
        Promise.resolve(Response.json({ event_id: "$avis" })),
      );
    const log = vi.fn();

    await createUnhiddenNotifier({ tchap: TCHAP, fetch, log })(PAGES);

    expect(fetch).toHaveBeenCalledTimes(4);
    expect(log).toHaveBeenCalledWith(
      '{"event":"ingest.notify-failed","notebookId":"CC_A","page":3,"error":"Tchap en 429"}',
    );
  });

  it("journalise un envoi échoué et passe à la page suivante", async () => {
    const fetch = vi
      .fn<Fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockImplementation(() =>
        Promise.resolve(Response.json({ event_id: "$avis" })),
      );
    const log = vi.fn();

    await createUnhiddenNotifier({ tchap: TCHAP, fetch, log })(PAGES);

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(log).toHaveBeenCalledWith(
      '{"event":"ingest.notify-failed","notebookId":"CC_A","page":3,"error":"Tchap en 500"}',
    );
  });

  it("ne poste rien sans salon configuré", async () => {
    const fetch = vi.fn<Fetch>();

    await createUnhiddenNotifier({ tchap: undefined, fetch, log: vi.fn() })(
      PAGES,
    );

    expect(fetch).not.toHaveBeenCalled();
  });
});
