import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "../tchap";
import { announceDecision } from "./tchap-sync";

const ID = "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f";
const NOW = new Date("2026-12-09T10:00:00Z");
const CONFIG = {
  homeserverUrl: "https://matrix.test",
  accessToken: "jeton",
  roomId: "!salon:matrix.test",
};
const KEY = { notebook_id: "CC_A", page: 3, report_id: ID };
const ORIGINAL = {
  event_id: "$signalement",
  sender: "@bot:matrix.test",
  content: {
    msgtype: "m.text",
    body: "Signalement : x",
    format: "org.matrix.custom.html",
    formatted_body: "<p>Signalement : x</p>",
    "fr.gouv.cahiers-citoyens.report": KEY,
  },
};

interface Call {
  method: string;
  path: string;
  body: unknown;
}

// Le serveur Matrix : l'événement d'origine en GET, un identifiant par envoi.
function fakeMatrix(original: unknown = ORIGINAL) {
  const calls: Call[] = [];
  let sent = 0;
  const fetch = vi.fn<Fetch>((url, init) => {
    const path = new URL(url).pathname.replace(/\/[^/]+$/, "/<txn>");
    const body: unknown =
      typeof init.body === "string" ? JSON.parse(init.body) : null;
    calls.push({ method: String(init.method), path, body });
    if (init.method === "GET") return Promise.resolve(Response.json(original));
    sent += 1;
    return Promise.resolve(Response.json({ event_id: `$envoi${sent}` }));
  });
  return { fetch, calls };
}

const SEND =
  "/_matrix/client/v3/rooms/!salon%3Amatrix.test/send/m.room.message/<txn>";
const REACT =
  "/_matrix/client/v3/rooms/!salon%3Amatrix.test/send/m.reaction/<txn>";

function decision(
  result: "hidden" | "kept" | "not-found",
  handledBy = "page-admin",
) {
  return {
    reportId: ID,
    eventId: "$signalement",
    notebookId: "CC_A",
    page: 3,
    result,
    handledBy,
  } as const;
}

describe("announceDecision", () => {
  it("marque le signalement traité, répond dans son fil et pose le bouton qui défait", async () => {
    const { fetch, calls } = fakeMatrix();

    await announceDecision(CONFIG, decision("hidden"), NOW, fetch);

    expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "GET /_matrix/client/v3/rooms/!salon%3Amatrix.test/event/<txn>",
      `PUT ${SEND}`,
      `PUT ${SEND}`,
      `PUT ${REACT}`,
    ]);
    expect(calls[1]?.body).toMatchObject({
      "m.new_content": {
        body: "✅ Traité par la page admin du site le 9 décembre 2026 à 11:00 : page masquée\n\nSignalement : x",
      },
      "m.relates_to": { rel_type: "m.replace", event_id: "$signalement" },
    });
    expect(calls[2]?.body).toEqual({
      msgtype: "m.text",
      body: "Depuis la page admin du site : Page 3 du cahier CC_A masquée. Pour l’annuler, cliquez sur « Remettre en ligne » sous ce message.",
      "m.relates_to": {
        rel_type: "m.thread",
        event_id: "$signalement",
        is_falling_back: true,
        "m.in_reply_to": { event_id: "$signalement" },
      },
      "fr.gouv.cahiers-citoyens.report": KEY,
    });
    expect(calls[3]?.body).toEqual({
      "m.relates_to": {
        rel_type: "m.annotation",
        event_id: "$envoi2",
        key: "Remettre en ligne",
      },
    });
  });

  it("nomme l'adresse de qui a tranché", async () => {
    const { fetch, calls } = fakeMatrix();

    await announceDecision(
      CONFIG,
      decision("kept", "camille@exemple.gouv.fr"),
      NOW,
      fetch,
    );

    expect(calls[1]?.body).toMatchObject({
      "m.new_content": {
        body: "✅ Traité par camille@exemple.gouv.fr (la page admin du site) le 9 décembre 2026 à 11:00 : laissée en ligne\n\nSignalement : x",
      },
    });
    expect(calls[2]?.body).toMatchObject({
      body: "Depuis la page admin du site, par camille@exemple.gouv.fr : Signalement traité : page laissée en ligne.",
    });
  });

  it("ne modifie pas un message qui ne porte pas ce signalement", async () => {
    const { fetch, calls } = fakeMatrix({
      ...ORIGINAL,
      content: { msgtype: "m.text", body: "autre" },
    });

    await announceDecision(CONFIG, decision("kept"), NOW, fetch);

    expect(calls.map(({ path }) => path)).toEqual([
      "/_matrix/client/v3/rooms/!salon%3Amatrix.test/event/<txn>",
      SEND,
      REACT,
    ]);
  });

  it("sans décision ni bouton quand la page n'existe plus", async () => {
    const { fetch, calls } = fakeMatrix();

    await announceDecision(CONFIG, decision("not-found"), NOW, fetch);

    expect(calls.map(({ path }) => path)).toEqual([SEND]);
    expect(calls[0]?.body).toMatchObject({
      body: "Depuis la page admin du site : Cette page n’est plus en ligne.",
    });
  });
});
