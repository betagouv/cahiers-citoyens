import { PAGE_BUTTONS } from "../lib/tchap";
import type { FormattedText } from "./markdown-message";
import { richMessage } from "./rich-message";

// Les réponses fixes à une mention ou à un fichier, que choisit `decide`.
export type MentionReply =
  | "help"
  | "outside-thread"
  | "not-a-moderator"
  | "not-a-moderator-ask"
  | "not-a-moderator-delivery";

// « Bonjour Camille, … », ou « Bonjour, … » sans prénom. `analytics` : Matomo
// est configuré, l'assistant répond aussi sur l'audience du site.
function helpReply(
  firstName: string | undefined,
  analytics: boolean,
): FormattedText {
  const greeting = firstName === undefined ? "Bonjour" : `Bonjour ${firstName}`;
  return richMessage(
    [
      `${greeting}, je suis Doli, l’assistant des cahiers citoyens. Voici ce que je fais pour les modérateurs :`,
    ],
    {
      list: [
        [
          { strong: "Modérer un signalement" },
          ` : cliquez sous le signalement sur « ${PAGE_BUTTONS.hide} » pour masquer la page, puis sur « ${PAGE_BUTTONS.show} » pour annuler, ou sur « ${PAGE_BUTTONS.keep} » si elle ne pose pas de problème.`,
        ],
        [
          { strong: "Sans ces boutons" },
          " : mentionnez-moi dans le fil du signalement avec « masque » ou « démasque ».",
        ],
        [
          { strong: "Poser une question" },
          " sur les cahiers, par exemple « combien de cahiers sont publiés ? ».",
        ],
        ...(analytics
          ? [
              [
                { strong: "Suivre l’audience du site" },
                " : « quelles pages sont les plus vues cette semaine ? », ou « que peux-tu me dire sur l’audience ? » pour tout voir.",
              ],
            ]
          : []),
        [
          { strong: "Déposer des cahiers" },
          " : envoyez un fichier .zip dans ce salon.",
        ],
      ],
    },
  );
}

const FIXED: Record<Exclude<MentionReply, "help">, FormattedText> = {
  "outside-thread": richMessage(
    ["Cette commande s’utilise dans le fil d’un signalement."],
    ["Mentionnez-moi en réponse au signalement, dans son fil."],
  ),
  "not-a-moderator": richMessage([
    "Désolé, seul un modérateur peut masquer une page ou la remettre en ligne.",
  ]),
  "not-a-moderator-ask": richMessage([
    "Désolé, seul un modérateur peut me poser des questions sur les cahiers.",
  ]),
  "not-a-moderator-delivery": richMessage([
    "Désolé, seul un modérateur peut déposer des cahiers.",
  ]),
};

// Seule l'aide salue par le prénom.
export function mentionReply(
  reply: MentionReply,
  firstName: string | undefined,
  analytics = false,
): FormattedText {
  return reply === "help" ? helpReply(firstName, analytics) : FIXED[reply];
}
