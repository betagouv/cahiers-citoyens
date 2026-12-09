import {
  type RequestOptions,
  type TchapAccount,
  homeserverBase,
} from "./tchap";

function parseDisplayName(json: unknown): string {
  if (
    typeof json === "object" &&
    json !== null &&
    "displayname" in json &&
    typeof json.displayname === "string" &&
    json.displayname.trim() !== ""
  ) {
    return json.displayname.trim();
  }
  throw new Error("Tchap : nom affiché absent");
}

// Le nom qu'un compte montre dans Tchap. Le jeton ne doit jamais apparaître
// dans une erreur.
export async function fetchDisplayName(
  account: TchapAccount,
  userId: string,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<string> {
  const user = encodeURIComponent(userId);
  const response = await fetch(
    `${homeserverBase(account)}/_matrix/client/v3/profile/${user}/displayname`,
    {
      method: "GET",
      headers: { authorization: `Bearer ${account.accessToken}` },
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  return parseDisplayName(await response.json());
}
