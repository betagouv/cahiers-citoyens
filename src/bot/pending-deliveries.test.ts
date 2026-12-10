import { describe, expect, it } from "vitest";
import type { DeliveryReport } from "./delivery-transfer";
import type { PendingDelivery } from "./handle-delivery";
import { threadReply } from "./page-action";
import { checkPendingDeliveries } from "./pending-deliveries";
import { NOW, ROOM, fakeDeps } from "./test-bot-deps";

const MODERATOR = "@modo:matrix.test";

function pendingDelivery(eventId: string, deadline = NOW + 1): PendingDelivery {
  return {
    roomId: ROOM,
    eventId,
    threadRootId: eventId,
    sender: MODERATOR,
    filename: "cahiers.zip",
    delivery: "delivery-2026-12-10-0931.zip",
    reportUrl: `https://s3.example.test/get/${eventId}`,
    deadline,
  };
}

function reportDeps(reports: Record<string, DeliveryReport | Error>) {
  const deps = fakeDeps("s1", []);
  deps.fetchDeliveryReport = async (reportUrl) => {
    deps.trace.push(["report", reportUrl]);
    const report = reports[reportUrl];
    if (report instanceof Error) throw report;
    return report;
  };
  return deps;
}

function sent(eventId: string, text: string) {
  return [
    "send",
    ROOM,
    { ...threadReply(text, eventId, eventId), "m.mentions": {} },
    `delivery-report-${eventId}`,
  ];
}

function audit(eventId: string, outcome: string) {
  return [
    "audit",
    {
      matrixUser: MODERATOR,
      room: ROOM,
      tool: "delivery",
      params: {
        eventId,
        filename: "cahiers.zip",
        delivery: "delivery-2026-12-10-0931.zip",
      },
      outcome,
    },
  ];
}

describe("checkPendingDeliveries", () => {
  it("poste le rapport d'un dépôt publié et cesse de l'attendre", async () => {
    const deps = reportDeps({
      "https://s3.example.test/get/$a": {
        status: "applied",
        notebooks: { published: 5, replaced: 0, unchanged: 0 },
      },
    });
    const pending = [pendingDelivery("$a")];

    await checkPendingDeliveries(pending, deps);

    expect(deps.trace).toEqual([
      ["report", "https://s3.example.test/get/$a"],
      sent(
        "$a",
        "✅ delivery-2026-12-10-0931.zip publié : 5 nouveau(x) cahier(s), 0 remplacé(s), 0 inchangé(s).",
      ),
      audit("$a", "applied"),
    ]);
    expect(pending).toEqual([]);
  });

  it("liste 20 erreurs d'un dépôt refusé et compte les autres", async () => {
    const errors = Array.from({ length: 22 }, (_, index) => ({
      notebook: `CC_${index + 1}`,
      page: 1,
      message: "Image absente",
    }));
    const deps = reportDeps({
      "https://s3.example.test/get/$r": { status: "rejected", errors },
    });

    await checkPendingDeliveries([pendingDelivery("$r")], deps);

    expect(deps.trace[1]).toEqual(
      sent(
        "$r",
        [
          "❌ delivery-2026-12-10-0931.zip refusé, rien n’est publié. 22 erreur(s) :",
          ...errors
            .slice(0, 20)
            .map(({ notebook }) => `- ${notebook}, page 1 : Image absente`),
          "… et 2 autre(s).",
        ].join("\n"),
      ),
    );
    expect(deps.trace[2]).toEqual(audit("$r", "rejected"));
  });

  it("attend encore un rapport absent ou illisible avant la date limite", async () => {
    const deps = reportDeps({
      "https://s3.example.test/get/$e": new Error("Stockage en 500"),
    });
    const pending = [pendingDelivery("$m"), pendingDelivery("$e")];

    await checkPendingDeliveries(pending, deps);

    expect(deps.trace).toEqual([
      ["report", "https://s3.example.test/get/$m"],
      ["report", "https://s3.example.test/get/$e"],
      [
        "log",
        {
          event: "bot.delivery-failed",
          step: "report",
          error: "Stockage en 500",
        },
      ],
    ]);
    expect(pending.map(({ eventId }) => eventId)).toEqual(["$m", "$e"]);
  });

  it("cesse d'attendre après la date limite et le dit dans le fil", async () => {
    const deps = fakeDeps("s1", []);
    const pending = [pendingDelivery("$m"), pendingDelivery("$t", NOW)];

    await checkPendingDeliveries(pending, deps);

    expect(deps.trace.slice(2)).toEqual([
      sent(
        "$t",
        "Pas encore de rapport pour delivery-2026-12-10-0931.zip après 75 min. L’équipe est prévenue par les alertes de l’ingestion.",
      ),
      audit("$t", "no-report"),
    ]);
    expect(pending.map(({ eventId }) => eventId)).toEqual(["$m"]);
  });
});
