import type { AlbertClient } from "../albert";
import { getAlbert } from "./albert-config";
import { fuseRankings } from "./fusion";
import { type Candidate, searchByVector, searchFullText } from "./retrieval";

export const MAX_QUESTION_LENGTH = 500;
export const CANDIDATE_COUNT = 30;
export const PASSAGE_COUNT = 10;
// Score du reclasseur (0 à 1) sous lequel un passage ne répond pas à la
// question : la recherche vectorielle renvoie toujours des voisins, même
// pour une question hors sujet, qui obtiennent alors moins de 0,001.
export const MIN_RELEVANCE = 0.01;

export type SearchOutcome =
  | { status: "no-results"; notices: string[] }
  | { status: "found"; passages: Candidate[]; notices: string[] };

// Albert configuré et question vectorisée : reclassement possible.
interface SemanticSearch {
  albert: AlbertClient;
  vector: number[];
}

// `?q=` vient de l'URL : espaces normalisés, longueur bornée.
export function parseQuestion(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined) return "";
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION_LENGTH);
}

function logFailure(stage: string, error: unknown) {
  console.error(`Recherche : ${stage} en échec`, error);
}

async function embedQuestion(
  question: string,
  notices: string[],
): Promise<SemanticSearch | undefined> {
  const albert = getAlbert();
  // Sans clé, c'est la configuration du serveur, pas un incident à montrer
  // au visiteur : on le dit dans les logs et on cherche les mots seuls.
  if (albert === undefined) {
    console.warn(
      "Recherche : ALBERT_API_KEY absente, recherche par les mots seulement",
    );
    return undefined;
  }
  try {
    const [vector] = await albert.embed([question]);
    return { albert, vector };
  } catch (error) {
    logFailure("embedding", error);
    notices.push(
      "La recherche par le sens est momentanément indisponible : seuls les mots de la question ont été cherchés.",
    );
    return undefined;
  }
}

// Recherche hybride : plein texte et vecteurs, fusionnés par RRF.
async function findCandidates(
  question: string,
  semantic: SemanticSearch | undefined,
): Promise<Candidate[]> {
  const [textHits, vectorHits] = await Promise.all([
    searchFullText(question, CANDIDATE_COUNT),
    semantic === undefined
      ? Promise.resolve([])
      : searchByVector(semantic.vector, CANDIDATE_COUNT),
  ]);
  return fuseRankings([textHits, vectorHits], (hit) => hit.id)
    .slice(0, CANDIDATE_COUNT)
    .map(({ item }) => item);
}

// Reclassement des candidats ; sans Albert ou s'il échoue, l'ordre RRF.
async function selectBest(
  question: string,
  candidates: Candidate[],
  semantic: SemanticSearch | undefined,
  notices: string[],
): Promise<Candidate[]> {
  const fallback = candidates.slice(0, PASSAGE_COUNT);
  if (semantic === undefined) return fallback;
  try {
    const ranked = await semantic.albert.rerank(
      question,
      candidates.map((candidate) => candidate.content),
      PASSAGE_COUNT,
    );
    return ranked
      .filter(({ relevanceScore }) => relevanceScore >= MIN_RELEVANCE)
      .map(({ index }) => candidates[index]);
  } catch (error) {
    logFailure("reclassement", error);
    notices.push(
      "Le reclassement des passages est momentanément indisponible : ils sont présentés dans l'ordre de la recherche.",
    );
    return fallback;
  }
}

// Embedding de la question, recherche hybride, puis reclassement : les
// passages sortent tels qu'ils sont dans les cahiers, sans texte rédigé.
// Chaque appel à Albert peut échouer sans faire tomber la page : on se replie
// sur ce qui reste (plein texte seul, ordre RRF) et on le signale.
export async function searchNotebooks(
  question: string,
): Promise<SearchOutcome> {
  const notices: string[] = [];
  const semantic = await embedQuestion(question, notices);
  const candidates = await findCandidates(question, semantic);
  if (candidates.length === 0) return { status: "no-results", notices };
  const passages = await selectBest(question, candidates, semantic, notices);
  if (passages.length === 0) return { status: "no-results", notices };
  return { status: "found", passages, notices };
}
