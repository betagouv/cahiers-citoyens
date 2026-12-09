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
});
