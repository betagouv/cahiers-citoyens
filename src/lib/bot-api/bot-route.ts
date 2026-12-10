import { hasBearerToken } from "../delivery-notify/bearer-token";

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

// Le cadre commun des routes de l'assistant : jeton `BOT_API_TOKEN`. Sans
// jeton configuré, 503 : le site n'accepte aucune écriture de l'assistant.
// Les refus partent sans corps.
function refusal(request: Request): Response | undefined {
  const expected = process.env.BOT_API_TOKEN;
  if (!expected) return new Response(null, { status: 503 });
  if (!hasBearerToken(request.headers.get("authorization"), expected)) {
    return new Response(null, { status: 401 });
  }
  return undefined;
}

// Une route sans corps : le corps reçu est ignoré.
export async function handleBotCall(
  request: Request,
  act: () => Promise<Response>,
): Promise<Response> {
  return refusal(request) ?? act();
}

// Une route dont le corps JSON est validé par `parse`.
export async function handleBotRequest<T>(
  request: Request,
  parse: (body: unknown) => T | undefined,
  act: (input: T) => Promise<Response>,
): Promise<Response> {
  const refused = refusal(request);
  if (refused !== undefined) return refused;
  const input = parse(await readJson(request));
  if (input === undefined) return new Response(null, { status: 400 });
  return act(input);
}

export function botJson(body: Record<string, string | number>): Response {
  return Response.json(body, { headers: { "cache-control": "no-store" } });
}

export function botNoContent(): Response {
  return new Response(null, { status: 204 });
}
