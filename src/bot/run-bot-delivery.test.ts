import { expect, it } from "vitest";
import type { DeliveryReport } from "./delivery-transfer";
import { runBot } from "./run-bot";
import { ROOM, batch, fakeDeps } from "./test-bot-deps";

const SETTINGS = {
  roomIds: new Set([ROOM]),
  moderatorIds: new Set(["@modo:matrix.test"]),
};

it("dépose le ZIP d'un modérateur, puis poste le rapport après un lot suivant", async () => {
  const deps = fakeDeps("s1", [
    batch("s2", {
      events: [
        {
          kind: "file",
          roomId: ROOM,
          eventId: "$z",
          sender: "@modo:matrix.test",
          filename: "cahiers.zip",
          mxcUrl: "mxc://matrix.test/AbC123",
          threadRootId: undefined,
        },
      ],
    }),
    batch("s3"),
  ]);
  const reports: (DeliveryReport | undefined)[] = [
    undefined,
    { status: "failed" },
  ];
  deps.fetchDeliveryReport = async (reportUrl) => {
    deps.trace.push(["report", reportUrl]);
    return reports.shift();
  };

  await runBot(SETTINGS, deps);

  // Chaque appel par son nom, chaque envoi par son identifiant de transaction.
  const steps = deps.trace.map((entry) => {
    const call: readonly unknown[] = Array.isArray(entry) ? entry : [];
    return call[0] === "send" ? call[3] : call[0];
  });
  expect(steps.slice(2)).toEqual([
    "react",
    "typing",
    "download",
    "offer",
    "upload",
    "notify",
    "name",
    "delivery-$z",
    "audit",
    "typing",
    "token",
    "report",
    "sync",
    "token",
    "report",
    "delivery-report-$z",
    "audit",
  ]);
});
