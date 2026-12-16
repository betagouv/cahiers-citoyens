import {
  debateFilterParams,
  parseDebateFilters,
} from "@/lib/debate-search/debate-filters";
import {
  formatPlaceCodes,
  parsePlaceCodes,
} from "@/lib/page-search/place-codes";
import { parseSearchSource } from "@/lib/page-search/search-source";

function only(allowed: string) {
  return (value: string) => (value === allowed ? value : undefined);
}

function slug(name: "theme" | "format") {
  return (value: string) =>
    debateFilterParams(parseDebateFilters({ [name]: value })).at(0)?.[1];
}

// Les seuls paramètres envoyés à Matomo, chacun avec ce qui rend sa valeur
// sûre : un code ou un choix d'une liste fermée, jamais un texte libre. Tout
// autre paramètre est retiré, dont `q`, `in`, `out` et ceux à venir.
const PUBLIC_PARAMS: Record<string, (value: string) => string | undefined> = {
  place: (value) => {
    const codes = parsePlaceCodes(value);
    return codes && formatPlaceCodes(codes);
  },
  source: (value) => (parseSearchSource(value) === value ? value : undefined),
  theme: slug("theme"),
  format: slug("format"),
  exact: only("1"),
  display: only("continuous"),
  page: (value) => (/^\d{1,6}$/.test(value) ? value : undefined),
};

// L'adresse telle que Matomo peut la recevoir. Sur le site : le chemin et les
// paramètres permis, sans ancre. Ailleurs (provenance, lien sortant) :
// l'origine seule. Ce qui n'est pas une adresse web donne une chaîne vide.
export function publicAddress(address: string, siteOrigin: string): string {
  if (!URL.canParse(address)) return "";
  const url = new URL(address);
  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  if (url.origin !== siteOrigin) return `${url.origin}/`;
  const params = new URLSearchParams();
  for (const [name, safeValue] of Object.entries(PUBLIC_PARAMS)) {
    const value = safeValue(url.searchParams.get(name) ?? "");
    if (value !== undefined) params.set(name, value);
  }
  const query = params.size === 0 ? "" : `?${params}`;
  return `${url.origin}${url.pathname}${query}`;
}
