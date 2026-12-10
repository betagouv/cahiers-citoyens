import type { BotDeps } from "./bot-deps";
import { errorMessage } from "./respond";

// Tchap affiche « Prénom Nom [ORGANISME] » : le prénom est le premier mot,
// s'il est fait de lettres, accentuées ou non, avec tirets ou apostrophes.
// Un identifiant, une adresse ou un sigle entre crochets n'en sont pas.
const FIRST_NAME = /^\s*(\p{L}[\p{L}'’-]*)(?:\s|$)/u;

export function firstNameOf(displayName: string): string | undefined {
  return FIRST_NAME.exec(displayName)?.[1];
}

// Le prénom de l'auteur d'un message, pour le saluer. Confort seulement : un
// échec ne bloque jamais la réponse, qui se passe alors du prénom.
export async function senderFirstName(
  userId: string,
  deps: BotDeps,
): Promise<string | undefined> {
  try {
    return firstNameOf(await deps.displayName(userId));
  } catch (error) {
    deps.log({ event: "bot.lookup-failed", error: errorMessage(error) });
    return undefined;
  }
}

// Garde chaque nom trouvé le temps du processus. Un échec n'est pas gardé :
// le nom est redemandé au message suivant.
export function cacheDisplayNames(
  lookup: BotDeps["displayName"],
): BotDeps["displayName"] {
  const names = new Map<string, string>();
  return async (userId) => {
    const known = names.get(userId);
    if (known !== undefined) return known;
    const name = await lookup(userId);
    names.set(userId, name);
    return name;
  };
}
