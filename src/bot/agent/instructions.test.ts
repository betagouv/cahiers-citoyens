import { describe, expect, it } from "vitest";
import { askInstructions } from "./instructions";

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

  it("donne le prénom de qui pose la question, à utiliser de temps en temps", () => {
    const named = askInstructions(undefined, "Camille");

    expect(named).toContain(
      "Tu parles à Camille. Utilise son prénom de temps en temps",
    );
    expect(named).toContain("Pas dans chaque message.");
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

  it("donne à Doli un ton chaleureux mais sobre", () => {
    expect(instructions).toContain("tu t’appelles Doli");
    expect(instructions).toContain("jamais plus d’un par réponse");
    expect(instructions).toContain("tu ne minimises jamais un problème");
  });

  it("explique le dépôt d'un ZIP dans le salon", () => {
    expect(instructions).toContain(
      "Un modérateur dépose des cahiers en envoyant directement un fichier .zip dans ce salon",
    );
    expect(instructions).toContain(
      "ne dis jamais que tu ne peux pas recevoir de ZIP",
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
});
