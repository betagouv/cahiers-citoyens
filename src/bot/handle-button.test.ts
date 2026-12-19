import { describe, expect, it } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import { handleButton } from "./handle-button";
import { threadReply } from "../lib/page-report/action-reply";
import { BOT, ROOM, fakeDeps } from "./test-bot-deps";

const MODERATOR = "@modo:matrix.test";

const BUTTON = {
  kind: "button",
  button: "hide",
  roomId: ROOM,
  reactionEventId: "$r",
  targetEventId: "$signalement",
  moderator: MODERATOR,
} as const;

const PAGE = {
  "fr.gouv.cahiers-citoyens.report": { notebook_id: "CC_A", page: 3 },
};

const REPORT: FetchedEvent = {
  eventId: "$signalement",
  sender: BOT,
  content: { msgtype: "m.text", body: "Signalement : x", ...PAGE },
};

// Réponse de l'assistant dans le fil du signalement, sous laquelle il a posé
// le bouton inverse.
const RESULT: FetchedEvent = {
  eventId: "$resultat",
  sender: BOT,
  content: {
    ...threadReply(
      "Page 3 du cahier CC_A masquée. Pour l’annuler, cliquez sur « Remettre en ligne » sous ce message.",
      "$signalement",
      "$x",
    ),
    ...PAGE,
  },
};

describe("handleButton", () => {
  it("masque la page d'un clic sur le signalement et répond dans son fil", async () => {
    const deps = fakeDeps("s1", [], { $signalement: REPORT });

    await handleButton(BUTTON, BOT, deps);

    expect(deps.trace).toEqual([
      ["fetch", ROOM, "$signalement"],
      ["typing", ROOM, BOT, true],
      ["hide", "CC_A", 3],
      [
        "send",
        ROOM,
        {
          ...threadReply(
            "Page 3 du cahier CC_A masquée. Pour l’annuler, cliquez sur « Remettre en ligne » sous ce message.",
            "$signalement",
            "$signalement",
          ),
          ...PAGE,
        },
        "button-$r",
      ],
      [
        "react",
        ROOM,
        "$sent-button-$r",
        "Remettre en ligne",
        "button-react-$r",
      ],
      [
        "audit",
        {
          matrixUser: MODERATOR,
          room: ROOM,
          tool: "hide_page",
          params: {
            notebookId: "CC_A",
            page: "3",
            targetEventId: "$signalement",
          },
          outcome: "hidden",
          confirmedBy: MODERATOR,
        },
      ],
      ["typing", ROOM, BOT, false],
    ]);
  });

  it("remet en ligne d'un clic sur une réponse, dans le fil du signalement", async () => {
    const deps = fakeDeps("s1", [], { $resultat: RESULT });

    await handleButton(
      { ...BUTTON, button: "show", targetEventId: "$resultat" },
      BOT,
      deps,
    );

    expect(deps.showPage).toHaveBeenCalledWith("CC_A", 3);
    expect(deps.send).toHaveBeenCalledWith(
      ROOM,
      {
        ...threadReply(
          "Page 3 du cahier CC_A remise en ligne. Pour la masquer de nouveau, cliquez sur « Masquer la page » sous ce message.",
          "$signalement",
          "$resultat",
        ),
        ...PAGE,
      },
      "button-$r",
    );
  });

  it.each<[string, FetchedEvent]>([
    ["d'un membre du salon", { ...REPORT, sender: "@alice:matrix.test" }],
    [
      "sans page",
      { ...REPORT, content: { msgtype: "m.text", body: "Signalement : x" } },
    ],
  ])("ignore sans répondre un clic sur un message %s", async (_case, event) => {
    const deps = fakeDeps("s1", [], { $signalement: event });

    await handleButton(BUTTON, BOT, deps);

    expect(deps.trace).toEqual([["fetch", ROOM, "$signalement"]]);
  });

  it("journalise un message illisible sans répondre", async () => {
    const deps = fakeDeps("s1", []);

    await handleButton(BUTTON, BOT, deps);

    expect(deps.trace).toEqual([
      ["fetch", ROOM, "$signalement"],
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
    ]);
  });
});
