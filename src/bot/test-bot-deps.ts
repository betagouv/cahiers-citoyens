import { vi } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import type { BotAskOutcome, BotDeps } from "./bot-deps";
import type { BotDevice } from "./crypto-device";
import type { SyncBatch, SyncCryptoChanges } from "./matrix-sync";
import type { RoomInvite } from "./room-invite";
import type { BotSettings } from "./run-bot";
import { SEAL, fakeRoomDeps, fakeRoomStore } from "./test-bot-rooms";

// La génération que prend le faux worker au démarrage.
export const EPOCH = 7;

export const BOT = "@bot:matrix.test";
export const DEVICE = "BOTDEVICE";
export const ROOM = "!equipe:matrix.test";
export const HANDLED_AT = new Date("2026-12-09T10:00:00Z");

// `ROOM` est en base, scellé ; aucun admin.
export const SETTINGS: BotSettings = {
  envRoomIds: new Set(),
  moderatorIds: new Set(["@modo:matrix.test"]),
  adminIds: new Set(),
  seal: SEAL,
};

export const SEALED_ROOM = SEAL.seal({
  roomId: ROOM,
  approvedBy: "@admin:matrix.test",
  approvedAt: "2026-12-01T09:00:00.000Z",
});

const ANSWER: BotAskOutcome = {
  status: "answered",
  answer: "12 cahiers.",
  queries: ["select 12"],
};

function fakeAskDeps(
  trace: unknown[],
): Pick<BotDeps, "ask" | "answersAnalytics"> {
  return {
    ask: vi.fn<BotDeps["ask"]>(async (question, history, firstName) => {
      trace.push([
        "ask",
        question,
        ...(history.length === 0 ? [] : [history]),
        ...(firstName === undefined ? [] : [{ firstName }]),
      ]);
      return ANSWER;
    }),
    answersAnalytics: false,
  };
}

// Relectures servies par `events`, `threads` et `recent` ; une absence vaut
// un 404.
function fakeReads(
  trace: unknown[],
  events: Record<string, FetchedEvent>,
  threads: Record<string, FetchedEvent[]>,
  recent: Record<string, FetchedEvent[]>,
): Pick<BotDeps, "fetchEvent" | "fetchThread" | "fetchRecent"> {
  return {
    fetchEvent: vi.fn(async (roomId: string, eventId: string) => {
      trace.push(["fetch", roomId, eventId]);
      const event = events[eventId];
      if (event === undefined) throw new Error("Tchap en 404");
      return event;
    }),
    fetchThread: vi.fn(async (roomId: string, rootId: string) => {
      trace.push(["thread", roomId, rootId]);
      const replies = threads[rootId];
      if (replies === undefined) throw new Error("Tchap en 404");
      return replies;
    }),
    fetchRecent: vi.fn(async (roomId: string) => {
      trace.push(["recent", roomId]);
      const messages = recent[roomId];
      if (messages === undefined) throw new Error("Tchap en 404");
      return messages;
    }),
  };
}

// La décision inscrite à `HANDLED_AT`, par « Camille Martin ».
function fakeReportDeps(
  trace: unknown[],
): Pick<BotDeps, "setReportStatus" | "displayName"> {
  return {
    setReportStatus: vi.fn<BotDeps["setReportStatus"]>(async (change) => {
      trace.push(["status", change]);
      return { result: "updated", handledAt: HANDLED_AT };
    }),
    displayName: vi.fn(async (userId: string) => {
      trace.push(["name", userId]);
      return "Camille Martin";
    }),
  };
}

// L'heure du faux environnement, que `now` renvoie.
export const NOW = Date.parse("2026-12-10T09:31:00Z");

// Un dépôt qui passe : fichier téléchargé, URL signées du dépôt de la
// minute, envoi accepté, rapport pas encore écrit.
function fakeDeliveryDeps(
  trace: unknown[],
): Pick<
  BotDeps,
  | "downloadMedia"
  | "offerDelivery"
  | "uploadDelivery"
  | "notifyDelivery"
  | "fetchDeliveryReport"
  | "now"
> {
  return {
    downloadMedia: vi.fn(async (mxcUrl: string) => {
      trace.push(["download", mxcUrl]);
      return new TextEncoder().encode("PK");
    }),
    offerDelivery: vi.fn<BotDeps["offerDelivery"]>(async () => {
      trace.push(["offer"]);
      return {
        kind: "offered",
        delivery: "delivery-2026-12-10-0931.zip",
        uploadUrl: "https://s3.example.test/put",
        reportUrl: "https://s3.example.test/get",
      };
    }),
    uploadDelivery: vi.fn(async (uploadUrl: string, bytes: Uint8Array) => {
      trace.push(["upload", uploadUrl, new TextDecoder().decode(bytes)]);
    }),
    notifyDelivery: vi.fn(async () => {
      trace.push(["notify"]);
    }),
    fetchDeliveryReport: vi.fn<BotDeps["fetchDeliveryReport"]>(
      async (reportUrl) => {
        trace.push(["report", reportUrl]);
        return undefined;
      },
    ),
    now: vi.fn(() => NOW),
  };
}

export const NO_CRYPTO_CHANGES: SyncCryptoChanges = {
  toDeviceEvents: [],
  changedUserIds: [],
  leftUserIds: [],
  oneTimeKeyCounts: {},
  unusedFallbackKeyTypes: undefined,
  roomStates: {},
};

// Une invitation d'Alice dans un salon sans nom, en clair.
export function invite(
  roomId: string,
  overrides: Partial<RoomInvite> = {},
): RoomInvite {
  return {
    roomId,
    inviter: "@alice:matrix.test",
    name: undefined,
    encrypted: false,
    ...overrides,
  };
}

export function batch(
  nextBatch: string,
  overrides: Partial<SyncBatch> = {},
): SyncBatch {
  return {
    nextBatch,
    events: [],
    invites: [],
    leftRoomIds: [],
    ...overrides,
  };
}

// Le worker prend la génération `EPOCH`, relit `token` sans appareil et
// `ROOM` scellé, et chaque écriture de l'état réussit.
function fakeStateDeps(
  trace: unknown[],
  token: string | undefined,
): Pick<
  BotDeps,
  | "claimEpoch"
  | "readCryptoState"
  | "writeCryptoState"
  | keyof ReturnType<typeof fakeRoomStore>
> {
  return {
    ...fakeRoomStore(trace, [SEALED_ROOM]),
    claimEpoch: vi.fn(async () => EPOCH),
    readCryptoState: async () => ({ token, device: undefined }),
    writeCryptoState: vi.fn<BotDeps["writeCryptoState"]>(async (state) => {
      trace.push(["state", state.token]);
      return "written";
    }),
  };
}

// Un appareil qui accepte chaque lot et rend chaque événement tel quel ; son
// instantané est `instantané`.
export function fakeDevice(): BotDevice {
  return {
    identityKey: "cle-identite",
    receiveSync: vi.fn(async () => {}),
    decryptEvent: vi.fn<BotDevice["decryptEvent"]>(
      async (_roomId, event) => event,
    ),
    // Les traitements écrivent par `fakeDeps`, jamais par l'appareil.
    resolveRoom: vi.fn<BotDevice["resolveRoom"]>(),
    snapshot: vi.fn(async () => ({ deviceId: DEVICE, store: "instantané" })),
  };
}

// Un faux environnement qui trace chaque appel, rejoue les lots de `/sync`
// dans l'ordre, puis s'arrête quand il n'en reste plus. `events` tient lieu
// des événements que le serveur renvoie à la relecture, `threads` des
// réponses de chaque fil, par racine, `recent` des derniers messages de
// chaque salon.
export function fakeDeps(
  token: string | undefined,
  syncs: (SyncBatch | Error)[],
  events: Record<string, FetchedEvent> = {},
  threads: Record<string, FetchedEvent[]> = {},
  recent: Record<string, FetchedEvent[]> = {},
): BotDeps & { trace: unknown[] } {
  const trace: unknown[] = [];
  const deps: BotDeps & { trace: unknown[] } = {
    trace,
    whoAmI: async () => ({ userId: BOT, deviceId: DEVICE }),
    ...fakeStateDeps(trace, token),
    // Les lectures restent celles de ce faux environnement, relues à l'appel :
    // un test peut les remplacer après coup.
    openDevice: vi.fn(async () => ({
      device: fakeDevice(),
      reads: deps,
      writes: deps,
    })),
    sync: vi.fn(async (since: string | undefined) => {
      trace.push(["sync", since]);
      // `shouldStop` arrête la boucle avant que la liste soit vide.
      const [next] = syncs.splice(0, 1);
      if (next instanceof Error) throw next;
      return next;
    }),
    ...fakeRoomDeps(trace, BOT),
    react: vi.fn(async (roomId, eventId, key, txnId) => {
      trace.push(["react", roomId, eventId, key, txnId]);
    }),
    typing: vi.fn(async (roomId: string, userId: string, on: boolean) => {
      trace.push(["typing", roomId, userId, on]);
    }),
    send: vi.fn(async (roomId, content, txnId) => {
      trace.push(["send", roomId, content, txnId]);
      return `$sent-${txnId}`;
    }),
    ...fakeReads(trace, events, threads, recent),
    hidePage: vi.fn<BotDeps["hidePage"]>(async (notebookId, page) => {
      trace.push(["hide", notebookId, page]);
      return "hidden";
    }),
    showPage: vi.fn<BotDeps["showPage"]>(async (notebookId, page) => {
      trace.push(["show", notebookId, page]);
      return "shown";
    }),
    ...fakeReportDeps(trace),
    ...fakeDeliveryDeps(trace),
    ...fakeAskDeps(trace),
    recordAudit: vi.fn(async (row) => {
      trace.push(["audit", row]);
    }),
    sleep: vi.fn(async (ms: number) => {
      trace.push(["sleep", ms]);
    }),
    log: vi.fn((line) => {
      trace.push(["log", line]);
    }),
    shouldStop: () => syncs.length === 0,
  };
  return deps;
}
