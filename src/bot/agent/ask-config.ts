import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { ALBERT_BASE_URL } from "../../lib/albert";
import type { Fetch } from "../../lib/tchap";
import type { AnalyticsConfig } from "../../lib/matomo-api";
import { parseAnalyticsConfig } from "./query-analytics";

// Albert, l'API de modèles de l'État, compatible OpenAI.
export interface AskConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  // Adresse publique du site, sans `/` final, pour lier les pages citées.
  siteUrl: string | undefined;
  // Matomo, pour les questions sur l'audience du site. Facultatif.
  analytics: AnalyticsConfig | undefined;
}

function read(
  env: Record<string, string | undefined>,
  name: string,
): string | undefined {
  const value = env[name]?.trim();
  return value === "" ? undefined : value;
}

// Un modèle d'Albert qui sait appeler des outils.
export const DEFAULT_BOT_MODEL = "gpt-oss-120b";

// `undefined` sans ALBERT_API_KEY : l'assistant répond alors qu'il n'est pas
// configuré pour les questions. BOT_CHAT_MODEL remplace le modèle par défaut.
// BOT_API_URL, l'adresse du site, sert aux liens ; sans elle, pas de lien.
export function parseAskConfig(
  env: Record<string, string | undefined>,
): AskConfig | undefined {
  const apiKey = read(env, "ALBERT_API_KEY");
  if (apiKey === undefined) return undefined;
  return {
    baseUrl: read(env, "ALBERT_BASE_URL") ?? ALBERT_BASE_URL,
    apiKey,
    model: read(env, "BOT_CHAT_MODEL") ?? DEFAULT_BOT_MODEL,
    siteUrl: read(env, "BOT_API_URL")?.replace(/\/+$/, ""),
    analytics: parseAnalyticsConfig(env),
  };
}

export function createAskModel(
  { baseUrl, apiKey, model }: AskConfig,
  fetch: Fetch,
): LanguageModel {
  return createOpenAICompatible({
    name: "albert",
    baseURL: baseUrl.replace(/\/+$/, ""),
    apiKey,
    // Le SDK appelle `fetch` avec l'URL en texte.
    fetch: (input, init) => fetch(String(input), { ...init }),
  }).chatModel(model);
}
