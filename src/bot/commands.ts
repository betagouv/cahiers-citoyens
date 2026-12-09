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
