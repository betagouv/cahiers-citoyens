import type { NextRequest } from "next/server";

// L'adresse publique du site. Dans un gestionnaire de route, `request.url`
// porte l'hôte du serveur Node (`localhost:<port>`), pas celui du site :
// l'hôte vient de l'en-tête `Host` (ou `X-Forwarded-Host` derrière le
// routeur), le protocole de `X-Forwarded-Proto`. ProConnect n'accepte que les
// adresses de retour déclarées : un en-tête forgé ne mène nulle part.
export function publicUrl(request: NextRequest, path: string): URL {
  const host =
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    request.nextUrl.host;
  return new URL(path, `${publicProtocol(request)}//${host}`);
}

function publicProtocol(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-proto");
  return forwarded === null ? request.nextUrl.protocol : `${forwarded}:`;
}

export function isHttps(request: NextRequest): boolean {
  return publicProtocol(request) === "https:";
}
