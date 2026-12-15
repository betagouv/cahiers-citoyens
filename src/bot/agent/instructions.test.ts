import { describe, expect, it } from "vitest";
import { askInstructions } from "./instructions";
import soul from "./soul.md";

describe("askInstructions", () => {
  const instructions = askInstructions();

  it("cadre le rôle et interdit d'inventer", () => {
    expect(instructions).toContain(
      "Tu es l’assistant des modérateurs des cahiers citoyens",
    );
    expect(instructions).toContain("N’invente jamais un chiffre");
    expect(instructions).toContain("Ne montre pas le SQL dans ta réponse");
  });

  it("annonce les limites de l'outil et donne le schéma", () => {
    expect(instructions).toContain("5s au plus, 50 lignes au plus");
    expect(instructions).toContain("- pages(notebook_id text, number integer,");
    expect(instructions).toContain(
      "text est long : ne jamais le sélectionner en entier",
    );
  });

  it("demande des messages aérés, jamais de pavé", () => {
    expect(instructions).toContain("Jamais de pavé de texte.");
    expect(instructions).toContain(
      "D’abord la réponse directe, en une phrase. Puis une ligne vide avant les détails",
    );
    expect(instructions).toContain(
      "Phrases courtes, une idée par ligne. Au plus 3 lignes par paragraphe.",
    );
    expect(instructions).toContain(
      "Dès qu’il y a 2 éléments ou plus, fais une liste à puces",
    );
    expect(instructions).toContain(
      "Mets en gras les chiffres et les éléments clés.",
    );
  });

  it("donne le prénom de qui pose la question, après le caractère de Doli", () => {
    const named = askInstructions(undefined, "Camille");

    expect(named).toContain(`${soul}\n\nTu parles à Camille.`);
    expect(instructions).not.toContain("Tu parles à");
  });

  it("demande du Markdown court, des mots et des dates de Paris", () => {
    expect(instructions).toContain("en Markdown court");
    expect(instructions).toContain("Pas de titre (#), pas de tableau");
    expect(instructions).toContain(
      "  - notebooks.status : published → en ligne, withdrawn → retiré",
    );
    expect(instructions).toContain(
      "  - reports.status : open → à traiter, hidden → page masquée, kept → laissée en ligne",
    );
    expect(instructions).toContain("n’utilise pas AT TIME ZONE");
    expect(instructions).toContain("« 9 déc. à 17:33 »");
    expect(instructions).toContain(
      "identifiant Matrix tel quel (@nom:serveur)",
    );
  });

  it("commence par le caractère de Doli, tiré de soul.md", () => {
    expect(instructions.startsWith(soul)).toBe(true);
    expect(soul).toContain("Tu t’appelles Doli");
    expect(soul).toContain("Ne dis jamais que tu ne peux pas recevoir de ZIP");
    expect(soul).toContain("dis simplement « je ne sais pas »");
  });

  it("répond avec une hypothèse annoncée plutôt que de demander une précision", () => {
    expect(soul).toContain("ne liste pas ce que tu sais faire");
    expect(soul).toContain(
      "choisis l’hypothèse la plus utile, annonce-la en tête",
    );
    expect(soul).toContain(
      "Ne demande une précision que si aucune réponse utile n’est possible sans elle.",
    );
  });

  it("lie les pages citées à l'adresse du site", () => {
    expect(askInstructions("https://cahiers.test")).toContain(
      "[cahier <id>, page <n>](https://cahiers.test/notebooks/<id>#page-<n>)",
    );
  });

  it("cite les cahiers sans lien sans adresse du site", () => {
    expect(instructions).toContain(
      "- Cite un cahier par son identifiant, sans lien.",
    );
    expect(instructions).not.toContain("/notebooks/");
  });

  it("ne parle de Matomo que si l'outil d'audience est là", () => {
    expect(instructions).not.toContain("query_analytics");
  });

  it("donne le catalogue de Matomo par catégorie, et comment le présenter", () => {
    const withAnalytics = askInstructions(undefined, undefined, [
      {
        category: "Visiteurs",
        name: "Visites",
        method: "VisitsSummary.get",
        parameters: {},
      },
      {
        category: "Objectifs",
        name: "Inscription",
        method: "Goals.get",
        parameters: { idGoal: "4" },
      },
      {
        category: "Visiteurs",
        name: "Pays",
        method: "UserCountry.getCountry",
        parameters: {},
      },
    ]);

    expect(withAnalytics).toContain(
      "utilise l’outil query_analytics, qui lit les rapports de Matomo",
    );
    expect(withAnalytics).toContain("Chaque rapport rend 30 lignes au plus");
    expect(withAnalytics).toContain(
      "Sans période précisée, prends les 7 derniers jours (period=range, date=last7) et dis-le dans la réponse.",
    );
    expect(withAnalytics).toContain(
      "présente les catégories du catalogue en mots simples, chacune avec une question d’exemple",
    );
    expect(withAnalytics).toContain(
      [
        "Catalogue des rapports de ce site :",
        "- Visiteurs :",
        "  - Visites : VisitsSummary.get",
        "  - Pays : UserCountry.getCountry",
        "- Objectifs :",
        "  - Inscription : Goals.get idGoal=4",
      ].join("\n"),
    );
  });
});
