import type { PageActionKind } from "../lib/tchap";

// Accents et casse ne comptent pas : « Démasque », « demasque », « DÉMASQUE ».
function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// « démasque » contient « masque » : la remise en ligne se cherche d'abord.
const COMMANDS: [PageActionKind, RegExp][] = [
  ["show", /\b(demasqu|reaffich|remet\S*( \S+){0,3} en ligne)/],
  ["hide", /\b(masqu|cach|depubli)/],
];

// La commande d'un message qui mentionne l'assistant, s'il en porte une.
export function parseCommand(body: string): PageActionKind | undefined {
  const text = normalize(body);
  return COMMANDS.find(([, pattern]) => pattern.test(text))?.[0];
}

// Ce que demande le texte d'une mention, la mention retirée.
export type MentionRequest =
  | { kind: "empty" }
  | { kind: "command"; command: PageActionKind }
  | { kind: "question"; question: string };

// « Combien de pages masquées ? » contient « masqu » : une question, à son
// point d'interrogation ou à son premier mot, n'est jamais une commande.
const QUESTION_START =
  /^(combien|quel|quelle|quels|quelles|qui|quoi|ou|comment|pourquoi|quand|est-ce|y a-t-il|liste|donne|montre)\b/;

// Une simple salutation (« Hello », « Bonjour Doli ! ») appelle l'aide, pas
// le modèle : elle n'est pas une question sur la base.
const GREETING =
  /^(hello|hi|hey|salut|coucou|bonjour|bonsoir|yo)( doli)?[\s!.,]*$/;

export function parseMention(text: string): MentionRequest {
  const question = text.trim();
  const normalized = normalize(question);
  if (!/[a-z0-9]/.test(normalized) || GREETING.test(normalized.trim())) {
    return { kind: "empty" };
  }
  const command = parseCommand(question);
  if (
    command === undefined ||
    normalized.includes("?") ||
    QUESTION_START.test(normalized)
  ) {
    return { kind: "question", question };
  }
  return { kind: "command", command };
}
