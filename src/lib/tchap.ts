// Envoi d'un message dans un salon Tchap (Matrix) avec le jeton d'un compte
// de service. Le jeton ne doit jamais apparaître dans un log ni une erreur.

export interface TchapConfig {
  homeserverUrl: string;
  accessToken: string;
  roomId: string;
}

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export interface SendOptions {
  fetch: Fetch;
  // Identifiant de transaction : Matrix ignore un second envoi du même.
  txnId: string;
  timeoutMs?: number;
}

// Une variable absente ou vide : l'envoi n'est pas configuré.
export function parseTchapConfig(
  env: Record<string, string | undefined>,
): TchapConfig | undefined {
  const homeserverUrl = env.TCHAP_HOMESERVER_URL?.trim();
  const accessToken = env.TCHAP_ACCESS_TOKEN?.trim();
  const roomId = env.TCHAP_ROOM_ID?.trim();
  if (!homeserverUrl || !accessToken || !roomId) return undefined;
  return { homeserverUrl, accessToken, roomId };
}

export async function sendTchapMessage(
  config: TchapConfig,
  text: string,
  { fetch, txnId, timeoutMs = 10_000 }: SendOptions,
): Promise<void> {
  const base = config.homeserverUrl.replace(/\/+$/, "");
  const room = encodeURIComponent(config.roomId);
  const url = `${base}/_matrix/client/v3/rooms/${room}/send/m.room.message/${encodeURIComponent(txnId)}`;
  const response = await fetch(url, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${config.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ msgtype: "m.text", body: text }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
}
