import { describe, expect, it } from "vitest";
import { mentionReply } from "./mention-replies";

const HELP_ITEMS = [
  "- Modérer un signalement : cliquez sous le signalement sur « Masquer la page » pour masquer la page, puis sur « Remettre en ligne » pour annuler, ou sur « Laisser en ligne » si elle ne pose pas de problème.",
  "- Sans ces boutons : mentionnez-moi dans le fil du signalement avec « masque » ou « démasque ».",
  "- Poser une question sur les cahiers, par exemple « combien de cahiers sont publiés ? ».",
  "- Déposer des cahiers : envoyez un fichier .zip dans ce salon.",
].join("\n");

describe("mentionReply", () => {
  it("salue par le prénom et liste ce que fait l'assistant", () => {
    const help = mentionReply("help", "Camille");

    expect(help.body).toBe(
      `Bonjour Camille, je suis Doli, l’assistant des cahiers citoyens. Voici ce que je fais pour les modérateurs :\n\n${HELP_ITEMS}`,
    );
    expect(help.formatted_body).toBe(
      "<p>Bonjour Camille, je suis Doli, l’assistant des cahiers citoyens. Voici ce que je fais pour les modérateurs :</p><ul>" +
        "<li><strong>Modérer un signalement</strong> : cliquez sous le signalement sur « Masquer la page » pour masquer la page, puis sur « Remettre en ligne » pour annuler, ou sur « Laisser en ligne » si elle ne pose pas de problème.</li>" +
        "<li><strong>Sans ces boutons</strong> : mentionnez-moi dans le fil du signalement avec « masque » ou « démasque ».</li>" +
        "<li><strong>Poser une question</strong> sur les cahiers, par exemple « combien de cahiers sont publiés ? ».</li>" +
        "<li><strong>Déposer des cahiers</strong> : envoyez un fichier .zip dans ce salon.</li></ul>",
    );
  });

  it("salue sans prénom quand il est inconnu", () => {
    expect(mentionReply("help", undefined).body).toBe(
      `Bonjour, je suis Doli, l’assistant des cahiers citoyens. Voici ce que je fais pour les modérateurs :\n\n${HELP_ITEMS}`,
    );
  });

  it("annonce l'audience du site quand Matomo est configuré", () => {
    const help = mentionReply("help", undefined, true);

    expect(help.body).toContain(
      "- Poser une question sur les cahiers, par exemple « combien de cahiers sont publiés ? ».\n" +
        "- Suivre l’audience du site : « quelles pages sont les plus vues cette semaine ? », ou « que peux-tu me dire sur l’audience ? » pour tout voir.\n" +
        "- Déposer des cahiers",
    );
    expect(help.formatted_body).toContain(
      "<li><strong>Suivre l’audience du site</strong> : « quelles pages",
    );
  });

  it.each([
    [
      "outside-thread",
      "Cette commande s’utilise dans le fil d’un signalement.\n\nMentionnez-moi en réponse au signalement, dans son fil.",
    ],
    [
      "not-a-moderator",
      "Désolé, seul un modérateur peut masquer une page ou la remettre en ligne.",
    ],
    [
      "not-a-moderator-ask",
      "Désolé, seul un modérateur peut me poser des questions sur les cahiers.",
    ],
    [
      "not-a-moderator-delivery",
      "Désolé, seul un modérateur peut déposer des cahiers.",
    ],
  ] as const)("répond %s sans prénom", (reply, body) => {
    expect(mentionReply(reply, "Camille").body).toBe(body);
  });

  it("met chaque phrase de la réponse hors fil dans son paragraphe", () => {
    expect(mentionReply("outside-thread", undefined).formatted_body).toBe(
      "<p>Cette commande s’utilise dans le fil d’un signalement.</p><p>Mentionnez-moi en réponse au signalement, dans son fil.</p>",
    );
  });
});
