import {
  type RequestOptions,
  type TchapAccount,
  homeserverBase,
} from "./tchap";

// `mxc://<serveur>/<identifiant>`, l'adresse d'un fichier posté dans Matrix.
const MXC_URL = /^mxc:\/\/([^/]+)\/([^/]+)$/;

// Télécharge un fichier posté dans un salon, par l'API de médias
// authentifiée. Le jeton ne doit jamais apparaître dans une erreur.
export async function downloadTchapMedia(
  account: TchapAccount,
  mxcUrl: string,
  { fetch, timeoutMs = 60_000 }: RequestOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  const match = MXC_URL.exec(mxcUrl);
  if (match === null) throw new Error("Tchap : adresse de média invalide");
  const [, server, mediaId] = match;
  const response = await fetch(
    `${homeserverBase(account)}/_matrix/client/v1/media/download/${encodeURIComponent(server)}/${encodeURIComponent(mediaId)}`,
    {
      method: "GET",
      headers: { authorization: `Bearer ${account.accessToken}` },
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}
