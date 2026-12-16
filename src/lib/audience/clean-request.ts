import { publicAddress } from "./public-address";

// Les paramètres de l'API de suivi de Matomo qui portent une adresse : la
// page, sa provenance, un lien sortant, un téléchargement.
const ADDRESS_PARAMS = ["url", "urlref", "link", "download"];

// Dernier passage de chaque requête avant son envoi
// (`setCustomRequestProcessing`) : matomo.js lit de lui-même l'adresse des
// liens cliqués, comme « Exporter », dont l'adresse porte le mot-clé.
export function cleanRequest(request: string, siteOrigin: string): string {
  const params = new URLSearchParams(request);
  for (const name of ADDRESS_PARAMS) {
    const address = params.get(name);
    if (address !== null) params.set(name, publicAddress(address, siteOrigin));
  }
  return params.toString();
}
