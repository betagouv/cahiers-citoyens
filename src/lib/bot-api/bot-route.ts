import { hasBearerToken } from "../delivery-notify/bearer-token";

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

// Le cadre commun des routes de l'assistant : jeton `BOT_API_TOKEN`, puis
// corps JSON validé par `parse`. Sans jeton configuré, 503 : le site n'accepte
// aucune écriture de l'assistant. Les refus partent sans corps.
export async function handleBotRequest<T>(
  request: Request,
  parse: (body: unknown) => T | undefined,
  act: (input: T) => Promise<Response>,
): Promise<Response> {
  const expected = process.env.BOT_API_TOKEN;
  if (!expected) return new Response(null, { status: 503 });
  if (!hasBearerToken(request.headers.get("authorization"), expected)) {
    return new Response(null, { status: 401 });
  }
  const input = parse(await readJson(request));
  if (input === undefined) return new Response(null, { status: 400 });
  return act(input);
}

export function botJson(body: Record<string, string>): Response {
  return Response.json(body, { headers: { "cache-control": "no-store" } });
}

export function botNoContent(): Response {
  return new Response(null, { status: 204 });
}
