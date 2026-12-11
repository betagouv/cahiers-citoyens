import { assert, vi } from "vitest";
import type { Fetch } from "../lib/tchap";
import type { BotLogLine, BotRuntime } from "./bot-job";
import { MEGOLM } from "./room-state";
import {
  type KeyDirectory,
  type PublishedKeys,
  isPublishedKeys,
  queryAnswer,
} from "./test-alice";

// Un environnement d'exécution factice pour `runBotJob` : serveur Matrix et
// routes du site.
export const ENV = {
  // Présente sur l'app du site, jamais lue par l'assistant.
  DATABASE_URL: "postgres://ecrivain@test/app",
  DATABASE_READONLY_URL: "postgres://lecteur@test/app",
  BOT_API_URL: "https://site.test",
  BOT_API_TOKEN: "jeton-api-fictif",
  TCHAP_HOMESERVER_URL: "https://matrix.test",
  TCHAP_ACCESS_TOKEN: "jeton-fictif",
  TCHAP_BOT_ROOM_IDS: "!equipe:matrix.test",
  TCHAP_MODERATOR_IDS: "@modo:matrix.test",
  BOT_CRYPTO_PASSPHRASE: "phrase-fictive",
};

const MENTION = {
  type: "m.room.message",
  event_id: "$q",
  sender: "@alice:matrix.test",
  content: {
    msgtype: "m.text",
    body: "Bonjour",
    "m.mentions": { user_ids: ["@bot:matrix.test"] },
  },
};

export function click(eventId: string, targetId: string, key: string) {
  return {
    type: "m.reaction",
    event_id: eventId,
    sender: "@modo:matrix.test",
    content: {
      "m.relates_to": {
        rel_type: "m.annotation",
        event_id: targetId,
        key,
      },
    },
  };
}

export const REPORT_ID = "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f";

// `$enbase` : un signalement du formulaire, enregistré en base.
function reportEvent(eventId: string) {
  const stored = eventId === "$enbase";
  return {
    event_id: eventId,
    sender: "@bot:matrix.test",
    content: {
      msgtype: "m.text",
      body: "…",
      ...(stored ? { formatted_body: "<p>…</p>" } : {}),
      "fr.gouv.cahiers-citoyens.report": {
        notebook_id: "CC_A",
        page: 3,
        ...(stored ? { report_id: REPORT_ID } : {}),
      },
    },
  };
}

interface ApiCall {
  method: string | undefined;
  path: string;
  authorization: string | null;
  body: unknown;
}

const STORAGE_URL = "https://s3.example.test";

const WHOAMI = { user_id: "@bot:matrix.test", device_id: "BOTDEVICE" };

// Une réponse à toute requête de clés : publication acceptée, aucun appareil
// trouvé.
const KEYS_ANSWER = {
  one_time_key_counts: { signed_curve25519: 50 },
  device_keys: {},
  failures: {},
};

// Les routes `/api/bot/*` du site : le worker prend la génération 1, un
// masquage réussit, une remise en ligne
// ne trouve pas la page, un dépôt reçoit ses URL signées, les autres
// écritures répondent 204.
function siteApi(url: string, init: RequestInit, calls: ApiCall[]): Response {
  const { pathname } = new URL(url);
  calls.push({
    method: init.method,
    path: pathname,
    authorization: new Headers(init.headers).get("authorization"),
    body: JSON.parse(String(init.body)),
  });
  if (pathname === "/api/bot/epoch") return Response.json({ epoch: 1 });
  if (pathname === "/api/bot/pages/hide") {
    return Response.json({ result: "hidden" });
  }
  if (pathname === "/api/bot/pages/show") {
    return Response.json({ result: "not-found" });
  }
  if (pathname === "/api/bot/deliveries") {
    return Response.json({
      delivery: "delivery-2026-12-10-0931.zip",
      upload_url: `${STORAGE_URL}/put/incoming/delivery-2026-12-10-0931.zip`,
      report_url: `${STORAGE_URL}/get/reports/delivery-2026-12-10-0931.json`,
      expires_at: "2026-12-10T09:46:00.000Z",
    });
  }
  if (pathname === "/api/bot/deliveries/notify") {
    return Response.json({ status: "accepted" }, { status: 202 });
  }
  if (pathname === "/api/bot/reports/status") {
    return Response.json({
      result: "updated",
      handledAt: "2026-12-09T10:00:00.000Z",
    });
  }
  return new Response(null, { status: 204 });
}

// Le stockage, par les URL signées : le dépôt est accepté, et son rapport
// déjà écrit.
function storage(url: string, init: RequestInit, calls: string[]): Response {
  calls.push(`${init.method} ${url}`);
  if (init.method === "PUT") return new Response(null, { status: 200 });
  return Response.json({
    status: "applied",
    notebooks: { published: 5, replaced: 0, unchanged: 0 },
    errors: [],
  });
}

// Un serveur Matrix factice : whoami, un lot avec une invitation, les
// événements donnés et les messages `toDevice` pour l'appareil, puis les
// réponses aux appels suivants. Le signal d'arrêt arrive pendant la
// synchronisation.
// Le salon chiffré par Megolm, ses membres présents, et les appareils que le
// serveur connaît.
export interface EncryptedRoom {
  members: string[];
  directory: KeyDirectory;
}

// L'état, les membres et les clés du salon : sans `encrypted`, un salon en
// clair dont le serveur ne connaît aucun appareil.
function roomServer(
  url: string,
  init: RequestInit,
  encrypted: EncryptedRoom | undefined,
): Response | undefined {
  if (url.includes("/state/")) {
    return encrypted !== undefined && url.endsWith("/m.room.encryption/")
      ? Response.json({ algorithm: MEGOLM })
      : Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
  }
  if (encrypted === undefined) return undefined;
  if (url.includes("/members")) {
    const chunk = encrypted.members.map((userId) => ({
      type: "m.room.member",
      state_key: userId,
      content: { membership: "join" },
    }));
    return Response.json({ chunk });
  }
  // Alice a ouvert la session Olm avec l'assistant : rien à réclamer.
  return url.endsWith("/keys/query")
    ? Response.json(queryAnswer(String(init.body), encrypted.directory))
    : undefined;
}

// Un lot avec une invitation, les événements donnés dans `!equipe` et les
// messages `toDevice` pour l'appareil.
function defaultSync(events: unknown[], toDevice: unknown[]) {
  return {
    next_batch: "s2",
    to_device: { events: toDevice },
    device_one_time_keys_count: { signed_curve25519: 50 },
    rooms: {
      join: { "!equipe:matrix.test": { timeline: { events } } },
      invite: { "!equipe:matrix.test": {} },
    },
  };
}

// `sync` remplace le corps de `/sync`, `routes` répond avant le serveur
// factice quand il rend une réponse.
export interface RuntimeOverrides {
  sync?: Record<string, unknown>;
  routes?: (url: string, init: RequestInit) => Response | undefined;
}

export function matrixRuntime(
  events: unknown[] = [MENTION],
  toDevice: unknown[] = [],
  encrypted?: EncryptedRoom,
  { sync, routes }: RuntimeOverrides = {},
): BotRuntime & {
  lines: BotLogLine[];
  urls: string[];
  api: ApiCall[];
  stored: string[];
} {
  const lines: BotLogLine[] = [];
  const urls: string[] = [];
  const api: ApiCall[] = [];
  const stored: string[] = [];
  let stop: (() => void) | undefined;
  const fetch = vi.fn<Fetch>(async (url, init) => {
    if (url.startsWith(ENV.BOT_API_URL)) return siteApi(url, init, api);
    if (url.startsWith(STORAGE_URL)) return storage(url, init, stored);
    urls.push(url.replace(/\?.*/, ""));
    if (url.includes("/sync")) stop?.();
    const routed = routes?.(url, init);
    if (routed !== undefined) return routed;
    if (url.endsWith("/whoami")) return Response.json(WHOAMI);
    const room = roomServer(url, init, encrypted);
    if (room !== undefined) return room;
    if (url.includes("/keys/")) return Response.json(KEYS_ANSWER);
    if (url.includes("/sync")) {
      return Response.json(sync ?? defaultSync(events, toDevice));
    }
    if (url.includes("/relations/")) return Response.json({ chunk: [] });
    if (url.includes("/media/download/")) return new Response("PK");
    if (url.endsWith("/displayname")) {
      return Response.json({ displayname: "Camille Martin" });
    }
    const fetched = /\/event\/%24(\w+)$/.exec(url)?.[1];
    if (fetched !== undefined) return Response.json(reportEvent(`$${fetched}`));
    return Response.json({ event_id: "$r" });
  });
  return {
    lines,
    urls,
    api,
    stored,
    fetch,
    log: (line) => lines.push(line),
    onStop: (listener) => {
      stop = listener;
    },
    sleep: vi.fn<BotRuntime["sleep"]>().mockResolvedValue(undefined),
  };
}

function hasStore(body: unknown): body is { store: string } {
  return (
    typeof body === "object" &&
    body !== null &&
    "store" in body &&
    typeof body.store === "string"
  );
}

// L'instantané envoyé à `PUT /api/bot/crypto-state`.
export function sentStore(runtime: ReturnType<typeof matrixRuntime>): string {
  const body = runtime.api.find(
    ({ path }) => path === "/api/bot/crypto-state",
  )?.body;
  assert(hasStore(body), "aucun instantané envoyé");
  return body.store;
}

// Les clés que l'appareil a publiées par `/keys/upload`.
export function publishedKeys(
  runtime: ReturnType<typeof matrixRuntime>,
): PublishedKeys {
  const upload = vi
    .mocked(runtime.fetch)
    .mock.calls.find(([url]) => url.endsWith("/keys/upload"));
  assert(upload !== undefined, "aucune publication de clés");
  const body: unknown = JSON.parse(String(upload[1].body));
  assert(isPublishedKeys(body), "aucune clé publiée");
  return body;
}

// Les corps envoyés aux adresses qui contiennent `path`.
export function sentBodies(
  runtime: ReturnType<typeof matrixRuntime>,
  path: string,
): unknown[] {
  return vi
    .mocked(runtime.fetch)
    .mock.calls.filter(([url]) => url.includes(path))
    .map(([, init]): unknown => JSON.parse(String(init.body)));
}

// Les messages entre appareils envoyés par l'assistant, par type.
export function sentToDevice(
  runtime: ReturnType<typeof matrixRuntime>,
): { eventType: string; body: unknown }[] {
  return vi
    .mocked(runtime.fetch)
    .mock.calls.filter(([url]) => url.includes("/sendToDevice/"))
    .map(([url, init]) => {
      const body: unknown = JSON.parse(String(init.body));
      const [type] = url.split("/sendToDevice/")[1].split("/");
      return { eventType: decodeURIComponent(type), body };
    });
}
