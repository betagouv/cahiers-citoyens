import {
  KeysBackupRequest,
  KeysClaimRequest,
  KeysQueryRequest,
  RoomMessageRequest,
  SignatureUploadRequest,
  ToDeviceRequest,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { describe, expect, it, vi } from "vitest";
import type { KeysRequest } from "../lib/tchap-keys";
import type { BotEvent } from "./bot-deps";
import {
  type DeviceDeps,
  type RequestQueue,
  sendOutgoingRequests,
  sendRequest,
} from "./device-requests";

// Un serveur qui répond `{}` à tout, sauf aux genres de `refused`.
function fakeServer(refused: KeysRequest["kind"][] = []): DeviceDeps & {
  sent: KeysRequest[];
  lines: BotEvent[];
} {
  const sent: KeysRequest[] = [];
  const lines: BotEvent[] = [];
  return {
    sent,
    lines,
    async sendKeysRequest(request) {
      sent.push(request);
      if (refused.includes(request.kind)) throw new Error("Tchap en 502");
      return "{}";
    },
    log: (line) => lines.push(line),
  };
}

function fakeQueue(
  requests: Awaited<ReturnType<RequestQueue["outgoingRequests"]>>,
) {
  return {
    outgoingRequests: vi.fn<RequestQueue["outgoingRequests"]>(
      async () => requests,
    ),
    markRequestAsSent: vi.fn<RequestQueue["markRequestAsSent"]>(
      async () => true,
    ),
  };
}

describe("sendOutgoingRequests", () => {
  it("envoie chaque requête à sa route, marque chacune envoyée et journalise celles qu'il ne sait pas envoyer", async () => {
    const queue = fakeQueue([
      new KeysQueryRequest("q", '{"device_keys":{}}'),
      new KeysClaimRequest("c", '{"one_time_keys":{}}'),
      new SignatureUploadRequest("s", "{}"),
      new ToDeviceRequest("t", "m.room_key", "txn1", '{"messages":{}}'),
      new RoomMessageRequest(
        "r",
        "!salon:matrix.test",
        "txn2",
        "m.key.verification.ready",
        "{}",
      ),
      new KeysBackupRequest("b", "{}", "1"),
    ]);
    const server = fakeServer();

    await sendOutgoingRequests(queue, server);

    expect(server.sent.map(({ kind }) => kind)).toEqual([
      "keys-query",
      "keys-claim",
      "signature-upload",
      "to-device",
    ]);
    expect(queue.markRequestAsSent.mock.calls.map(([id]) => id)).toEqual([
      "q",
      "c",
      "s",
      "t",
    ]);
    expect(server.lines).toEqual([
      { event: "bot.crypto-request-skipped", request: "RoomMessageRequest" },
      { event: "bot.crypto-request-skipped", request: "KeysBackupRequest" },
    ]);
  });
});

describe("sendRequest", () => {
  it("envoie une demande de clés ou un message entre appareils, puis rend la réponse à l'appareil", async () => {
    const queue = fakeQueue([]);
    const server = fakeServer();

    await sendRequest(queue, new KeysClaimRequest("c", "{}"), server);
    await sendRequest(
      queue,
      new ToDeviceRequest("t", "m.room.encrypted", "txn1", '{"messages":{}}'),
      server,
    );

    expect(server.sent).toEqual([
      { kind: "keys-claim", body: "{}" },
      {
        kind: "to-device",
        eventType: "m.room.encrypted",
        txnId: "txn1",
        body: '{"messages":{}}',
      },
    ]);
    expect(queue.markRequestAsSent.mock.calls).toEqual([
      ["c", new KeysClaimRequest("c", "{}").type, "{}"],
      ["t", new ToDeviceRequest("t", "", "", "").type, "{}"],
    ]);
  });

  it("lève sur un refus, sans marquer la requête envoyée", async () => {
    const queue = fakeQueue([]);

    await expect(
      sendRequest(
        queue,
        new ToDeviceRequest("t", "m.room.encrypted", "txn1", "{}"),
        fakeServer(["to-device"]),
      ),
    ).rejects.toThrow(/^Tchap en 502$/);
    expect(queue.markRequestAsSent).not.toHaveBeenCalled();
  });
});
