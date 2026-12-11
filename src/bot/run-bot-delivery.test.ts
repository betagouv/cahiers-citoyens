import { expect, it } from "vitest";
import type { CryptoWriteResult } from "../lib/bot-api/crypto-state-store";
import type { DeliveryReport } from "./delivery-transfer";
import type { RoomFile } from "./matrix-sync";
import { runBot } from "./run-bot";
import { EPOCH, ROOM, batch, fakeDeps } from "./test-bot-deps";

const SETTINGS = {
  roomIds: new Set([ROOM]),
  moderatorIds: new Set(["@modo:matrix.test"]),
};

const ZIP: RoomFile = {
  kind: "file",
  roomId: ROOM,
  eventId: "$z",
  sender: "@modo:matrix.test",
  filename: "cahiers.zip",
  source: { kind: "plain", mxcUrl: "mxc://matrix.test/AbC123" },
  threadRootId: undefined,
};

// Un rapport posté dans un salon chiffré fait avancer l'appareil hors de tout
// lot : l'état se garde après chaque relecture des dépôts en attente.
it("dépose le ZIP d'un modérateur, puis poste le rapport après un lot suivant", async () => {
  const deps = fakeDeps("s1", [batch("s2", { events: [ZIP] }), batch("s3")]);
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
    "state",
    "report",
    "state",
    "sync",
    "state",
    "report",
    "delivery-report-$z",
    "audit",
    "state",
  ]);
});

it("cesse quand l'état gardé après la relecture d'un dépôt est refusé", async () => {
  const deps = fakeDeps("s1", [batch("s2", { events: [ZIP] }), batch("s3")]);
  const results: CryptoWriteResult[] = ["written", "superseded"];
  deps.writeCryptoState = async (state) => {
    deps.trace.push(["state", state.token]);
    return results.shift() ?? "written";
  };
  const superseded = ["log", { event: "bot.superseded", epoch: EPOCH }];
  deps.shouldStop = () =>
    deps.trace.some(
      (entry) => JSON.stringify(entry) === JSON.stringify(superseded),
    );

  await runBot(SETTINGS, deps);

  expect(
    deps.trace.filter(
      (entry) =>
        Array.isArray(entry) && ["state", "sync"].includes(String(entry[0])),
    ),
  ).toEqual([
    ["sync", "s1"],
    ["state", "s2"],
    ["state", "s2"],
  ]);
  expect(deps.trace.at(-1)).toEqual(superseded);
});
