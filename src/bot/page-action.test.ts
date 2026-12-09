import { describe, expect, it } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import {
  type PageAction,
  type Preview,
  isExpired,
  parsePreview,
  previewContent,
  previewText,
  resultText,
} from "./page-action";

const BOT = "@bot:matrix.test";
const HIDE: PageAction = {
  kind: "hide",
  notebookId: "CC_A",
  page: 3,
  requestedBy: "@alice:matrix.test",
};

function previewEvent(content: Record<string, unknown>): FetchedEvent {
  return {
    eventId: "$apercu",
    sender: BOT,
    sentAt: new Date("2026-12-09T10:00:00Z"),
    content,
  };
}

describe("previewText", () => {
  it("décrit le masquage et la confirmation attendue", () => {
    expect(previewText(HIDE)).toBe(
      "Masquer la page 3 du cahier CC_A ? Elle disparaîtra du site et de la recherche jusqu’à ce qu’on la démasque, ou qu’une version au texte corrigé arrive. Un modérateur confirme en réagissant ✅ à ce message (valable 24 h).",
    );
  });

  it("décrit la remise en ligne", () => {
    expect(previewText({ ...HIDE, kind: "show" })).toBe(
      "Remettre en ligne la page 3 du cahier CC_A ? Elle reviendra sur le site et dans la recherche. Un modérateur confirme en réagissant ✅ à ce message (valable 24 h).",
    );
  });
});

describe("previewContent et parsePreview", () => {
  it("relisent l'action portée par l'aperçu, dans son fil", () => {
    const content = previewContent(HIDE, "$racine", "$question");

    expect(content).toEqual({
      msgtype: "m.text",
      body: previewText(HIDE),
      "m.relates_to": {
        rel_type: "m.thread",
        event_id: "$racine",
        is_falling_back: true,
        "m.in_reply_to": { event_id: "$question" },
      },
      "fr.gouv.cahiers-citoyens.action": {
        kind: "hide",
        notebook_id: "CC_A",
        page: 3,
        requested_by: "@alice:matrix.test",
      },
    });
    expect(parsePreview(previewEvent({ ...content }), BOT)).toEqual({
      eventId: "$apercu",
      threadRootId: "$racine",
      sentAt: new Date("2026-12-09T10:00:00Z"),
      action: HIDE,
    });
  });

  const ACTION = {
    kind: "show",
    notebook_id: "CC_A",
    page: 3,
    requested_by: "@alice:matrix.test",
  };

  it("prend l'aperçu pour racine quand il n'est dans aucun fil", () => {
    expect(
      parsePreview(
        previewEvent({ "fr.gouv.cahiers-citoyens.action": ACTION }),
        BOT,
      )?.threadRootId,
    ).toBe("$apercu");
  });

  it("refuse un message qui n'est pas de l'assistant", () => {
    expect(
      parsePreview(
        {
          ...previewEvent({ "fr.gouv.cahiers-citoyens.action": ACTION }),
          sender: "@alice:matrix.test",
        },
        BOT,
      ),
    ).toBeUndefined();
  });

  it.each<[string, unknown]>([
    ["absente", undefined],
    ["textuelle", "hide"],
    ["d'un autre type", { ...ACTION, kind: "delete" }],
    ["sans cahier", { ...ACTION, notebook_id: 1 }],
    ["sans page", { ...ACTION, page: "3" }],
    ["sans demandeur", { ...ACTION, requested_by: undefined }],
  ])("refuse une action %s", (_case, action) => {
    expect(
      parsePreview(
        previewEvent({ "fr.gouv.cahiers-citoyens.action": action }),
        BOT,
      ),
    ).toBeUndefined();
  });
});

describe("isExpired", () => {
  const preview: Preview = {
    eventId: "$apercu",
    threadRootId: "$racine",
    sentAt: new Date("2026-12-08T10:00:00Z"),
    action: HIDE,
  };

  it("garde l'aperçu valable 24 h, pas au-delà", () => {
    expect(isExpired(preview, new Date("2026-12-09T10:00:00Z"))).toBe(false);
    expect(isExpired(preview, new Date("2026-12-09T10:00:01Z"))).toBe(true);
  });
});

describe("resultText", () => {
  it.each([
    ["hidden", "Page 3 du cahier CC_A masquée."],
    ["already-hidden", "La page 3 du cahier CC_A était déjà masquée."],
    ["shown", "Page 3 du cahier CC_A remise en ligne."],
    ["already-visible", "La page 3 du cahier CC_A était déjà en ligne."],
    ["not-found", "Cette page n’est plus en ligne."],
  ] as const)("annonce le résultat %s", (result, text) => {
    expect(resultText(HIDE, result)).toBe(text);
  });
});
