// Envoi d'un message dans un salon Tchap (Matrix) avec le jeton d'un compte
// de service. Le jeton ne doit jamais apparaître dans un log ni une erreur.

// Le compte de service, sans salon : l'assistant répond dans plusieurs salons.
export interface TchapAccount {
  homeserverUrl: string;
  accessToken: string;
}

export interface TchapConfig extends TchapAccount {
  roomId: string;
}

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export interface SendOptions {
  fetch: Fetch;
  // Identifiant de transaction : Matrix ignore un second envoi du même.
  txnId: string;
  timeoutMs?: number;
}

export interface RequestOptions {
  fetch: Fetch;
  timeoutMs?: number;
}

// Une variable absente ou vide : le compte n'est pas configuré.
export function parseTchapAccount(
  env: Record<string, string | undefined>,
): TchapAccount | undefined {
  const homeserverUrl = env.TCHAP_HOMESERVER_URL?.trim();
  const accessToken = env.TCHAP_ACCESS_TOKEN?.trim();
  if (!homeserverUrl || !accessToken) return undefined;
  return { homeserverUrl, accessToken };
}

export function parseTchapConfig(
  env: Record<string, string | undefined>,
): TchapConfig | undefined {
  const account = parseTchapAccount(env);
  const roomId = env.TCHAP_ROOM_ID?.trim();
  if (!account || !roomId) return undefined;
  return { ...account, roomId };
}

// Clés propres à l'application dans le contenu d'un message : Matrix les
// transmet telles quelles, les clients les ignorent, l'assistant les relit.
export const REPORT_KEY = "fr.gouv.cahiers-citoyens.report";

// Contenu de `REPORT_KEY`. `report_id` : la ligne de `reports` d'un signalement
// du formulaire, absente des avis d'ingestion et des signalements plus anciens.
export interface ReportKeyContent {
  notebook_id: string;
  page: number;
  report_id?: string;
}

// Le salon d'une invitation soumise à l'admin par l'assistant, sur le message
// qui la lui présente : la décision de l'admin s'y relit.
export const ROOM_REQUEST_KEY = "fr.gouv.cahiers-citoyens.room-request";

export interface RoomRequestKeyContent {
  room_id: string;
  inviter: string;
  name?: string;
}

export const PAGE_ACTION_KINDS = ["hide", "show", "keep"] as const;

export type PageActionKind = (typeof PAGE_ACTION_KINDS)[number];

// Matrix n'a pas de boutons : une réaction en texte libre en tient lieu, et
// un clic sur une réaction existante l'ajoute au nom du modérateur.
export const PAGE_BUTTONS: Record<PageActionKind, string> = {
  hide: "Masquer la page",
  show: "Remettre en ligne",
  keep: "Laisser en ligne",
};

export interface TchapTextContent {
  msgtype: "m.text";
  body: string;
  // Mise en page du message ; `body` reste le texte des clients sans HTML.
  format?: "org.matrix.custom.html";
  formatted_body?: string;
  // Réponse dans un fil. `is_falling_back` : un client sans fils
  // l'affiche comme une réponse au message cité.
  "m.relates_to"?: {
    rel_type: "m.thread";
    event_id: string;
    is_falling_back: true;
    "m.in_reply_to": { event_id: string };
  };
  // Page visée, sur un signalement ou un message qui porte un bouton.
  // Comptes notifiés. Vide, le message ne notifie personne, même s'il cite
  // des comptes : les clients n'y cherchent plus de nom.
  "m.mentions"?: { user_ids?: string[] };
  [REPORT_KEY]?: ReportKeyContent;
  [ROOM_REQUEST_KEY]?: RoomRequestKeyContent;
}

export interface TchapImageContent {
  msgtype: "m.image";
  // Avec `filename`, `body` est la légende affichée sous l'image.
  body: string;
  filename?: string;
  format?: "org.matrix.custom.html";
  formatted_body?: string;
  // `mxc://…` renvoyé par `uploadTchapMedia`.
  url: string;
  info: { mimetype: string; size: number; w: number; h: number };
  [REPORT_KEY]?: ReportKeyContent;
}

export type TchapMessageContent = TchapTextContent | TchapImageContent;

// Modification d'un message : les clients affichent `m.new_content` à la
// place du message visé, les autres ce texte de secours, préfixé de `* `.
export interface TchapEditContent {
  msgtype: "m.text";
  body: string;
  format?: "org.matrix.custom.html";
  formatted_body?: string;
  "m.new_content": TchapMessageContent;
  "m.relates_to": { rel_type: "m.replace"; event_id: string };
}

export type TchapOutgoingContent = TchapMessageContent | TchapEditContent;

export interface TchapMedia {
  bytes: Uint8Array<ArrayBuffer>;
  contentType: string;
  filename: string;
}

export function homeserverBase(config: TchapAccount): string {
  return config.homeserverUrl.replace(/\/+$/, "");
}

function parseEventId(json: unknown): string {
  if (
    typeof json === "object" &&
    json !== null &&
    "event_id" in json &&
    typeof json.event_id === "string"
  ) {
    return json.event_id;
  }
  throw new Error("Tchap : réponse d'envoi invalide");
}

// Poste un événement tel quel et renvoie son identifiant. Le contenu part
// comme il est donné : le chiffrer ou non relève de l'appelant.
export async function putRoomEvent(
  account: TchapAccount,
  roomId: string,
  eventType: string,
  content: object,
  { fetch, txnId, timeoutMs = 10_000 }: SendOptions,
): Promise<string> {
  const room = encodeURIComponent(roomId);
  const type = encodeURIComponent(eventType);
  const url = `${homeserverBase(account)}/_matrix/client/v3/rooms/${room}/send/${type}/${encodeURIComponent(txnId)}`;
  const response = await fetch(url, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${account.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(content),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  return parseEventId(await response.json());
}

// Message du site dans le salon de modération, toujours en clair : le site
// n'a pas d'appareil de chiffrement. Renvoie l'identifiant du message posté,
// pour y réagir ensuite.
export function sendTchapMessage(
  config: TchapConfig,
  content: TchapOutgoingContent,
  options: SendOptions,
): Promise<string> {
  return putRoomEvent(
    config,
    config.roomId,
    "m.room.message",
    content,
    options,
  );
}

function parseContentUri(json: unknown): string {
  if (
    typeof json === "object" &&
    json !== null &&
    "content_uri" in json &&
    typeof json.content_uri === "string" &&
    json.content_uri.startsWith("mxc://")
  ) {
    return json.content_uri;
  }
  throw new Error("Tchap : réponse d'envoi de média invalide");
}

// Dépose le fichier sur le serveur Matrix et renvoie son adresse `mxc://`,
// à citer ensuite dans un message `m.image`.
export async function uploadTchapMedia(
  config: TchapConfig,
  { bytes, contentType, filename }: TchapMedia,
  { fetch, timeoutMs = 30_000 }: RequestOptions,
): Promise<string> {
  const url = `${homeserverBase(config)}/_matrix/media/v3/upload?filename=${encodeURIComponent(filename)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.accessToken}`,
      "content-type": contentType,
    },
    body: bytes,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  return parseContentUri(await response.json());
}
