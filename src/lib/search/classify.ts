import type { AlbertClient } from "../albert";
import { getAlbert } from "./albert-config";
import { type RequestIntent, parseIntent } from "./theme";

export const CLASSIFY_PROMPT = `Tu aiguilles les demandes faites au moteur de recherche des cahiers citoyens, des doléances écrites par des habitants en 2019.

Réponds uniquement par un objet JSON, sans texte autour :
{"mode": "question" | "theme", "include": [...], "exclude": [...]}

- "theme" : la demande veut voir tout ce qui parle d'un sujet (« montre le contenu santé », « tout sur les transports », « ce qui parle de sécurité mais pas de gendarmerie »). "include" liste le sujet puis les mots qui en parlent dans un texte courant : santé donne santé, soins, médecin, médecins, hôpital, hôpitaux, docteur, infirmière, infirmier, pharmacie, urgences. "exclude" liste les mots que la demande écarte, avec leurs variantes : gendarmerie donne gendarmerie, gendarme, gendarmes.
- "question" : toute autre demande, en particulier une vraie question (« que pensent les habitants des déserts médicaux ? ») ou une phrase de témoignage. "include" et "exclude" sont alors vides.

Les mots sont en français, en minuscules, un ou deux mots chacun, avec le singulier, le pluriel et le féminin quand ils diffèrent. Quinze à vingt-cinq mots dans "include".`;

// Les modèles entourent parfois le JSON d'un bloc ```json ou d'une phrase.
function extractJson(reply: string): unknown {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start === -1 || end < start) return undefined;
  try {
    const parsed: unknown = JSON.parse(reply.slice(start, end + 1));
    return parsed;
  } catch {
    return undefined;
  }
}

// Thème à lister en entier, ou question pour la recherche par passages. Sans
// Albert, ou s'il échoue, on reste sur la question : le comportement d'avant.
export async function classifyRequest(
  question: string,
  albert: AlbertClient | undefined = getAlbert(),
): Promise<RequestIntent> {
  if (albert === undefined) return { kind: "question" };
  let reply: string;
  try {
    reply = await albert.chat(
      [
        { role: "system", content: CLASSIFY_PROMPT },
        { role: "user", content: question },
      ],
      { temperature: 0, maxTokens: 1500 },
    );
  } catch (error) {
    console.error("Recherche : aiguillage en échec", error);
    return { kind: "question" };
  }
  const raw = extractJson(reply);
  if (raw === undefined) {
    console.error("Recherche : aiguillage illisible", reply);
  }
  return parseIntent(raw);
}
